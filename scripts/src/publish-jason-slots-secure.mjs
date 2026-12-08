import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SuiGrpcClient } from "@mysten/sui/grpc";
import { decodeSuiPrivateKey } from "@mysten/sui/cryptography";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";

const ADMIN_ADDRESS = "0xd2cebe8666352e1ddb3dc7f271340432c983fc81017b3d6f7873dd66881433a4";
const SUIPUMP_PACKAGE = "0x4ddca40b10ff92ccaa1b1797b14dc63ad15e0c87cb7b5669af9bdc49e11e8dab";
const GAS_BUDGET = 1_250_000_000;
const EXECUTE = process.argv.includes("--execute");
const DEPENDENCIES = [
  "0x0000000000000000000000000000000000000000000000000000000000000001",
  "0x0000000000000000000000000000000000000000000000000000000000000002",
  SUIPUMP_PACKAGE,
];

const workspace = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const packageRoot = path.join(workspace, "contracts/jason-slots-secure");
const artifactRoot = path.join(workspace, "generated-artifacts/jason-slots-secure");
const bundlePath = path.join(artifactRoot, "publish-bundle.json");
const modulePath = path.join(
  artifactRoot,
  "jason_slots_secure/bytecode_modules/slots.mv",
);
const deploymentRecordPath = path.join(packageRoot, "Published.mainnet.json");
const buildInfoPath = path.join(
  artifactRoot,
  "jason_slots_secure/BuildInfo.yaml",
);
const sourcePath = path.join(packageRoot, "sources/slots.move");

const [bundleText, moduleBytes, buildInfo, source] = await Promise.all([
  fs.readFile(bundlePath, "utf8"),
  fs.readFile(modulePath),
  fs.readFile(buildInfoPath, "utf8"),
  fs.readFile(sourcePath, "utf8"),
]);
const bundle = JSON.parse(bundleText);
try {
  await fs.access(deploymentRecordPath);
  throw new Error("A mainnet publish record already exists; refusing to publish this lineage twice.");
} catch (error) {
  if (error?.code !== "ENOENT") throw error;
}
if (!/test_mode:\s*false/.test(buildInfo)) {
  throw new Error("Refusing to publish test-mode Move bytecode.");
}
if (
  !Array.isArray(bundle.modules)
  || bundle.modules.length !== 1
  || !Buffer.from(bundle.modules[0], "base64").equals(moduleBytes)
) {
  throw new Error("Publish bundle does not match the compiled secure Slots module.");
}
if (
  !Array.isArray(bundle.digest)
  || bundle.digest.length !== 32
  || JSON.stringify(bundle.dependencies) !== JSON.stringify(DEPENDENCIES)
) {
  throw new Error("Package digest or mainnet dependencies are missing or unexpected.");
}
if (
  !/^\s*module\s+jason_slots_secure::slots;/m.test(source)
  || !/^\s*entry\s+fun\s+reveal_slot_spin_safe\b/m.test(source)
  || /^\s*public\s+entry\s+fun\s+reveal_slot_spin_safe\b/m.test(source)
) {
  throw new Error("Refusing to publish unless the fresh type namespace and transaction-only reveal are present.");
}

const client = new SuiGrpcClient({
  network: "mainnet",
  baseUrl: "https://fullnode.mainnet.sui.io:443",
});
const balance = await client.getBalance({
  owner: ADMIN_ADDRESS,
  coinType: "0x2::sui::SUI",
});
const spendable = BigInt(balance.balance?.coinBalance ?? "0");
if (spendable < BigInt(GAS_BUDGET)) {
  throw new Error(
    `Spendable Coin<SUI> is below the publish gas budget: ${spendable} MIST. ` +
    "No balance conversion or transaction was sent.",
  );
}

const transaction = new Transaction();
transaction.setSender(ADMIN_ADDRESS);
transaction.setGasBudget(GAS_BUDGET);
const upgradeCap = transaction.publish({
  modules: bundle.modules.map((module) => Array.from(Buffer.from(module, "base64"))),
  dependencies: bundle.dependencies,
});
transaction.transferObjects([upgradeCap], transaction.pure.address(ADMIN_ADDRESS));

const bytes = await transaction.build({ client });
const simulation = await client.simulateTransaction({
  transaction: bytes,
  include: { effects: true, events: true, balanceChanges: true, objectTypes: true },
});
if (simulation.Transaction?.effects?.status?.success !== true) {
  const error = simulation.FailedTransaction?.status?.error?.message
    ?? simulation.Transaction?.effects?.status?.error
    ?? "unknown simulation error";
  throw new Error(`Secure Slots publish simulation failed: ${error}; nothing was submitted.`);
}
const unexpectedChanges = (simulation.Transaction.balanceChanges ?? []).filter(
  (change) => (
    !change.coinType?.endsWith("::sui::SUI")
    || change.address?.toLowerCase() !== ADMIN_ADDRESS.toLowerCase()
  ),
);
if (unexpectedChanges.length > 0) {
  throw new Error("Publish simulation showed a non-gas asset or unexpected recipient; nothing was submitted.");
}

