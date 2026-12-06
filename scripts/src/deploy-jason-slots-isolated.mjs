import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SuiGrpcClient } from "@mysten/sui/grpc";
import { decodeSuiPrivateKey } from "@mysten/sui/cryptography";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";

const ADMIN_ADDRESS = "0xd2cebe8666352e1ddb3dc7f271340432c983fc81017b3d6f7873dd66881433a4";
const CURRENT_ISOLATED_PACKAGE_ID = "0x6aab91065da794ec6f9bd2c3fa1a0103b5eb27a39c6976172309501a07c20c8e";
const SUIPUMP_PACKAGE = "0x4ddca40b10ff92ccaa1b1797b14dc63ad15e0c87cb7b5669af9bdc49e11e8dab";
const GAS_BUDGET = 1_250_000_000;
const HOUSE_GAS_BUDGET = 100_000_000;
const PACKAGE_DEPENDENCIES = [
  "0x0000000000000000000000000000000000000000000000000000000000000001",
  "0x0000000000000000000000000000000000000000000000000000000000000002",
  SUIPUMP_PACKAGE,
];

const workspace = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const bytecodePath = path.join(
  workspace,
  "contracts/jason-slots-isolated/build/jason_slots_isolated/bytecode_modules/slots.mv",
);
const signerKey = process.env.admin_private_key;

if (!signerKey) throw new Error("The admin signing secret is unavailable.");
const decoded = decodeSuiPrivateKey(signerKey);
if (decoded.scheme !== "ED25519") throw new Error("Unexpected admin signing scheme.");
const signer = Ed25519Keypair.fromSecretKey(decoded.secretKey);
if (signer.toSuiAddress() !== ADMIN_ADDRESS) throw new Error("Signer is not the slots admin.");

const module = await fs.readFile(bytecodePath);
if (module.length < 1000) throw new Error("Production Move bytecode is missing or unexpectedly small.");
const client = new SuiGrpcClient({
  network: "mainnet",
  baseUrl: "https://fullnode.mainnet.sui.io:443",
});

function assertSuccessfulSimulation(result, label) {
  if (result.Transaction?.effects?.status?.success !== true) {
    const error = result.FailedTransaction?.status?.error?.message
      ?? result.Transaction?.effects?.status?.error
      ?? "unknown simulation error";
    throw new Error(`${label} simulation failed: ${error}; nothing was submitted.`);
  }
  return result.Transaction;
}

async function signAndExecute(transaction, label) {
  const bytes = await transaction.build({ client });
  const simulation = await client.simulateTransaction({
    transaction: bytes,
    include: { effects: true, events: true, balanceChanges: true, objectTypes: true },
  });
  const simulated = assertSuccessfulSimulation(simulation, label);
  const nonGasChanges = (simulated.balanceChanges ?? []).filter(
    (change) => !change.coinType?.endsWith("::sui::SUI"),
  );
  if (nonGasChanges.length) {
    throw new Error(`${label} simulation showed a non-SUI balance change; nothing was submitted.`);
  }
  const { signature } = await signer.signTransaction(bytes);
  const result = await client.executeTransaction({
    transaction: bytes,
    signatures: [signature],
    include: { effects: true, events: true, balanceChanges: true, objectTypes: true, transaction: true },
  });
  if ("FailedTransaction" in result) {
    throw new Error(`${label} failed on chain: ${result.FailedTransaction.status?.error?.message ?? "unknown error"}`);
  }
  await client.waitForTransaction({
    digest: result.Transaction.digest,
    include: { effects: true, events: true, balanceChanges: true, objectTypes: true },
  });
  return result.Transaction;
}

async function getCreatedObjects(transaction) {
  const created = [];
  for (const ref of transaction.effects?.created ?? []) {
    const objectId = ref.objectId ?? ref.object_id;
    if (!objectId) continue;
    const result = await client.getObject({ objectId, include: { json: true } });
    created.push({
      objectId,
      type: result.object?.type,
      owner: result.object?.owner?.AddressOwner,
      json: result.object?.json,
    });
  }
  return created;
}

