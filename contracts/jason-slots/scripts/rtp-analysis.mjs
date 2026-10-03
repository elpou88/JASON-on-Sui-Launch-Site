#!/usr/bin/env node

// Independent exact expected-value model for the published slots rules.
// The Move payout cap is intentionally omitted: uncapped expected payout is an
// upper bound on player RTP and therefore gives a conservative lower bound on
// the house margin.

const SYMBOL_COUNTS = [12, 12, 12, 12, 12, 12, 18, 11];
const SYMBOL_WILD = 6;
const SYMBOL_SCATTER = 7;
const PAYLINE_COUNT = 10;
const BASE_SPIN_COUNT = 15;
const PAY_THREE = 18n;
const PAY_FOUR = 60n;
const PAY_FIVE = 300n;
const FEE_RATE = 0.025;
const WAGER = 1_000_000n;
const TIDAL_PRIZES_X100 = [0, 0, 20, 20, 30, 30, 50, 80];
const TOTAL_SYMBOL_WEIGHT = 101n;
const SYMBOLS = SYMBOL_COUNTS.map((_, symbol) => symbol);

function linePayout(sequence, stake, multiplierX100, expandedReel = -1) {
  const symbolAt = (reel) =>
    reel === expandedReel ? SYMBOL_WILD : sequence[reel];

  let target = SYMBOL_WILD;
  for (let reel = 0; reel < 5 && target === SYMBOL_WILD; reel += 1) {
    const symbol = symbolAt(reel);
    if (symbol !== SYMBOL_WILD) target = symbol;
  }
  if (target === SYMBOL_SCATTER) return 0n;

  let count = 0;
  for (let reel = 0; reel < 5; reel += 1) {
    const symbol = symbolAt(reel);
    if (symbol === SYMBOL_SCATTER || (symbol !== SYMBOL_WILD && symbol !== target)) break;
    count += 1;
  }

  const payoutX100 = count >= 5 ? PAY_FIVE : count === 4 ? PAY_FOUR : count === 3 ? PAY_THREE : 0n;
  return (stake * payoutX100 * BigInt(multiplierX100)) / 10_000n;
}

function exactLinePayout(stake, multiplierX100, expandedReel = -1) {
  let weightedPayout = 0n;
  const sequence = Array(5).fill(0);

  function enumerate(reel, weight) {
    if (reel === 5) {
      weightedPayout += linePayout(sequence, stake, multiplierX100, expandedReel) * weight;
      return;
    }

    if (reel === expandedReel) {
      sequence[reel] = SYMBOL_WILD;
      enumerate(reel + 1, weight);
      return;
    }

    for (const symbol of SYMBOLS) {
      sequence[reel] = symbol;
      enumerate(reel + 1, weight * BigInt(SYMBOL_COUNTS[symbol]));
    }
  }

  enumerate(0, 1n);
  const randomReels = expandedReel === -1 ? 5 : 4;
  return Number(weightedPayout) / Number(TOTAL_SYMBOL_WEIGHT ** BigInt(randomReels));
}

function exactGridPayout(stake, multiplierX100, expandedReel = -1) {
  // Line payouts are summed, so linearity of expectation avoids assuming that
  // the ten paylines are independent.
  return PAYLINE_COUNT * exactLinePayout(stake, multiplierX100, expandedReel);
}

function binomialTail(trials, minimumSuccesses, probability) {
  if (minimumSuccesses <= 0) return 1;
  if (minimumSuccesses > trials) return 0;

  let tail = 0;
  for (let successes = minimumSuccesses; successes <= trials; successes += 1) {
    let combinations = 1;
    for (let index = 1; index <= successes; index += 1) {
      combinations = (combinations * (trials - index + 1)) / index;
    }
    tail +=
      combinations *
      probability ** successes *
      (1 - probability) ** (trials - successes);
  }
  return tail;
}

