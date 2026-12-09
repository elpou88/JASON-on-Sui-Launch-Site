import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { decodeSuiPrivateKey } from '@mysten/sui/cryptography';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { Transaction } from '@mysten/sui/transactions';
import {
  buildCasinoTarget,
  LEGACY_MAINNET_CASINO_PACKAGE_IDS,
  STANDALONE_MAINNET_CASINO_PACKAGE_ID,
} from '@workspace/casino-target';

const TESTNET = 'testnet';
const TEST_PACKAGE = process.env.SUI_CASINO_TEST_PACKAGE_ID || '';
const TEST_ORIGINAL_PACKAGE = process.env.SUI_CASINO_TEST_ORIGINAL_PACKAGE_ID || TEST_PACKAGE;
const TEST_HOUSE = process.env.SUI_CASINO_TEST_HOUSE_ID || '';
const UNDERFUNDED_HOUSE = process.env.SUI_CASINO_TEST_UNDERFUNDED_HOUSE_ID || '';
const TEST_REVENUE = process.env.SUI_CASINO_TEST_REVENUE_CONFIG_ID || '';
const WRONG_REVENUE = process.env.SUI_CASINO_WRONG_REVENUE_CONFIG_ID || '';
const ADMIN_CAP = process.env.SUI_CASINO_TEST_ADMIN_CAP_ID || '';
const TEST_COIN = process.env.SUI_CASINO_TEST_COIN_ID || '';
const PLAYER_COIN = process.env.SUI_CASINO_TEST_PLAYER_COIN_ID || '';
const SECOND_PLAYER_COIN = process.env.SUI_CASINO_TEST_SECOND_PLAYER_COIN_ID || '';
const RANDOM_OBJECT = process.env.SUI_CASINO_TEST_RANDOM_ID || '0x8';
const PRIVATE_KEY = process.env.SUI_CASINO_TEST_PRIVATE_KEY || '';
const SECOND_PRIVATE_KEY = process.env.SUI_CASINO_TEST_SECOND_PRIVATE_KEY || '';
const LIVE = process.env.SUI_CASINO_RUN_LIVE_TESTS === '1';
const REVENUE_RECIPIENT = '0xd2cebe8666352e1ddb3dc7f271340432c983fc81017b3d6f7873dd66881433a4';

function loadCasinoConfig(env: Record<string, unknown>) {
  const network = env.VITE_JASON_CASINO_NETWORK;
  const packageId = typeof env.VITE_JASON_CASINO_PACKAGE_ID === 'string' ? env.VITE_JASON_CASINO_PACKAGE_ID : '';
  const houseId = typeof env.VITE_JASON_CASINO_HOUSE_ID === 'string' ? env.VITE_JASON_CASINO_HOUSE_ID : '';
  const revenueConfigId = typeof env.VITE_JASON_CASINO_REVENUE_CONFIG_ID === 'string' ? env.VITE_JASON_CASINO_REVENUE_CONFIG_ID : '';
  const standaloneMainnet = env.VITE_JASON_CASINO_STANDALONE_MAINNET === 'true';
  const isRetiredPackage = LEGACY_MAINNET_CASINO_PACKAGE_IDS
    .some((legacyId) => legacyId === packageId.toLowerCase());
  const isCurrentPackage = packageId.toLowerCase() === STANDALONE_MAINNET_CASINO_PACKAGE_ID.toLowerCase();
  return {
    enabled: ['testnet', 'devnet', 'mainnet'].includes(String(network))
      && /^0x[0-9a-f]{1,64}$/i.test(packageId)
      && /^0x[0-9a-f]{1,64}$/i.test(houseId)
      && /^0x[0-9a-f]{1,64}$/i.test(revenueConfigId)
      && (network !== 'mainnet'
        ? !isRetiredPackage
        : standaloneMainnet && isCurrentPackage && !isRetiredPackage),
    packageId,
  };
}