const gasBalance = await client.getBalance({ owner: ADMIN_ADDRESS, coinType: "0x2::sui::SUI" });
const spendableGasBalance = gasBalance.balance?.coinBalance ?? "0";
if (BigInt(spendableGasBalance) < BigInt(GAS_BUDGET)) {
  throw new Error(
    `Insufficient spendable SUI Coin<SUI>: ${spendableGasBalance} MIST available; ` +
    `${GAS_BUDGET} MIST required for the publish budget. No transaction was sent.`,
  );
}

const existingObjects = await client.listOwnedObjects({
  owner: ADMIN_ADDRESS,
  limit: 1000,
  include: { json: true },
});
if (existingObjects.objects.some((object) =>
  object.type?.startsWith(`${CURRENT_ISOLATED_PACKAGE_ID}::slots::AdminCap`))) {
  throw new Error(
    `The isolated package ${CURRENT_ISOLATED_PACKAGE_ID} is already published. ` +
    "Refusing to publish a duplicate; use its verified UpgradeCap and deploy script instead.",
  );
}

const publish = new Transaction();
publish.setSender(ADMIN_ADDRESS);
publish.setGasBudget(GAS_BUDGET);
const upgradeCap = publish.publish({
  modules: [Array.from(module)],
  dependencies: PACKAGE_DEPENDENCIES,
});
publish.transferObjects([upgradeCap], publish.pure.address(ADMIN_ADDRESS));

const publishResult = await signAndExecute(publish, "Isolated slots package publish");
const publishedObjects = await getCreatedObjects(publishResult);
const adminCap = publishedObjects.find(
  (item) => item.type?.endsWith("::slots::AdminCap") && item.owner === ADMIN_ADDRESS,
);
const packageId = adminCap?.type?.split("::")[0];
const packageResult = packageId
  ? await client.getObject({ objectId: packageId })
  : null;
const packageObject = packageResult?.object?.type === "package"
  ? { objectId: packageId, type: packageResult.object.type }
  : undefined;
const upgradeCapability = publishedObjects.find(
  (item) => item.type?.endsWith("::package::UpgradeCap")
    && item.owner === ADMIN_ADDRESS
    && item.json?.package === packageId,
);
if (!packageObject || !adminCap || !upgradeCapability) {
  throw new Error(
    `Published package ${packageObject?.objectId ?? "unknown"}, but could not verify its new AdminCap/UpgradeCap.`,
  );
}

const createHouses = new Transaction();
createHouses.setSender(ADMIN_ADDRESS);
createHouses.setGasBudget(HOUSE_GAS_BUDGET);
createHouses.moveCall({
  target: `${packageObject.objectId}::slots::create_sui_house`,
  arguments: [createHouses.object(adminCap.objectId)],
});
createHouses.moveCall({
  target: `${packageObject.objectId}::slots::create_jason_house`,
  arguments: [createHouses.object(adminCap.objectId)],
});
const houseResult = await signAndExecute(createHouses, "Empty paused House creation");
const createdHouseObjects = (await getCreatedObjects(houseResult)).filter(
  (item) => item.type?.startsWith(`${packageObject.objectId}::slots::SlotHouse<`),
);
const houses = await Promise.all(createdHouseObjects.map(async (item) => {
  const object = await client.getObject({ objectId: item.objectId, include: { json: true } });
  return {
    objectId: item.objectId,
    type: object.object?.type,
    paused: object.object?.json?.paused,
    vault: object.object?.json?.vault,
    lockedReserve: object.object?.json?.locked_reserve,
  };
}));
if (houses.length !== 2 || houses.some((house) =>
  !house.type?.startsWith(`${packageObject.objectId}::slots::SlotHouse<`)
  || house.paused !== true
  || house.vault !== "0"
  || house.lockedReserve !== "0")) {
  throw new Error("New Houses were not both verified empty and paused.");
}

console.log(JSON.stringify({
  packageId: packageObject.objectId,
  publishDigest: publishResult.digest,
  adminCapId: adminCap.objectId,
  upgradeCapId: upgradeCapability.objectId,
  houseDigest: houseResult.digest,
  houses,
  gasBudgetMist: GAS_BUDGET,
  browserWageringMustRemainDisabled: true,
}, null, 2));
