import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STANDALONE_MAINNET_CASINO_PACKAGE_ID } from '@workspace/casino-target';
import {
  decodeSicBoOutcome,
  expectedHouseGamePayoutBps,
  expectedHouseGameWin,
  formatSicBoOutcome,
  houseGameOutcomeBounds,
  isHouseGameId,
  isHouseGamePayoutCapSufficient,
  isValidHouseGameOutcome,
  requiredHouseGamePayoutBps,
  HOUSE_GAME_IDS,
} from '../../artifacts/jason-sui-launch/src/lib/house-game-rules.ts';
import { loadCasinoConfig } from '../../artifacts/jason-sui-launch/src/lib/casino-config.ts';

const root = new URL('../../', import.meta.url);
const moveSource = readFileSync(new URL('contracts/jason-casino/sources/jason_casino.move', root), 'utf8');
const configSource = readFileSync(new URL('artifacts/jason-sui-launch/src/lib/casino-config.ts', root), 'utf8');
const casinoSource = readFileSync(new URL('artifacts/jason-sui-launch/src/components/JasonCasino.tsx', root), 'utf8');
const upcomingGamesSource = readFileSync(new URL('artifacts/jason-sui-launch/src/components/CasinoUpcomingGames.tsx', root), 'utf8');
const sharedRoomViewSource = readFileSync(new URL('artifacts/jason-sui-launch/src/components/SharedGamesRoomView.tsx', root), 'utf8');
const practiceSource = readFileSync(new URL('artifacts/jason-sui-launch/src/components/PracticeGamePack.tsx', root), 'utf8');
const browserWageringSource = readFileSync(new URL('artifacts/jason-sui-launch/src/lib/browser-wagering.ts', root), 'utf8');

const testPackageId = '0x1234';
const gateKeys = [
  'VITE_JASON_HOUSE_GAMES_VERIFIED_PACKAGE_ID',
  'VITE_JASON_HOUSE_GAMES_ABI_VERIFIED_PACKAGE_ID',
  'VITE_JASON_HOUSE_GAMES_WALLET_PREVIEW_VERIFIED_PACKAGE_ID',
  'VITE_JASON_HOUSE_GAMES_HOUSES_VERIFIED_PACKAGE_ID',
];
const enabledTestnetEnv = {
  VITE_JASON_CASINO_NETWORK: 'testnet',
  VITE_JASON_CASINO_PACKAGE_ID: testPackageId,
  VITE_JASON_CASINO_ORIGINAL_PACKAGE_ID: testPackageId,
  VITE_JASON_HOUSE_GAMES_ENABLED: 'true',
  ...Object.fromEntries(gateKeys.map((key) => [key, testPackageId])),
};

test('the ten source games have explicit target domains and full House payout caps', () => {
  assert.deepEqual(HOUSE_GAME_IDS, [
    'crash', 'sicbo', 'craps', 'casinoWar', 'dragonTiger',
    'bingo', 'darts', 'threeDoors', 'teddyPicker', 'duckRace',
  ]);
  const ranges = {
    crash: [2, 5], sicbo: [0, 1], craps: [0, 0],
    casinoWar: [0, 1], dragonTiger: [0, 1], bingo: [0, 3],
    darts: [0, 3], threeDoors: [0, 2], teddyPicker: [0, 3], duckRace: [0, 3],
  };
  const schedules = {
    sicbo: 190, craps: 189, casinoWar: 189, dragonTiger: 189,
    bingo: 380, darts: 380, threeDoors: 285, teddyPicker: 300, duckRace: 380,
  };
  for (const game of HOUSE_GAME_IDS) {
    const [minimum, maximum] = ranges[game];
    for (let target = minimum; target <= maximum; target += 1) {
      assert.equal(requiredHouseGamePayoutBps(game, target), game === 'crash' ? target * 95 : schedules[game]);
      assert.equal(isHouseGamePayoutCapSufficient(game, target, BigInt(requiredHouseGamePayoutBps(game, target))), true);
      assert.equal(isHouseGamePayoutCapSufficient(game, target, BigInt(requiredHouseGamePayoutBps(game, target) - 1)), false);
    }
  }
  assert.throws(() => requiredHouseGamePayoutBps('crash', 1), /between 2 and 5/);
  assert.throws(() => requiredHouseGamePayoutBps('craps', 1), /between 0 and 0/);
});

