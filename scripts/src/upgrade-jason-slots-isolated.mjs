import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SuiGrpcClient } from "@mysten/sui/grpc";
import { decodeSuiPrivateKey } from "@mysten/sui/cryptography";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";

const ADMIN_ADDRESS = "0xd2cebe8666352e1ddb3dc7f271340432c983fc81017b3d6f7873dd66881433a4";
const PACKAGE_ORIGIN_ID = "0x6aab91065da794ec6f9bd2c3fa1a0103b5eb27a39c6976172309501a07c20c8e";
const CURRENT_PACKAGE_ID = "0x738b4e99fcbf465da573705967488f67ff4b390527222ef11488cc58f721e7bb";
const CURRENT_UPGRADE_VERSION = "2";
const ADMIN_CAP_ID = "0xa10de64a2182f52a4e5164b51495e4e110084f7261a3bc87d1ef8d0ef8fd764c";
const UPGRADE_CAP_ID = "0x73e709cd4c13f2573dd40aa5fde4d7aee3e0be914d82ec96c50d7628e38d0086";
const GAS_BUDGET = 1_250_000_000;
const HOUSE_GAS_RESERVE = 100_000_000;
const CONVERSION_GAS_BUDGET = 100_000_000;
const SUI_TYPE = "0x2::sui::SUI";

const workspace = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const bundlePath = path.join(
  workspace,
  "contracts/jason-slots-isolated/build/upgrade-bundle.json",
);
const modulePath = path.join(
  workspace,
  "contracts/jason-slots-isolated/build/jason_slots_isolated/bytecode_modules/slots.mv",
);
const sourcePath = path.join(
  workspace,
  "contracts/jason-slots-isolated/sources/slots.move",
);
const buildInfoPath = path.join(
  workspace,
  "contracts/jason-slots-isolated/build/jason_slots_isolated/BuildInfo.yaml",
);
const signerKey = process.env.admin_private_key;

if (!signerKey) throw new Error("The admin signing secret is unavailable.");
const decoded = decodeSuiPrivateKey(signerKey);
if (decoded.scheme !== "ED25519") throw new Error("Unexpected admin signing scheme.");
const signer = Ed25519Keypair.fromSecretKey(decoded.secretKey);
if (signer.toSuiAddress() !== ADMIN_ADDRESS) throw new Error("Signer is not the slots admin.");

const [bundleText, moduleBytes, buildInfo, source] = await Promise.all([
  fs.readFile(bundlePath, "utf8"),
  fs.readFile(modulePath),
  fs.readFile(buildInfoPath, "utf8"),
  fs.readFile(sourcePath, "utf8"),
]);
const bundle = JSON.parse(bundleText);
if (!/test_mode:\s*false/.test(buildInfo)) {
  throw new Error("Refusing to upgrade from test-mode Move bytecode.");
}
if (!Array.isArray(bundle.modules) || bundle.modules.length !== 1) {
  throw new Error("Expected exactly one compiled slots module.");
}
if (!Buffer.from(bundle.modules[0], "base64").equals(moduleBytes)) {
  throw new Error("Upgrade bundle does not match the current compiled module.");
}
if (!Array.isArray(bundle.digest) || bundle.digest.length !== 32) {
  throw new Error("Compiled package digest is missing or malformed.");
}
if (
  !/^\s*entry\s+fun\s+reveal_slot_spin_safe\b/m.test(source)
  || /^\s*public\s+entry\s+fun\s+reveal_slot_spin_safe\b/m.test(source)
) {
  throw new Error("Refusing to upgrade unless safe reveal is transaction-only.");
}

const client = new SuiGrpcClient({
  network: "mainnet",
  baseUrl: "https://fullnode.mainnet.sui.io:443",
});

async function simulateExact(bytes, label) {
  const result = await client.simulateTransaction({
    transaction: bytes,
    include: { effects: true, events: true, balanceChanges: true, objectTypes: true },
  });
  if (result.Transaction?.effects?.status?.success !== true) {
    throw new Error(
      `${label} simulation failed: ${
        result.FailedTransaction?.status?.error?.message
          ?? result.Transaction?.effects?.status?.error
          ?? "unknown"
      }; nothing was submitted.`,
    );
  }
  const changes = result.Transaction.balanceChanges ?? [];
  if (changes.some((change) =>
    change.coinType !== "0x0000000000000000000000000000000000000000000000000000000000000002::sui::SUI"
    || change.address.toLowerCase() !== ADMIN_ADDRESS.toLowerCase())) {
    throw new Error(`${label} simulation included an unexpected asset or recipient.`);
  }
  return result.Transaction;
}

async function executeExact(bytes, label) {
  const { signature } = await signer.signTransaction(bytes);
  const result = await client.executeTransaction({
    transaction: bytes,
    signatures: [signature],
    include: { effects: true, events: true, balanceChanges: true, objectTypes: true, transaction: true },
  });
  if ("FailedTransaction" in result) {
    throw new Error(`${label} failed on chain: ${result.FailedTransaction.status?.error?.message ?? "unknown"}`);
  }
  await client.waitForTransaction({
    digest: result.Transaction.digest,
    include: { effects: true, events: true, balanceChanges: true, objectTypes: true },
  });
  return result.Transaction;
}

