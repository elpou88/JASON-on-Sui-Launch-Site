import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SuiGrpcClient } from "@mysten/sui/grpc";
import { decodeSuiPrivateKey } from "@mysten/sui/cryptography";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";

const ADMIN_ADDRESS = "0xd2cebe8666352e1ddb3dc7f271340432c983fc81017b3d6f7873dd66881433a4";
const SUIPUMP_PACKAGE = "0x4ddca40b10ff92ccaa1b1797b14dc63ad15e0c87cb7b5669af9bdc49e11e8dab";
const APPROVED_GAS_BUDGET_MIST = 2_000_000_000;
const EXECUTE = process.argv.includes("--execute");
const simulationBudgetArg = process.argv
  .find((argument) => argument.startsWith("--simulate-gas-budget-mist="))
  ?.slice("--simulate-gas-budget-mist=".length);
const simulationBudget = simulationBudgetArg === undefined ? null : Number(simulationBudgetArg);
const GAS_BUDGET_MIST = EXECUTE
  ? APPROVED_GAS_BUDGET_MIST
  : simulationBudget ?? APPROVED_GAS_BUDGET_MIST;
const DEPENDENCIES = [
  "0x0000000000000000000000000000000000000000000000000000000000000001",
  "0x0000000000000000000000000000000000000000000000000000000000000002",
  SUIPUMP_PACKAGE,
];
const MODULE_FILES = ["casino.mv", "poker.mv", "shared_games.mv", "slots.mv"];

const workspace = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const packageRoot = path.join(workspace, "contracts/jason-casino");
const buildRoot = path.join(packageRoot, ".cache/casino-mainnet-candidate-v2");
const bundlePath = path.join(buildRoot, "publish-bundle.json");
const buildInfoPath = path.join(buildRoot, "build/jason_casino/BuildInfo.yaml");
const bytecodeRoot = path.join(buildRoot, "build/jason_casino/bytecode_modules");
const recordPath = path.join(packageRoot, "Published.fresh.mainnet.json");
const pendingPath = path.join(buildRoot, "publish-pending.json");
const client = new SuiGrpcClient({
  network: "mainnet",
  baseUrl: "https://fullnode.mainnet.sui.io:443",
});

function fail(message) {
  throw new Error(message);
}

function normalizeAddress(value) {
  return String(value ?? "").toLowerCase();
}

async function readOwnedObjects(owner) {
  const objects = [];
  let cursor = null;
  for (let pageNumber = 0; pageNumber < 20; pageNumber += 1) {
    const page = await client.listOwnedObjects({
      owner,
      limit: 1000,
      cursor,
      include: { json: true },
    });
    objects.push(...(page.objects ?? []));
    if (!page.hasNextPage || !page.cursor) return objects;
    cursor = page.cursor;
  }
  fail("Admin object listing exceeded the safety pagination limit.");
}

async function readSpendableGasCoin() {
  const coins = [];
  let cursor = null;
  let complete = false;
  for (let pageNumber = 0; pageNumber < 20; pageNumber += 1) {
    const page = await client.listCoins({
      owner: ADMIN_ADDRESS,
      coinType: "0x2::sui::SUI",
      limit: 1000,
      cursor,
    });
    coins.push(...(page.objects ?? []));
    if (!page.hasNextPage || !page.cursor) {
      complete = true;
      break;
    }
    cursor = page.cursor;
  }
  if (!complete) fail("Gas coin listing exceeded the safety pagination limit.");
  const usable = coins
    .filter((coin) => coin.objectId && coin.version && coin.digest)
    .filter((coin) => BigInt(coin.balance ?? "0") >= BigInt(GAS_BUDGET_MIST))
    .sort((a, b) => (BigInt(a.balance) > BigInt(b.balance) ? -1 : 1));
  if (usable.length === 0) {
    fail("No single spendable Coin<SUI> covers the configured gas budget.");
  }
  return { coin: usable[0], usableCount: usable.length };
}

