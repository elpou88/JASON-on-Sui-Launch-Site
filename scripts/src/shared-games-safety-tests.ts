import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildCasinoTarget,
  isSharedGamesPackageVerified,
  STANDALONE_MAINNET_CASINO_PACKAGE_ID,
} from '@workspace/casino-target';

const testPackageId = '0xabc';
const sourceRoot = new URL('../../', import.meta.url);
const moveSource = readFileSync(new URL('contracts/jason-casino/sources/shared_games.move', sourceRoot), 'utf8');
const browserSource = readFileSync(new URL('artifacts/jason-sui-launch/src/components/SharedGamesRoom.tsx', sourceRoot), 'utf8');
const viewSource = readFileSync(new URL('artifacts/jason-sui-launch/src/components/SharedGamesRoomView.tsx', sourceRoot), 'utf8');
const casinoPageSource = readFileSync(new URL('artifacts/jason-sui-launch/src/components/JasonCasino.tsx', sourceRoot), 'utf8');
const configSource = readFileSync(new URL('artifacts/jason-sui-launch/src/lib/casino-config.ts', sourceRoot), 'utf8');

test('shared-game transactions require an exact package pin and reject unverified mainnet packages', () => {
  const enabled = isSharedGamesPackageVerified({
    enabled: true,
    network: 'testnet',
    packageId: testPackageId,
    verifiedPackageId: testPackageId,
  });
  assert.equal(enabled, true);

  const mismatch = isSharedGamesPackageVerified({
    enabled: true,
    network: 'testnet',
    packageId: testPackageId,
    verifiedPackageId: '0xdef',
  });
  assert.equal(mismatch, false);

  const unverifiedMainnet = isSharedGamesPackageVerified({
    enabled: true,
    network: 'mainnet',
    packageId: testPackageId,
    verifiedPackageId: testPackageId,
  });
  assert.equal(unverifiedMainnet, false);

  const verifiedMainnet = isSharedGamesPackageVerified({
    enabled: true,
    network: 'mainnet',
    packageId: STANDALONE_MAINNET_CASINO_PACKAGE_ID,
    verifiedPackageId: STANDALONE_MAINNET_CASINO_PACKAGE_ID,
  });
  assert.equal(verifiedMainnet, true);

  assert.equal(isSharedGamesPackageVerified({
    enabled: false,
    network: 'mainnet',
    packageId: STANDALONE_MAINNET_CASINO_PACKAGE_ID,
    verifiedPackageId: STANDALONE_MAINNET_CASINO_PACKAGE_ID,
  }), false);
  assert.match(configSource, /isSharedGamesPackageVerified\(\{/);
});

test('shared-game transaction targets resolve to the isolated module', () => {
  assert.equal(
    buildCasinoTarget({ network: 'testnet', packageId: testPackageId }, 'shared_games', 'play_sui_tic_tac_toe'),
    `${testPackageId}::shared_games::play_sui_tic_tac_toe`,
  );
  assert.equal(
    buildCasinoTarget({ network: 'testnet', packageId: testPackageId }, 'shared_games', 'settle_jason_horse_race_pool'),
    `${testPackageId}::shared_games::settle_jason_horse_race_pool`,
  );
});

test('shared-game entrypoints are private and include both asset paths', () => {
  assert.doesNotMatch(moveSource, /\bpublic\s+entry\s+fun\b/);
  for (const functionName of [
    'create_sui_horse_race_pool',
    'create_jason_horse_race_pool',
    'close_sui_horse_race_pool',
    'close_jason_horse_race_pool',
    'settle_sui_horse_race_pool',
    'settle_jason_horse_race_pool',
    'create_sui_tic_tac_toe',
    'create_jason_tic_tac_toe',
    'play_sui_tic_tac_toe',
    'play_jason_tic_tac_toe',
    'timeout_sui_tic_tac_toe',
    'timeout_jason_tic_tac_toe',
  ]) {
    assert.match(moveSource, new RegExp(`entry fun ${functionName}\\b`), `${functionName} is missing`);
  }
  assert.match(browserSource, /buildCasinoTarget\(casinoConfig, 'shared_games', functionName\)/);
  assert.match(browserSource, /waitForTransaction/);
});

test('Tic-Tac-Toe invites select the requested table without opening the wagering gate', () => {
  assert.match(browserSource, /params\.get\('sharedTable'\)/);
  assert.match(browserSource, /params\.get\('sharedAsset'\)/);
  assert.match(browserSource, /inviteUrl\.searchParams\.set\('sharedTable', tableId\)/);
  assert.match(browserSource, /inviteUrl\.hash = 'floor'/);
  assert.match(browserSource, /useState<string \| null>\(invite\.tableId\)/);
  assert.match(casinoPageSource, /if \(params\.get\('sharedTable'\)\)/);
  assert.match(casinoPageSource, /getElementById\('floor'\)\?\.scrollIntoView/);
  assert.match(casinoPageSource, /const sharedRoomOptions = \[/);
  assert.match(casinoPageSource, /<SharedGamesRoom room=\{selectedSharedRoom\} \/>/);
  assert.doesNotMatch(casinoPageSource, /id="shared-games"/);
  assert.doesNotMatch(viewSource, /shared-games__tabs/);
  assert.match(viewSource, /VERIFICATION PIN/);
  assert.match(viewSource, /NOT VERIFIED/);
  assert.match(viewSource, /const canAct = pinReady && !props\.busy && Boolean\(props\.connectedAddress\)/);
  assert.match(viewSource, /Copy invite link/);
});

test('unverified shared rooms skip event discovery and remain locked', () => {
  assert.match(browserSource, /if \(!enabled\) \{/);
  assert.match(browserSource, /setPools\(\[\]\);\s*setTables\(\[\]\);\s*setPayouts\(\[\]\)/);
  assert.match(casinoPageSource, /'WAGERS LOCKED'/);
  assert.match(viewSource, /Shared-game wagering requires an exact verified package pin/i);
});

test('shared-game lists paginate older events and retain selected objects across pages', () => {
  assert.match(browserSource, /before: cursor/);
  assert.match(browserSource, /setPoolsHaveOlder/);
  assert.match(browserSource, /setTablesHaveOlder/);
  assert.match(browserSource, /knownTableIds\.current = \[\.\.\.new Set\(\[\.\.\.knownTableIds\.current, \.\.\.olderIds\]\)\]/);
  assert.match(browserSource, /nextTables\.some\(\(table\) => table\.id === current\)/);
  assert.match(viewSource, /Load older pools/);
  assert.match(viewSource, /Load older tables/);
});