const scatterProbability = SYMBOL_COUNTS[SYMBOL_SCATTER] / 101;
const bonusTriggerProbability = binomialTail(
  BASE_SPIN_COUNT,
  3,
  scatterProbability,
);
const baseRtp =
  exactGridPayout(WAGER, 100) / Number(WAGER);

function expandedGridRtp(virtualStakePercent) {
  const stake = (WAGER * BigInt(virtualStakePercent)) / 100n;
  const meanPayout = Array.from({ length: 5 }, (_, expandedReel) =>
    exactGridPayout(stake, 100, expandedReel),
  ).reduce((total, amount) => total + amount, 0) / 5;
  return meanPayout / Number(WAGER);
}

function regularGridRtp(virtualStakePercent, multiplier) {
  const stake = (WAGER * BigInt(virtualStakePercent)) / 100n;
  return (
    exactGridPayout(stake, multiplier * 100) / Number(WAGER)
  );
}

function jadefireExpectedSpins() {
  let expected = 0;
  for (let spin = 0; spin < 10; spin += 1) {
    if (spin < 4) {
      expected += 1;
    } else {
      // Retriggers are Bernoulli trials with the full-grid bonus probability.
      // The spin is available only after enough previous retriggers.
      expected += binomialTail(
        Math.min(spin, 6),
        spin - 3,
        bonusTriggerProbability,
      );
    }
  }
  return expected;
}

const jadefireSpinsGivenTrigger = jadefireExpectedSpins();
const tidalPrizeMeanX100 =
  TIDAL_PRIZES_X100.reduce((total, prize) => total + prize, 0) /
  TIDAL_PRIZES_X100.length;

const games = [
  {
    name: "Neon Afterburn",
    bonusRtp:
      bonusTriggerProbability *
      4 *
      expandedGridRtp(11),
  },
  {
    name: "Tidal Vault",
    bonusRtp:
      bonusTriggerProbability *
      3 *
      (tidalPrizeMeanX100 / 100),
  },
  {
    name: "Sunforge Reels",
    bonusRtp:
      bonusTriggerProbability *
      4 *
      expandedGridRtp(11),
  },
  {
    name: "Chronodrift",
    bonusRtp:
      bonusTriggerProbability *
      [1, 2, 3].reduce(
        (total, multiplier) => total + regularGridRtp(20, multiplier),
        0,
      ),
  },
  {
    name: "Jadefire Fortune",
    bonusRtp:
      bonusTriggerProbability *
      jadefireSpinsGivenTrigger *
      expandedGridRtp(9),
  },
];

const report = games.map(({ name, bonusRtp }) => {
  const uncappedRtp = baseRtp + bonusRtp;
  return {
    game: name,
    exactUncappedRtpPercent: Number((uncappedRtp * 100).toFixed(6)),
    houseMarginLowerBoundAfterFeePercent: Number(
      ((1 - uncappedRtp - FEE_RATE) * 100).toFixed(6),
    ),
  };
});

if (report.some((game) => game.houseMarginLowerBoundAfterFeePercent <= 0)) {
  throw new Error("At least one game's uncapped return is not house-positive after the fee.");
}

console.log(
  JSON.stringify(
    {
      method:
        "Exact enumeration of five-reel line outcomes and exact binomial bonus/retrigger probabilities; payout cap omitted conservatively.",
      symbolProbabilities: {
        eachRegularSymbol: "12/101",
        wild: "18/101",
        scatter: "11/101",
      },
      baseGridTriggerProbabilityPercent: Number(
        (bonusTriggerProbability * 100).toFixed(6),
      ),
      exactUncappedBaseRtpPercent: Number((baseRtp * 100).toFixed(6)),
      jadefireExpectedFreeSpinsGivenTrigger: Number(
        jadefireSpinsGivenTrigger.toFixed(8),
      ),
      feePercent: FEE_RATE * 100,
      games: report,
      limitations: [
        "The cap is omitted; results are uncapped RTP upper bounds, not the exact capped RTP.",
        "This is an internal reproducible calculation, not a third-party audit.",
      ],
    },
    null,
    2,
  ),
);