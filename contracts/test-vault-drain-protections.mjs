import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

async function readMove(path) {
  return readFile(new URL(path, import.meta.url), "utf8");
}

function functionBody(source, name) {
  const declaration = new RegExp(
    `(?:^|\\n)\\s*(?:(?:public(?:\\([^)]*\\))?)\\s+)?(?:entry\\s+)?fun\\s+${name}\\b`,
  );
  const match = declaration.exec(source);
  assert.ok(match, `Missing Move function ${name}.`);

  const openingBrace = source.indexOf("{", match.index + match[0].length);
  assert.notEqual(openingBrace, -1, `Function ${name} has no body.`);

  let depth = 0;
  for (let index = openingBrace; index < source.length; index += 1) {
    if (source[index] === "{") depth += 1;
    if (source[index] === "}") depth -= 1;
    if (depth === 0) return source.slice(openingBrace + 1, index);
  }
  assert.fail(`Function ${name} has an unterminated body.`);
}

function assertHouseCheckBeforeRandomness(body, name) {
  const houseCheck = body.indexOf(
    "assert!(house_id == object::uid_to_inner(&house.id), E_INVALID_HOUSE);",
  );
  const randomness = body.indexOf("random::new_generator");
  assert.ok(houseCheck >= 0, `${name} must bind settlement to the committed House.`);
  assert.ok(randomness >= 0, `${name} must use Sui protocol randomness.`);
  assert.ok(
    houseCheck < randomness,
    `${name} must validate the House before consuming randomness.`,
  );
}

const slots = await readMove("./jason-casino/sources/slots.move");
const casino = await readMove("./jason-casino/sources/jason_casino.move");
const standaloneSlots = await readMove("./jason-slots/sources/slots.move");
const isolatedSlots = await readMove("./jason-slots-isolated/sources/slots.move");
const manifest = await readMove("./jason-casino/Move.toml");

assert.match(slots, /const MAX_PAYOUT_X100: u64 = 2_500;/);
assert.match(slots, /^module jason_casino::slots;/m);
assert.match(manifest, /name\s*=\s*"jason_casino"/);
assert.doesNotMatch(slots, /public struct SlotHouse\b/);
assert.match(slots, /house_id: object::ID,/);

for (const name of ["commit_sui_slot_spin", "commit_jason_slot_spin"]) {
  const commit = functionBody(slots, name);
  assert.match(commit, /casino::reserve_(?:sui|jason)_slot\(house, amount, reserve\)/);
  assert.match(commit, /let reserve = amount \* MAX_PAYOUT_X100 \/ 100 \+ fee;/);
}

for (const [name, asset] of [
  ["reserve_sui_slot", "SUI"],
  ["reserve_jason_slot", "JASON"],
]) {
  const reserve = functionBody(casino, name);
  assert.match(reserve, /assert!\(!house\.paused, E_PAUSED\);/);
  assert.match(reserve, /amount <= SLOTS_MAX_BET_/);
  assert.match(reserve, /reserve == amount \* SLOTS_MAX_PAYOUT_X100 \/ 100 \+ fee/);
  assert.match(
    reserve,
    /balance::value\(&house\.vault\) >= (?:house\.locked_reserve|locked_reserve\(&house\.id\)) \+ reserve/,
  );
  assert.match(
    reserve,
    /(?:house\.locked_reserve = house\.locked_reserve \+ reserve|add_locked_reserve\(&mut house\.id, reserve\))/,
  );
  assert.ok(asset === "SUI" || asset === "JASON");
}

for (const [name, check] of [
  ["reveal_sui_slot_spin", "assert_sui_slot_house"],
  ["reveal_jason_slot_spin", "assert_jason_slot_house"],
]) {
  const reveal = functionBody(slots, name);
  const houseCheck = reveal.indexOf(`casino::${check}(house, commitment.house_id)`);
  const resolution = reveal.indexOf("resolve_commitment(commitment, randomness, ctx)");
  assert.ok(houseCheck >= 0 && resolution > houseCheck, `${name} must validate its House before randomness.`);
}
assert.match(functionBody(slots, "resolve_commitment"), /random::new_generator\(randomness, ctx\)/);
assert.match(functionBody(slots, "resolve_commitment"), /payout_cap - base_payout/);

