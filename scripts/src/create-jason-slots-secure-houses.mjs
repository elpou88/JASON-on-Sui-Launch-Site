import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SuiGrpcClient } from "@mysten/sui/grpc";
import { decodeSuiPrivateKey } from "@mysten/sui/cryptography";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";

const ADMIN_ADDRESS = "0xd2cebe8666352e1ddb3dc7f271340432c983fc81017b3d6f7873dd66881433a4";
const GAS_BUDGET = 100_000_000;
const EXECUTE = process.argv.includes("--execute");
const workspace = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const packageRoot = path.join(workspace, "contracts/jason-slots-secure");
const publishedPath = path.join(packageRoot, "Published.mainnet.json");
const housesPath = path.join(packageRoot, "Houses.mainnet.json");
const published = JSON.parse(await fs.readFile(publishedPath, "utf8"));

try {
  await fs.access(housesPath);
  throw new Error("A secure Slots House record already exists; refusing to create duplicate Houses.");
} catch (error) {
  if (error?.code !== "ENOENT") throw error;
}
if (
  published.network !== "mainnet"
  || published.packageId !== "0x1dd0fa764455d889a97b962020c089fa47344ae3405824091bebc4a113abfd41"
  || published.adminCapId !== "0xdd03f31eefb7e6ddbb92645bd494ba8b9303250298ffc6c72512ebe3b3cf5c2d"
) {
  throw new Error("Published secure Slots package record does not match the reviewed mainnet lineage.");
}

const client = new SuiGrpcClient({
  network: "mainnet",
  baseUrl: "https://fullnode.mainnet.sui.io:443",
});
const [balance, packageObject, adminCap, createSuiHouse, createJasonHouse] = await Promise.all([
  client.getBalance({ owner: ADMIN_ADDRESS, coinType: "0x2::sui::SUI" }),
  client.getObject({ objectId: published.packageId }),
  client.getObject({ objectId: published.adminCapId }),
  client.getMoveFunction({ packageId: published.packageId, moduleName: "slots", name: "create_sui_house" }),
  client.getMoveFunction({ packageId: published.packageId, moduleName: "slots", name: "create_jason_house" }),
]);
if (packageObject.object?.type !== "package") {
  throw new Error("The secure Slots package is not visible on mainnet.");
}
if (
  adminCap.object?.type !== `${published.packageId}::slots::AdminCap`
  || adminCap.object?.owner?.AddressOwner?.toLowerCase() !== ADMIN_ADDRESS.toLowerCase()
) {
  throw new Error("The new secure Slots AdminCap is not owned by the configured admin.");
}
for (const functionResponse of [createSuiHouse.function, createJasonHouse.function]) {
  if (functionResponse.visibility !== "public" || !functionResponse.isEntry) {
    throw new Error(`${functionResponse.name} is not a public entry function in the live ABI.`);
  }
}

const spendable = BigInt(balance.balance?.coinBalance ?? "0");
if (spendable < BigInt(GAS_BUDGET)) {
  throw new Error(
    `Spendable SUI is below the House-creation gas budget: ${spendable} MIST. No transaction was sent.`,
  );
}
const transaction = new Transaction();
transaction.setSender(ADMIN_ADDRESS);
transaction.setGasBudget(GAS_BUDGET);
transaction.moveCall({
  target: `${published.packageId}::slots::create_sui_house`,
  arguments: [transaction.object(published.adminCapId)],
});
transaction.moveCall({
  target: `${published.packageId}::slots::create_jason_house`,
  arguments: [transaction.object(published.adminCapId)],
});
const bytes = await transaction.build({ client });
const simulation = await client.simulateTransaction({
  transaction: bytes,
  include: { effects: true, events: true, balanceChanges: true, objectTypes: true },
});
if (simulation.Transaction?.effects?.status?.success !== true) {
  const error = simulation.FailedTransaction?.status?.error?.message
    ?? simulation.Transaction?.effects?.status?.error
    ?? "unknown simulation error";
  throw new Error(`Empty paused House creation simulation failed: ${error}; nothing was submitted.`);
}
const unexpectedChanges = (simulation.Transaction.balanceChanges ?? []).filter(
  (change) => (
    !change.coinType?.endsWith("::sui::SUI")
    || change.address?.toLowerCase() !== ADMIN_ADDRESS.toLowerCase()
  ),
);
if (unexpectedChanges.length > 0) {
  throw new Error("House simulation showed a token transfer or unexpected recipient; nothing was submitted.");
}