if (!EXECUTE) {
  console.log(JSON.stringify({
    preparedOnly: true,
    packageLineage: "fresh jason_slots_secure type origin",
    sender: ADMIN_ADDRESS,
    packageDigest: Buffer.from(bundle.digest).toString("hex"),
    dependencies: bundle.dependencies,
    gasBudgetMist: GAS_BUDGET,
    spendableSuiMist: spendable.toString(),
    simulatedGas: simulation.Transaction.effects.gasUsed,
    transactionBytes: bytes.length,
    housesCreated: false,
    wageringEnabled: false,
  }, null, 2));
  process.exit(0);
}

const packageDigest = Buffer.from(bundle.digest).toString("hex");
const confirmedDigest = process.argv
  .find((argument) => argument.startsWith("--confirm-digest="))
  ?.slice("--confirm-digest=".length);
if (confirmedDigest !== packageDigest) {
  throw new Error(
    `Publish requires --confirm-digest=${packageDigest} after reviewing this exact package.`,
  );
}
const signerKey = process.env.admin_private_key;
if (!signerKey) throw new Error("The admin signing secret is unavailable.");
const decoded = decodeSuiPrivateKey(signerKey);
if (decoded.scheme !== "ED25519") throw new Error("Unexpected admin signing scheme.");
const signer = Ed25519Keypair.fromSecretKey(decoded.secretKey);
if (signer.toSuiAddress() !== ADMIN_ADDRESS) {
  throw new Error("Signer does not own the mainnet Slots admin address.");
}

const ownedBefore = await client.listOwnedObjects({
  owner: ADMIN_ADDRESS,
  limit: 1000,
  include: { json: true },
});
const objectIdsBefore = new Set((ownedBefore.objects ?? []).map((object) => object.objectId));
const { signature } = await signer.signTransaction(bytes);
const result = await client.executeTransaction({
  transaction: bytes,
  signatures: [signature],
  include: { effects: true, events: true, balanceChanges: true, objectTypes: true, transaction: true },
});
if ("FailedTransaction" in result) {
  throw new Error(
    `Secure Slots publish failed on mainnet: ${result.FailedTransaction.status?.error?.message ?? "unknown"}`,
  );
}
await client.waitForTransaction({
  digest: result.Transaction.digest,
  include: { effects: true, events: true, balanceChanges: true, objectTypes: true },
});

const ownedAfter = await client.listOwnedObjects({
  owner: ADMIN_ADDRESS,
  limit: 1000,
  include: { json: true },
});
const created = (ownedAfter.objects ?? []).filter((object) => !objectIdsBefore.has(object.objectId));
const adminCap = created.find(
  (object) => object.type?.endsWith("::slots::AdminCap")
    && object.owner?.AddressOwner?.toLowerCase() === ADMIN_ADDRESS.toLowerCase(),
);
const packageId = adminCap?.type?.split("::")[0];
const packageObject = packageId
  ? await client.getObject({ objectId: packageId, include: { previousTransaction: true } })
  : null;
const upgradeCapability = created.find(
  (object) => object.type?.endsWith("::package::UpgradeCap")
    && object.owner?.AddressOwner?.toLowerCase() === ADMIN_ADDRESS.toLowerCase()
    && object.json?.package === packageId,
);
if (
  !packageId
  || packageObject?.object?.type !== "package"
  || !upgradeCapability
) {
  throw new Error("Package published, but the new package or owned capabilities could not be verified.");
}
const publishDigest = packageObject.object.previousTransaction ?? result.Transaction.digest;

await fs.writeFile(deploymentRecordPath, `${JSON.stringify({
  network: "mainnet",
  packageId,
  module: `${packageId}::slots`,
  adminCapId: adminCap.objectId,
  upgradeCapId: upgradeCapability.objectId,
  publishDigest,
  packageDigest,
}, null, 2)}\n`, { flag: "wx", mode: 0o644 });

console.log(JSON.stringify({
  packageId,
  publishDigest,
  adminCapId: adminCap.objectId,
  upgradeCapId: upgradeCapability.objectId,
  gasBudgetMist: GAS_BUDGET,
  housesCreated: false,
  wageringEnabled: false,
}, null, 2));