for (const name of ["settle_sui_slot", "settle_jason_slot"]) {
  const settle = functionBody(casino, name);
  assert.match(settle, /reserve <= (?:house\.locked_reserve|locked_reserve\(&house\.id\))/);
  assert.match(
    settle,
    /(?:house\.locked_reserve = house\.locked_reserve - reserve|release_locked_reserve\(&mut house\.id, reserve\))/,
  );
  assert.match(settle, /balance::join\(&mut house\.vault, stake\)/);
  assert.match(settle, /payout <= reserve && fee <= reserve - payout/);
}

for (const name of ["expire_sui_slot", "expire_jason_slot"]) {
  const expire = functionBody(casino, name);
  assert.match(expire, /reserve <= (?:house\.locked_reserve|locked_reserve\(&house\.id\))/);
  assert.match(
    expire,
    /(?:house\.locked_reserve = house\.locked_reserve - reserve|release_locked_reserve\(&mut house\.id, reserve\))/,
  );
  assert.match(expire, /balance::join\(&mut house\.vault, stake\)/);
}

for (const name of ["expire_sui_slot_spin", "expire_jason_slot_spin"]) {
  const expire = functionBody(slots, name);
  assert.match(expire, /clock::timestamp_ms\(clock\) > commitment\.reveal_deadline_ms/);
  assert.match(expire, /casino::assert_(?:sui|jason)_slot_house\(house, commitment\.house_id\)/);
}

assert.match(casino, /house_id: object::ID,/);
for (const name of ["commit_sui_round", "commit_jason_round"]) {
  const commit = functionBody(casino, name);
  assert.match(
    commit,
    /balance::value\(&house\.vault\) >= (?:house\.locked_reserve|locked_reserve\(&house\.id\)) \+ reserve/,
  );
  assert.match(
    commit,
    /(?:house\.locked_reserve = house\.locked_reserve \+ reserve;|add_locked_reserve\(&mut house\.id, reserve\))/,
  );
  assert.match(
    commit,
    /(?:house_id: object::uid_to_inner\(&house\.id\)|store_wager_metadata\(&mut commitment\.id, object::uid_to_inner\(&house\.id\), reserve\))/,
  );

  const settleName = name === "commit_sui_round"
    ? "settle_sui_commitment"
    : "settle_jason_commitment";
  const settle = functionBody(casino, settleName);
  assertHouseCheckBeforeRandomness(settle, settleName);
  assert.match(settle, /payout <= reserve && fee <= reserve - payout/);
  assert.match(
    settle,
    /(?:house\.locked_reserve = house\.locked_reserve - reserve;|release_locked_reserve\(&mut house\.id, reserve\))/,
  );
  assert.match(settle, /balance::join\(&mut house\.vault, stake\);/);
}

for (const name of ["play_sui_round_claimable", "play_jason_round_claimable"]) {
  const body = functionBody(casino, name);
  assert.match(body, /^\s*abort E_PAUSED;?\s*$/);
  assert.doesNotMatch(
    body,
    /random::new_generator|resolve_round|balance::join|transfer::/,
    `${name} must not consume randomness or move wager funds.`,
  );
}

for (const [legacy, safe, settleName] of [
  ["reveal_sui_round", "reveal_sui_round_safe", "settle_sui_commitment"],
  ["reveal_jason_round", "reveal_jason_round_safe", "settle_jason_commitment"],
]) {
  assert.match(functionBody(casino, legacy), /^\s*abort E_PAUSED;?\s*$/);
  assert.match(functionBody(casino, safe), new RegExp(`\\b${settleName}\\(`));
}

for (const name of ["withdraw", "withdraw_jason"]) {
  const withdraw = functionBody(casino, name);
  assert.match(withdraw, /assert!\(house\.paused, E_HOUSE_NOT_PAUSED\);/);
  assert.match(
    withdraw,
    /let reserve = (?:house\.locked_reserve|locked_reserve\(&house\.id\)) \+ minimum_reserve;/,
  );
  assert.match(withdraw, /amount <= vault_balance - reserve/);
}