async function validateBuild(bundle, buildInfo, sourceByFile) {
  if (!/test_mode:\s*false/.test(buildInfo)) fail("Refusing to publish test-mode Move bytecode.");
  if (!/root_as_zero:\s*true/.test(buildInfo)) fail("Refusing to publish bytecode without a fresh package address.");
  if (!/environment:\s*mainnet/.test(buildInfo)) fail("Refusing to publish bytecode not built for mainnet.");

  if (
    !Array.isArray(bundle.modules)
    || bundle.modules.length !== MODULE_FILES.length
    || !Array.isArray(bundle.digest)
    || bundle.digest.length !== 32
    || JSON.stringify(bundle.dependencies) !== JSON.stringify(DEPENDENCIES)
  ) {
    fail("The compiled package digest, module count, or mainnet dependencies do not match the reviewed candidate.");
  }

  const moduleBytes = await Promise.all(
    MODULE_FILES.map((file) => fs.readFile(path.join(bytecodeRoot, file))),
  );
  const compiled = new Set(moduleBytes.map((bytes) => bytes.toString("base64")));
  if (bundle.modules.length !== compiled.size || bundle.modules.some((module) => !compiled.has(module))) {
    fail("The publish bundle does not match the four compiled Casino modules.");
  }

  for (const [file, source] of Object.entries(sourceByFile)) {
    if (/public\s+entry\s+fun\b/.test(source)) {
      fail(`Refusing to publish ${file}: a transaction target is publicly composable.`);
    }
  }

  const casinoSource = sourceByFile["jason_casino.move"];
  const pokerSource = sourceByFile["poker.move"];
  const initStart = casinoSource.indexOf("fun init(ctx: &mut TxContext)");
  const initEnd = casinoSource.indexOf("\n}", initStart);
  const initSource = initStart >= 0 && initEnd >= 0
    ? casinoSource.slice(initStart, initEnd + 2)
    : "";
  if (
    !initSource.includes("balance::zero<SUI>()")
    || !/paused:\s*true/.test(initSource)
    || !initSource.includes("transfer::share_object(house)")
    || !initSource.includes("transfer::transfer(AdminCap")
    || /JasonHouse|RevenueConfig/.test(initSource)
  ) {
    fail("The package init no longer matches the approved empty, paused SUI House scope.");
  }
  if (/Video Poker|Three-Card Poker|video_poker|three_card_poker/i.test(pokerSource)) {
    fail("The candidate unexpectedly includes an out-of-scope Poker variant.");
  }
}

function findTypesBySuffix(objectTypes, suffix) {
  return Object.entries(objectTypes ?? {}).filter(([, type]) => String(type).endsWith(suffix));
}

async function verifySimulation(simulation, expectedGasCoinId) {
  const tx = simulation.Transaction;
  if (tx?.effects?.status?.success !== true) {
    const message = simulation.FailedTransaction?.status?.error?.message
      ?? tx?.effects?.status?.error?.message
      ?? tx?.effects?.status?.error
      ?? "unknown simulation error";
    fail(`Mainnet publish simulation did not succeed: ${String(message)}; no transaction was submitted.`);
  }
  const gasPayments = tx.transaction?.gasData?.payment ?? [];
  if (gasPayments.length !== 1 || gasPayments[0].objectId !== expectedGasCoinId) {
    fail("Simulation selected an unexpected gas coin.");
  }

  const objects = tx.objectTypes ?? {};
  const houses = findTypesBySuffix(objects, "::casino::House");
  const adminCaps = findTypesBySuffix(objects, "::casino::AdminCap");
  const upgradeCaps = findTypesBySuffix(objects, "::package::UpgradeCap");
  if (houses.length !== 1 || adminCaps.length !== 1 || upgradeCaps.length !== 1) {
    fail("Simulation did not show exactly one new House, AdminCap, and UpgradeCap.");
  }
  if (
    findTypesBySuffix(objects, "::casino::JasonHouse").length
    || findTypesBySuffix(objects, "::casino::RevenueConfig").length
  ) {
    fail("Simulation includes an unapproved JasonHouse or RevenueConfig creation.");
  }

  const unexpectedChanges = (tx.balanceChanges ?? []).filter(
    (change) => (
      !String(change.coinType ?? "").endsWith("::sui::SUI")
      || normalizeAddress(change.address) !== normalizeAddress(ADMIN_ADDRESS)
    ),
  );
  if (unexpectedChanges.length > 0) {
    fail("Simulation includes a non-gas asset change or an unexpected recipient.");
  }

  return {
    gasUsed: tx.effects.gasUsed ?? null,
    createdTypeSuffixes: [houses[0][1], adminCaps[0][1], upgradeCaps[0][1]]
      .map((type) => type.slice(type.indexOf("::") + 2)),
    houseObjectId: houses[0][0],
  };
}