test('Sic Bo preserves each die and every triple loses regardless of its total', () => {
  const lowTriple = decodeSicBoOutcome(333);
  const highTriple = decodeSicBoOutcome(666);
  assert.deepEqual(lowTriple, { dice: [3, 3, 3], total: 9, triple: true });
  assert.deepEqual(highTriple, { dice: [6, 6, 6], total: 18, triple: true });
  assert.equal(expectedHouseGameWin('sicbo', 0, 333), false);
  assert.equal(expectedHouseGameWin('sicbo', 1, 666), false);
  assert.equal(expectedHouseGamePayoutBps('sicbo', 0, 333), 0);
  assert.equal(expectedHouseGameWin('sicbo', 0, 234), true);
  assert.equal(expectedHouseGameWin('sicbo', 1, 455), true);
  assert.equal(isValidHouseGameOutcome('sicbo', 167), false);
  assert.equal(isValidHouseGameOutcome('sicbo', 777), false);
  assert.equal(formatSicBoOutcome(333), 'DICE 3 · 3 · 3 · TOTAL 9 · TRIPLE · BOTH SIDES LOSE');
  assert.deepEqual(houseGameOutcomeBounds('sicbo'), [111, 666]);
});

test('the other seven game results use their exact rank, timeout, lane, and payout rules', () => {
  assert.equal(expectedHouseGameWin('crash', 5, 20), true);
  assert.equal(expectedHouseGamePayoutBps('crash', 5, 20), 475);
  assert.equal(expectedHouseGameWin('crash', 5, 21), false);
  assert.equal(expectedHouseGameWin('craps', 0, 1111), true);
  assert.equal(expectedHouseGameWin('craps', 0, 202), false);
  assert.equal(expectedHouseGameWin('craps', 0, 407), false);
  assert.equal(isValidHouseGameOutcome('craps', 407), true);
  assert.equal(isValidHouseGameOutcome('craps', 406), false);
  assert.equal(expectedHouseGameWin('casinoWar', 0, 113), true, 'Ace beats king');
  assert.equal(expectedHouseGameWin('dragonTiger', 1, 301), true, 'Tiger ace beats dragon three');
  assert.equal(expectedHouseGamePayoutBps('casinoWar', 0, 707), 100, 'ties return the stake');
  assert.equal(expectedHouseGameWin('bingo', 2, 2), true);
  assert.equal(expectedHouseGamePayoutBps('darts', 3, 3), 380);
  assert.equal(expectedHouseGameWin('threeDoors', 1, 1), true);
  assert.equal(expectedHouseGamePayoutBps('teddyPicker', 0, 34), 0);
  assert.equal(expectedHouseGamePayoutBps('teddyPicker', 0, 35), 100);
  assert.equal(expectedHouseGamePayoutBps('teddyPicker', 0, 65), 150);
  assert.equal(expectedHouseGamePayoutBps('teddyPicker', 0, 85), 200);
  assert.equal(expectedHouseGamePayoutBps('teddyPicker', 0, 95), 300);
  assert.equal(expectedHouseGameWin('duckRace', 3, 3), true);
  assert.equal(expectedHouseGameWin('duckRace', 3, 2), false);
  assert.equal(isHouseGameId('duckRace'), true);
  assert.equal(isHouseGameId('poker'), false);
});