const standaloneWithdraw = functionBody(standaloneSlots, "withdraw");
assert.match(standaloneWithdraw, /assert!\(house\.paused, E_HOUSE_NOT_PAUSED\);/);
assert.match(
  standaloneWithdraw,
  /balance::value\(&house\.vault\) - amount >= house\.locked_reserve/,
);

const standaloneCommit = functionBody(standaloneSlots, "commit_slot_spin");
assert.match(standaloneCommit, /assert!\(!house\.paused, E_PAUSED\);/);
assert.match(standaloneCommit, /let reserve = amount \* MAX_PAYOUT_X100 \/ 100 \+ fee;/);
assert.match(
  standaloneCommit,
  /balance::value\(&house\.vault\) >= house\.locked_reserve \+ reserve/,
);
assert.match(standaloneCommit, /house\.locked_reserve = house\.locked_reserve \+ reserve;/);

assert.match(functionBody(standaloneSlots, "reveal_slot_spin"), /^\s*abort E_PAUSED;?\s*$/);
const standaloneReveal = functionBody(standaloneSlots, "reveal_slot_spin_safe");
const standaloneHouseCheck = standaloneReveal.indexOf(
  "assert!(house_id == object::uid_to_inner(&house.id), E_INVALID_HOUSE);",
);
const standaloneRandomness = standaloneReveal.indexOf("random::new_generator");
assert.ok(
  standaloneHouseCheck >= 0 && standaloneRandomness > standaloneHouseCheck,
  "Standalone slots reveal must bind the commitment to its House before randomness.",
);
assert.match(standaloneReveal, /house\.locked_reserve = house\.locked_reserve - reserve;/);
assert.match(standaloneReveal, /balance::join\(&mut house\.vault, stake\);/);
assert.match(standaloneReveal, /payout <= reserve && fee <= reserve - payout/);

const standaloneExpire = functionBody(standaloneSlots, "expire_slot_spin");
assert.match(standaloneExpire, /clock::timestamp_ms\(clock\) > commitment\.reveal_deadline_ms/);
assert.match(standaloneExpire, /house\.locked_reserve = house\.locked_reserve - reserve;/);
assert.match(standaloneExpire, /balance::join\(&mut house\.vault, stake\);/);

assert.match(isolatedSlots, /^module jason_slots_isolated::slots;/m);
assert.doesNotMatch(isolatedSlots, /^module jason_slots::slots;/m);
assert.match(isolatedSlots, /const BONUS_STAKE_AFTERBURN_SUNFORGE_PERCENT: u64 = 11;/);
assert.match(
  functionBody(isolatedSlots, "reveal_slot_spin"),
  /^\s*abort E_PAUSED;?\s*$/,
);
const isolatedReveal = functionBody(isolatedSlots, "reveal_slot_spin_safe");
assert.match(
  isolatedSlots,
  /^\s*entry\s+fun\s+reveal_slot_spin_safe\b/m,
  "Isolated safe reveal must be a transaction-only entrypoint.",
);
assert.doesNotMatch(
  isolatedSlots,
  /^\s*public\s+entry\s+fun\s+reveal_slot_spin_safe\b/m,
  "Isolated safe reveal must not be callable compositionally from a wrapper.",
);
assert.match(
  isolatedReveal,
  /assert!\(commitment\.player == tx_context::sender\(ctx\), E_INVALID_PLAYER\);/,
);
assert.match(
  isolatedReveal,
  /assert!\(clock::timestamp_ms\(clock\) <= commitment\.reveal_deadline_ms, E_REVEAL_EXPIRED\);/,
);
assertHouseCheckBeforeRandomness(isolatedReveal, "Isolated slots reveal");
assert.match(isolatedReveal, /house\.locked_reserve = house\.locked_reserve - reserve;/);
assert.match(isolatedReveal, /balance::join\(&mut house\.vault, stake\);/);

console.log(
  "Casino and both slots lineages use fail-closed legacy reveals, non-composable safe settlement, corrected bonuses, and reserve protections.",
);
