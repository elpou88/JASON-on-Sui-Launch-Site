# Privacy-Safe Hidden Games

## Status: blocked before Move implementation

The owner approved the game mechanics and settlement rules below on
2026-12-09. This approval does not approve proof circuits, a Dominoes
private-deal protocol, a specific production dictionary, on-chain publication,
House changes, or wagers. No Move transaction path is enabled by this approval.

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
  statement. The proof constraints below are design requirements, not approved
  circuit statements; a game name alone is not a sufficient circuit identifier.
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

## Approved shared stakes, fees, timeouts, and refunds

- Both players stake equal amounts. Escrow begins only after both players join
  and the required starting commitments are accepted.
- The winner receives an owned claim for the pot less the existing 2.5%
  protocol fee. A scored tie splits the post-fee pot.
- If a lobby expires before a second player joins, refund the host. If setup
  expires after both players deposit but before play starts, refund each
  player's own stake.
- During active play, an expired player's opponent wins and receives the
  winner claim, subject to the protocol fee.

## Battlefield PvP

### Approved mechanics and private state

Use a 5×5 board with three distinct single-cell ships per player. Each player
keeps their fleet private and commits to it with a separately domain-tagged
commitment.

Players alternate shots and cannot repeat a shot against the same opponent's
board. Public results reveal only the shot coordinate and hit/miss. A player
wins after hitting all three opposing ships. An active-turn timeout awards the
match to the opponent.

### Proof design requirements (not circuit approval)

- A fleet-placement proof must bind the game/version domain, match nonce,
  player's seat, and fleet commitment, and prove the three cells are in range
  and distinct.
- A shot proof must bind the match nonce, sequence, defender's fleet
  commitment, shot cell, and hit/miss result without revealing other fleet
  cells. Move must reject repeated shots and update the public sequence.
- The public board and events may contain shot cells and their hit/miss results
  only.

## Dominoes

### Approved mechanics and private state

Use the standard double-six set of 28 unique tiles, seven tiles per player,
and a 14-tile boneyard. Keep both hands and the boneyard private.

Players may play a tile only when it matches an open end. When a player cannot
play, they draw one tile at a time until they can play or the boneyard is empty;
if it is empty and they still cannot play, they pass. The first player to empty
their hand wins. When the boneyard is empty, two consecutive passes end a
blocked game: the lower pip total wins, and equal totals split the post-fee
pot. An active-turn timeout awards the match to the opponent.

### Proof and private-deal requirements (not circuit approval)

- A deal proof must show that all 28 tiles appear exactly once, each hand
  contains seven valid tiles, and the remaining tiles match the committed
  boneyard.
- A play proof must bind the current sequence, public chain endpoints, played
  tile, and old/new hand commitments, and prove the player owns the tile and
  that it matches an open end.
- A draw proof must update hand and boneyard commitments without publishing
  the drawn tile. Public events may reveal played tiles, but not unplayed
  hands or the boneyard.

### Additional blocker: private dealing and delivery

A public seed that deterministically generates the shuffle lets every observer
reconstruct both hands. A single shuffler knows the complete deal. The project
has no approved distributed shuffle, threshold encryption/decryption, or
private hand-delivery protocol. This must be designed and reviewed; a trusted
server or public deck state is not an acceptable substitute.

## Hangman

### Approved mechanics and private state

One player is the setter and commits to a secret word; the other player is the
guesser. The word must come from a fixed, versioned, reviewed English wordlist
and contain 4–12 ASCII letters. Exclude proper names, abbreviations, and
profanity. Repeated letter guesses are rejected without counting as a miss.
The guesser wins by revealing the word within six incorrect guesses;
otherwise, the setter wins. Reveal the word only after settlement.

### Proof design requirements (not circuit approval)

- A word-commitment proof must bind the game/version domain, match nonce, and
  word commitment, and prove the word is in the approved dictionary and its
  salted commitment matches.
- A guess proof must bind the match nonce, sequence, word commitment, guessed
  letter, revealed-position bitmask, previous revealed mask, and remaining-miss
  count. It reveals only the positions for the guessed letter and proves the
  word commitment is unchanged.

### Approved settlement behavior

The shared settlement and timeout rules above apply. If the setter does not
submit the initial word commitment before setup expires, refund both players;
this is a pre-play setup timeout, not an active-match loss.

## Required before implementation or release

1. Select and review the exact Hangman dictionary contents and version. The
   approved wordlist criteria and length bounds are above.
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
- Hangman still needs the exact production dictionary contents and version.
- The project has no valid/invalid proof vectors, so a passing cryptographic
  verifier test cannot be written without inventing trusted artifacts.

The release board and browser must continue to label these three games as
blocked. The practice screens do not provide private online play.
