import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const privatePackages = [
  {
    path: new URL("./jason-casino/sources/shared_games.move", import.meta.url),
    required: ["settle_sui_horse_race_pool", "settle_jason_horse_race_pool"],
  },
  {
    path: new URL("./jason-casino/sources/poker.move", import.meta.url),
    required: ["start_sui_poker_table", "start_jason_poker_table"],
  },
  {
    path: new URL("./jason-casino/sources/slots.move", import.meta.url),
    required: [
      "commit_sui_slot_spin",
      "commit_jason_slot_spin",
      "reveal_sui_slot_spin",
      "reveal_jason_slot_spin",
      "claim_slot_payout",
    ],
  },
];

for (const { path, required } of privatePackages) {
  const source = await readFile(path, "utf8");
  assert.doesNotMatch(
    source,
    /^\s*public\s+entry\s+fun\b/m,
    `${path.pathname} contains a composable public entry function`,
  );

  for (const name of required) {
    assert.match(
      source,
      new RegExp(`^\\s*entry\\s+fun\\s+${name}\\b`, "m"),
      `${path.pathname} is missing transaction entrypoint ${name}`,
    );
  }
}

const casino = await readFile(
  new URL("./jason-casino/sources/jason_casino.move", import.meta.url),
  "utf8",
);
const casinoPublicNames = [...casino.matchAll(/^\s*public\s+entry\s+fun\s+(\w+)/gm)]
  .map((match) => match[1])
  .sort();
assert.deepEqual(casinoPublicNames, [
  "play",
  "play_jason_round_claimable",
  "play_sui_round_claimable",
  "reveal_jason_round",
  "reveal_sui_round",
].sort(), "Only the published legacy casino names may remain public, and those are fail-closed stubs.");

for (const name of ["reveal_sui_round_safe", "reveal_jason_round_safe"]) {
  assert.match(
    casino,
    new RegExp(`^\\s*entry\\s+fun\\s+${name}\\b`, "m"),
    `Casino is missing transaction-only reveal ${name}.`,
  );
}

const standaloneSlots = await readFile(
  new URL("./jason-slots/sources/slots.move", import.meta.url),
  "utf8",
);
const slotsPublicNames = [...standaloneSlots.matchAll(/^\s*public\s+entry\s+fun\s+(\w+)/gm)]
  .map((match) => match[1])
  .sort();
assert.deepEqual(
  slotsPublicNames,
  ["reveal_slot_spin"],
  "Only the published slots reveal name may remain public, and it must be a fail-closed stub.",
);
assert.match(standaloneSlots, /^\s*entry\s+fun\s+reveal_slot_spin_safe\b/m);

console.log("Legacy random-play targets fail closed; safe casino and slots reveals are transaction-only.");