if (!EXECUTE) {
  console.log(JSON.stringify({
    preparedOnly: true,
    packageId: published.packageId,
    sender: ADMIN_ADDRESS,
    operations: ["create_sui_house", "create_jason_house"],
    initialState: "both Houses are empty, paused, round zero, with zero locked reserve",
    defaultLimits: {
      sui: { minBetMist: "1000000", maxBetMist: "100000000" },
      jason: { minBetMist: "1000000", maxBetMist: "2500000000" },
    },
    gasBudgetMist: GAS_BUDGET,
    spendableSuiMist: spendable.toString(),
    simulatedGas: simulation.Transaction.effects.gasUsed,
    transactionBytes: bytes.length,
    funding: false,
    unpause: false,
    wageringEnabled: false,
  }, null, 2));
  process.exit(0);
}

const confirmedPackage = process.argv
  .find((argument) => argument.startsWith("--confirm-package-id="))
  ?.slice("--confirm-package-id=".length);
if (confirmedPackage !== published.packageId) {
  throw new Error(`House creation requires --confirm-package-id=${published.packageId}.`);
}
const signerKey = process.env.admin_private_key;
if (!signerKey) throw new Error("The admin signing secret is unavailable.");
const decoded = decodeSuiPrivateKey(signerKey);
if (decoded.scheme !== "ED25519") throw new Error("Unexpected admin signing scheme.");
const signer = Ed25519Keypair.fromSecretKey(decoded.secretKey);
if (signer.toSuiAddress() !== ADMIN_ADDRESS) {
  throw new Error("Signer does not own the mainnet Slots admin address.");
}

const { signature } = await signer.signTransaction(bytes);
const result = await client.executeTransaction({
  transaction: bytes,
  signatures: [signature],
  include: { effects: true, events: true, balanceChanges: true, objectTypes: true, transaction: true },
});
if ("FailedTransaction" in result) {
  throw new Error(
    `Secure Slots House creation failed: ${result.FailedTransaction.status?.error?.message ?? "unknown"}`,
  );
}
await client.waitForTransaction({
  digest: result.Transaction.digest,
  include: { effects: true, events: true, balanceChanges: true, objectTypes: true },
});
const houseEvents = (result.Transaction.events ?? []).filter(
  (event) => event.eventType === `${published.packageId}::slots::SlotHouseCreatedEvent`,
);
if (houseEvents.length !== 2) {
  throw new Error("The transaction succeeded, but did not return exactly two SlotHouseCreatedEvent records.");
}
const houses = await Promise.all(houseEvents.map(async (event) => {
  const objectId = String(event.json?.house_id ?? "");
  if (!objectId) throw new Error("A House creation event did not include its object ID.");
  const response = await client.getObject({ objectId, include: { json: true } });
  const house = response.object?.json;
  return {
    objectId,
    type: response.object?.type,
    paused: house?.paused,
    vault: house?.vault,
    lockedReserve: house?.locked_reserve,
    round: house?.round,
    minBet: house?.min_bet,
    maxBet: house?.max_bet,
  };
}));
const expected = [
  {
    suffix: "<0x0000000000000000000000000000000000000000000000000000000000000002::sui::SUI>",
    minBet: "1000000",
    maxBet: "100000000",
  },
  {
    suffix: "<0x4ddca40b10ff92ccaa1b1797b14dc63ad15e0c87cb7b5669af9bdc49e11e8dab::suipump::SUIPUMP>",
    minBet: "1000000",
    maxBet: "2500000000",
  },
];
for (const asset of expected) {
  const house = houses.find((item) => item.type?.endsWith(asset.suffix));
  if (
    !house
    || house.paused !== true
    || house.vault !== "0"
    || house.lockedReserve !== "0"
    || house.round !== "0"
    || house.minBet !== asset.minBet
    || house.maxBet !== asset.maxBet
  ) {
    throw new Error("A created House did not match the expected empty, paused initial state.");
  }
}

await fs.writeFile(housesPath, `${JSON.stringify({
  network: "mainnet",
  packageId: published.packageId,
  houseCreateDigest: result.Transaction.digest,
  houses,
}, null, 2)}\n`, { flag: "wx", mode: 0o644 });
console.log(JSON.stringify({
  packageId: published.packageId,
  houseCreateDigest: result.Transaction.digest,
  houses,
  funding: false,
  unpause: false,
  wageringEnabled: false,
}, null, 2));
