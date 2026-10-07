# JASON Consistency SDK

JASON gives Sui applications an explicit causal boundary between a confirmed
transaction and the state an application reads afterward. The first release
uses Sui GraphQL checkpoint-scoped reads; it does not run an indexer or store
application data.

## Read after a transaction

The application keeps control of its wallet and transaction signer. Supply a
wallet-backed executor, then use the returned transaction receipt as the causal
fence:

```ts
import { Jason } from '@workspace/jason-consistency';

const jason = new Jason({
  network: 'mainnet',
  executor: (transaction) =>
    wallet.signAndExecuteTransaction({ transaction }),
});

const tx = await jason.execute(transaction);
const fence = await jason.consistent(tx);
const position = await jason.read({
  object: positionId,
  after: tx,
});
```

`consistent()` waits until the transaction is visible with its finalized
checkpoint. `read()` then chooses a visible checkpoint at or after that
checkpoint and reads the object from that checkpoint-pinned state snapshot.
This applies to objects the transaction did not directly mutate as well as to
objects it did. A `JasonConsistencyToken` returned by `consistent()` can also
be passed as `after`.

If the application already submits transactions through its own wallet code,
it can pass the result directly to `consistent()` and `read({ after })` as long
as that result contains a Sui transaction digest.

## Guard on object versions

```ts
const position = await jason.readObject({
  id: positionId,
  minVersion: 9182,
  onStale: ({ requestedVersion, receivedVersion }) => {
    console.info(`STALE STATE: requested >= ${requestedVersion}, received ${receivedVersion ?? 'not found'}`);
  },
});
```

The SDK polls checkpoint-pinned state until both requested guards pass. It
never returns a lower object version as a successful read. If the guard does
not pass before the configured timeout, `StaleStateError` includes the last
requested and received versions.

## Configuration and behavior

```ts
const jason = new Jason({
  network: 'mainnet', // mainnet, testnet, devnet, or localnet
  graphqlUrl: 'https://your-sui-graphql-endpoint/graphql', // optional
  pollIntervalMs: 600, // default
  timeoutMs: 30_000, // default
});
```

- The application supplies wallet signing. The SDK does not manage keys or
  silently choose an account.
- `read()` returns `{ objectId, version, digest, checkpoint, type, content }`.
- A read after a transaction is pinned to one finalized checkpoint; it does not
  combine fields from different chain snapshots.
- Public Sui GraphQL endpoints are rate-limited. Production applications should
  configure an RPC provider suited to their traffic.
- Network errors, failed transactions, malformed IDs, and expired waits fail
  explicitly. The SDK does not fall back to an unpinned read.