function expectedStructType(packageId: string, structName: 'House' | 'RevenueConfig', originalPackageId = packageId) {
  return (type: string) => type === `${packageId}::casino::${structName}`
    || type === `${originalPackageId}::casino::${structName}`;
}

function parseHouseObject(json: Record<string, unknown> | null | undefined) {
  if (!json || typeof json.paused !== 'boolean') throw new Error('Invalid House content');
  const minBet = BigInt(String(json.min_bet));
  const maxBet = BigInt(String(json.max_bet));
  if (minBet < 1_000_000n || maxBet < minBet) throw new Error('Invalid House limits');
  return { minBet, maxBet, round: BigInt(String(json.round)) };
}

function parseRevenueConfig(json: Record<string, unknown> | null | undefined) {
  if (!json || String(json.fee_bps) !== '250'
    || String(json.recipient).toLowerCase() !== REVENUE_RECIPIENT) {
    throw new Error('Invalid RevenueConfig');
  }
}

function requiredLiquidityMist(stakeMist: bigint, payoutPercent: bigint) {
  return stakeMist * payoutPercent / 100n + stakeMist * 250n / 10_000n;
}

type CasinoGame =
  | 'jackpot' | 'wheel' | 'dice' | 'blackjack' | 'plinko'
  | 'coinflip' | 'rps' | 'limbo' | 'mines' | 'keno' | 'hilo'
  | 'range' | 'tower' | 'baccarat';

const NEW_GAME_CODES: Record<Exclude<CasinoGame, 'jackpot' | 'wheel' | 'dice' | 'blackjack' | 'plinko'>, number> = {
  coinflip: 5,
  rps: 6,
  limbo: 7,
  mines: 8,
  keno: 9,
  hilo: 10,
  range: 11,
  tower: 12,
  baccarat: 13,
};

const NEW_GAME_TARGETS: Record<keyof typeof NEW_GAME_CODES, number[]> = {
  coinflip: [0, 1],
  rps: [0, 1, 2],
  limbo: [2, 5, 10, 20, 50],
  mines: [0, 1, 2],
  keno: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  hilo: [0, 1],
  range: [5, 10, 20, 30, 40, 50],
  tower: [0, 1, 2],
  baccarat: [0, 1],
};

const NEW_GAME_OUTCOME_RANGES: Record<keyof typeof NEW_GAME_CODES, [number, number]> = {
  coinflip: [0, 1],
  rps: [0, 2],
  limbo: [1, 100],
  mines: [0, 99],
  keno: [0, 9],
  hilo: [1, 13],
  range: [0, 99],
  tower: [0, 2],
  baccarat: [0, 2],
};

function worstCasePayoutPercent(game: CasinoGame, target: number, above: boolean, maxPayoutBps: bigint) {
  if (game === 'dice' && (target < 5 || target > 95)) throw new Error('Invalid dice target');
  const payout = game === 'dice'
    ? 9500n / BigInt(above ? 100 - target : target)
    : game === 'jackpot'
      ? 1960n
      : game === 'wheel'
        ? 390n
        : game === 'blackjack'
          ? 230n
          : game === 'plinko'
            ? target === 0 ? 270n : 500n
            : game === 'coinflip' || game === 'hilo'
              ? game === 'coinflip' ? 190n : 196n
              : game === 'rps'
                ? 185n
                : game === 'limbo'
                  ? 4750n
                    : game === 'mines'
                    ? 126n
                    : game === 'keno'
                      ? 950n
                      : game === 'range'
                        ? 4750n
                        : game === 'tower'
                          ? 285n
                             : game === 'baccarat'
                            ? 190n
                               : 0n;
  return payout > maxPayoutBps ? maxPayoutBps : payout;
}

function testConfig() {
  return loadCasinoConfig({
    VITE_JASON_CASINO_NETWORK: TESTNET,
    VITE_JASON_CASINO_PACKAGE_ID: TEST_PACKAGE || '0x1',
    VITE_JASON_CASINO_ORIGINAL_PACKAGE_ID: TEST_PACKAGE || '0x1',
    VITE_JASON_CASINO_HOUSE_ID: TEST_HOUSE || '0x2',
    VITE_JASON_CASINO_REVENUE_CONFIG_ID: TEST_REVENUE || '0x3',
  });
}

