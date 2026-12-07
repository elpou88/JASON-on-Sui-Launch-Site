import assert from "node:assert/strict";
import test from "node:test";
import {
  parseEspnFixture,
  selectEspnFixtureLeagues,
} from "./sports-fixtures.mjs";

const premierLeague = {
  sport: "soccer",
  league: "eng.1",
  sportLabel: "Football",
  leagueLabel: "Premier League",
};

function event(overrides = {}) {
  return {
    id: "fixture-1",
    name: "Away at Home",
    shortName: "AWY @ HOM",
    date: "2026-12-09T19:00:00Z",
    competitions: [{
      venue: { fullName: "City Ground" },
      status: { type: { state: "pre", shortDetail: "Scheduled" } },
      competitors: [
        { homeAway: "home", team: { displayName: "Home FC", logo: "home.png" } },
        { homeAway: "away", team: { displayName: "Away FC", logo: "away.png" } },
      ],
    }],
    ...overrides,
  };
}

test("parses fixture data into the UI contract", () => {
  assert.deepEqual(parseEspnFixture(event(), premierLeague, Date.parse("2026-12-07T00:00:00Z")), {
    id: "fixture-1",
    name: "Away at Home",
    shortName: "AWY @ HOM",
    sport: "soccer",
    sportLabel: "Football",
    league: "eng.1",
    leagueLabel: "Premier League",
    startTime: "2026-12-09T19:00:00.000Z",
    status: "Scheduled",
    home: "Home FC",
    away: "Away FC",
    homeLogo: "home.png",
    awayLogo: "away.png",
    venue: "City Ground",
  });
});

test("does not publish malformed, completed, or expired fixtures", () => {
  const now = Date.parse("2026-12-07T00:00:00Z");
  assert.equal(parseEspnFixture({ id: "missing-date" }, premierLeague, now), null);
  assert.equal(parseEspnFixture(event({
    competitions: [{ status: { type: { state: "post" } }, competitors: [] }],
  }), premierLeague, now), null);
  assert.equal(parseEspnFixture(event({ date: "2026-12-06T00:00:00Z" }), premierLeague, now), null);
});

test("loads featured leagues first and supports narrowing to sport or league", () => {
  const featured = selectEspnFixtureLeagues();
  assert.ok(featured.length < 15);
  assert.ok(featured.some((league) => league.league === "eng.1"));

  const football = selectEspnFixtureLeagues({ sport: "Football" });
  assert.ok(football.length > featured.length);
  assert.ok(football.every((league) => league.sportLabel === "Football"));

  const league = selectEspnFixtureLeagues({ league: "soccer:esp.1" });
  assert.equal(league.length, 1);
  assert.equal(league[0].leagueLabel, "LaLiga");
  assert.throws(() => selectEspnFixtureLeagues({ league: "fake:league" }), /supported/i);
});
