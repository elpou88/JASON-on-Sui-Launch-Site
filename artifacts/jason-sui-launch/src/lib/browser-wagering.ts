// Keep browser-submitted wagers and random-result approvals disabled until
// the wallet-preview review is complete.
// This is a UI safety gate, not protection against direct on-chain calls.
export const BROWSER_WAGERING_ENABLED = false;

export const BROWSER_WAGERING_LOCK_REASON =
  'Browser wagering remains paused until the wallet-preview review is complete.';