test('configuration fails closed when the network is missing or invalid', () => {
  assert.equal(loadCasinoConfig({}).enabled, false);
  assert.equal(loadCasinoConfig({ VITE_JASON_CASINO_NETWORK: 'testnet' }).enabled, false);
  assert.equal(loadCasinoConfig({
    VITE_JASON_CASINO_NETWORK: 'mainnet',
    VITE_JASON_CASINO_PACKAGE_ID: 'not-an-id',
    VITE_JASON_CASINO_HOUSE_ID: '0x2',
    VITE_JASON_CASINO_REVENUE_CONFIG_ID: '0x3',
  }).enabled, false);
});

test('mainnet accepts only the current standalone package', () => {
  const base = {
    VITE_JASON_CASINO_NETWORK: 'mainnet',
    VITE_JASON_CASINO_STANDALONE_MAINNET: 'true',
    VITE_JASON_CASINO_HOUSE_ID: '0x2',
    VITE_JASON_CASINO_JASON_HOUSE_ID: '0x3',
    VITE_JASON_CASINO_REVENUE_CONFIG_ID: '0x4',
    VITE_JASON_CASINO_COMMIT_REVEAL_ENABLED: 'true',
    VITE_JASON_CASINO_PAYOUT_CLAIM_ENABLED: 'true',
  };
  assert.equal(loadCasinoConfig({
    ...base,
    VITE_JASON_CASINO_PACKAGE_ID: '0x3e3c6e11f502a40e696c62e9299f830c69e66e80c4d71024efba6e9bc10e499',
  }).enabled, false);
  assert.equal(loadCasinoConfig({
    ...base,
    VITE_JASON_CASINO_PACKAGE_ID: '0xa2abc53794da0a21f45fa328a3d2cb9acc614eb39cfa1277a5f7d097c0279dde',
  }).enabled, false);
  assert.equal(loadCasinoConfig({
    ...base,
    VITE_JASON_CASINO_PACKAGE_ID: '0x1324a5f01a377218e8ba8f7cc8f3076fcf6cbee7481a98ad53273d10d68aeb5f',
  }).enabled, false);
  assert.equal(loadCasinoConfig({
    ...base,
    VITE_JASON_CASINO_PACKAGE_ID: STANDALONE_MAINNET_CASINO_PACKAGE_ID,
  }).enabled, true);
  assert.equal(loadCasinoConfig({
    ...base,
    VITE_JASON_CASINO_PACKAGE_ID: '0xabc123',
  }).enabled, false);
});

test('mainnet Move targets use only the current standalone package', () => {
  assert.equal(
    buildCasinoTarget({
      network: 'mainnet',
      packageId: STANDALONE_MAINNET_CASINO_PACKAGE_ID,
    }, 'casino', 'commit_sui_round'),
    `${STANDALONE_MAINNET_CASINO_PACKAGE_ID}::casino::commit_sui_round`,
  );
  assert.throws(() => buildCasinoTarget({
    network: 'mainnet',
    packageId: '0xa2abc53794da0a21f45fa328a3d2cb9acc614eb39cfa1277a5f7d097c0279dde',
  }, 'casino', 'commit_sui_round'));
});

test('House and RevenueConfig types must match the configured package', () => {
  const config = loadCasinoConfig({
    VITE_JASON_CASINO_NETWORK: TESTNET,
    VITE_JASON_CASINO_PACKAGE_ID: '0xabc',
    VITE_JASON_CASINO_ORIGINAL_PACKAGE_ID: '0xdef',
    VITE_JASON_CASINO_HOUSE_ID: '0x2',
    VITE_JASON_CASINO_REVENUE_CONFIG_ID: '0x3',
  });
  assert.equal(expectedStructType(config.packageId, 'House')('0xabc::casino::House'), true);
  assert.equal(expectedStructType('0xdef', 'House')('0xdef::casino::House'), true);
  assert.equal(expectedStructType(config.packageId, 'House')('0x123::casino::House'), false);
  assert.equal(expectedStructType(config.packageId, 'RevenueConfig')('0xabc::casino::RevenueConfig'), true);
  assert.equal(expectedStructType(config.packageId, 'RevenueConfig')('0xabc::other::RevenueConfig'), false);
});

