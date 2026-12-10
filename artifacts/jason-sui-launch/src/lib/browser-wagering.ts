// Keep browser-submitted wagers disabled by default for rails that have not
// completed their release and wallet-preview reviews (Slots, Poker, Paid Bingo,
// Shared Games, and Sportsbook).
// This is a UI safety gate, not protection against direct on-chain calls.
export const BROWSER_WAGERING_ENABLED = false;

// Mainnet Casino House games (core + 9 additional House games on the fresh
// standalone package) are enabled for controlled real-wallet commit/reveal/claim
// play after mainnet simulation verification and owner approval.
export const CASINO_HOUSE_WAGERING_ENABLED = true;

export const BROWSER_WAGERING_LOCK_REASON =
  'Browser wagering remains paused until the wallet-preview review is complete.';
