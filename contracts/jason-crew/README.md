# JASON'S CREW

This Move package is a draft Sui collection contract for the generated 1,000-item
JASON'S CREW pack. It creates one shared Collection and transfers an AdminCap
to the publishing wallet. Mint starts **paused**, with a zero price and no image
directory, so publishing the package alone cannot open a free or broken sale.

Before enabling the sale, the AdminCap wallet must call `configure_mint` with:

- A non-zero SUI price in MIST.
- The immutable public image directory URL, including its final `/`.
- A separately verified package and shared Collection object ID in the site.

Then the AdminCap wallet may call `set_mint_enabled(true)`. The site remains
locked until its explicit mint config is supplied and verified. Mint proceeds
can be withdrawn only while minting is paused and only to the connected AdminCap
wallet.

The web app additionally requires these public launch settings before it will
request any mint signature:

- `VITE_JASON_CREW_PACKAGE_ID`: the published package ID.
- `VITE_JASON_CREW_VERIFIED_PACKAGE_ID`: the same ID, set only after checking
  the published `collection::mint` entrypoint and its argument order.
- `VITE_JASON_CREW_COLLECTION_ID`: the shared Collection object created by
  that package.
- `VITE_JASON_CREW_MINT_NETWORK`: `mainnet`, `testnet`, or `devnet`.
- `VITE_JASON_CREW_MINT_ENABLED`: exactly `true`.

These are public identifiers and flags, not secrets. The app also reads the
live collection on the selected network, verifies that its Move type belongs to
the configured package, and keeps the mint station closed if the on-chain state
does not match the 1,000-item manifest.

Each token gets its next serial number on-chain. Its character, archetype,
rarity, finish, and RPG stats are derived in Move, not accepted from the buyer.
Power, Speed, and Stamina are each 30–70 and always total 150. Rarity does not
increase stats. The future game must define its own progression and reward rules;
this collection does not create a P2E reward contract.

## Asset pack

From the repository root, run:

```sh
pnpm generate:jason-crew --image-base-uri ipfs://<pinned-image-directory-CID>
```

The generated ZIP includes 1,000 512×512 JPEGs, 1,000 metadata JSON files, a
manifest, hashes, and this launch note. Without `--image-base-uri`, metadata has
a deliberate placeholder CID and is **not** ready to publish. Pin the images
directory first, then regenerate metadata with the actual immutable URI.

The contract has source-level Move tests for balanced stats and the rarity
distribution. No package has been published, no live mint is enabled, and this
package must be compiled, reviewed, and deployed separately before a wallet can
mint on Sui.
