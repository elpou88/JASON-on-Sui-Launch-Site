import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STANDALONE_MAINNET_CASINO_PACKAGE_ID } from '@workspace/casino-target';
import {
  decodeSicBoOutcome,
  casinoGameName,
  expectedHouseGamePayoutBps,
  expectedHouseGameWin,
  formatCasinoHistoryOutcome,
  formatSicBoOutcome,
  houseGameOutcomeBounds,
  houseGameTargetLimits,
  isHouseGameId,
  isHouseGamePayoutCapSufficient,
  isValidHouseGameOutcome,
  maximumHouseGamePayoutBps,
  requiredHouseGamePayoutBps,
  HOUSE_GAME_IDS,
} from '../../artifacts/jason-sui-launch/src/lib/house-game-rules.ts';
import {
  calculateHouseGameReservePreviewRows,
  calculateHouseGameReserveRows,
} from '../../artifacts/jason-sui-launch/src/lib/house-game-reserve.ts';
import {
  houseGamesPendingReleaseChecks,
  loadCasinoConfig,
} from '../../artifacts/jason-sui-launch/src/lib/casino-config.ts';

const root = new URL('../../', import.meta.url);
const moveSource = readFileSync(new URL('contracts/jason-casino/sources/jason_casino.move', root), 'utf8');
const pokerMoveSource = readFileSync(new URL('contracts/jason-casino/sources/poker.move', root), 'utf8');
const sharedGamesMoveSource = readFileSync(new URL('contracts/jason-casino/sources/shared_games.move', root), 'utf8');
const configSource = readFileSync(new URL('artifacts/jason-sui-launch/src/lib/casino-config.ts', root), 'utf8');
const reserveReaderSource = readFileSync(new URL('artifacts/jason-sui-launch/src/lib/casino-house-reserve-reader.ts', root), 'utf8');
const reserveMatrixSource = readFileSync(new URL('artifacts/jason-sui-launch/src/components/HouseGameReserveMatrix.tsx', root), 'utf8');
const suiHouseAdminSource = readFileSync(new URL('artifacts/jason-sui-launch/src/components/SuiHouseAdminControl.tsx', root), 'utf8');
const jasonHouseAdminSource = readFileSync(new URL('artifacts/jason-sui-launch/src/components/JasonHouseAdminControl.tsx', root), 'utf8');
const casinoSource = readFileSync(new URL('artifacts/jason-sui-launch/src/components/JasonCasino.tsx', root), 'utf8');
const casinoGameCssSource = readFileSync(new URL('artifacts/jason-sui-launch/src/components/jason-casino-games.css', root), 'utf8');
const upcomingGamesSource = readFileSync(new URL('artifacts/jason-sui-launch/src/components/CasinoUpcomingGames.tsx', root), 'utf8');
const sharedRoomViewSource = readFileSync(new URL('artifacts/jason-sui-launch/src/components/SharedGamesRoomView.tsx', root), 'utf8');
const practiceSource = readFileSync(new URL('artifacts/jason-sui-launch/src/components/PracticeGamePack.tsx', root), 'utf8');
const practiceCssSource = readFileSync(new URL('artifacts/jason-sui-launch/src/components/practice-game-pack.css', root), 'utf8');
const browserWageringSource = readFileSync(new URL('artifacts/jason-sui-launch/src/lib/browser-wagering.ts', root), 'utf8');
const fairnessExplorerSource = readFileSync(new URL('artifacts/jason-sui-launch/src/pages/FairnessExplorer.tsx', root), 'utf8');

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
    casinoWar: [0, 1], dragonTiger: [0, 1], bingo: [0, 0],
    darts: [0, 3], threeDoors: [0, 2], teddyPicker: [0, 3], duckRace: [0, 3],
  };
  const schedules = {
    sicbo: 190, craps: 189, casinoWar: 189, dragonTiger: 189,
    bingo: 160, darts: 380, threeDoors: 285, teddyPicker: 300, duckRace: 380,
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

test('per-game reserve estimates include maximum payout, fee, and locked liabilities', () => {
  const requiredCaps = {
    crash: 475n,
    sicbo: 190n,
    craps: 189n,
    casinoWar: 189n,
    dragonTiger: 189n,
    bingo: 160n,
    darts: 380n,
    threeDoors: 285n,
    teddyPicker: 300n,
    duckRace: 380n,
  };
  const minimumTargetCaps = {
    crash: 190,
    sicbo: 190,
    craps: 189,
    casinoWar: 189,
    dragonTiger: 189,
    bingo: 160,
    darts: 380,
    threeDoors: 285,
    teddyPicker: 300,
    duckRace: 380,
  };
  for (const [game, cap] of Object.entries(requiredCaps)) {
    assert.equal(maximumHouseGamePayoutBps(game), cap);

    const [minimumTarget] = houseGameTargetLimits(game);
    const minimumTargetCap = requiredHouseGamePayoutBps(game, minimumTarget);
    assert.equal(minimumTargetCap, minimumTargetCaps[game], `${game} minimum target payout cap`);
    assert.ok(
      maximumHouseGamePayoutBps(game) >= BigInt(minimumTargetCap),
      `${game} full-schedule cap covers its minimum target`,
    );
  }

  const maxBetMist = 100_000_000n;
  const rows = calculateHouseGameReserveRows({
    maxBetMist,
    housePayoutCapBps: 500n,
    vaultMist: 10_000_000_000n,
    lockedReserveMist: 100_000_000n,
  });
  assert.equal(rows.length, 10);
  for (const row of rows) {
    if (row.game === 'bingo') {
      assert.equal(row.maxPayoutMist, 16_000_000_000n);
      assert.equal(row.feeReserveMist, 250_000_000n);
    } else {
      assert.equal(row.maxPayoutMist, maxBetMist * row.requiredPayoutCapBps / 100n);
      assert.equal(row.feeReserveMist, maxBetMist * 250n / 10_000n);
    }
    assert.equal(row.requiredReserveMist, row.maxPayoutMist + row.feeReserveMist);
    assert.equal(row.capSufficient, true);
  }
  const crash = rows.find((row) => row.game === 'crash');
  assert.ok(crash);
  assert.equal(crash.maxPayoutMist, 475_000_000n);
  assert.equal(crash.feeReserveMist, 2_500_000n);
  assert.equal(crash.requiredReserveMist, 477_500_000n);
  assert.equal(crash.freeVaultMist, 9_900_000_000n);
  assert.equal(crash.capSufficient, true);
  assert.equal(crash.reserveCovered, true);

  const short = calculateHouseGameReserveRows({
    maxBetMist: 100_000_000n,
    housePayoutCapBps: 300n,
    vaultMist: 500_000_000n,
    lockedReserveMist: 250_000_000n,
  });
  const shortCrash = short.find((row) => row.game === 'crash');
  assert.ok(shortCrash);
  assert.equal(shortCrash.capSufficient, false);
  assert.equal(shortCrash.reserveCovered, false);
  assert.equal(shortCrash.shortfallMist, 227_500_000n);
  assert.equal(shortCrash.requiredPayoutCapBps, 475n);

  const inconsistent = calculateHouseGameReserveRows({
    maxBetMist: 100_000_000n,
    housePayoutCapBps: 500n,
    vaultMist: 10n,
    lockedReserveMist: 11n,
  });
  assert.equal(inconsistent[0].lockedReserveExceedsVault, true);
  assert.equal(inconsistent[0].freeVaultMist, 0n);
  assert.equal(inconsistent[0].reserveCovered, false);
});

test('proposed maximum previews compare each game with unchanged live liquidity', () => {
  const previews = calculateHouseGameReservePreviewRows({
    currentMaxBetMist: 100_000_000n,
    proposedMaxBetMist: 200_000_000n,
    housePayoutCapBps: 500n,
    vaultMist: 1_000_000_000n,
    lockedReserveMist: 100_000_000n,
  });
  assert.equal(previews.length, HOUSE_GAME_IDS.length);

  for (const preview of previews) {
    assert.equal(preview.current.game, preview.game);
    assert.equal(preview.proposed.game, preview.game);
    const fixedCardRound = preview.game === 'bingo';
    assert.equal(
      preview.proposed.maxPayoutMist,
      fixedCardRound ? preview.current.maxPayoutMist : preview.current.maxPayoutMist * 2n,
    );
    assert.equal(
      preview.proposed.feeReserveMist,
      fixedCardRound ? preview.current.feeReserveMist : preview.current.feeReserveMist * 2n,
    );
    assert.equal(
      preview.reserveChangeMist,
      preview.proposed.requiredReserveMist - preview.current.requiredReserveMist,
    );
    assert.equal(preview.proposed.freeVaultMist, preview.current.freeVaultMist);
  }

  const crash = previews.find((preview) => preview.game === 'crash');
  assert.ok(crash);
  assert.equal(crash.current.requiredReserveMist, 477_500_000n);
  assert.equal(crash.proposed.requiredReserveMist, 955_000_000n);
  assert.equal(crash.current.reserveCovered, true);
  assert.equal(crash.proposed.reserveCovered, false);
  assert.equal(crash.proposed.shortfallMist, 55_000_000n);
});

test('both House admin screens show read-only per-game reserve headroom and shortfalls', () => {
  for (const [asset, source] of [
    ['SUI', suiHouseAdminSource],
    ['JASON', jasonHouseAdminSource],
  ]) {
    const matrixStart = source.indexOf('<HouseGameReserveMatrix');
    const matrixEnd = source.indexOf('/>', matrixStart);
    assert.notEqual(matrixStart, -1, `${asset} admin renders the reserve matrix`);
    assert.notEqual(matrixEnd, -1, `${asset} reserve matrix has a complete JSX element`);
    const matrixMarkup = source.slice(matrixStart, matrixEnd);
    assert.ok(matrixMarkup.includes(`asset="${asset}"`));
    assert.ok(matrixMarkup.includes('maxBetMist={house.maxBet}'));
    assert.ok(
      matrixMarkup.includes(
        asset === 'SUI'
          ? 'proposedMaxBetMist={targetValid ? targetMaxBet : null}'
          : 'proposedMaxBetMist={targetMaxBetValid ? targetMaxBetMist : null}',
      ),
      `${asset} admin passes only a valid proposed maximum to the read-only preview`,
    );
    assert.ok(matrixMarkup.includes('housePayoutCapBps={house.maxPayoutBps}'));
    assert.ok(matrixMarkup.includes('vaultMist={house.vaultMist}'));
    assert.ok(matrixMarkup.includes('lockedReserveMist={lockedReserveMist}'));
  }
  assert.match(reserveMatrixSource, /Required payout cap/);
  assert.match(reserveMatrixSource, /Max payout liability/);
  assert.match(reserveMatrixSource, /Locked liabilities/);
  assert.match(reserveMatrixSource, /Available above liabilities/);
  assert.match(reserveMatrixSource, /Reserve shortfall/);
  assert.match(reserveMatrixSource, /PROPOSED MAX PREVIEW · READ ONLY/);
  assert.match(reserveMatrixSource, /Current live maximum:/);
  assert.match(reserveMatrixSource, /Proposed maximum:/);
  assert.match(reserveMatrixSource, /This preview does not update limits or create a transaction/);
  assert.match(reserveMatrixSource, /Nothing here changes limits, deposits, pause state, or wagering availability/);
});

test('Casino reserve UI reads the live locked-reserve dynamic field and fails on malformed data', () => {
  assert.match(reserveReaderSource, /listDynamicFields/);
  assert.match(reserveReaderSource, /LockedReserveKey/);
  assert.match(reserveReaderSource, /decodeU64Bcs/);
  assert.match(reserveReaderSource, /incomplete page/);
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

test('fairness history names new casino game codes and explains Sic Bo outcomes', () => {
  assert.deepEqual(
    Array.from({ length: 10 }, (_, index) => casinoGameName(index + 14)),
    ['Crash', 'Sic Bo', 'Craps', 'Casino War', 'Dragon Tiger', 'Bingo', 'Darts', 'Three Doors', 'Teddy Picker', 'Duck Race'],
  );
  assert.equal(casinoGameName(13), 'Baccarat');
  assert.equal(casinoGameName(24), 'Game 24');
  assert.equal(casinoGameName('unknown'), 'Game ?');
  assert.equal(
    formatCasinoHistoryOutcome('Sic Bo', '234'),
    'DICE 2 · 3 · 4 · TOTAL 9 · LOW',
  );
  assert.equal(
    formatCasinoHistoryOutcome('Sic Bo', '666'),
    'DICE 6 · 6 · 6 · TOTAL 18 · TRIPLE · BOTH SIDES LOSE',
  );
  assert.match(fairnessExplorerSource, /round\.kind === 'casino'\) return formatCasinoHistoryOutcome\(round\.game, round\.outcome\)/);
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
  assert.equal(expectedHouseGameWin('bingo', 0, 10), true, 'a verified positive winning-card count is a Bingo win');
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

test('each release gate must match the fresh package; old mainnet lineage stays excluded', () => {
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

  const mainnetFreshEnv = {
    ...enabledTestnetEnv,
    VITE_JASON_CASINO_NETWORK: 'mainnet',
    VITE_JASON_CASINO_PACKAGE_ID: STANDALONE_MAINNET_CASINO_PACKAGE_ID,
    ...Object.fromEntries(gateKeys.map((key) => [key, STANDALONE_MAINNET_CASINO_PACKAGE_ID])),
  };
  assert.equal(loadCasinoConfig(mainnetFreshEnv).houseGamesEnabled, true);
  assert.deepEqual(houseGamesPendingReleaseChecks(loadCasinoConfig(mainnetFreshEnv)), []);

  const oldMainnetV3Env = {
    ...mainnetFreshEnv,
    VITE_JASON_CASINO_PACKAGE_ID: '0x1324a5f01a377218e8ba8f7cc8f3076fcf6cbee7481a98ad53273d10d68aeb5f',
    ...Object.fromEntries(gateKeys.map((key) => [
      key,
      '0x1324a5f01a377218e8ba8f7cc8f3076fcf6cbee7481a98ad53273d10d68aeb5f',
    ])),
  };
  assert.equal(loadCasinoConfig(oldMainnetV3Env).houseGamesEnabled, false);
  assert.deepEqual(
    houseGamesPendingReleaseChecks(loadCasinoConfig(oldMainnetV3Env)),
    ['supported mainnet package'],
  );
  assert.deepEqual(
    houseGamesPendingReleaseChecks(packageOnly),
    ['live ABI/result review'],
  );
});

test('the browser keeps release gates closed and avoids duplicate House-game cards', () => {
  assert.match(casinoSource, /const casinoUiGameOptions = gameOptions\.filter\(\(game\) => game\.id !== 'poker'\)/);
  assert.doesNotMatch(casinoSource, /import CasinoUpcomingGames/);
  assert.match(casinoSource, /housePackGameIds\.includes\(game\.id\)\s*\|\|\s*casinoConfig\.newGamesEnabled/);
  assert.match(casinoSource, /hiddenPracticeOptions\.map/);
  assert.match(casinoSource, /<PracticeGamePack gameId=\{practiceGameId\}/);
  assert.match(casinoSource, /const housePackReleaseBlockLabel = housePackPendingReleaseChecks\.length/);
  assert.match(casinoSource, /housePackPaused \? housePackReleaseBlockLabel/);
  assert.match(casinoSource, /houseGameRevenueEventMatches/);
  assert.match(casinoSource, /houseGamePayoutMatches/);
  assert.match(casinoSource, /houseGameArtwork\[game\.id\]/);
  assert.match(casinoSource, /const cardStatus = packLocked \? 'LOCKED' : casinoRailPaused \? 'WAGERS PAUSED'/);
  assert.match(casinoSource, /WAGERS PAUSED/);
  assert.match(casinoSource, /ROOMS LISTED/);
  assert.match(casinoSource, /Release checks: \{pendingReleaseChecks\.join\(', '\)\}/);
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
  assert.match(browserWageringSource, /CASINO_HOUSE_WAGERING_ENABLED\s*=\s*true/);
  assert.match(casinoSource, /const casinoWalletPreviewPlayPaused = !CASINO_HOUSE_WAGERING_ENABLED/);
  assert.match(casinoSource, /wageringPaused=\{!BROWSER_WAGERING_ENABLED\}/);
});

test('Crash result and graph stay hidden until the signed result is verified', () => {
  assert.match(casinoSource, /const crashResultReady = activeGame === 'crash'[\s\S]*?outcome !== null[\s\S]*?\(Boolean\(settlement\) \|\| reveal\?\.phase === 'revealed'\)/);
  assert.match(casinoSource, /RESULT HIDDEN/);
  assert.match(casinoSource, /NO PREVIEW · SIGNED RESULT REQUIRED/);
  assert.match(casinoSource, /crashResultReady && outcome !== null\s*\?\s*resultWon \? Number\(selectedChoice\) : 100 \/ outcome/);
  assert.match(casinoSource, /house-pack-crash-chart \$\{crashResultReady \? 'is-confirmed' : ''\}/);
  assert.match(casinoSource, /strokeDasharray: `\$\{crashGraphProgress \* 100\} 100`/);
  assert.match(casinoGameCssSource, /\.house-pack-crash-chart svg path \{\s*fill: none;\s*opacity: 0;/);
  assert.match(casinoGameCssSource, /\.house-pack-crash-chart\.is-confirmed svg path \{\s*opacity: 1;/);
});

test('practice Bingo cards, throws, races, and hidden games stay local', () => {
  assert.match(practiceSource, /if \(gameId === 'bingo'\) return <BingoPractice \/>/);
  assert.match(practiceSource, /Array\.from\(\{ length: 200 \}/);
  assert.match(practiceSource, /pool\.slice\(0, 100\)/);
  assert.match(practiceSource, /min="1" max="100"/);
  assert.match(practiceSource, /drawn\.length >= 20/);
  assert.match(practiceSource, /cardMatches\(card\) >= 10/);
  assert.match(practiceSource, /practice-dartboard[\s\S]*?onClick=\{throwDart\}/);
  assert.match(practiceSource, /practice-duck-track[\s\S]*?START LOCAL RACE/);
  assert.match(practiceSource, /LOCAL PRACTICE ONLY/);
  assert.match(practiceSource, /it is not private online play/);
  assert.match(practiceCssSource, /@media \(max-width: 760px\)/);
  assert.match(practiceCssSource, /@media \(prefers-reduced-motion: reduce\)/);
});

test('local practice follows the discrete Crash and bounded Craps contract rules', () => {
  assert.match(practiceSource, /const signal = randomInt\(100\) \+ 1/);
  assert.match(practiceSource, /pointRolls < 32/);
  assert.match(practiceSource, /32-roll contract cap was reached/);
});

test('Move source enforces full caps, safe reserve arithmetic, and expired-commit settlement', () => {
  assert.doesNotMatch(moveSource, /public entry fun/);
  assert.doesNotMatch(pokerMoveSource, /public entry fun/);
  assert.doesNotMatch(sharedGamesMoveSource, /public entry fun/);
  assert.match(pokerMoveSource, /Texas Hold'em/);
  assert.doesNotMatch(pokerMoveSource, /Video Poker|Three-Card Poker|video_poker|three_card_poker/i);
  assert.match(moveSource, /house_pack_payout_cap_sufficient\(game, target, max_payout_bps\)/);
  assert.match(moveSource, /fun house_has_reserve_room\(vault: u64, locked: u64, requested: u64\): bool/);
  assert.match(moveSource, /fun require_activation_reserve\(id: &UID, vault: u64, max_bet: u64, max_payout_bps: u64\)/);
  assert.match(moveSource, /entry fun set_paused[\s\S]*?require_activation_reserve/);
  assert.match(moveSource, /entry fun set_jason_paused[\s\S]*?require_activation_reserve/);
  assert.match(moveSource, /entry fun set_limits[\s\S]*?require_activation_reserve/);
  assert.match(moveSource, /entry fun set_jason_limits[\s\S]*?require_activation_reserve/);
  assert.match(moveSource, /encode_sic_bo_outcome\(first, second, third\)/);
  assert.match(moveSource, /fun test_house_pack_minimum_caps_and_reserve_boundaries\(\)/);
  assert.match(moveSource, /fun test_house_pack_expiry_releases_both_asset_reserves\(\)/);
  assert.match(moveSource, /fun test_house_pack_underfunded_sui_commit_aborts_atomically\(\)/);
  assert.match(moveSource, /fun test_house_pack_underfunded_jason_commit_aborts_atomically\(\)/);
});