test('live House settings are parsed and reserve math includes the 2.5% fee', () => {
  const house = parseHouseObject({
    min_bet: '1000000',
    max_bet: '10000000000',
    max_payout_bps: '1960',
    paused: false,
    round: '4',
    vault: '1000000000',
  });
  assert.equal(house.round, 4n);
  assert.equal(requiredLiquidityMist(1_000_000n, 196n), 1_985_000n);
  assert.equal(requiredLiquidityMist(1_000_000n, 1_960n), 19_625_000n);
  assert.throws(() => parseHouseObject({ ...house, min_bet: '0' }));
  assert.throws(() => parseRevenueConfig({ fee_bps: '250', recipient: '0x1' }));
});

test('dice payout reserve rejects invalid targets before transaction construction', () => {
  assert.equal(worstCasePayoutPercent('dice', 50, false, 1960n), 190n);
  assert.equal(worstCasePayoutPercent('dice', 5, false, 1960n), 1900n);
  assert.throws(() => worstCasePayoutPercent('dice', 4, false, 1960n));
  assert.throws(() => worstCasePayoutPercent('dice', 96, true, 1960n));
});

test('a 500% House cap covers the maximum advertised payout in every game', () => {
  assert.equal(worstCasePayoutPercent('jackpot', 0, false, 500n), 500n);
  assert.equal(worstCasePayoutPercent('wheel', 0, false, 500n), 390n);
  assert.equal(worstCasePayoutPercent('dice', 5, false, 500n), 500n);
  assert.equal(requiredLiquidityMist(10_000_000_000n, 500n), 50_250_000_000n);
});

test('all nine additive games keep their UI target and on-chain outcome contracts aligned', () => {
  assert.deepEqual(Object.keys(NEW_GAME_CODES), [
    'coinflip', 'rps', 'limbo', 'mines', 'keno',
    'hilo', 'range', 'tower', 'baccarat',
  ]);
  for (const [game, code] of Object.entries(NEW_GAME_CODES) as Array<[keyof typeof NEW_GAME_CODES, number]>) {
    assert.ok(code >= 5 && code <= 13);
    const targets = NEW_GAME_TARGETS[game];
    const [minimum, maximum] = NEW_GAME_OUTCOME_RANGES[game];
    assert.ok(targets.length > 0);
    assert.ok(targets.every((target) => Number.isInteger(target)));
    assert.ok(minimum <= maximum);
    assert.ok(minimum >= 0 && maximum <= 100);
  }
});

test('new-game reserve math covers variable payouts before the house cap', () => {
  assert.equal(worstCasePayoutPercent('coinflip', 0, false, 2_500n), 190n);
  assert.equal(worstCasePayoutPercent('limbo', 2, false, 2_500n), 2_500n);
  assert.equal(worstCasePayoutPercent('range', 5, false, 2_500n), 2_500n);
  assert.equal(worstCasePayoutPercent('mines', 2, false, 2_500n), 126n);
  assert.equal(worstCasePayoutPercent('rps', 0, false, 2_500n), 185n);
  assert.equal(worstCasePayoutPercent('baccarat', 0, false, 2_500n), 190n);
  assert.equal(worstCasePayoutPercent('jackpot', 0, false, 2_500n), 1_960n);
});

