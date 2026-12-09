# Privacy-Safe Hidden Games

## Status: blocked before Move implementation

The owner approved the candidate game-rule direction as written on 2026-12-09.
That approval does not approve proof circuits, a Dominoes private-deal protocol,
production dictionary contents, on-chain publication, House changes, or wagers.
Resolve the remaining open details below before implementation.

The repository contains the Sui framework's native Groth16 verifier and
BN254 Poseidon hash API. The verifier supports BN254 and BLS12-381 and accepts
at most eight public field inputs. This is useful infrastructure, but it is not
a game proof system.

No Battlefield, Dominoes, or Hangman circuit source, constraint system,
proving key, game verifying key, trusted-setup transcript, or valid proof test
vector is present in the repository. There are no on-chain hidden-game objects
or transaction entrypoints. The existing screens are browser-local practice
prototypes only.

Do not add a caller-supplied verifying key, a placeholder key, a server
assertion, or a public representation of a hidden hand, word, or fleet as a
workaround. Until the blockers below are cleared, no hidden-game transaction
may be built or submitted.

## Common proof and state rules

- Use one versioned circuit and pinned verifying key for each distinct proof
  statement. Candidate statements are listed below; a game name alone is not a
  sufficient circuit identifier.
- Keep only escrow, phase, turn, deadline, sequence, public actions, public
  results, and domain-separated commitments in shared Move objects. Never put
  private witnesses, salts, full layouts, hands, words, or decrypted secret
  state in objects or events.
- Bind each proof to a game/version domain, match nonce, current sequence,
  previous commitment, action, and allowed public result. Move must also check
  the expected sender, phase, turn, deadline, and unused action before
  accepting the proof.
- Use a salted, domain-separated BN254 Poseidon commitment only after circuit
  and Move test vectors prove byte-for-byte agreement. Sui's
  `PublicProofInputs` format is little-endian 32-byte canonical field elements,
  with no more than eight inputs. Fix and document the exact signal ordering
  before circuit work starts.
- Pin each reviewed verifying key in trusted package code or another
  immutable, package-controlled source. The transaction caller must never
  choose the key or curve. Do not store proof points in public game objects or
  emit them as events.
- Public events may contain only the result that the game rules intentionally
  reveal (for example, a Battlefield shot coordinate and hit/miss). A proof
  must not reveal any other witness data.

## Battlefield PvP

### Approved private-state rules

Use the current practice variant: a 5×5 board
with three distinct single-cell ships per player. The private witness is the
three sorted cell indices and a high-entropy salt. Each player commits to a
separately domain-tagged fleet.

### Candidate public inputs and transitions

- **Fleet placement proof:** game/version domain, match nonce, seat, and fleet
  commitment. The circuit proves all three indices are in range and distinct,
  then recomputes the commitment.
- **Shot proof:** match nonce, sequence, defender fleet commitment, shot cell,
  and hit/miss result. The defender proves the result against the committed
  fleet without revealing its other cells. Move rejects a repeated shot and
  updates the public sequence.
- The public board contains shot cells and their hit/miss results only. A
  player wins after hitting all three cells. A turn timeout awards the match
  to the other player.

### Approved settlement rules

Equal stakes enter escrow after both placements verify. A winner receives the
pot less the existing 2.5% protocol fee in an owned claim. An expired, unjoined
lobby refunds its host.

## Dominoes

### Approved private-state rules

Use the standard double-six set of 28 unique tiles, seven tiles per player,
and a 14-tile boneyard. Commit to each hand and the remaining boneyard without
publishing tile identities.

### Candidate public inputs and transitions

- A deal proof must show that all 28 tiles appear exactly once, the two hands
  each contain seven valid tiles, and the remaining tiles match the committed
  boneyard. A single player must not control a shuffle that lets them learn
  every hand.
- A play proof binds the current sequence, public chain endpoints, the played
  tile, and the old/new hand commitments. It proves the player owned that tile
  and that it matches an open end.
- Draw proofs must update the hand and boneyard commitments without publishing
  the drawn tile. Public events may reveal played tiles, but not unplayed hands
  or the boneyard.
- The initial proposal is first player to empty their hand wins. If the game
  blocks after the boneyard is empty, the player with fewer pips wins and an
  equal-pip tie splits the post-fee pot. Turn timeout awards the match to the
  opponent.

### Additional blocker: private dealing and delivery

A public seed that deterministically generates the shuffle lets every observer
reconstruct both hands. A single shuffler knows the complete deal. The project
has no approved distributed shuffle, threshold encryption/decryption, or
private hand-delivery protocol. This must be designed and reviewed; a trusted
server or public deck state is not an acceptable substitute.

## Hangman

### Approved private-state rules

The setter holds a word and salt. The word is committed with a domain tag and
must belong to a fixed, versioned, reviewed dictionary. The existing short
practice word list is not an approved production dictionary.

### Candidate public inputs and transitions

- **Word commitment proof:** game/version domain, match nonce, and word
  commitment. The circuit proves the private word is in the approved
  dictionary and that its salted commitment matches.
- **Guess proof:** match nonce, sequence, word commitment, guessed letter,
  revealed-position bitmask, previous revealed mask, and remaining-miss
  count. The proof reveals only the positions for the guessed letter and
  proves that the word commitment is unchanged.
- The guesser wins by revealing the whole word within six incorrect guesses;
  otherwise the setter wins. The word itself is revealed only after settlement
  or an agreed end-of-match reveal.

### Approved settlement direction

The initial proposal is setter versus guesser with equal stakes, an owned
winner claim net of the 2.5% fee, and lobby timeout refund. Role selection,
dictionary version, word-length bounds, and timeout treatment need approval
before implementation; the owner has not selected those details yet.

## Required before implementation or release

1. Finalize Hangman roles, production dictionary/version, word-length bounds,
   and timeout treatment.
2. Design and review a Dominoes private shuffle and hand-delivery protocol that
   does not give one player or a server control of the whole hidden deal.
3. Provide reviewed circuit source and constraint manifests for each proof
   statement, plus reproducible build instructions and canonical signal-order
   documentation.
4. Provide a reviewed trusted-setup ceremony record and the resulting
   circuit-specific verifying keys. Pin key fingerprints, curve, circuit
   version, and source/build digests; do not accept keys from a transaction.
5. Provide valid and invalid proof vectors, including altered public inputs,
   wrong-game keys, wrong-match replay, stale sequence, malformed field
   elements, and proof rejection.
6. Add Move tests proving the public objects/events never contain private
   witnesses and that invalid proofs abort before changing escrow or state.
7. Add SUI and JASON browser transaction previews only after the exact package,
   ABI, and controlled wallet-preview gates have been reviewed. Keep all
   wagering disabled until those gates pass.

## Current blockers

- No game circuits, proving keys, or trusted-setup records are available here.
- No game-specific verifying keys have completed independent review.
- Dominoes has no trustless private shuffle or secret-hand delivery protocol.
- Hangman still needs a selected production dictionary, role, word-length, and
  timeout details.
- The project has no valid/invalid proof vectors, so a passing cryptographic
  verifier test cannot be written without inventing trusted artifacts.

The release board and browser must continue to label these three games as
blocked. The practice screens do not provide private online play.