async function verifyPublishedObjects(result, objectsBefore, packageDigest, simulationInfo) {
  const ownedAfter = await readOwnedObjects(ADMIN_ADDRESS);
  const beforeIds = new Set(objectsBefore.map((object) => object.objectId));
  const createdOwned = ownedAfter.filter((object) => !beforeIds.has(object.objectId));
  const adminCap = createdOwned.find(
    (object) => object.type?.endsWith("::casino::AdminCap")
      && normalizeAddress(object.owner?.AddressOwner) === normalizeAddress(ADMIN_ADDRESS),
  );
  const packageId = adminCap?.type?.split("::")[0];
  const upgradeCap = createdOwned.find(
    (object) => object.type?.endsWith("::package::UpgradeCap")
      && normalizeAddress(object.owner?.AddressOwner) === normalizeAddress(ADMIN_ADDRESS)
      && normalizeAddress(object.json?.package) === normalizeAddress(packageId),
  );
  if (!packageId || !adminCap || !upgradeCap) {
    fail("Publish succeeded, but the new package or owned capabilities could not be verified.");
  }

  const actualTypes = result.Transaction?.objectTypes ?? {};
  const houseEntries = findTypesBySuffix(actualTypes, "::casino::House");
  if (
    houseEntries.length !== 1
    || findTypesBySuffix(actualTypes, "::casino::JasonHouse").length
    || findTypesBySuffix(actualTypes, "::casino::RevenueConfig").length
  ) {
    fail("Publish succeeded, but its object effects do not match the approved House scope.");
  }
  const [houseId, houseType] = houseEntries[0];
  if (normalizeAddress(houseType.split("::")[0]) !== normalizeAddress(packageId)) {
    fail("The created SUI House does not belong to the newly published package.");
  }

  const [packageResponse, houseResponse] = await Promise.all([
    client.getObject({ objectId: packageId, include: { previousTransaction: true } }),
    client.getObject({ objectId: houseId, include: { json: true } }),
  ]);
  const packageObject = packageResponse.object;
  const houseObject = houseResponse.object;
  if (packageObject?.type !== "package") fail("The new package object could not be verified.");
  if (houseObject?.type !== `${packageId}::casino::House`) {
    fail("The new SUI House type could not be verified.");
  }
  const houseJson = houseObject.json ?? {};
  const vaultValue = houseJson.vault?.value ?? houseJson.vault ?? "0";
  if (
    houseJson.paused !== true
    || BigInt(String(houseJson.round ?? "-1")) !== 0n
    || BigInt(String(vaultValue)) !== 0n
  ) {
    fail("The new SUI House is not empty, paused, and at round zero.");
  }
  const shared = Boolean(houseObject.owner?.Shared ?? houseObject.owner?.SharedOwner);
  if (!shared) fail("The new SUI House is not shared as expected.");

  const publishDigest = packageObject.previousTransaction ?? result.Transaction.digest;
  if (publishDigest !== result.Transaction.digest) {
    fail("The package's recorded creation transaction differs from the submitted publish.");
  }

  const record = {
    network: "mainnet",
    packageId,
    modules: ["casino", "poker", "shared_games", "slots"],
    adminCapId: adminCap.objectId,
    upgradeCapId: upgradeCap.objectId,
    suiHouseId: houseId,
    suiHouse: {
      type: houseObject.type,
      paused: houseJson.paused,
      vault: String(vaultValue),
      round: String(houseJson.round),
    },
    publishDigest,
    packageDigest,
    gasBudgetMist: GAS_BUDGET_MIST,
    simulatedGas: simulationInfo.gasUsed,
    wageringEnabled: false,
    jasonHouseCreated: false,
    revenueConfigCreated: false,
  };
  await fs.writeFile(recordPath, `${JSON.stringify(record, null, 2)}\n`, {
    flag: "wx",
    mode: 0o644,
  });
  await fs.rm(pendingPath, { force: true });
  return record;
}