async function makeAddressBalanceSpendable(balance) {
  const coinBalance = BigInt(balance.coinBalance ?? "0");
  const addressBalance = BigInt(balance.addressBalance ?? "0");
  const targetCoinBalance = BigInt(GAS_BUDGET + HOUSE_GAS_RESERVE);
  if (coinBalance >= targetCoinBalance) return balance;

  const amount = targetCoinBalance - coinBalance;
  if (addressBalance < amount + BigInt(CONVERSION_GAS_BUDGET)) {
    throw new Error(
      `Need at least ${targetCoinBalance} MIST in spendable Coin<SUI> plus conversion gas. ` +
      `Current coin balance: ${coinBalance}; address balance: ${addressBalance}. ` +
      "No transaction was sent.",
    );
  }

  const transaction = new Transaction();
  transaction.setSender(ADMIN_ADDRESS);
  transaction.setGasPayment([]);
  transaction.setGasBudget(CONVERSION_GAS_BUDGET);
  const withdrawal = transaction.withdrawal({ amount, type: SUI_TYPE });
  const coin = transaction.moveCall({
    target: "0x2::coin::redeem_funds",
    typeArguments: [SUI_TYPE],
    arguments: [withdrawal],
  });
  transaction.transferObjects([coin], transaction.pure.address(ADMIN_ADDRESS));
  const bytes = await transaction.build({ client });
  await simulateExact(bytes, "Address-balance conversion");
  await executeExact(bytes, "Address-balance conversion");

  const updated = await client.getBalance({ owner: ADMIN_ADDRESS, coinType: SUI_TYPE });
  if (BigInt(updated.balance?.coinBalance ?? "0") < targetCoinBalance) {
    throw new Error("Conversion finalized, but spendable SUI remains below the required gas reserve.");
  }
  return updated.balance;
}

const [upgradeCapResult, adminCapResult, packageResult] = await Promise.all([
  client.getObject({ objectId: UPGRADE_CAP_ID, include: { json: true } }),
  client.getObject({ objectId: ADMIN_CAP_ID, include: { json: true } }),
  client.getObject({ objectId: PACKAGE_ORIGIN_ID }),
]);
const cap = upgradeCapResult.object;
if (
  cap?.owner?.AddressOwner !== ADMIN_ADDRESS
  || cap.json?.package !== CURRENT_PACKAGE_ID
  || cap.json?.version !== CURRENT_UPGRADE_VERSION
) {
  throw new Error("The isolated package UpgradeCap identity, owner, or current version changed; no transaction sent.");
}
if (
  adminCapResult.object?.owner?.AddressOwner !== ADMIN_ADDRESS
  || adminCapResult.object?.type !== `${PACKAGE_ORIGIN_ID}::slots::AdminCap`
  || packageResult.object?.type !== "package"
) {
  throw new Error("The isolated AdminCap or package origin could not be verified; no transaction sent.");
}

const balanceResult = await client.getBalance({ owner: ADMIN_ADDRESS, coinType: SUI_TYPE });
const spendableBalance = await makeAddressBalanceSpendable(balanceResult.balance);
if (BigInt(spendableBalance.coinBalance ?? "0") < BigInt(GAS_BUDGET + HOUSE_GAS_RESERVE)) {
  throw new Error("Spendable SUI is below the upgrade and House-creation reserve; no upgrade was sent.");
}

const transaction = new Transaction();
transaction.setSender(ADMIN_ADDRESS);
transaction.setGasBudget(GAS_BUDGET);
const ticket = transaction.moveCall({
  target: "0x2::package::authorize_upgrade",
  arguments: [
    transaction.object(UPGRADE_CAP_ID),
    transaction.pure.u8(0),
    transaction.pure.vector("u8", bundle.digest),
  ],
});
const receipt = transaction.upgrade({
  modules: bundle.modules.map((module) => Array.from(Buffer.from(module, "base64"))),
  dependencies: bundle.dependencies,
  package: PACKAGE_ORIGIN_ID,
  ticket,
});
transaction.moveCall({
  target: "0x2::package::commit_upgrade",
  arguments: [transaction.object(UPGRADE_CAP_ID), receipt],
});

const bytes = await transaction.build({ client });
const simulated = await simulateExact(bytes, "Isolated slots compatible upgrade");
const upgradeResult = await executeExact(bytes, "Isolated slots compatible upgrade");
const updatedCap = await client.getObject({ objectId: UPGRADE_CAP_ID, include: { json: true } });
const currentPackageId = updatedCap.object?.json?.package;
if (!currentPackageId || currentPackageId === PACKAGE_ORIGIN_ID) {
  throw new Error("Upgrade finalized but the UpgradeCap does not point to a new package version.");
}

const abiResponse = await fetch("https://graphql.mainnet.sui.io/graphql", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    query: `query { package(address: "${currentPackageId}") { version module(name: "slots") { functions(first: 50) { nodes { name isEntry visibility } } } } }`,
  }),
});
if (!abiResponse.ok) throw new Error(`Live ABI query failed with HTTP ${abiResponse.status}.`);
const abi = await abiResponse.json();
const safeReveal = abi.data?.package?.module?.functions?.nodes?.find(
  (functionInfo) => functionInfo.name === "reveal_slot_spin_safe",
);
if (!safeReveal || safeReveal.isEntry !== true || safeReveal.visibility !== "PRIVATE") {
  throw new Error("Upgrade finalized, but the live safe-reveal ABI is not transaction-only.");
}

console.log(JSON.stringify({
  packageOriginId: PACKAGE_ORIGIN_ID,
  currentPackageId,
  adminCapId: ADMIN_CAP_ID,
  upgradeCapId: UPGRADE_CAP_ID,
  upgradeCapVersion: updatedCap.object?.json?.version,
  digest: upgradeResult.digest,
  gasUsed: simulated.effects?.gasUsed,
  safeReveal,
  housesCreated: false,
  wageringMustRemainDisabled: true,
}, null, 2));
