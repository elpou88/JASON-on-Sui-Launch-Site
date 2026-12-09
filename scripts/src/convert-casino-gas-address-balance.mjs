import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SuiGrpcClient } from "@mysten/sui/grpc";
import { decodeSuiPrivateKey } from "@mysten/sui/cryptography";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";

const ADMIN_ADDRESS = "0xd2cebe8666352e1ddb3dc7f271340432c983fc81017b3d6f7873dd66881433a4";
const SUI_TYPE = "0x2::sui::SUI";
const CONVERT_AMOUNT_MIST = 6_000_000_000;
const GAS_BUDGET_MIST = 100_000_000;
const EXECUTE = process.argv.includes("--execute");
const workspace = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const stateDir = path.join(
  workspace,
  "contracts/jason-casino/.cache/casino-mainnet-candidate-v2",
);
const pendingPath = path.join(stateDir, "address-balance-conversion-pending.json");
const resultPath = path.join(stateDir, "address-balance-conversion.json");
const client = new SuiGrpcClient({
  network: "mainnet",
  baseUrl: "https://fullnode.mainnet.sui.io:443",
});

function fail(message) {
  throw new Error(message);
}

function normalizeAddress(value) {
  if (!value) return "";
  return `0x${value.replace(/^0x/i, "").toLowerCase().replace(/^0+/, "") || "0"}`;
}

function addressBytes(value) {
  return Buffer.from(normalizeAddress(value).slice(2).padStart(64, "0"), "hex");
}

function inputAddressMatches(input, expected) {
  return input?.$kind === "Pure"
    && Buffer.from(input.Pure?.bytes ?? "", "base64").equals(addressBytes(expected));
}

async function readCoins() {
  const coins = [];
  let cursor = null;
  for (let pageNumber = 0; pageNumber < 20; pageNumber += 1) {
    const page = await client.listCoins({
      owner: ADMIN_ADDRESS,
      coinType: SUI_TYPE,
      limit: 1000,
      cursor,
    });
    coins.push(...(page.objects ?? []));
    if (!page.hasNextPage || !page.cursor) return coins;
    cursor = page.cursor;
  }
  fail("Coin listing exceeded the safety pagination limit.");
}

async function readAddressBalance() {
  const result = await client.getBalance({ owner: ADMIN_ADDRESS, coinType: SUI_TYPE });
  return BigInt(result.balance?.addressBalance ?? "0");
}