async function main() {
  if (
    !Number.isSafeInteger(GAS_BUDGET_MIST)
    || GAS_BUDGET_MIST <= 0
    || (EXECUTE && simulationBudgetArg !== undefined)
  ) {
    fail("A simulation-only gas budget must be a positive safe integer; execution remains capped at 0.1 SUI.");
  }
  try {
    await fs.access(recordPath);
    fail("A fresh Casino mainnet publish record already exists; refusing to publish twice.");
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
  try {
    await fs.access(pendingPath);
    fail("A prior publish attempt is pending verification; refusing a duplicate transaction.");
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }

  const [bundleText, buildInfo, ...sourceFiles] = await Promise.all([
    fs.readFile(bundlePath, "utf8"),
    fs.readFile(buildInfoPath, "utf8"),
    ...["jason_casino.move", "poker.move", "shared_games.move", "slots.move"].map(
      (file) => fs.readFile(path.join(packageRoot, "sources", file), "utf8"),
    ),
  ]);
  const bundle = JSON.parse(bundleText);
  const sourceNames = ["jason_casino.move", "poker.move", "shared_games.move", "slots.move"];
  const sourceByFile = Object.fromEntries(sourceNames.map((name, index) => [name, sourceFiles[index]]));
  await validateBuild(bundle, buildInfo, sourceByFile);

  const packageDigest = Buffer.from(bundle.digest).toString("hex");
  const confirmedDigest = process.argv
    .find((argument) => argument.startsWith("--confirm-digest="))
    ?.slice("--confirm-digest=".length);
  if (EXECUTE && confirmedDigest !== packageDigest) {
    fail(`Execution requires --confirm-digest=${packageDigest} for this exact compiled package.`);
  }

  const { coin: gasCoin, usableCount } = await readSpendableGasCoin();
  const transaction = new Transaction();
  transaction.setSender(ADMIN_ADDRESS);
  transaction.setGasBudget(GAS_BUDGET_MIST);
  transaction.setGasPayment([{
    objectId: gasCoin.objectId,
    version: gasCoin.version,
    digest: gasCoin.digest,
  }]);
  const upgradeCap = transaction.publish({
    modules: bundle.modules.map((module) => Array.from(Buffer.from(module, "base64"))),
    dependencies: bundle.dependencies,
  });
  transaction.transferObjects([upgradeCap], transaction.pure.address(ADMIN_ADDRESS));
  const bytes = await transaction.build({ client });
  const simulation = await client.simulateTransaction({
    transaction: bytes,
    doGasSelection: false,
    include: {
      effects: true,
      events: true,
      balanceChanges: true,
      objectTypes: true,
      transaction: true,
    },
  });
  const simulationInfo = await verifySimulation(simulation, gasCoin.objectId);

  if (!EXECUTE) {
    console.log(JSON.stringify({
      preparedOnly: true,
      network: "mainnet",
      packageDigest,
      moduleNames: ["casino", "poker", "shared_games", "slots"],
      dependencies: bundle.dependencies,
      sender: ADMIN_ADDRESS,
      gasBudgetMist: GAS_BUDGET_MIST,
      simulationOnlyBudget: GAS_BUDGET_MIST !== APPROVED_GAS_BUDGET_MIST,
      spendableGasCoinCount: usableCount,
      selectedGasCoinBalanceMist: gasCoin.balance,
      simulatedGas: simulationInfo.gasUsed,
      createdTypeSuffixes: simulationInfo.createdTypeSuffixes,
      transactionBytes: bytes.length,
      existingHousesChanged: false,
      jasonHouseCreated: false,
      revenueConfigCreated: false,
      wageringEnabled: false,
    }, null, 2));
    return;
  }

  const signerKey = process.env.admin_private_key;
  if (!signerKey) fail("The mainnet signing secret is unavailable; no transaction was sent.");
  let signer;
  try {
    const decoded = decodeSuiPrivateKey(signerKey);
    if (decoded.scheme !== "ED25519") fail("Unexpected mainnet signer scheme.");
    signer = Ed25519Keypair.fromSecretKey(decoded.secretKey);
  } catch {
    fail("The mainnet signer secret could not be validated; no transaction was sent.");
  }
  if (signer.toSuiAddress() !== ADMIN_ADDRESS) {
    fail("The signer does not match the approved mainnet admin address; no transaction was sent.");
  }

  const objectsBefore = await readOwnedObjects(ADMIN_ADDRESS);
  const signatureResult = await signer.signTransaction(bytes);
  await fs.writeFile(pendingPath, `${JSON.stringify({
    network: "mainnet",
    packageDigest,
    sender: ADMIN_ADDRESS,
    transactionBytes: bytes.length,
    startedAt: new Date().toISOString(),
  }, null, 2)}\n`, { flag: "wx", mode: 0o600 });

  const result = await client.executeTransaction({
    transaction: bytes,
    signatures: [signatureResult.signature],
    include: {
      effects: true,
      events: true,
      balanceChanges: true,
      objectTypes: true,
      transaction: true,
    },
  });
  if ("FailedTransaction" in result) {
    fail("Mainnet rejected the publish transaction. The pending record remains for manual review.");
  }
  await client.waitForTransaction({
    digest: result.Transaction.digest,
    include: { effects: true, events: true, balanceChanges: true, objectTypes: true },
  });

  const record = await verifyPublishedObjects(result, objectsBefore, packageDigest, simulationInfo);
  console.log(JSON.stringify(record, null, 2));
}

main().catch((error) => {
  console.error(`Casino package publish stopped: ${error?.message ?? "unexpected error"}`);
  process.exitCode = 1;
});