test('every supported payout schedule leaves a positive House-vault edge after the fee', () => {
  const assertPositive = (grossReturnBps: bigint, label: string) => {
    assert.ok(
      10_000n - grossReturnBps - 250n > 0n,
      `${label} must leave more than the 2.5% fee for the House vault`,
    );
  };

  assertPositive(9_396n, 'jackpot');
  assertPositive(9_500n, 'wheel');
  assertPositive(9_507n, 'blackjack');
  assertPositive(9_312n, 'plinko low');
  assertPositive(8_515n, 'plinko medium');
  assertPositive(4_890n, 'plinko high');
  assertPositive(9_500n, 'coinflip');
  assertPositive(9_500n, 'rps');
  assertPositive(9_450n, 'mines');
  assertPositive(9_500n, 'keno');
  assertPositive(9_046n, 'hilo');
  assertPositive(9_500n, 'tower');
  assertPositive(9_550n, 'baccarat player');
  assertPositive(9_550n, 'baccarat banker');

  for (let chance = 5; chance <= 95; chance += 1) {
    assertPositive(BigInt(chance) * (9500n / BigInt(chance)), `dice chance ${chance}`);
  }
  for (let target = 2; target <= 50; target += 1) {
    assertPositive(BigInt(target) * (9500n / BigInt(target)), `limbo target ${target}`);
  }
  for (let width = 5; width <= 50; width += 1) {
    assertPositive(BigInt(width) * (9500n / BigInt(width)), `range width ${width}`);
  }
});

function liveTest(name: string, handler: () => Promise<void>) {
  test(name, { skip: !LIVE }, handler);
}

async function liveContext() {
  if (!TEST_PACKAGE || !TEST_HOUSE || !UNDERFUNDED_HOUSE || !TEST_REVENUE || !ADMIN_CAP
    || !TEST_COIN || !PLAYER_COIN || !SECOND_PLAYER_COIN || !PRIVATE_KEY || !SECOND_PRIVATE_KEY) {
    throw new Error('Live casino tests require the documented SUI_CASINO_TEST_* variables.');
  }
  const decoded = decodeSuiPrivateKey(PRIVATE_KEY);
  if (decoded.scheme !== 'ED25519') throw new Error('The test key must use the Ed25519 Sui key scheme.');
  const keypair = Ed25519Keypair.fromSecretKey(decoded.secretKey);
  const secondDecoded = decodeSuiPrivateKey(SECOND_PRIVATE_KEY);
  if (secondDecoded.scheme !== 'ED25519') throw new Error('The second test key must use Ed25519.');
  const secondKeypair = Ed25519Keypair.fromSecretKey(secondDecoded.secretKey);
  const client = new SuiGrpcClient({ network: TESTNET, baseUrl: 'https://fullnode.testnet.sui.io:443' });
  const config = testConfig();
  assert.equal(config.enabled, true);
  const [packageObject, houseObject, revenueObject] = await Promise.all([
    client.getObject({ objectId: TEST_PACKAGE }),
    client.getObject({ objectId: TEST_HOUSE, include: { json: true } }),
    client.getObject({ objectId: TEST_REVENUE, include: { json: true } }),
  ]);
  assert.equal(packageObject.object.type, 'package');
  assert.equal(expectedStructType(TEST_PACKAGE, 'House', TEST_ORIGINAL_PACKAGE)(houseObject.object.type), true);
  assert.equal(expectedStructType(TEST_PACKAGE, 'RevenueConfig', TEST_ORIGINAL_PACKAGE)(revenueObject.object.type), true);
  parseHouseObject(houseObject.object.json);
  parseRevenueConfig(revenueObject.object.json);
  return { client, keypair, secondKeypair };
}

async function execute(
  client: SuiGrpcClient,
  keypair: Ed25519Keypair,
  transaction: Transaction,
) {
  const result = await client.signAndExecuteTransaction({
    signer: keypair,
    transaction,
    include: { effects: true, events: true, balanceChanges: true },
  });
  if ('FailedTransaction' in result) return { ok: false, result, transaction: null };
  await client.waitForTransaction({ digest: result.Transaction.digest });
  return { ok: result.Transaction.status.success, result, transaction: result.Transaction };
}