async function assertPathMissing(filePath, label) {
  try {
    await fs.access(filePath);
    fail(`${label} already exists; refusing a duplicate conversion.`);
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
}

async function main() {
  const addressBalance = await readAddressBalance();
  if (addressBalance < BigInt(CONVERT_AMOUNT_MIST)) {
    fail("The sender address balance no longer covers the approved 6 SUI conversion.");
  }
  const coins = await readCoins();
  const gasCoin = coins
    .filter((coin) => coin.objectId && coin.version && coin.digest)
    .filter((coin) => BigInt(coin.balance ?? "0") >= BigInt(GAS_BUDGET_MIST))
    .sort((a, b) => (BigInt(a.balance) > BigInt(b.balance) ? -1 : 1))[0];
  if (!gasCoin) fail("No owned Coin<SUI> covers the approved conversion gas budget.");

  const transaction = new Transaction();
  transaction.setSender(ADMIN_ADDRESS);
  transaction.setGasBudget(GAS_BUDGET_MIST);
  transaction.setGasPayment([{
    objectId: gasCoin.objectId,
    version: gasCoin.version,
    digest: gasCoin.digest,
  }]);
  const convertedCoin = transaction.coin({
    type: SUI_TYPE,
    balance: BigInt(CONVERT_AMOUNT_MIST),
    useGasCoin: false,
  });
  transaction.transferObjects([convertedCoin], transaction.pure.address(ADMIN_ADDRESS));
  const bytes = await transaction.build({ client });

  const txData = transaction.getData();
  const withdrawals = txData.inputs.filter((input) => input.$kind === "FundsWithdrawal");
  const firstMoveCall = txData.commands[0]?.MoveCall;
  const splitCommand = txData.commands[1]?.SplitCoins;
  const secondMoveCall = txData.commands[2]?.MoveCall;
  const transferCommand = txData.commands[3]?.TransferObjects;
  const splitAmountInput = splitCommand?.amounts?.[0];
  const splitAmountBytes = splitAmountInput?.$kind === "Input"
    ? Buffer.from(txData.inputs[splitAmountInput.Input]?.Pure?.bytes ?? "", "base64")
    : Buffer.alloc(0);
  if (
    withdrawals.length !== 1
    || withdrawals[0].FundsWithdrawal?.reservation?.MaxAmountU64
      !== String(CONVERT_AMOUNT_MIST)
    || normalizeAddress(withdrawals[0].FundsWithdrawal?.withdrawFrom?.Sender ? ADMIN_ADDRESS : "")
      !== normalizeAddress(ADMIN_ADDRESS)
  ) {
    fail("The resolved transaction does not withdraw exactly 6 SUI from the sender.");
  }
  const splitAmount = splitAmountBytes.length === 8
    ? splitAmountBytes.readBigUInt64LE(0)
    : -1n;
  if (
    txData.commands.length !== 4
    || firstMoveCall?.module !== "coin"
    || firstMoveCall?.function !== "redeem_funds"
    || normalizeAddress(firstMoveCall?.package) !== normalizeAddress("0x2")
    || splitCommand?.coin?.Result !== 0
    || splitAmount !== BigInt(CONVERT_AMOUNT_MIST)
    || secondMoveCall?.module !== "coin"
    || secondMoveCall?.function !== "send_funds"
    || normalizeAddress(secondMoveCall?.package) !== normalizeAddress("0x2")
    || secondMoveCall.arguments?.[0]?.Result !== 0
    || secondMoveCall.arguments?.[1]?.Input !== 3
    || transferCommand?.objects?.[0]?.NestedResult?.[0] !== 1
    || transferCommand?.objects?.[0]?.NestedResult?.[1] !== 0
    || transferCommand?.address?.Input !== 0
    || !inputAddressMatches(txData.inputs[0], ADMIN_ADDRESS)
    || !inputAddressMatches(txData.inputs[3], ADMIN_ADDRESS)
  ) {
    fail("The resolved transaction includes commands outside the approved coin conversion.");
  }
  const gasPayments = txData.gasData.payment ?? [];
  if (gasPayments.length !== 1 || gasPayments[0].objectId !== gasCoin.objectId) {
    fail("The conversion transaction selected an unexpected gas coin.");
  }

  const simulation = await client.simulateTransaction({
    transaction: bytes,
    doGasSelection: false,
    include: {
      effects: true,
      balanceChanges: true,
      objectTypes: true,
      transaction: true,
    },
  });
  const simulated = simulation.Transaction;
  if (simulated?.effects?.status?.success !== true) {
    const error = simulation.FailedTransaction?.status?.error?.message
      ?? simulated?.effects?.status?.error?.message
      ?? simulated?.effects?.status?.error
      ?? "unknown simulation error";
    fail(`The approved conversion simulation failed: ${String(error)}.`);
  }
  const simulatedGasPayments = simulated.transaction?.gasData?.payment ?? [];
  if (
    simulatedGasPayments.length !== 1
    || simulatedGasPayments[0].objectId !== gasCoin.objectId
  ) {
    fail("Simulation changed the approved gas coin.");
  }
  const existingCoinIds = new Set(coins.map((coin) => normalizeAddress(coin.objectId)));
  const newCoinTypes = Object.entries(simulated.objectTypes ?? {}).filter(
    ([objectId, type]) => !existingCoinIds.has(normalizeAddress(objectId))
      && String(type).includes("::coin::Coin<")
      && String(type).endsWith("::sui::SUI>"),
  );
  if (newCoinTypes.length !== 1) {
    fail("Simulation did not create exactly one new Coin<SUI>.");
  }
  const unexpectedBalanceChanges = (simulated.balanceChanges ?? []).filter(
    (change) => (
      !String(change.coinType ?? "").endsWith("::sui::SUI")
      || normalizeAddress(change.address) !== normalizeAddress(ADMIN_ADDRESS)
    ),
  );
  if (unexpectedBalanceChanges.length > 0) {
    fail("Simulation includes an unexpected asset or recipient.");
  }
  const debit = (simulated.balanceChanges ?? [])
    .filter((change) => normalizeAddress(change.address) === normalizeAddress(ADMIN_ADDRESS))
    .reduce((sum, change) => {
      const amount = BigInt(change.amount ?? "0");
      return amount < 0n ? sum - amount : sum;
    }, 0n);
  if (debit > BigInt(GAS_BUDGET_MIST)) {
    fail("Simulated gas exceeds the approved 0.1 SUI conversion cap.");
  }

  const dryRun = {
    network: "mainnet",
    sender: ADMIN_ADDRESS,
    conversionAmountMist: String(CONVERT_AMOUNT_MIST),
    gasBudgetMist: GAS_BUDGET_MIST,
    simulatedGas: simulated.effects.gasUsed ?? null,
    simulatedBalanceChanges: simulated.balanceChanges ?? [],
    createdCoinType: newCoinTypes[0][1],
    existingGasCoinId: gasCoin.objectId,
    transactionBytes: bytes.length,
  };
  if (!EXECUTE) {
    console.log(JSON.stringify({ preparedOnly: true, ...dryRun }, null, 2));
    return;
  }

  await assertPathMissing(pendingPath, "A pending conversion record");
  await assertPathMissing(resultPath, "A completed conversion record");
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
    fail("The signer does not match the approved admin address; no transaction was sent.");
  }
  const signatureResult = await signer.signTransaction(bytes);
  await fs.mkdir(stateDir, { recursive: true });
  await fs.writeFile(pendingPath, `${JSON.stringify({
    ...dryRun,
    startedAt: new Date().toISOString(),
  }, null, 2)}\n`, { flag: "wx", mode: 0o600 });

  const result = await client.executeTransaction({
    transaction: bytes,
    signatures: [signatureResult.signature],
    include: {
      effects: true,
      balanceChanges: true,
      objectTypes: true,
      transaction: true,
    },
  });
  if ("FailedTransaction" in result) {
    fail("Mainnet rejected the conversion. The pending record remains for review.");
  }
  await client.waitForTransaction({
    digest: result.Transaction.digest,
    include: { effects: true, objectTypes: true, transaction: true },
  });

  const afterCoins = await readCoins();
  const oldIds = new Set(coins.map((coin) => normalizeAddress(coin.objectId)));
  const createdCoins = afterCoins.filter(
    (coin) => !oldIds.has(normalizeAddress(coin.objectId))
      && BigInt(coin.balance ?? "0") === BigInt(CONVERT_AMOUNT_MIST),
  );
  if (createdCoins.length !== 1) {
    fail("The conversion executed, but the new 6 SUI coin could not be uniquely verified.");
  }
  const record = {
    ...dryRun,
    digest: result.Transaction.digest,
    createdCoinId: createdCoins[0].objectId,
    createdCoinBalanceMist: createdCoins[0].balance,
    conversionVerified: true,
  };
  await fs.writeFile(resultPath, `${JSON.stringify(record, null, 2)}\n`, {
    flag: "wx",
    mode: 0o600,
  });
  await fs.rm(pendingPath, { force: true });
  console.log(JSON.stringify(record, null, 2));
}

main().catch((error) => {
  console.error(`SUI gas coin conversion stopped: ${error?.message ?? "unexpected error"}`);
  process.exitCode = 1;
});
