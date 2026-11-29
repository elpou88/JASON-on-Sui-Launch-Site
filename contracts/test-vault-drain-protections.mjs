import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

async function readMove(path) {
  return readFile(new URL(path, import.meta.url), "utf8");
}

function functionBody(source, name) {
  const declaration = new RegExp(
    `(?:^|\\n)\\s*(?:(?:public)\\s+)?(?:entry\\s+)?fun\\s+${name}\\b`,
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

const slots = await readMove("./jason-slots/sources/slots.move");
const casino = await readMove("./jason-casino/sources/jason_casino.move");

assert.match(slots, /const MAX_PAYOUT_X100: u64 = 2_500;/);
assert.match(slots, /^entry fun reveal_slot_spin\b/m);
assert.doesNotMatch(slots, /^public\s+(?:entry\s+)?fun\s+reveal_slot_spin\b/m);
assert.match(slots, /house_id: object::ID,/);

const slotCommit = functionBody(slots, "commit_slot_spin");
assert.match(slotCommit, /assert!\(!house\.paused, E_PAUSED\);/);
assert.match(slotCommit, /let reserve = amount \* MAX_PAYOUT_X100 \/ 100 \+ fee;/);
assert.match(
  slotCommit,
  /balance::value\(&house\.vault\) >= house\.locked_reserve \+ reserve/,
);
assert.match(slotCommit, /house\.locked_reserve = house\.locked_reserve \+ reserve;/);
assert.match(slotCommit, /house_id,/);

const slotReveal = functionBody(slots, "reveal_slot_spin");
assertHouseCheckBeforeRandomness(slotReveal, "reveal_slot_spin");
assert.match(slotReveal, /reserve <= house\.locked_reserve/);
assert.match(slotReveal, /house\.locked_reserve = house\.locked_reserve - reserve;/);
assert.match(slotReveal, /balance::join\(&mut house\.vault, stake\);/);
assert.match(slotReveal, /payout <= reserve && fee <= reserve - payout/);
assert.match(slotReveal, /payout_cap - base_payout/);

const slotExpire = functionBody(slots, "expire_slot_spin");
assert.match(slotExpire, /house_id == object::uid_to_inner\(&house\.id\)/);
assert.match(slotExpire, /house\.locked_reserve = house\.locked_reserve - reserve;/);

const slotWithdraw = functionBody(slots, "withdraw");
assert.match(slotWithdraw, /assert!\(house\.paused, E_HOUSE_NOT_PAUSED\);/);
assert.match(slotWithdraw, /balance::value\(&house\.vault\) - amount >= house\.locked_reserve/);

assert.match(casino, /house_id: object::ID,/);
for (const name of ["commit_sui_round", "commit_jason_round"]) {
  const commit = functionBody(casino, name);
  assert.match(commit, /balance::value\(&house\.vault\) >= house\.locked_reserve \+ reserve/);
  assert.match(commit, /house\.locked_reserve = house\.locked_reserve \+ reserve;/);
  assert.match(commit, /house_id: object::uid_to_inner\(&house\.id\)/);

  const settleName = name === "commit_sui_round"
    ? "settle_sui_commitment"
    : "settle_jason_commitment";
  const settle = functionBody(casino, settleName);
  assertHouseCheckBeforeRandomness(settle, settleName);
  assert.match(settle, /payout <= reserve && fee <= reserve - payout/);
  assert.match(settle, /house\.locked_reserve = house\.locked_reserve - reserve;/);
  assert.match(settle, /balance::join\(&mut house\.vault, stake\);/);
}

for (const name of ["withdraw", "withdraw_jason"]) {
  const withdraw = functionBody(casino, name);
  assert.match(withdraw, /assert!\(house\.paused, E_HOUSE_NOT_PAUSED\);/);
  assert.match(withdraw, /let reserve = house\.locked_reserve \+ minimum_reserve;/);
  assert.match(withdraw, /amount <= vault_balance - reserve/);
}

console.log(
  "Vault drain guards verified: transaction-only reveals, House-bound commitments, reserved liquidity, and protected withdrawals.",
);