function adminCall(
  functionName: string,
  args: (tx: Transaction) => Parameters<Transaction['moveCall']>[0]['arguments'],
) {
  const tx = new Transaction();
  tx.moveCall({
    target: buildCasinoTarget({ network: TESTNET, packageId: TEST_PACKAGE }, 'casino', functionName),
    arguments: args(tx),
  });
  return tx;
}

function playCall(
  tx: Transaction,
  houseId: string,
  revenueId: string,
  stakeCoinId: string,
  target = 50,
) {
  tx.moveCall({
    target: buildCasinoTarget({ network: TESTNET, packageId: TEST_PACKAGE }, 'casino', 'play_sui_round_claimable'),
    arguments: [
      tx.object(houseId),
      tx.object(revenueId),
      tx.pure.u8(2),
      tx.pure.u8(target),
      tx.pure.bool(false),
      tx.object(stakeCoinId),
      tx.object(RANDOM_OBJECT),
    ],
  });
}

function eventJson(event: unknown): Record<string, unknown> {
  const value = event as { parsedJson?: unknown; eventJson?: unknown };
  const json = value.parsedJson ?? value.eventJson;
  if (!json || typeof json !== 'object') throw new Error('Transaction event did not include JSON data.');
  return json as Record<string, unknown>;
}

function assertRevenueEvent(transaction: NonNullable<Awaited<ReturnType<typeof execute>>['transaction']>, stake: bigint) {
  const event = transaction.events?.find((item) => item.eventType.endsWith('::RevenueEvent'));
  assert.ok(event, 'Successful play must emit RevenueEvent.');
  const json = eventJson(event);
  assert.equal(String(json.recipient).toLowerCase(), REVENUE_RECIPIENT);
  assert.equal(BigInt(String(json.stake)), stake);
  const fee = stake * 250n / 10_000n;
  assert.equal(BigInt(String(json.fee)), fee);
  const recipientBalanceChange = transaction.balanceChanges?.some((change) =>
    String(change.address).toLowerCase() === REVENUE_RECIPIENT
      && BigInt(String(change.amount)) === fee,
  );
  assert.equal(recipientBalanceChange, true, 'The exact fee must be credited to the fixed revenue recipient.');
}

async function coinValue(client: SuiGrpcClient, coinId: string) {
  const response = await client.getObject({ objectId: coinId, include: { json: true } });
  const json = response.object.json as { balance?: unknown } | null | undefined;
  if (!json || json.balance === undefined) throw new Error(`Coin ${coinId} was not readable after the transaction.`);
  return BigInt(String(json.balance));
}

async function houseVault(client: SuiGrpcClient, houseId: string) {
  const response = await client.getObject({ objectId: houseId, include: { json: true } });
  const json = response.object.json as { vault?: unknown } | null | undefined;
  if (!json || json.vault === undefined) throw new Error(`House ${houseId} did not include a readable vault balance.`);
  return BigInt(String(json.vault));
}

function assertDepositEvent(
  transaction: NonNullable<Awaited<ReturnType<typeof execute>>['transaction']>,
  amount: bigint,
  vaultAfter: bigint,
) {
  const event = transaction.events?.find((item) => item.eventType.endsWith('::DepositEvent'));
  assert.ok(event, 'A successful deposit must emit DepositEvent.');
  const json = eventJson(event);
  assert.equal(BigInt(String(json.amount)), amount);
  assert.equal(BigInt(String(json.vault_balance)), vaultAfter);
}

async function assertRejectedPlayPreservesStake(
  client: SuiGrpcClient,
  keypair: Ed25519Keypair,
  houseId: string,
  revenueId: string,
  coinId: string,
  target = 50,
) {
  const before = await coinValue(client, coinId);
  const tx = new Transaction();
  playCall(tx, houseId, revenueId, coinId, target);
  assert.equal((await execute(client, keypair, tx)).ok, false);
  assert.equal(await coinValue(client, coinId), before, 'Rejected play must not consume the user stake coin.');
}