test('each release gate must match the package; mainnet v3 remains excluded', () => {
  const packageOnly = loadCasinoConfig({
    ...enabledTestnetEnv,
    VITE_JASON_HOUSE_GAMES_ABI_VERIFIED_PACKAGE_ID: '',
  });
  assert.equal(packageOnly.houseGamesPackageVerified, true);
  assert.equal(packageOnly.houseGamesEnabled, false);

  const fullyVerified = loadCasinoConfig(enabledTestnetEnv);
  assert.equal(fullyVerified.houseGamesEnabled, true);
  for (const key of gateKeys) {
    const mismatched = loadCasinoConfig({ ...enabledTestnetEnv, [key]: '0x5678' });
    assert.equal(mismatched.houseGamesEnabled, false, `${key} must match the package exactly`);
  }
  assert.equal(loadCasinoConfig({
    ...enabledTestnetEnv,
    VITE_JASON_HOUSE_GAMES_ENABLED: 'false',
  }).houseGamesEnabled, false);

  const mainnetV3Env = {
    ...enabledTestnetEnv,
    VITE_JASON_CASINO_NETWORK: 'mainnet',
    VITE_JASON_CASINO_PACKAGE_ID: STANDALONE_MAINNET_CASINO_PACKAGE_ID,
    ...Object.fromEntries(gateKeys.map((key) => [key, STANDALONE_MAINNET_CASINO_PACKAGE_ID])),
  };
  assert.equal(loadCasinoConfig(mainnetV3Env).houseGamesEnabled, false);
});

test('the browser keeps release gates closed and avoids duplicate House-game cards', () => {
  assert.match(casinoSource, /const casinoUiGameOptions = gameOptions\.filter\(\(game\) => game\.id !== 'poker'\)/);
  assert.match(casinoSource, /housePackGameIds\.includes\(game\.id\)\s*\|\|\s*casinoConfig\.newGamesEnabled/);
  assert.match(casinoSource, /houseGameRevenueEventMatches/);
  assert.match(casinoSource, /houseGamePayoutMatches/);
  assert.match(casinoSource, /houseGameArtwork\[game\.id\]/);
  assert.match(casinoSource, /const cardStatus = packLocked \? 'LOCKED' : casinoRailPaused \? 'WAGERS PAUSED'/);
  assert.match(casinoSource, /WAGERS PAUSED/);
  assert.match(casinoSource, /ROOMS LISTED/);
  assert.match(configSource, /VITE_JASON_HOUSE_GAMES_ABI_VERIFIED_PACKAGE_ID/);
  assert.match(upcomingGamesSource, /3 GAMES IN DEVELOPMENT/);
  for (const backlogGame of ['Battlefield', 'Dominoes', 'Hangman']) {
    assert.match(upcomingGamesSource, new RegExp(`name: '${backlogGame}'`));
  }
  for (const duplicatedHouseGame of ['Crash', 'Sic Bo', 'Craps', 'Casino War', 'Dragon Tiger', 'Bingo', 'Darts', 'Three Doors', 'Teddy Picker', 'Duck Race']) {
    assert.doesNotMatch(upcomingGamesSource, new RegExp(`name: '${duplicatedHouseGame}'`));
  }
  assert.doesNotMatch(sharedRoomViewSource, /TRANSACTION REVIEW|PREVIEW LINES|Before anything moves/);
  assert.match(sharedRoomViewSource, /Claimable payouts/);
  assert.match(browserWageringSource, /BROWSER_WAGERING_ENABLED\s*=\s*false/);
  assert.match(casinoSource, /const casinoMainnetWageringPaused = casinoConfig\.network === 'mainnet'/);
});

test('local practice follows the discrete Crash and bounded Craps contract rules', () => {
  assert.match(practiceSource, /const signal = randomInt\(100\) \+ 1/);
  assert.match(practiceSource, /pointRolls < 32/);
  assert.match(practiceSource, /32-roll contract cap was reached/);
});

test('Move source enforces full caps, safe reserve arithmetic, and expired-commit settlement', () => {
  assert.match(moveSource, /house_pack_payout_cap_sufficient\(game, target, max_payout_bps\)/);
  assert.match(moveSource, /fun house_has_reserve_room\(vault: u64, locked: u64, requested: u64\): bool/);
  assert.match(moveSource, /encode_sic_bo_outcome\(first, second, third\)/);
  assert.match(moveSource, /fun test_house_pack_minimum_caps_and_reserve_boundaries\(\)/);
  assert.match(moveSource, /fun test_house_pack_expiry_releases_both_asset_reserves\(\)/);
  assert.match(moveSource, /fun test_house_pack_underfunded_sui_commit_aborts_atomically\(\)/);
  assert.match(moveSource, /fun test_house_pack_underfunded_jason_commit_aborts_atomically\(\)/);
});
