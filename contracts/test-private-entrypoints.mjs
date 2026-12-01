import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const packages = [
  {
    path: new URL("./jason-casino/sources/jason_casino.move", import.meta.url),
    required: [
      "reveal_sui_round",
      "reveal_jason_round",
      "play_sui_round_claimable",
      "play_jason_round_claimable",
    ],
  },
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
  {
    path: new URL("./jason-slots/sources/slots.move", import.meta.url),
    required: [
      "commit_slot_spin",
      "reveal_slot_spin",
      "expire_slot_spin",
      "claim_slot_payout",
    ],
  },
];

for (const { path, required } of packages) {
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

console.log("Casino, Poker, and both slots package entrypoints are transaction-only.");
