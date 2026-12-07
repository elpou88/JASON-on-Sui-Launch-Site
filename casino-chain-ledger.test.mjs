import test from "node:test";
import assert from "node:assert/strict";
import {
  clearCasinoLedgerCache,
  loadRecentCasinoSettlements,
  loadVerifiedCasinoLeaderboard,
  loadVerifiedCasinoRounds,
} from "./casino-chain-ledger.mjs";
import { handleCasinoApi } from "./casino-store.mjs";

const TESTNET_PACKAGE = "0x42f765f59674d01bfccf6b8b4b752e3dc6d87ae5de6535b527b2cf11ece8b115";
const PLAYER_SUI = `0x${"11".repeat(32)}`;
const PLAYER_JASON = `0x${"22".repeat(32)}`;

function event({ name, json, digest, functionName, packageId = TESTNET_PACKAGE, timestamp = "2026-12-07T12:00:00.000Z" }) {
  return {
    contents: {
      type: { repr: `${TESTNET_PACKAGE}::jason_casino::${name}` },
      json,
    },
    timestamp,
    transaction: {
      digest,
      kind: {
        commands: {
          nodes: [{
            function: { fullyQualifiedName: `${packageId}::jason_casino::${functionName}` },
          }],
        },
      },
    },
  };
}

function fakeFetchFor(events) {
  const requests = [];
  const fetchImpl = async (url, init) => {
    requests.push({ url, body: JSON.parse(init.body) });
    return {
      ok: true,
      status: 200,
      json: async () => ({ data: { events: { nodes: events } } }),
    };
  };
  return { fetchImpl, requests };
}

test("Passport aggregates settlement facts from active-package chain events", async () => {
  clearCasinoLedgerCache();
  const digest = "3JzCvd3h8XrT";
  const events = [
    event({
      name: "PlayEvent",
      digest,
      functionName: "reveal_sui_round_safe",
      json: { player: PLAYER_SUI, game: 0, outcome: 777, stake: "1000", payout: "1900", won: true, round: "8" },
    }),
    event({
      name: "RoundRevealedEvent",
      digest,
      functionName: "reveal_sui_round_safe",
      json: { player: PLAYER_SUI, game: 0, outcome: 777, stake: "1000", payout: "1900", won: true, round: "8" },
    }),
    event({
      name: "RevenueEvent",
      digest,
      functionName: "reveal_sui_round_safe",
      json: { player: PLAYER_SUI, fee: "25", round: "8" },
    }),
    event({
      name: "BlackjackSettledEvent",
      digest: "4KqR5yYpW9bV",
      functionName: "stand_jason_blackjack",
      json: {
        player: PLAYER_JASON,
        player_total: 20,
        dealer_total: 19,
        result: 1,
        stake: "5000",
        payout: "9250",
        fee: "125",
        round: "9",
      },
    }),
  ];
  const { fetchImpl, requests } = fakeFetchFor(events);

  const sui = await loadVerifiedCasinoLeaderboard({
    network: "testnet",
    asset: "SUI",
    fetchImpl,
    useCache: false,
  });
  const jason = await loadVerifiedCasinoLeaderboard({
    network: "testnet",
    asset: "JASON",
    fetchImpl,
    useCache: false,
  });

  assert.equal(sui.entries.length, 1);
  assert.equal(sui.entries[0].playerAddress, PLAYER_SUI);
  assert.equal(sui.entries[0].gamesPlayed, 1, "duplicate event variants must not double-count one settlement");
  assert.equal(sui.entries[0].totalStaked, "1000");
  assert.equal(sui.entries[0].totalPayout, "1900");
  assert.equal(sui.entries[0].bestPayout, "1900");
  assert.equal(sui.entries[0].winRate, 100);

  assert.equal(jason.entries.length, 1);
  assert.equal(jason.entries[0].playerAddress, PLAYER_JASON);
  assert.equal(jason.entries[0].gamesPlayed, 1);
  assert.equal(jason.entries[0].totalStaked, "5000");
  assert.equal(jason.entries[0].totalPayout, "9250");
  assert.equal(requests.length, 2);
  assert.ok(requests.every(({ body }) => body.query.includes("events(last: 50")));
});

test("Passport ignores events from transactions that did not call the active package", async () => {
  clearCasinoLedgerCache();
  const { fetchImpl } = fakeFetchFor([
    event({
      name: "RoundRevealedEvent",
      digest: "6hBv3xWc9L",
      functionName: "reveal_sui_round_safe",
      packageId: "0xa2abc53794da0a21f45fa328a3d2cb9acc614eb39cfa1277a5f7d097c0279dde",
      json: { player: PLAYER_SUI, game: 0, outcome: 777, stake: "1000", payout: "1900", won: true, round: "8" },
    }),
  ]);

  const rounds = await loadRecentCasinoSettlements({ network: "testnet", fetchImpl, useCache: false });
  assert.deepEqual(rounds, []);
});

test("wallet history is read from chain events and bounded to the connected wallet", async () => {
  clearCasinoLedgerCache();
  const { fetchImpl } = fakeFetchFor([
    event({
      name: "RoundRevealedEvent",
      digest: "7nCv6WpD3t",
      functionName: "reveal_jason_round_safe",
      json: { player: PLAYER_JASON, game: 5, outcome: 1, stake: "400", payout: "760", won: true, round: "2" },
    }),
  ]);

  const ownRounds = await loadVerifiedCasinoRounds({
    network: "testnet",
    asset: "JASON",
    playerAddress: PLAYER_JASON,
    fetchImpl,
    useCache: false,
  });
  const otherRounds = await loadVerifiedCasinoRounds({
    network: "testnet",
    asset: "JASON",
    playerAddress: PLAYER_SUI,
    fetchImpl,
    useCache: false,
  });

  assert.equal(ownRounds.entries.length, 1);
  assert.equal(ownRounds.entries[0].asset, "jason");
  assert.equal(ownRounds.entries[0].net, "360");
  assert.equal(otherRounds.entries.length, 0);
});

test("casino round API rejects browser-submitted records", async () => {
  const responseState = { status: 0, headers: {}, body: "" };
  const response = {
    writeHead(status, headers) {
      responseState.status = status;
      responseState.headers = headers;
    },
    end(body = "") {
      responseState.body = body;
    },
  };
  const handled = await handleCasinoApi(
    { method: "POST", url: "/api/casino/rounds" },
    response,
    "/api/casino/rounds",
  );

  assert.equal(handled, true);
  assert.equal(responseState.status, 405);
  assert.equal(responseState.headers.Allow, "GET");
});
