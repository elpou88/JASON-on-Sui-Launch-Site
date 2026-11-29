// Keep browser-submitted wagers and random-result approvals disabled until
// the fresh package release and wallet-preview review are complete.
// This is a UI safety gate, not protection against direct on-chain calls.
export const BROWSER_WAGERING_ENABLED = false;

export const BROWSER_WAGERING_LOCK_REASON =
  'Browser wagering is paused until the fresh package deployment and wallet-preview review are complete.';