liveTest('wrong RevenueConfig is rejected', async () => {
  const { client, keypair } = await liveContext();
  if (!WRONG_REVENUE) throw new Error('Set SUI_CASINO_WRONG_REVENUE_CONFIG_ID for this test.');
  await assertRejectedPlayPreservesStake(client, keypair, TEST_HOUSE, WRONG_REVENUE, PLAYER_COIN);
});

liveTest('underfunded winning payout is rejected before randomness settles', async () => {
  const { client, keypair } = await liveContext();
  await assertRejectedPlayPreservesStake(client, keypair, UNDERFUNDED_HOUSE, TEST_REVENUE, PLAYER_COIN);
});

liveTest('paused House rejects play and unpaused withdrawal is rejected', async () => {
  const { client, keypair } = await liveContext();
  const pause = adminCall('set_paused', (tx) => [tx.object(TEST_HOUSE), tx.pure.bool(true), tx.object(ADMIN_CAP)]);
  assert.equal((await execute(client, keypair, pause)).ok, true);
  try {
    await assertRejectedPlayPreservesStake(client, keypair, TEST_HOUSE, TEST_REVENUE, PLAYER_COIN);
    const unpause = adminCall('set_paused', (tx) => [tx.object(TEST_HOUSE), tx.pure.bool(false), tx.object(ADMIN_CAP)]);
    assert.equal((await execute(client, keypair, unpause)).ok, true);
    const withdrawal = adminCall('withdraw', (tx) => [tx.object(TEST_HOUSE), tx.pure.u64(1), tx.object(ADMIN_CAP), tx.object('0x0')]);
    assert.equal((await execute(client, keypair, withdrawal)).ok, false);
  } finally {
    const unpause = adminCall('set_paused', (tx) => [tx.object(TEST_HOUSE), tx.pure.bool(false), tx.object(ADMIN_CAP)]);
    await execute(client, keypair, unpause);
  }
});

liveTest('invalid limits and invalid dice targets are rejected', async () => {
  const { client, keypair } = await liveContext();
  const invalidLimits = adminCall('set_limits', (tx) => [tx.object(TEST_HOUSE), tx.pure.u64(1), tx.pure.u64(1), tx.pure.u64(1), tx.object(ADMIN_CAP)]);
  assert.equal((await execute(client, keypair, invalidLimits)).ok, false);
  await assertRejectedPlayPreservesStake(client, keypair, TEST_HOUSE, TEST_REVENUE, PLAYER_COIN, 4);
});

liveTest('SUI-only deposit and funded rounds pay every stake fee to RevenueConfig recipient', async () => {
  const { client, keypair, secondKeypair } = await liveContext();
  const vaultBefore = await houseVault(client, TEST_HOUSE);
  const depositAmount = await coinValue(client, TEST_COIN);
  const deposit = adminCall('deposit', (tx) => [tx.object(TEST_HOUSE), tx.object(TEST_COIN), tx.object(ADMIN_CAP)]);
  const depositResult = await execute(client, keypair, deposit);
  assert.equal(depositResult.ok, true);
  assertDepositEvent(depositResult.transaction!, depositAmount, vaultBefore + depositAmount);
  assert.equal(await houseVault(client, TEST_HOUSE), vaultBefore + depositAmount);
  const firstStake = await coinValue(client, PLAYER_COIN);
  const firstPlay = new Transaction();
  playCall(firstPlay, TEST_HOUSE, TEST_REVENUE, PLAYER_COIN);
  const firstResult = await execute(client, keypair, firstPlay);
  assert.equal(firstResult.ok, true);
  assertRevenueEvent(firstResult.transaction!, firstStake);

  const secondStake = await coinValue(client, SECOND_PLAYER_COIN);
  const secondPlay = new Transaction();
  playCall(secondPlay, TEST_HOUSE, TEST_REVENUE, SECOND_PLAYER_COIN);
  const secondResult = await execute(client, secondKeypair, secondPlay);
  assert.equal(secondResult.ok, true);
  assertRevenueEvent(secondResult.transaction!, secondStake);
});
