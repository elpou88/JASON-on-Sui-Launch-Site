import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const projectRoot = new URL('../../', import.meta.url);
const moveSources = [
  readFileSync(new URL('contracts/jason-casino/sources/jason_casino.move', projectRoot), 'utf8'),
  readFileSync(new URL('contracts/jason-casino/sources/shared_games.move', projectRoot), 'utf8'),
].join('\n');
const design = readFileSync(new URL('contracts/jason-casino/PRIVACY_GAMES_DESIGN.md', projectRoot), 'utf8');
const readiness = readFileSync(new URL('artifacts/jason-sui-launch/src/components/ReleaseReadinessBoard.tsx', projectRoot), 'utf8');
const practice = readFileSync(new URL('artifacts/jason-sui-launch/src/components/PracticeGamePack.tsx', projectRoot), 'utf8');

test('hidden games stay blocked until reviewed circuit and key artifacts exist', () => {
  assert.match(design, /Status: blocked before Move implementation/);
  assert.match(design, /No Battlefield, Dominoes, or Hangman circuit source/);
  assert.match(design, /trusted-setup transcript/);
  assert.match(readiness, /BLOCKED · PROOF SETUP/);
  assert.match(readiness, /no game circuits, proving keys, trusted-setup records, or reviewed verifying keys/);
});

test('the wallet-facing Move package has no hidden-game state or entrypoints', () => {
  assert.doesNotMatch(moveSources, /\bstruct\s+(?:Battlefield|Dominoes|Hangman)\w*/);
  assert.doesNotMatch(moveSources, /\bentry\s+fun\s+\w*(?:battlefield|domino|hangman)\w*/i);
  assert.match(design, /Do not add a caller-supplied verifying key/);
  assert.match(design, /The transaction caller must never\s+choose the key or curve/);
});

test('local practice clearly warns that browser-held secrets are not private online', () => {
  assert.match(practice, /LOCAL PRACTICE ONLY/);
  assert.match(practice, /Hidden-game state lives in this browser and is visible to the device owner/);
  assert.match(practice, /no wallet, tokens, wagers, pooled users, or on-chain randomness/);
});
