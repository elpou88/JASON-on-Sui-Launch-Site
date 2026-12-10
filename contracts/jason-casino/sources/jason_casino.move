module jason_casino::casino;

use sui::balance::{Self, Balance};
use sui::clock::{Self, Clock};
use sui::coin::{Self, Coin};
use sui::dynamic_field;
use sui::event;
use sui::object::{Self, UID};
use sui::random::{Self, Random, RandomGenerator};
use sui::sui::SUI;
use sui::transfer;
use sui::tx_context::{Self, TxContext};
use suipump::suipump::SUIPUMP;
#[test_only]
use sui::test_scenario;

const GAME_JACKPOT: u8 = 0;
const GAME_WHEEL: u8 = 1;
const GAME_DICE: u8 = 2;
const GAME_BLACKJACK: u8 = 3;
const GAME_PLINKO: u8 = 4;
const GAME_COINFLIP: u8 = 5;
const GAME_RPS: u8 = 6;
const GAME_LIMBO: u8 = 7;
const GAME_MINES: u8 = 8;
const GAME_KENO: u8 = 9;
const GAME_HILO: u8 = 10;
const GAME_RANGE: u8 = 11;
const GAME_TOWER: u8 = 12;
const GAME_BACCARAT: u8 = 13;
const GAME_CRASH: u8 = 14;
const GAME_SIC_BO: u8 = 15;
const GAME_CRAPS: u8 = 16;
const GAME_CASINO_WAR: u8 = 17;
const GAME_DRAGON_TIGER: u8 = 18;
const GAME_BINGO: u8 = 19;
const GAME_DARTS: u8 = 20;
const GAME_THREE_DOORS: u8 = 21;
const GAME_TEDDY_PICKER: u8 = 22;
const GAME_DUCK_RACE: u8 = 23;
const BLACKJACK_ACTIVE: u8 = 0;
const BLACKJACK_SETTLED: u8 = 1;
const BLACKJACK_FORFEITED: u8 = 2;
const BLACKJACK_ACTION_HIT: u8 = 0;
const BLACKJACK_ACTION_STAND: u8 = 1;
const BLACKJACK_ACTION_BUST: u8 = 2;
const BLACKJACK_ACTION_FORFEIT: u8 = 3;
const BLACKJACK_RESULT_LOSS: u8 = 0;
const BLACKJACK_RESULT_WIN: u8 = 1;
const BLACKJACK_RESULT_PUSH: u8 = 2;
const BLACKJACK_RESULT_NATURAL: u8 = 3;
const BLACKJACK_RESULT_FORFEIT: u8 = 4;
const BLACKJACK_PUSH_PAYOUT_BPS: u64 = 100;
const BLACKJACK_WIN_PAYOUT_BPS: u64 = 185;
const BLACKJACK_NATURAL_PAYOUT_BPS: u64 = 230;
// These return schedules leave a positive House-vault margin after the
// separate 2.5% revenue fee is paid from the wagered balance.
const RPS_WIN_PAYOUT_BPS: u64 = 185;
const BACCARAT_PLAYER_PAYOUT_BPS: u64 = 190;
const BACCARAT_BANKER_PAYOUT_BPS: u64 = 190;
const RANK_DUEL_PAYOUT_BPS: u64 = 189;
const CRAPS_PASS_PAYOUT_BPS: u64 = 189;
const SIC_BO_PAYOUT_BPS: u64 = 190;
const BINGO_PAYOUT_BPS: u64 = 160;
const DARTS_PAYOUT_BPS: u64 = 380;
const THREE_DOORS_PAYOUT_BPS: u64 = 285;
const TEDDY_MAX_PAYOUT_BPS: u64 = 300;
const DUCK_RACE_PAYOUT_BPS: u64 = 380;
const BINGO_CARD_PRICE: u64 = 100_000_000;
const BINGO_MAX_CARDS: u64 = 100;
const BINGO_POOL_SIZE: u64 = 200;
const BINGO_NUMBERS_PER_CARD: u64 = 100;
const BINGO_DRAW_COUNT: u64 = 20;
const BINGO_WIN_HITS: u64 = 10;
const BINGO_PENDING: u8 = 0;
const BINGO_SETTLED: u8 = 1;
const COINFLIP_PAYOUT_BPS: u64 = 190;
const DICE_BASE_PAYOUT_BPS: u64 = 9_500;
const LIMBO_RANGE_BASE_PAYOUT_BPS: u64 = 9_500;
const TOWER_PAYOUT_BPS: u64 = 285;
const BLACKJACK_TABLE_LOBBY: u8 = 0;
const BLACKJACK_TABLE_ACTIVE: u8 = 1;
const BLACKJACK_TABLE_CANCELLED: u8 = 2;
const BLACKJACK_TABLE_SEAT_ACTIVE: u8 = 0;
const BLACKJACK_TABLE_SEAT_SETTLED: u8 = 1;
const BLACKJACK_TABLE_MAX_SEATS: u64 = 6;
const BLACKJACK_TABLE_V2_SCHEMA: u64 = 2;
const BLACKJACK_TABLE_V2_LOBBY: u8 = 0;
const BLACKJACK_TABLE_V2_ACTIVE: u8 = 1;
const BLACKJACK_TABLE_V2_COMPLETE: u8 = 2;
const BLACKJACK_TABLE_V2_CANCELLED: u8 = 3;
const BLACKJACK_TABLE_V2_NO_TURN: u8 = 255;
const BLACKJACK_TABLE_V2_TURN_MS: u64 = 60_000;
const BLACKJACK_TABLE_V2_LOBBY_MS: u64 = 300_000;
const ROUND_REVEAL_WINDOW_MS: u64 = 300_000;

const E_GAME_NOT_SUPPORTED: u64 = 0;
const E_INVALID_STAKE: u64 = 1;
const E_PAUSED: u64 = 2;
const E_INVALID_TARGET: u64 = 3;
const E_INSUFFICIENT_VAULT: u64 = 4;
const E_INVALID_LIMITS: u64 = 5;
const E_HOUSE_NOT_PAUSED: u64 = 6;
const E_INVALID_REVENUE_CONFIG: u64 = 7;
const E_TABLE_NOT_AVAILABLE: u64 = 8;
const E_TABLE_NOT_HOST: u64 = 9;
const E_TABLE_INVALID_SEAT: u64 = 10;
const E_TABLE_NOT_READY: u64 = 11;
const E_INVALID_HOUSE: u64 = 12;
const E_BINGO_INVALID_ROUND: u64 = 13;
const E_BINGO_KEEPER: u64 = 14;
const E_BINGO_ALREADY_CLAIMED: u64 = 15;

const MIN_ALLOWED_BET: u64 = 1_000_000;
const MAX_ALLOWED_BET: u64 = 100_000_000_000;
const MAX_ALLOWED_PAYOUT_BPS: u64 = 2_500;
const REVENUE_FEE_BPS: u64 = 250;
const BASIS_POINTS: u64 = 10_000;
/// Payout values use hundredths of a stake (190 = 1.90x). Every published
/// game rule is bounded at or below a 95% expected return before the separate
/// protocol fee. Results are still generated exclusively from Sui protocol
/// randomness.
const TARGET_RTP_BPS: u64 = 9_500;
const JASON_DECIMALS: u8 = 6;
const JASON_MIN_BET: u64 = 1_000_000;
const JASON_DEFAULT_MAX_BET: u64 = 10_000_000_000;
const JASON_MAX_BET: u64 = 1_000_000_000_000;
const DEFAULT_JASON_MAX_PAYOUT_BPS: u64 = 500;
const SLOTS_MAX_BET_SUI: u64 = 100_000_000;
const SLOTS_MAX_BET_JASON: u64 = 2_500_000_000;
const SLOTS_MAX_PAYOUT_X100: u64 = 2_500;
const MINES_FIXED_MINE_COUNT: u64 = 25;
const MINES_FIXED_PAYOUT_BPS: u64 = 126;
/// Plinko's published prize map includes a 5.00x gross-return edge bin.
/// Never accept a lower House cap for Plinko and silently turn that result
/// into a smaller payout.
const PLINKO_MAX_PAYOUT_BPS: u64 = 500;
const REVENUE_RECIPIENT: address = @0xd2cebe8666352e1ddb3dc7f271340432c983fc81017b3d6f7873dd66881433a4;

/// The shared house object owns the SUI vault and enforces every game rule.
/// The frontend never chooses the outcome or payout.
public struct House has key {
    id: UID,
    vault: Balance<SUI>,
    min_bet: u64,
    max_bet: u64,
    max_payout_bps: u64,
    paused: bool,
    round: u64,
}

/// A separate shared house owns the JASON vault. Keeping this as a new object
/// preserves the layout of the published House object on upgrade.
public struct JasonHouse has key {
    id: UID,
    vault: Balance<SUIPUMP>,
    min_bet: u64,
    max_bet: u64,
    max_payout_bps: u64,
    paused: bool,
    round: u64,
}

/// The publisher receives this capability in init. Keep it in a multisig or
/// timelocked custody system; it is also the authority for upgrades.
public struct AdminCap has key {
    id: UID,
}

/// The active fee configuration is discoverable on-chain. The recipient and
/// fee are fixed in package bytecode and cannot be supplied by the browser.
public struct RevenueConfig has key {
    id: UID,
    recipient: address,
    fee_bps: u64,
}

/// An owned wager created by the commit phase. The stake is held here until a
/// separate reveal transaction settles it with protocol randomness, so a wallet
/// preview of the losing reveal cannot undo the wager itself.
public struct RoundCommitment<phantom T> has key {
    id: UID,
    player: address,
    stake: Balance<T>,
    wager: u64,
    game: u8,
    target: u8,
    above: bool,
    max_payout_bps: u64,
    reveal_deadline_ms: u64,
}

/// An owned payout claim created by reveal. The winning balance stays wrapped
/// in this object so the reveal approval cannot show a positive token delta.
/// The player must approve a separate claim transaction to receive the coin.
public struct RoundPayout<phantom T> has key {
    id: UID,
    player: address,
    amount: u64,
    payout: Balance<T>,
}

/// A shared, paid JASON Bingo round. The fixed purchase is escrowed first;
/// only the independent keeper may add cards and protocol-random draws later.
public struct JasonBingoRound has key {
    id: UID,
    house_id: object::ID,
    player: address,
    card_count: u64,
    stake_amount: u64,
    reserve_amount: u64,
    stake: Balance<SUIPUMP>,
    payout: Balance<SUIPUMP>,
    phase: u8,
    card_numbers: vector<u8>,
    draw_numbers: vector<u8>,
    card_hits: vector<u8>,
    winning_cards: vector<u8>,
    payout_amount: u64,
    fee_amount: u64,
    house_round: u64,
    payout_claimed: bool,
}

/// This owned cap is held by a separate, funded keeper wallet, never by the
/// AdminCap signer. Its address is also pinned in the House dynamic field.
public struct JasonBingoKeeperCap has key {
    id: UID,
    house_id: object::ID,
    keeper: address,
}

/// An owned, multi-transaction Blackjack hand. The wager remains in this
/// object until stand, bust, or forfeit; the browser never owns settlement.
public struct BlackjackSession has key {
    id: UID,
    player: address,
    stake: Balance<SUI>,
    wager: u64,
    player_cards: vector<u8>,
    dealer_cards: vector<u8>,
    status: u8,
}

/// JASON uses a separate session type because Sui Move balances are typed.
public struct JasonBlackjackSession has key {
    id: UID,
    player: address,
    stake: Balance<SUIPUMP>,
    wager: u64,
    player_cards: vector<u8>,
    dealer_cards: vector<u8>,
    status: u8,
}

/// A shared six-seat JASON Blackjack table. Each seat owns its wager and hand
/// inside the table so independent wallets can join, act, and settle against
/// one common dealer without trusting browser state.
public struct JasonBlackjackTableSeat has store {
    occupied: bool,
    player: address,
    stake: Balance<SUIPUMP>,
    wager: u64,
    player_cards: vector<u8>,
    status: u8,
    result: u8,
    payout: u64,
    fee: u64,
}

public struct JasonBlackjackTable has key {
    id: UID,
    host: address,
    phase: u8,
    round: u64,
    dealer_cards: vector<u8>,
    dealer_resolved: bool,
    seats: vector<JasonBlackjackTableSeat>,
}

/// Additive V2 table state. This is intentionally a separate object from the
/// live V1 table so an upgrade never changes the layout of an existing shared
/// object. The V2 object always contains six seat records, including empty
/// seats, so clients can render a stable table without deriving seat indices.
public struct JasonBlackjackTableV2Seat has store {
    occupied: bool,
    ready: bool,
    player: address,
    stake: Balance<SUIPUMP>,
    wager: u64,
    player_cards: vector<u8>,
    status: u8,
    result: u8,
    payout: u64,
    fee: u64,
    action_seq: u64,
    timed_out: bool,
}

public struct JasonBlackjackTableV2 has key {
    id: UID,
    schema_version: u64,
    host: address,
    phase: u8,
    round: u64,
    action_seq: u64,
    turn_seat: u8,
    turn_deadline_ms: u64,
    lobby_deadline_ms: u64,
    dealer_cards: vector<u8>,
    dealer_resolved: bool,
    seats: vector<JasonBlackjackTableV2Seat>,
}

public struct PlayEvent has copy, drop {
    player: address,
    game: u8,
    outcome: u64,
    stake: u64,
    payout: u64,
    won: bool,
    round: u64,
}

public struct RevenueEvent has copy, drop {
    player: address,
    recipient: address,
    game: u8,
    stake: u64,
    fee: u64,
    round: u64,
}

public struct JasonBingoCardsPurchasedEvent has copy, drop {
    round_id: object::ID,
    house_id: object::ID,
    player: address,
    card_count: u64,
    card_price: u64,
    stake: u64,
    reserve: u64,
}

public struct JasonBingoKeeperChangedEvent has copy, drop {
    house_id: object::ID,
    keeper: address,
}

public struct JasonBingoReleaseChangedEvent has copy, drop {
    house_id: object::ID,
    enabled: bool,
}

public struct JasonBingoRoundSettledEvent has copy, drop {
    round_id: object::ID,
    player: address,
    card_count: u64,
    winning_count: u64,
    stake: u64,
    payout: u64,
    fee: u64,
    round: u64,
}

public struct JasonBingoPayoutClaimedEvent has copy, drop {
    round_id: object::ID,
    player: address,
    amount: u64,
}

public struct RoundCommittedEvent has copy, drop {
    commitment_id: object::ID,
    player: address,
    game: u8,
    stake: u64,
    reveal_deadline_ms: u64,
}

public struct RoundRevealedEvent has copy, drop {
    commitment_id: object::ID,
    player: address,
    game: u8,
    outcome: u64,
    stake: u64,
    payout: u64,
    won: bool,
    round: u64,
}

public struct RoundPayoutCreatedEvent has copy, drop {
    payout_id: object::ID,
    player: address,
    amount: u64,
    round: u64,
}

public struct RoundExpiredEvent has copy, drop {
    commitment_id: object::ID,
    player: address,
    game: u8,
    stake: u64,
    round: u64,
}

public struct BlackjackOpenedEvent has copy, drop {
    session_id: object::ID,
    player: address,
    stake: u64,
    player_total: u64,
    dealer_up_card: u8,
}

public struct BlackjackActionEvent has copy, drop {
    session_id: object::ID,
    player: address,
    action: u8,
    card: u8,
    player_total: u64,
    dealer_total: u64,
    status: u8,
}

public struct BlackjackSettledEvent has copy, drop {
    session_id: object::ID,
    player: address,
    stake: u64,
    player_total: u64,
    dealer_total: u64,
    result: u8,
    payout: u64,
    fee: u64,
    round: u64,
}

/// The session object is consumed on settlement, so publish the complete
/// resolved hand separately for clients that need to render the exact cards
/// that produced the confirmed totals.
public struct BlackjackSettlementCardsEvent has copy, drop {
    session_id: object::ID,
    player: address,
    player_cards: vector<u8>,
    dealer_cards: vector<u8>,
}

public struct JasonBlackjackTableCreatedEvent has copy, drop {
    table_id: object::ID,
    host: address,
}

public struct JasonBlackjackTableJoinedEvent has copy, drop {
    table_id: object::ID,
    round: u64,
    seat: u8,
    player: address,
    stake: u64,
}

public struct JasonBlackjackTableStartedEvent has copy, drop {
    table_id: object::ID,
    round: u64,
    seat_count: u8,
    dealer_up_card: u8,
}

public struct JasonBlackjackTableActionEvent has copy, drop {
    table_id: object::ID,
    round: u64,
    seat: u8,
    player: address,
    action: u8,
    card: u8,
    player_total: u64,
    dealer_total: u64,
    status: u8,
}

public struct JasonBlackjackTableSettledEvent has copy, drop {
    table_id: object::ID,
    round: u64,
    seat: u8,
    player: address,
    stake: u64,
    player_total: u64,
    dealer_total: u64,
    result: u8,
    payout: u64,
    fee: u64,
}

public struct JasonBlackjackTableCancelledEvent has copy, drop {
    table_id: object::ID,
    host: address,
    round: u64,
}

public struct JasonBlackjackTableV2CreatedEvent has copy, drop {
    table_id: object::ID,
    schema_version: u64,
    host: address,
    lobby_deadline_ms: u64,
}

public struct JasonBlackjackTableV2JoinedEvent has copy, drop {
    table_id: object::ID,
    schema_version: u64,
    round: u64,
    action_seq: u64,
    seat: u8,
    player: address,
    stake: u64,
}

public struct JasonBlackjackTableV2ReadyEvent has copy, drop {
    table_id: object::ID,
    schema_version: u64,
    round: u64,
    action_seq: u64,
    seat: u8,
    player: address,
    ready: bool,
}

public struct JasonBlackjackTableV2StartedEvent has copy, drop {
    table_id: object::ID,
    schema_version: u64,
    round: u64,
    action_seq: u64,
    seat_count: u8,
    turn_seat: u8,
    turn_deadline_ms: u64,
    dealer_up_card: u8,
}

public struct JasonBlackjackTableV2ActionEvent has copy, drop {
    table_id: object::ID,
    schema_version: u64,
    round: u64,
    action_seq: u64,
    seat: u8,
    player: address,
    action: u8,
    card: u8,
    player_total: u64,
    turn_seat: u8,
    turn_deadline_ms: u64,
    timed_out: bool,
}

public struct JasonBlackjackTableV2SettledEvent has copy, drop {
    table_id: object::ID,
    schema_version: u64,
    round: u64,
    action_seq: u64,
    seat: u8,
    player: address,
    stake: u64,
    player_total: u64,
    dealer_total: u64,
    result: u8,
    payout: u64,
    fee: u64,
}

public struct JasonBlackjackTableV2CancelledEvent has copy, drop {
    table_id: object::ID,
    schema_version: u64,
    round: u64,
    action_seq: u64,
    cancelled_by: address,
    expired: bool,
}

public struct JasonBlackjackTableV2HostTransferredEvent has copy, drop {
    table_id: object::ID,
    schema_version: u64,
    round: u64,
    action_seq: u64,
    old_host: address,
    new_host: address,
}

public struct JasonBlackjackTableV2RematchEvent has copy, drop {
    table_id: object::ID,
    schema_version: u64,
    round: u64,
    action_seq: u64,
}

public struct HouseWithdrawalEvent has copy, drop {
    recipient: address,
    amount: u64,
}

public struct DepositEvent has copy, drop {
    amount: u64,
    vault_balance: u64,
}

public struct PauseChangeEvent has copy, drop {
    old_paused: bool,
    new_paused: bool,
}

public struct LimitChangeEvent has copy, drop {
    old_min_bet: u64,
    old_max_bet: u64,
    old_max_payout_bps: u64,
    new_min_bet: u64,
    new_max_bet: u64,
    new_max_payout_bps: u64,
}

public struct JasonDepositEvent has copy, drop {
    amount: u64,
    vault_balance: u64,
}

public struct JasonPauseChangeEvent has copy, drop {
    old_paused: bool,
    new_paused: bool,
}

public struct JasonLimitChangeEvent has copy, drop {
    old_min_bet: u64,
    old_max_bet: u64,
    old_max_payout_bps: u64,
    new_min_bet: u64,
    new_max_bet: u64,
    new_max_payout_bps: u64,
}

public struct LockedReserveKey has copy, drop, store {
    marker: bool,
}

public struct JasonBingoPendingRoundsKey has copy, drop, store {
    marker: bool,
}

public struct JasonBingoKeeperKey has copy, drop, store {
    marker: bool,
}

public struct JasonBingoEnabledKey has copy, drop, store {
    marker: bool,
}

public struct WagerHouseKey has copy, drop, store {
    marker: bool,
}

public struct WagerReserveKey has copy, drop, store {
    marker: bool,
}

fun locked_reserve(id: &UID): u64 {
    let key = LockedReserveKey { marker: true };
    if (dynamic_field::exists_<LockedReserveKey>(id, key)) {
        *dynamic_field::borrow(id, key)
    } else {
        0
    }
}

fun add_locked_reserve(id: &mut UID, amount: u64) {
    let key = LockedReserveKey { marker: true };
    let current = locked_reserve(id);
    if (dynamic_field::exists_<LockedReserveKey>(id, key)) {
        *dynamic_field::borrow_mut(id, key) = current + amount;
    } else {
        dynamic_field::add(id, key, current + amount);
    };
}

fun release_locked_reserve(id: &mut UID, amount: u64) {
    let key = LockedReserveKey { marker: true };
    let current = locked_reserve(id);
    assert!(amount <= current, E_INSUFFICIENT_VAULT);
    let remaining = current - amount;
    if (remaining == 0) {
        if (dynamic_field::exists_<LockedReserveKey>(id, key)) {
            let _ = dynamic_field::remove<LockedReserveKey, u64>(id, key);
        };
    } else {
        *dynamic_field::borrow_mut(id, key) = remaining;
    };
}

fun add_jason_bingo_pending_round(id: &mut UID, round_id: object::ID) {
    let key = JasonBingoPendingRoundsKey { marker: true };
    if (dynamic_field::exists_<JasonBingoPendingRoundsKey>(id, key)) {
        vector::push_back(dynamic_field::borrow_mut(id, key), round_id);
    } else {
        let mut pending = vector::empty<object::ID>();
        vector::push_back(&mut pending, round_id);
        dynamic_field::add(id, key, pending);
    };
}

fun remove_jason_bingo_pending_round(id: &mut UID, round_id: object::ID) {
    let key = JasonBingoPendingRoundsKey { marker: true };
    assert!(dynamic_field::exists_<JasonBingoPendingRoundsKey>(id, key), E_BINGO_INVALID_ROUND);
    let remaining = {
        let pending = dynamic_field::borrow_mut(id, key);
        let mut index = 0;
        let mut found = false;
        while (index < vector::length(pending) && !found) {
            if (*vector::borrow(pending, index) == round_id) {
                let _removed = vector::swap_remove(pending, index);
                found = true;
            } else {
                index = index + 1;
            };
        };
        assert!(found, E_BINGO_INVALID_ROUND);
        vector::length(pending)
    };
    if (remaining == 0) {
        let _empty = dynamic_field::remove<JasonBingoPendingRoundsKey, vector<object::ID>>(id, key);
    };
}

fun jason_bingo_keeper_address(id: &UID): address {
    let key = JasonBingoKeeperKey { marker: true };
    assert!(dynamic_field::exists_<JasonBingoKeeperKey>(id, key), E_BINGO_KEEPER);
    *dynamic_field::borrow(id, key)
}

fun jason_bingo_enabled(id: &UID): bool {
    let key = JasonBingoEnabledKey { marker: true };
    dynamic_field::exists_<JasonBingoEnabledKey>(id, key)
        && *dynamic_field::borrow(id, key)
}

fun set_jason_bingo_enabled_state(id: &mut UID, enabled: bool) {
    let key = JasonBingoEnabledKey { marker: true };
    if (dynamic_field::exists_<JasonBingoEnabledKey>(id, key)) {
        *dynamic_field::borrow_mut(id, key) = enabled;
    } else {
        dynamic_field::add(id, key, enabled);
    };
}

fun set_jason_bingo_keeper_address(id: &mut UID, keeper: address) {
    let key = JasonBingoKeeperKey { marker: true };
    if (dynamic_field::exists_<JasonBingoKeeperKey>(id, key)) {
        *dynamic_field::borrow_mut(id, key) = keeper;
    } else {
        dynamic_field::add(id, key, keeper);
    };
}

fun require_activation_reserve(id: &UID, vault: u64, max_bet: u64, max_payout_bps: u64) {
    let minimum_reserve = max_bet * max_payout_bps / 100
        + max_bet * REVENUE_FEE_BPS / BASIS_POINTS;
    assert!(
        house_has_reserve_room(vault, locked_reserve(id), minimum_reserve),
        E_INSUFFICIENT_VAULT,
    );
}

fun store_wager_metadata(id: &mut UID, house_id: object::ID, reserve: u64) {
    dynamic_field::add(id, WagerHouseKey { marker: true }, house_id);
    dynamic_field::add(id, WagerReserveKey { marker: true }, reserve);
}

fun wager_house_id(id: &UID, fallback: object::ID): object::ID {
    let key = WagerHouseKey { marker: true };
    if (dynamic_field::exists_<WagerHouseKey>(id, key)) {
        *dynamic_field::borrow(id, key)
    } else {
        fallback
    }
}

fun take_wager_metadata(
    id: &mut UID,
    fallback_house_id: object::ID,
    fallback_reserve: u64,
): (object::ID, u64, bool) {
    let house_key = WagerHouseKey { marker: true };
    let reserve_key = WagerReserveKey { marker: true };
    let tracked = dynamic_field::exists_<WagerReserveKey>(id, reserve_key);
    let house_id = if (dynamic_field::exists_<WagerHouseKey>(id, house_key)) {
        dynamic_field::remove<WagerHouseKey, object::ID>(id, house_key)
    } else {
        fallback_house_id
    };
    let reserve = if (tracked) {
        dynamic_field::remove<WagerReserveKey, u64>(id, reserve_key)
    } else {
        fallback_reserve
    };
    (house_id, reserve, tracked)
}

fun legacy_round_reserve(
    wager: u64,
    game: u8,
    target: u8,
    above: bool,
    max_payout_bps: u64,
): u64 {
    let fee = wager * REVENUE_FEE_BPS / BASIS_POINTS;
    let payout_bps = worst_case_payout_bps(game, target, above, max_payout_bps);
    wager * payout_bps / 100 + fee
}

fun blackjack_reserve(wager: u64): u64 {
    let fee = wager * REVENUE_FEE_BPS / BASIS_POINTS;
    wager * BLACKJACK_NATURAL_PAYOUT_BPS / 100 + fee
}

fun init(ctx: &mut TxContext) {
    let sender = tx_context::sender(ctx);
    let house = House {
        id: object::new(ctx),
        vault: balance::zero<SUI>(),
        min_bet: MIN_ALLOWED_BET,
        max_bet: 10_000_000_000,
        max_payout_bps: 1_960,
        paused: true,
        round: 0,
    };
    transfer::share_object(house);
    transfer::transfer(AdminCap { id: object::new(ctx) }, sender);
}

/// Fund the shared vault. This is deliberately capability-gated so users
/// cannot accidentally deposit into an unverified house.
entry fun deposit(house: &mut House, funds: Coin<SUI>, _: &AdminCap) {
    let amount = coin::value(&funds);
    balance::join(&mut house.vault, coin::into_balance(funds));
    event::emit(DepositEvent {
        amount,
        vault_balance: balance::value(&house.vault),
    });
}

/// Withdraw only an explicit amount. This does not bypass the play limits;
/// operators should keep enough liquidity in the vault for advertised payouts.
entry fun withdraw(house: &mut House, amount: u64, _: &AdminCap, ctx: &mut TxContext) {
    assert!(house.paused, E_HOUSE_NOT_PAUSED);
    let vault_balance = balance::value(&house.vault);
    let minimum_reserve = house.max_bet * house.max_payout_bps / 100
        + house.max_bet * REVENUE_FEE_BPS / BASIS_POINTS;
    let reserve = locked_reserve(&house.id) + minimum_reserve;
    assert!(vault_balance >= reserve && amount <= vault_balance - reserve, E_INSUFFICIENT_VAULT);
    let funds = coin::from_balance(balance::split(&mut house.vault, amount), ctx);
    transfer::public_transfer(funds, REVENUE_RECIPIENT);
    event::emit(HouseWithdrawalEvent {
        recipient: REVENUE_RECIPIENT,
        amount,
    });
}

entry fun set_paused(house: &mut House, paused: bool, _: &AdminCap) {
    if (!paused) {
        require_activation_reserve(
            &house.id,
            balance::value(&house.vault),
            house.max_bet,
            house.max_payout_bps,
        );
    };
    let old_paused = house.paused;
    house.paused = paused;
    if (old_paused != paused) {
        event::emit(PauseChangeEvent {
            old_paused,
            new_paused: paused,
        });
    };
}

/// Limits are bounded by immutable safety ceilings. The package upgrade
/// policy should remain compatible/additive and the UpgradeCap should be held
/// outside the application hot path.
entry fun set_limits(
    house: &mut House,
    min_bet: u64,
    max_bet: u64,
    max_payout_bps: u64,
    _: &AdminCap,
) {
    assert!(
        min_bet >= MIN_ALLOWED_BET
            && max_bet >= min_bet
            && max_bet <= MAX_ALLOWED_BET
            && max_payout_bps > 0
            && max_payout_bps <= MAX_ALLOWED_PAYOUT_BPS,
        E_INVALID_LIMITS,
    );
    if (!house.paused) {
        require_activation_reserve(
            &house.id,
            balance::value(&house.vault),
            max_bet,
            max_payout_bps,
        );
    };
    let old_min_bet = house.min_bet;
    let old_max_bet = house.max_bet;
    let old_max_payout_bps = house.max_payout_bps;
    house.min_bet = min_bet;
    house.max_bet = max_bet;
    house.max_payout_bps = max_payout_bps;
    event::emit(LimitChangeEvent {
        old_min_bet,
        old_max_bet,
        old_max_payout_bps,
        new_min_bet: min_bet,
        new_max_bet: max_bet,
        new_max_payout_bps: max_payout_bps,
    });
}

/// Create the on-chain configuration required by the fee-enabled play path.
/// The recipient and fee are fixed in package bytecode and cannot be supplied
/// by a browser or changed through a public function.
entry fun create_revenue_config(_: &AdminCap, ctx: &mut TxContext) {
    transfer::share_object(RevenueConfig {
        id: object::new(ctx),
        recipient: REVENUE_RECIPIENT,
        fee_bps: REVENUE_FEE_BPS,
    });
}

/// Create the JASON House after this package is upgraded. It starts paused so
/// funding, limits, and custody can be reviewed before the first round.
entry fun create_jason_house(_: &AdminCap, ctx: &mut TxContext) {
    transfer::share_object(JasonHouse {
        id: object::new(ctx),
        vault: balance::zero<SUIPUMP>(),
        min_bet: JASON_MIN_BET,
        max_bet: JASON_DEFAULT_MAX_BET,
        max_payout_bps: DEFAULT_JASON_MAX_PAYOUT_BPS,
        paused: true,
        round: 0,
    });
}

/// Register a distinct Bingo settlement wallet and give it a Bingo-only cap.
/// This cap cannot change limits, move funds, or administer the House.
entry fun set_jason_bingo_keeper(
    house: &mut JasonHouse,
    recipient: address,
    _: &AdminCap,
    ctx: &mut TxContext,
) {
    assert!(
        recipient != @0x0
            && recipient != REVENUE_RECIPIENT
            && recipient != tx_context::sender(ctx),
        E_BINGO_KEEPER,
    );
    set_jason_bingo_keeper_address(&mut house.id, recipient);
    event::emit(JasonBingoKeeperChangedEvent {
        house_id: object::uid_to_inner(&house.id),
        keeper: recipient,
    });
    transfer::transfer(
        JasonBingoKeeperCap {
            id: object::new(ctx),
            house_id: object::uid_to_inner(&house.id),
            keeper: recipient,
        },
        recipient,
    );
}

/// The paid room stays disabled on-chain until an administrator explicitly
/// enables it after the package, House reserve, keeper, and preview checks.
entry fun set_jason_bingo_enabled(
    house: &mut JasonHouse,
    enabled: bool,
    _: &AdminCap,
) {
    if (enabled) {
        assert!(jason_bingo_keeper_address(&house.id) != @0x0, E_BINGO_KEEPER);
        assert!(
            BINGO_CARD_PRICE >= house.min_bet
                && BINGO_CARD_PRICE <= house.max_bet
                && house.max_payout_bps >= BINGO_PAYOUT_BPS,
            E_INVALID_LIMITS,
        );
        let one_card_reserve = BINGO_CARD_PRICE * BINGO_PAYOUT_BPS / 100
            + BINGO_CARD_PRICE * REVENUE_FEE_BPS / BASIS_POINTS;
        assert!(
            house_has_reserve_room(
                balance::value(&house.vault),
                locked_reserve(&house.id),
                one_card_reserve,
            ),
            E_INSUFFICIENT_VAULT,
        );
    };
    set_jason_bingo_enabled_state(&mut house.id, enabled);
    event::emit(JasonBingoReleaseChangedEvent {
        house_id: object::uid_to_inner(&house.id),
        enabled,
    });
}

entry fun deposit_jason(
    house: &mut JasonHouse,
    funds: Coin<SUIPUMP>,
    _: &AdminCap,
) {
    let amount = coin::value(&funds);
    balance::join(&mut house.vault, coin::into_balance(funds));
    event::emit(JasonDepositEvent {
        amount,
        vault_balance: balance::value(&house.vault),
    });
}

entry fun withdraw_jason(
    house: &mut JasonHouse,
    amount: u64,
    _: &AdminCap,
    ctx: &mut TxContext,
) {
    assert!(house.paused, E_HOUSE_NOT_PAUSED);
    let vault_balance = balance::value(&house.vault);
    let minimum_reserve = house.max_bet * house.max_payout_bps / 100
        + house.max_bet * REVENUE_FEE_BPS / BASIS_POINTS;
    let reserve = locked_reserve(&house.id) + minimum_reserve;
    assert!(vault_balance >= reserve && amount <= vault_balance - reserve, E_INSUFFICIENT_VAULT);
    let funds = coin::from_balance(balance::split(&mut house.vault, amount), ctx);
    transfer::public_transfer(funds, REVENUE_RECIPIENT);
    event::emit(HouseWithdrawalEvent {
        recipient: REVENUE_RECIPIENT,
        amount,
    });
}

entry fun set_jason_paused(house: &mut JasonHouse, paused: bool, _: &AdminCap) {
    if (!paused) {
        require_activation_reserve(
            &house.id,
            balance::value(&house.vault),
            house.max_bet,
            house.max_payout_bps,
        );
    };
    let old_paused = house.paused;
    house.paused = paused;
    if (old_paused != paused) {
        event::emit(JasonPauseChangeEvent {
            old_paused,
            new_paused: paused,
        });
    };
}

entry fun set_jason_limits(
    house: &mut JasonHouse,
    min_bet: u64,
    max_bet: u64,
    max_payout_bps: u64,
    _: &AdminCap,
) {
    assert!(
        min_bet >= JASON_MIN_BET
            && max_bet >= min_bet
            && max_bet <= JASON_MAX_BET
            && max_payout_bps > 0
            && max_payout_bps <= MAX_ALLOWED_PAYOUT_BPS,
        E_INVALID_LIMITS,
    );
    if (!house.paused) {
        require_activation_reserve(
            &house.id,
            balance::value(&house.vault),
            max_bet,
            max_payout_bps,
        );
    };
    let old_min_bet = house.min_bet;
    let old_max_bet = house.max_bet;
    let old_max_payout_bps = house.max_payout_bps;
    house.min_bet = min_bet;
    house.max_bet = max_bet;
    house.max_payout_bps = max_payout_bps;
    event::emit(JasonLimitChangeEvent {
        old_min_bet,
        old_max_bet,
        old_max_payout_bps,
        new_min_bet: min_bet,
        new_max_bet: max_bet,
        new_max_payout_bps: max_payout_bps,
    });
}

/// Slots share the casino vaults and locked-reserve accounting. These package-
/// scoped helpers let the slots module use the existing Houses without exposing
/// their balances or reserve mutation to external packages.
public(package) fun reserve_sui_slot(house: &mut House, amount: u64, reserve: u64): object::ID {
    assert!(!house.paused, E_PAUSED);
    assert!(
        amount >= house.min_bet && amount <= house.max_bet && amount <= SLOTS_MAX_BET_SUI,
        E_INVALID_STAKE,
    );
    let fee = amount * REVENUE_FEE_BPS / BASIS_POINTS;
    assert!(fee > 0, E_INVALID_STAKE);
    assert!(reserve == amount * SLOTS_MAX_PAYOUT_X100 / 100 + fee, E_INVALID_STAKE);
    assert!(
        house_has_reserve_room(
            balance::value(&house.vault),
            locked_reserve(&house.id),
            reserve,
        ),
        E_INSUFFICIENT_VAULT,
    );
    add_locked_reserve(&mut house.id, reserve);
    object::uid_to_inner(&house.id)
}

public(package) fun reserve_jason_slot(
    house: &mut JasonHouse,
    amount: u64,
    reserve: u64,
): object::ID {
    assert!(!house.paused, E_PAUSED);
    assert!(
        amount >= house.min_bet && amount <= house.max_bet && amount <= SLOTS_MAX_BET_JASON,
        E_INVALID_STAKE,
    );
    let fee = amount * REVENUE_FEE_BPS / BASIS_POINTS;
    assert!(fee > 0, E_INVALID_STAKE);
    assert!(reserve == amount * SLOTS_MAX_PAYOUT_X100 / 100 + fee, E_INVALID_STAKE);
    assert!(
        house_has_reserve_room(
            balance::value(&house.vault),
            locked_reserve(&house.id),
            reserve,
        ),
        E_INSUFFICIENT_VAULT,
    );
    add_locked_reserve(&mut house.id, reserve);
    object::uid_to_inner(&house.id)
}

public(package) fun assert_sui_slot_house(house: &House, house_id: object::ID) {
    assert!(house_id == object::uid_to_inner(&house.id), E_INVALID_HOUSE);
}

public(package) fun assert_jason_slot_house(house: &JasonHouse, house_id: object::ID) {
    assert!(house_id == object::uid_to_inner(&house.id), E_INVALID_HOUSE);
}

public(package) fun settle_sui_slot(
    house: &mut House,
    stake: Balance<SUI>,
    reserve: u64,
    payout: u64,
    fee: u64,
    ctx: &mut TxContext,
): (Balance<SUI>, u64) {
    assert!(reserve <= locked_reserve(&house.id), E_INSUFFICIENT_VAULT);
    release_locked_reserve(&mut house.id, reserve);
    balance::join(&mut house.vault, stake);
    let vault_value = balance::value(&house.vault);
    assert!(payout <= reserve && fee <= reserve - payout, E_INSUFFICIENT_VAULT);
    assert!(payout <= vault_value && fee <= vault_value - payout, E_INSUFFICIENT_VAULT);
    house.round = house.round + 1;
    let payout_balance = balance::split(&mut house.vault, payout);
    let fee_coin = coin::from_balance(balance::split(&mut house.vault, fee), ctx);
    transfer::public_transfer(fee_coin, REVENUE_RECIPIENT);
    (payout_balance, house.round)
}

public(package) fun settle_jason_slot(
    house: &mut JasonHouse,
    stake: Balance<SUIPUMP>,
    reserve: u64,
    payout: u64,
    fee: u64,
    ctx: &mut TxContext,
): (Balance<SUIPUMP>, u64) {
    assert!(reserve <= locked_reserve(&house.id), E_INSUFFICIENT_VAULT);
    release_locked_reserve(&mut house.id, reserve);
    balance::join(&mut house.vault, stake);
    let vault_value = balance::value(&house.vault);
    assert!(payout <= reserve && fee <= reserve - payout, E_INSUFFICIENT_VAULT);
    assert!(payout <= vault_value && fee <= vault_value - payout, E_INSUFFICIENT_VAULT);
    house.round = house.round + 1;
    let payout_balance = balance::split(&mut house.vault, payout);
    let fee_coin = coin::from_balance(balance::split(&mut house.vault, fee), ctx);
    transfer::public_transfer(fee_coin, REVENUE_RECIPIENT);
    (payout_balance, house.round)
}

public(package) fun expire_sui_slot(
    house: &mut House,
    stake: Balance<SUI>,
    reserve: u64,
    fee: u64,
    ctx: &mut TxContext,
): u64 {
    assert!(reserve <= locked_reserve(&house.id), E_INSUFFICIENT_VAULT);
    release_locked_reserve(&mut house.id, reserve);
    balance::join(&mut house.vault, stake);
    assert!(fee <= balance::value(&house.vault), E_INSUFFICIENT_VAULT);
    house.round = house.round + 1;
    let fee_coin = coin::from_balance(balance::split(&mut house.vault, fee), ctx);
    transfer::public_transfer(fee_coin, REVENUE_RECIPIENT);
    house.round
}

public(package) fun expire_jason_slot(
    house: &mut JasonHouse,
    stake: Balance<SUIPUMP>,
    reserve: u64,
    fee: u64,
    ctx: &mut TxContext,
): u64 {
    assert!(reserve <= locked_reserve(&house.id), E_INSUFFICIENT_VAULT);
    release_locked_reserve(&mut house.id, reserve);
    balance::join(&mut house.vault, stake);
    assert!(fee <= balance::value(&house.vault), E_INSUFFICIENT_VAULT);
    house.round = house.round + 1;
    let fee_coin = coin::from_balance(balance::split(&mut house.vault, fee), ctx);
    transfer::public_transfer(fee_coin, REVENUE_RECIPIENT);
    house.round
}

/// The legacy direct-payout entry point is intentionally disabled. Keeping the
/// signature prevents callers from using the old wallet-previewable path after
/// upgrade; use play_jason_round_claimable or commit_jason_round instead.
entry fun play_jason_with_revenue(
    _house: &mut JasonHouse,
    _revenue: &RevenueConfig,
    _randomness: &Random,
    _game: u8,
    _target: u8,
    _above: bool,
    _stake: Coin<SUIPUMP>,
    _ctx: &mut TxContext,
) {
    abort E_PAUSED
}

/// Open a full Blackjack hand. The session is owned by the player, while the
/// wager is held in Move until the player stands, busts, or forfeits.
entry fun open_blackjack(
    house: &mut House,
    revenue: &RevenueConfig,
    randomness: &Random,
    stake: Coin<SUI>,
    ctx: &mut TxContext,
) {
    assert!(!house.paused, E_PAUSED);
    assert!(
        revenue.recipient == REVENUE_RECIPIENT && revenue.fee_bps == REVENUE_FEE_BPS,
        E_INVALID_REVENUE_CONFIG,
    );
    let amount = coin::value(&stake);
    assert!(amount >= house.min_bet && amount <= house.max_bet, E_INVALID_STAKE);
    let fee = amount * revenue.fee_bps / BASIS_POINTS;
    assert!(fee > 0, E_INVALID_STAKE);
    let reserve = amount * BLACKJACK_NATURAL_PAYOUT_BPS / 100 + fee;
    assert!(
        balance::value(&house.vault) >= locked_reserve(&house.id) + reserve,
        E_INSUFFICIENT_VAULT,
    );
    add_locked_reserve(&mut house.id, reserve);

    let sender = tx_context::sender(ctx);
    let mut generator = random::new_generator(randomness, ctx);
    let mut player_cards = vector::empty<u8>();
    let mut dealer_cards = vector::empty<u8>();
    vector::push_back(&mut player_cards, blackjack_draw(&mut generator));
    vector::push_back(&mut player_cards, blackjack_draw(&mut generator));
    vector::push_back(&mut dealer_cards, blackjack_draw(&mut generator));
    vector::push_back(&mut dealer_cards, blackjack_draw(&mut generator));
    let player_total = blackjack_hand_total(&player_cards);
    let mut session = BlackjackSession {
        id: object::new(ctx),
        player: sender,
        stake: coin::into_balance(stake),
        wager: amount,
        player_cards,
        dealer_cards,
        status: BLACKJACK_ACTIVE,
    };
    store_wager_metadata(&mut session.id, object::uid_to_inner(&house.id), reserve);
    let session_id = object::uid_to_inner(&session.id);
    event::emit(BlackjackOpenedEvent {
        session_id,
        player: sender,
        stake: amount,
        player_total,
        dealer_up_card: *vector::borrow(&session.dealer_cards, 0),
    });
    transfer::transfer(session, sender);
}

/// Draw one card. A bust settles immediately; otherwise the owned session is
/// returned to the player for another hit or a stand.
entry fun hit_blackjack(
    session: BlackjackSession,
    house: &mut House,
    revenue: &RevenueConfig,
    randomness: &Random,
    ctx: &mut TxContext,
) {
    assert!(session.player == tx_context::sender(ctx), E_INVALID_STAKE);
    assert!(session.status == BLACKJACK_ACTIVE, E_INVALID_STAKE);
    assert!(
        wager_house_id(&session.id, object::uid_to_inner(&house.id))
            == object::uid_to_inner(&house.id),
        E_INVALID_HOUSE,
    );
    let mut session = session;
    let mut generator = random::new_generator(randomness, ctx);
    let card = blackjack_draw(&mut generator);
    vector::push_back(&mut session.player_cards, card);
    let player_total = blackjack_hand_total(&session.player_cards);
    let dealer_total = blackjack_hand_total(&session.dealer_cards);
    let session_id = object::uid_to_inner(&session.id);
    if (player_total > 21) {
        session.status = BLACKJACK_SETTLED;
        event::emit(BlackjackActionEvent {
            session_id,
            player: session.player,
            action: BLACKJACK_ACTION_BUST,
            card,
            player_total,
            dealer_total,
            status: BLACKJACK_SETTLED,
        });
        settle_blackjack_sui(
            session,
            house,
            revenue,
            player_total,
            dealer_total,
            BLACKJACK_RESULT_LOSS,
            ctx,
        );
    } else {
        let player = session.player;
        event::emit(BlackjackActionEvent {
            session_id,
            player,
            action: BLACKJACK_ACTION_HIT,
            card,
            player_total,
            dealer_total,
            status: BLACKJACK_ACTIVE,
        });
        transfer::transfer(session, player);
    };
}

/// Stand and let the on-chain dealer draw until 17 or higher, then settle the
/// session atomically with the house payout and protocol fee.
entry fun stand_blackjack(
    session: BlackjackSession,
    house: &mut House,
    revenue: &RevenueConfig,
    randomness: &Random,
    ctx: &mut TxContext,
) {
    assert!(session.player == tx_context::sender(ctx), E_INVALID_STAKE);
    assert!(session.status == BLACKJACK_ACTIVE, E_INVALID_STAKE);
    assert!(
        wager_house_id(&session.id, object::uid_to_inner(&house.id))
            == object::uid_to_inner(&house.id),
        E_INVALID_HOUSE,
    );
    let mut session = session;
    let player_total = blackjack_hand_total(&session.player_cards);
    let mut generator = random::new_generator(randomness, ctx);
    let mut dealer_total = blackjack_hand_total(&session.dealer_cards);
    while (dealer_total < 17) {
        vector::push_back(&mut session.dealer_cards, blackjack_draw(&mut generator));
        dealer_total = blackjack_hand_total(&session.dealer_cards);
    };
    let result = blackjack_result(
        &session.player_cards,
        player_total,
        &session.dealer_cards,
        dealer_total,
    );
    let session_id = object::uid_to_inner(&session.id);
    session.status = BLACKJACK_SETTLED;
    event::emit(BlackjackActionEvent {
        session_id,
        player: session.player,
        action: BLACKJACK_ACTION_STAND,
        card: 0,
        player_total,
        dealer_total,
        status: BLACKJACK_SETTLED,
    });
    settle_blackjack_sui(
        session,
        house,
        revenue,
        player_total,
        dealer_total,
        result,
        ctx,
    );
}

/// Close an abandoned hand without paying a win. This prevents an owned
/// session from locking the player's wager forever.
entry fun forfeit_blackjack(
    session: BlackjackSession,
    house: &mut House,
    ctx: &mut TxContext,
) {
    assert!(session.player == tx_context::sender(ctx), E_INVALID_STAKE);
    assert!(session.status == BLACKJACK_ACTIVE, E_INVALID_STAKE);
    assert!(
        wager_house_id(&session.id, object::uid_to_inner(&house.id))
            == object::uid_to_inner(&house.id),
        E_INVALID_HOUSE,
    );
    let mut session = session;
    let player_total = blackjack_hand_total(&session.player_cards);
    let dealer_total = blackjack_hand_total(&session.dealer_cards);
    session.status = BLACKJACK_FORFEITED;
    forfeit_blackjack_sui(
        session,
        house,
        player_total,
        dealer_total,
        ctx,
    );
}

/// The JASON session entrypoints mirror the SUI flow while keeping the coin
/// type explicit for Move's resource safety.
entry fun open_jason_blackjack(
    house: &mut JasonHouse,
    revenue: &RevenueConfig,
    randomness: &Random,
    stake: Coin<SUIPUMP>,
    ctx: &mut TxContext,
) {
    assert!(!house.paused, E_PAUSED);
    assert!(
        revenue.recipient == REVENUE_RECIPIENT && revenue.fee_bps == REVENUE_FEE_BPS,
        E_INVALID_REVENUE_CONFIG,
    );
    let amount = coin::value(&stake);
    assert!(amount >= house.min_bet && amount <= house.max_bet, E_INVALID_STAKE);
    let fee = amount * revenue.fee_bps / BASIS_POINTS;
    assert!(fee > 0, E_INVALID_STAKE);
    let reserve = amount * BLACKJACK_NATURAL_PAYOUT_BPS / 100 + fee;
    assert!(
        balance::value(&house.vault) >= locked_reserve(&house.id) + reserve,
        E_INSUFFICIENT_VAULT,
    );
    add_locked_reserve(&mut house.id, reserve);

    let sender = tx_context::sender(ctx);
    let mut generator = random::new_generator(randomness, ctx);
    let mut player_cards = vector::empty<u8>();
    let mut dealer_cards = vector::empty<u8>();
    vector::push_back(&mut player_cards, blackjack_draw(&mut generator));
    vector::push_back(&mut player_cards, blackjack_draw(&mut generator));
    vector::push_back(&mut dealer_cards, blackjack_draw(&mut generator));
    vector::push_back(&mut dealer_cards, blackjack_draw(&mut generator));
    let player_total = blackjack_hand_total(&player_cards);
    let mut session = JasonBlackjackSession {
        id: object::new(ctx),
        player: sender,
        stake: coin::into_balance(stake),
        wager: amount,
        player_cards,
        dealer_cards,
        status: BLACKJACK_ACTIVE,
    };
    store_wager_metadata(&mut session.id, object::uid_to_inner(&house.id), reserve);
    let session_id = object::uid_to_inner(&session.id);
    event::emit(BlackjackOpenedEvent {
        session_id,
        player: sender,
        stake: amount,
        player_total,
        dealer_up_card: *vector::borrow(&session.dealer_cards, 0),
    });
    transfer::transfer(session, sender);
}

entry fun hit_jason_blackjack(
    session: JasonBlackjackSession,
    house: &mut JasonHouse,
    revenue: &RevenueConfig,
    randomness: &Random,
    ctx: &mut TxContext,
) {
    assert!(session.player == tx_context::sender(ctx), E_INVALID_STAKE);
    assert!(session.status == BLACKJACK_ACTIVE, E_INVALID_STAKE);
    assert!(
        wager_house_id(&session.id, object::uid_to_inner(&house.id))
            == object::uid_to_inner(&house.id),
        E_INVALID_HOUSE,
    );
    let mut session = session;
    let mut generator = random::new_generator(randomness, ctx);
    let card = blackjack_draw(&mut generator);
    vector::push_back(&mut session.player_cards, card);
    let player_total = blackjack_hand_total(&session.player_cards);
    let dealer_total = blackjack_hand_total(&session.dealer_cards);
    let session_id = object::uid_to_inner(&session.id);
    if (player_total > 21) {
        session.status = BLACKJACK_SETTLED;
        event::emit(BlackjackActionEvent {
            session_id,
            player: session.player,
            action: BLACKJACK_ACTION_BUST,
            card,
            player_total,
            dealer_total,
            status: BLACKJACK_SETTLED,
        });
        settle_blackjack_jason(session, house, revenue, player_total, dealer_total, BLACKJACK_RESULT_LOSS, ctx);
    } else {
        let player = session.player;
        event::emit(BlackjackActionEvent {
            session_id,
            player,
            action: BLACKJACK_ACTION_HIT,
            card,
            player_total,
            dealer_total,
            status: BLACKJACK_ACTIVE,
        });
        transfer::transfer(session, player);
    };
}

entry fun stand_jason_blackjack(
    session: JasonBlackjackSession,
    house: &mut JasonHouse,
    revenue: &RevenueConfig,
    randomness: &Random,
    ctx: &mut TxContext,
) {
    assert!(session.player == tx_context::sender(ctx), E_INVALID_STAKE);
    assert!(session.status == BLACKJACK_ACTIVE, E_INVALID_STAKE);
    assert!(
        wager_house_id(&session.id, object::uid_to_inner(&house.id))
            == object::uid_to_inner(&house.id),
        E_INVALID_HOUSE,
    );
    let mut session = session;
    let player_total = blackjack_hand_total(&session.player_cards);
    let mut generator = random::new_generator(randomness, ctx);
    let mut dealer_total = blackjack_hand_total(&session.dealer_cards);
    while (dealer_total < 17) {
        vector::push_back(&mut session.dealer_cards, blackjack_draw(&mut generator));
        dealer_total = blackjack_hand_total(&session.dealer_cards);
    };
    let result = blackjack_result(
        &session.player_cards,
        player_total,
        &session.dealer_cards,
        dealer_total,
    );
    let session_id = object::uid_to_inner(&session.id);
    session.status = BLACKJACK_SETTLED;
    event::emit(BlackjackActionEvent {
        session_id,
        player: session.player,
        action: BLACKJACK_ACTION_STAND,
        card: 0,
        player_total,
        dealer_total,
        status: BLACKJACK_SETTLED,
    });
    settle_blackjack_jason(
        session,
        house,
        revenue,
        player_total,
        dealer_total,
        result,
        ctx,
    );
}

entry fun forfeit_jason_blackjack(
    session: JasonBlackjackSession,
    house: &mut JasonHouse,
    ctx: &mut TxContext,
) {
    assert!(session.player == tx_context::sender(ctx), E_INVALID_STAKE);
    assert!(session.status == BLACKJACK_ACTIVE, E_INVALID_STAKE);
    assert!(
        wager_house_id(&session.id, object::uid_to_inner(&house.id))
            == object::uid_to_inner(&house.id),
        E_INVALID_HOUSE,
    );
    let mut session = session;
    let fallback_reserve = blackjack_reserve(session.wager);
    let (house_id, reserve, reserve_tracked) = take_wager_metadata(
        &mut session.id,
        object::uid_to_inner(&house.id),
        fallback_reserve,
    );
    let JasonBlackjackSession {
        id,
        player,
        stake,
        wager,
        player_cards,
        dealer_cards,
        status: _,
    } = session;
    assert!(house_id == object::uid_to_inner(&house.id), E_INVALID_HOUSE);
    if (reserve_tracked) {
        assert!(reserve <= locked_reserve(&house.id), E_INSUFFICIENT_VAULT);
        release_locked_reserve(&mut house.id, reserve);
    };
    let result = BLACKJACK_RESULT_FORFEIT;
    let session_id = object::uid_to_inner(&id);
    balance::join(&mut house.vault, stake);
    house.round = house.round + 1;
    object::delete(id);
    event::emit(BlackjackSettledEvent {
        session_id,
        player,
        stake: wager,
        player_total: blackjack_hand_total(&player_cards),
        dealer_total: blackjack_hand_total(&dealer_cards),
        result,
        payout: 0,
        fee: 0,
        round: house.round,
    });
    event::emit(BlackjackSettlementCardsEvent {
        session_id,
        player,
        player_cards,
        dealer_cards,
    });
}

/// The pre-upgrade entry point is intentionally disabled. Keeping this
/// signature prevents callers from using the old no-fee path after upgrade.
entry fun play(
    _house: &mut House,
    _randomness: &Random,
    _game: u8,
    _target: u8,
    _above: bool,
    _stake: Coin<SUI>,
    _ctx: &mut TxContext,
) {
    abort E_PAUSED
}

/// The legacy direct-payout entry point is intentionally disabled. Keeping the
/// signature prevents callers from using the old wallet-previewable path after
/// upgrade; use play_sui_round_claimable or commit_sui_round instead.
entry fun play_with_revenue(
    _house: &mut House,
    _revenue: &RevenueConfig,
    _randomness: &Random,
    _game: u8,
    _target: u8,
    _above: bool,
    _stake: Coin<SUI>,
    _ctx: &mut TxContext,
) {
    abort E_PAUSED
}

/// Keep the published one-transaction ABI, but fail closed: the simulated
/// outcome and payout must never be exposed before a player can choose to sign.
entry fun play_sui_round_claimable(
    _house: &mut House,
    _revenue: &RevenueConfig,
    _game: u8,
    _target: u8,
    _above: bool,
    _stake: Coin<SUI>,
    _randomness: &Random,
    _ctx: &mut TxContext,
) {
    abort E_PAUSED
}

/// JASON one-transaction play remains callable only to abort consistently.
entry fun play_jason_round_claimable(
    _house: &mut JasonHouse,
    _revenue: &RevenueConfig,
    _game: u8,
    _target: u8,
    _above: bool,
    _stake: Coin<SUIPUMP>,
    _randomness: &Random,
    _ctx: &mut TxContext,
) {
    abort E_PAUSED
}

/// Commit a SUI wager without resolving it. The stake is moved into an owned
/// commitment object and cannot be recovered by rejecting a later reveal.
entry fun commit_sui_round(
    house: &mut House,
    revenue: &RevenueConfig,
    game: u8,
    target: u8,
    above: bool,
    stake: Coin<SUI>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    assert!(!house.paused, E_PAUSED);
    assert!(
        revenue.recipient == REVENUE_RECIPIENT && revenue.fee_bps == REVENUE_FEE_BPS,
        E_INVALID_REVENUE_CONFIG,
    );
    let amount = coin::value(&stake);
    assert!(amount >= house.min_bet && amount <= house.max_bet, E_INVALID_STAKE);
    validate_round(game, target, above, house.max_payout_bps);
    let fee = amount * revenue.fee_bps / BASIS_POINTS;
    assert!(fee > 0, E_INVALID_STAKE);
    let worst_case = worst_case_payout_bps(game, target, above, house.max_payout_bps);
    let reserve = amount * worst_case / 100 + fee;
    assert!(
        balance::value(&house.vault) >= locked_reserve(&house.id) + reserve,
        E_INSUFFICIENT_VAULT,
    );
    add_locked_reserve(&mut house.id, reserve);

    let player = tx_context::sender(ctx);
    let mut commitment = RoundCommitment<SUI> {
        id: object::new(ctx),
        player,
        stake: coin::into_balance(stake),
        wager: amount,
        game,
        target,
        above,
        max_payout_bps: house.max_payout_bps,
        reveal_deadline_ms: clock::timestamp_ms(clock) + ROUND_REVEAL_WINDOW_MS,
    };
    store_wager_metadata(&mut commitment.id, object::uid_to_inner(&house.id), reserve);
    let commitment_id = object::uid_to_inner(&commitment.id);
    event::emit(RoundCommittedEvent {
        commitment_id,
        player,
        game,
        stake: amount,
        reveal_deadline_ms: commitment.reveal_deadline_ms,
    });
    transfer::transfer(commitment, player);
}

/// Preserve the published reveal name as a fail-closed compatibility stub.
/// The transaction-only target below is used after a compatible upgrade.
entry fun reveal_sui_round(
    _commitment: RoundCommitment<SUI>,
    _house: &mut House,
    _revenue: &RevenueConfig,
    _randomness: &Random,
    _clock: &Clock,
    _ctx: &mut TxContext,
) {
    abort E_PAUSED
}

/// Reveal and settle a previously committed SUI wager through a direct
/// transaction target, not a composable public function.
entry fun reveal_sui_round_safe(
    commitment: RoundCommitment<SUI>,
    house: &mut House,
    revenue: &RevenueConfig,
    randomness: &Random,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    assert!(commitment.player == tx_context::sender(ctx), E_INVALID_STAKE);
    assert!(clock::timestamp_ms(clock) <= commitment.reveal_deadline_ms, E_INVALID_STAKE);
    assert!(
        revenue.recipient == REVENUE_RECIPIENT && revenue.fee_bps == REVENUE_FEE_BPS,
        E_INVALID_REVENUE_CONFIG,
    );
    settle_sui_commitment(commitment, house, revenue, randomness, ctx);
}

/// Claim a previously revealed SUI payout. This is deliberately separate from
/// reveal so the wallet cannot preview a winning token transfer before reveal
/// approval is complete.
entry fun claim_sui_payout(
    payout: RoundPayout<SUI>,
    ctx: &mut TxContext,
) {
    let RoundPayout {
        id,
        player,
        amount: _,
        payout,
    } = payout;
    assert!(player == tx_context::sender(ctx), E_INVALID_STAKE);
    object::delete(id);
    transfer::public_transfer(coin::from_balance(payout, ctx), player);
}

/// Expire a SUI commitment after its reveal window. Anyone may call this, so a
/// player cannot preserve an option to selectively reveal a losing preview.
entry fun expire_sui_round(
    commitment: RoundCommitment<SUI>,
    house: &mut House,
    revenue: &RevenueConfig,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    assert!(clock::timestamp_ms(clock) > commitment.reveal_deadline_ms, E_INVALID_STAKE);
    assert!(
        revenue.recipient == REVENUE_RECIPIENT && revenue.fee_bps == REVENUE_FEE_BPS,
        E_INVALID_REVENUE_CONFIG,
    );
    let mut commitment = commitment;
    let fallback_reserve = legacy_round_reserve(
        commitment.wager,
        commitment.game,
        commitment.target,
        commitment.above,
        commitment.max_payout_bps,
    );
    let (house_id, reserve, reserve_tracked) = take_wager_metadata(
        &mut commitment.id,
        object::uid_to_inner(&house.id),
        fallback_reserve,
    );
    let RoundCommitment {
        id,
        player,
        stake,
        wager,
        game,
        target: _,
        above: _,
        max_payout_bps: _,
        reveal_deadline_ms: _,
    } = commitment;
    assert!(house_id == object::uid_to_inner(&house.id), E_INVALID_HOUSE);
    if (reserve_tracked) {
        assert!(reserve <= locked_reserve(&house.id), E_INSUFFICIENT_VAULT);
        release_locked_reserve(&mut house.id, reserve);
    };
    let fee = wager * revenue.fee_bps / BASIS_POINTS;
    balance::join(&mut house.vault, stake);
    let vault_value = balance::value(&house.vault);
    let locked = locked_reserve(&house.id);
    assert!(vault_value >= locked && fee <= vault_value - locked, E_INSUFFICIENT_VAULT);
    house.round = house.round + 1;
    let revenue_coin = coin::from_balance(balance::split(&mut house.vault, fee), ctx);
    transfer::public_transfer(revenue_coin, revenue.recipient);
    let commitment_id = object::uid_to_inner(&id);
    object::delete(id);
    event::emit(RoundExpiredEvent {
        commitment_id,
        player,
        game,
        stake: wager,
        round: house.round,
    });
    event::emit(PlayEvent {
        player,
        game,
        outcome: 0,
        stake: wager,
        payout: 0,
        won: false,
        round: house.round,
    });
    event::emit(RevenueEvent {
        player,
        recipient: revenue.recipient,
        game,
        stake: wager,
        fee,
        round: house.round,
    });
}

/// Commit a JASON wager without resolving it. This mirrors the SUI path while
/// keeping the coin type explicit.
entry fun commit_jason_round(
    house: &mut JasonHouse,
    revenue: &RevenueConfig,
    game: u8,
    target: u8,
    above: bool,
    stake: Coin<SUIPUMP>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    assert!(!house.paused, E_PAUSED);
    assert!(
        revenue.recipient == REVENUE_RECIPIENT && revenue.fee_bps == REVENUE_FEE_BPS,
        E_INVALID_REVENUE_CONFIG,
    );
    let amount = coin::value(&stake);
    assert!(amount >= house.min_bet && amount <= house.max_bet, E_INVALID_STAKE);
    validate_round(game, target, above, house.max_payout_bps);
    let fee = amount * revenue.fee_bps / BASIS_POINTS;
    assert!(fee > 0, E_INVALID_STAKE);
    let worst_case = worst_case_payout_bps(game, target, above, house.max_payout_bps);
    let reserve = amount * worst_case / 100 + fee;
    assert!(
        balance::value(&house.vault) >= locked_reserve(&house.id) + reserve,
        E_INSUFFICIENT_VAULT,
    );
    add_locked_reserve(&mut house.id, reserve);

    let player = tx_context::sender(ctx);
    let mut commitment = RoundCommitment<SUIPUMP> {
        id: object::new(ctx),
        player,
        stake: coin::into_balance(stake),
        wager: amount,
        game,
        target,
        above,
        max_payout_bps: house.max_payout_bps,
        reveal_deadline_ms: clock::timestamp_ms(clock) + ROUND_REVEAL_WINDOW_MS,
    };
    store_wager_metadata(&mut commitment.id, object::uid_to_inner(&house.id), reserve);
    let commitment_id = object::uid_to_inner(&commitment.id);
    event::emit(RoundCommittedEvent {
        commitment_id,
        player,
        game,
        stake: amount,
        reveal_deadline_ms: commitment.reveal_deadline_ms,
    });
    transfer::transfer(commitment, player);
}

/// Preserve the published JASON reveal name as a fail-closed compatibility
/// stub; wallets use the private transaction target below after an upgrade.
entry fun reveal_jason_round(
    _commitment: RoundCommitment<SUIPUMP>,
    _house: &mut JasonHouse,
    _revenue: &RevenueConfig,
    _randomness: &Random,
    _clock: &Clock,
    _ctx: &mut TxContext,
) {
    abort E_PAUSED
}

/// Reveal and settle a previously committed JASON wager through a direct
/// transaction target, not a composable public function.
entry fun reveal_jason_round_safe(
    commitment: RoundCommitment<SUIPUMP>,
    house: &mut JasonHouse,
    revenue: &RevenueConfig,
    randomness: &Random,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    assert!(commitment.player == tx_context::sender(ctx), E_INVALID_STAKE);
    assert!(clock::timestamp_ms(clock) <= commitment.reveal_deadline_ms, E_INVALID_STAKE);
    assert!(
        revenue.recipient == REVENUE_RECIPIENT && revenue.fee_bps == REVENUE_FEE_BPS,
        E_INVALID_REVENUE_CONFIG,
    );
    settle_jason_commitment(commitment, house, revenue, randomness, ctx);
}

/// Claim a previously revealed JASON payout. This is deliberately separate
/// from reveal so the wallet cannot preview a winning token transfer before
/// reveal approval is complete.
entry fun claim_jason_payout(
    payout: RoundPayout<SUIPUMP>,
    ctx: &mut TxContext,
) {
    let RoundPayout {
        id,
        player,
        amount: _,
        payout,
    } = payout;
    assert!(player == tx_context::sender(ctx), E_INVALID_STAKE);
    object::delete(id);
    transfer::public_transfer(coin::from_balance(payout, ctx), player);
}

/// Buy fixed-price cards without including Random in the wallet transaction.
/// The resulting shared round is irreversible before a keeper can draw.
entry fun buy_jason_bingo_cards(
    house: &mut JasonHouse,
    revenue: &RevenueConfig,
    card_count: u64,
    stake: Coin<SUIPUMP>,
    ctx: &mut TxContext,
) {
    assert!(!house.paused, E_PAUSED);
    assert!(jason_bingo_enabled(&house.id), E_BINGO_INVALID_ROUND);
    assert!(
        revenue.recipient == REVENUE_RECIPIENT && revenue.fee_bps == REVENUE_FEE_BPS,
        E_INVALID_REVENUE_CONFIG,
    );
    assert!(
        card_count > 0 && card_count <= BINGO_MAX_CARDS,
        E_BINGO_INVALID_ROUND,
    );
    assert!(
        BINGO_CARD_PRICE >= house.min_bet && BINGO_CARD_PRICE <= house.max_bet,
        E_INVALID_STAKE,
    );
    let amount = coin::value(&stake);
    assert!(amount == card_count * BINGO_CARD_PRICE, E_INVALID_STAKE);
    let fee = amount * revenue.fee_bps / BASIS_POINTS;
    let reserve = amount * BINGO_PAYOUT_BPS / 100 + fee;
    assert!(
        house_has_reserve_room(balance::value(&house.vault), locked_reserve(&house.id), reserve),
        E_INSUFFICIENT_VAULT,
    );
    add_locked_reserve(&mut house.id, reserve);

    let player = tx_context::sender(ctx);
    let round = JasonBingoRound {
        id: object::new(ctx),
        house_id: object::uid_to_inner(&house.id),
        player,
        card_count,
        stake_amount: amount,
        reserve_amount: reserve,
        stake: coin::into_balance(stake),
        payout: balance::zero<SUIPUMP>(),
        phase: BINGO_PENDING,
        card_numbers: vector::empty<u8>(),
        draw_numbers: vector::empty<u8>(),
        card_hits: vector::empty<u8>(),
        winning_cards: vector::empty<u8>(),
        payout_amount: 0,
        fee_amount: fee,
        house_round: 0,
        payout_claimed: false,
    };
    let round_id = object::uid_to_inner(&round.id);
    add_jason_bingo_pending_round(&mut house.id, round_id);
    event::emit(JasonBingoCardsPurchasedEvent {
        round_id,
        house_id: object::uid_to_inner(&house.id),
        player,
        card_count,
        card_price: BINGO_CARD_PRICE,
        stake: amount,
        reserve,
    });
    transfer::share_object(round);
}

/// Settle one committed round with protocol randomness. Only the separately
/// registered Bingo keeper can call this; a player cannot preview and reroll.
entry fun settle_jason_bingo_round(
    round: &mut JasonBingoRound,
    house: &mut JasonHouse,
    revenue: &RevenueConfig,
    keeper: &JasonBingoKeeperCap,
    randomness: &Random,
    ctx: &mut TxContext,
) {
    assert!(round.phase == BINGO_PENDING, E_BINGO_INVALID_ROUND);
    assert!(round.house_id == object::uid_to_inner(&house.id), E_INVALID_HOUSE);
    assert!(
        keeper.house_id == round.house_id
            && keeper.keeper == tx_context::sender(ctx)
            && keeper.keeper == jason_bingo_keeper_address(&house.id)
            && keeper.keeper != round.player,
        E_BINGO_KEEPER,
    );
    assert!(
        revenue.recipient == REVENUE_RECIPIENT && revenue.fee_bps == REVENUE_FEE_BPS,
        E_INVALID_REVENUE_CONFIG,
    );

    let mut generator = random::new_generator(randomness, ctx);
    let cards = generate_jason_bingo_cards(&mut generator, round.card_count);
    let draws = generate_jason_bingo_draw(&mut generator);
    let (hits, winning_cards, winning_count) = score_jason_bingo_cards(&cards, &draws, round.card_count);
    let payout_amount = winning_count * BINGO_CARD_PRICE * BINGO_PAYOUT_BPS / 100;
    let fee = round.stake_amount * REVENUE_FEE_BPS / BASIS_POINTS;
    assert!(fee == round.fee_amount, E_BINGO_INVALID_ROUND);
    assert!(
        payout_amount + fee <= round.reserve_amount,
        E_INSUFFICIENT_VAULT,
    );

    let round_id = object::uid_to_inner(&round.id);
    assert!(
        locked_reserve(&house.id) >= round.reserve_amount,
        E_INSUFFICIENT_VAULT,
    );
    release_locked_reserve(&mut house.id, round.reserve_amount);
    balance::join(&mut house.vault, balance::withdraw_all(&mut round.stake));
    assert!(
        balance::value(&house.vault) >= payout_amount + fee,
        E_INSUFFICIENT_VAULT,
    );
    if (fee > 0) {
        transfer::public_transfer(
            coin::from_balance(balance::split(&mut house.vault, fee), ctx),
            revenue.recipient,
        );
    };
    if (payout_amount > 0) {
        balance::join(&mut round.payout, balance::split(&mut house.vault, payout_amount));
    };
    house.round = house.round + 1;
    round.card_numbers = cards;
    round.draw_numbers = draws;
    round.card_hits = hits;
    round.winning_cards = winning_cards;
    round.payout_amount = payout_amount;
    round.fee_amount = fee;
    round.house_round = house.round;
    round.phase = BINGO_SETTLED;
    remove_jason_bingo_pending_round(&mut house.id, round_id);

    event::emit(PlayEvent {
        player: round.player,
        game: GAME_BINGO,
        outcome: winning_count,
        stake: round.stake_amount,
        payout: payout_amount,
        won: winning_count > 0,
        round: house.round,
    });
    event::emit(RevenueEvent {
        player: round.player,
        recipient: revenue.recipient,
        game: GAME_BINGO,
        stake: round.stake_amount,
        fee,
        round: house.round,
    });
    event::emit(JasonBingoRoundSettledEvent {
        round_id,
        player: round.player,
        card_count: round.card_count,
        winning_count,
        stake: round.stake_amount,
        payout: payout_amount,
        fee,
        round: house.round,
    });
}

/// Claim only a confirmed result; the random settlement itself never transfers
/// the payout into the buyer's wallet.
entry fun claim_jason_bingo_payout(round: &mut JasonBingoRound, ctx: &mut TxContext) {
    assert!(round.phase == BINGO_SETTLED, E_BINGO_INVALID_ROUND);
    assert!(round.player == tx_context::sender(ctx), E_INVALID_STAKE);
    assert!(!round.payout_claimed && round.payout_amount > 0, E_BINGO_ALREADY_CLAIMED);
    round.payout_claimed = true;
    transfer::public_transfer(
        coin::from_balance(balance::withdraw_all(&mut round.payout), ctx),
        round.player,
    );
    event::emit(JasonBingoPayoutClaimedEvent {
        round_id: object::uid_to_inner(&round.id),
        player: round.player,
        amount: round.payout_amount,
    });
}

/// Expire a JASON commitment after its reveal window. Expiry is permissionless
/// and settles the locked stake as a loss.
entry fun expire_jason_round(
    commitment: RoundCommitment<SUIPUMP>,
    house: &mut JasonHouse,
    revenue: &RevenueConfig,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    assert!(clock::timestamp_ms(clock) > commitment.reveal_deadline_ms, E_INVALID_STAKE);
    assert!(
        revenue.recipient == REVENUE_RECIPIENT && revenue.fee_bps == REVENUE_FEE_BPS,
        E_INVALID_REVENUE_CONFIG,
    );
    let mut commitment = commitment;
    let fallback_reserve = legacy_round_reserve(
        commitment.wager,
        commitment.game,
        commitment.target,
        commitment.above,
        commitment.max_payout_bps,
    );
    let (house_id, reserve, reserve_tracked) = take_wager_metadata(
        &mut commitment.id,
        object::uid_to_inner(&house.id),
        fallback_reserve,
    );
    let RoundCommitment {
        id,
        player,
        stake,
        wager,
        game,
        target: _,
        above: _,
        max_payout_bps: _,
        reveal_deadline_ms: _,
    } = commitment;
    assert!(house_id == object::uid_to_inner(&house.id), E_INVALID_HOUSE);
    if (reserve_tracked) {
        assert!(reserve <= locked_reserve(&house.id), E_INSUFFICIENT_VAULT);
        release_locked_reserve(&mut house.id, reserve);
    };
    let fee = wager * revenue.fee_bps / BASIS_POINTS;
    balance::join(&mut house.vault, stake);
    let vault_value = balance::value(&house.vault);
    let locked = locked_reserve(&house.id);
    assert!(vault_value >= locked && fee <= vault_value - locked, E_INSUFFICIENT_VAULT);
    house.round = house.round + 1;
    let revenue_coin = coin::from_balance(balance::split(&mut house.vault, fee), ctx);
    transfer::public_transfer(revenue_coin, revenue.recipient);
    let commitment_id = object::uid_to_inner(&id);
    object::delete(id);
    event::emit(RoundExpiredEvent {
        commitment_id,
        player,
        game,
        stake: wager,
        round: house.round,
    });
    event::emit(PlayEvent {
        player,
        game,
        outcome: 0,
        stake: wager,
        payout: 0,
        won: false,
        round: house.round,
    });
    event::emit(RevenueEvent {
        player,
        recipient: revenue.recipient,
        game,
        stake: wager,
        fee,
        round: house.round,
    });
}

fun validate_round(game: u8, target: u8, _above: bool, max_payout_bps: u64) {
    // Paid Bingo uses its own committed-card path. Never route it through the
    // legacy one-number resolver, even if a client calls the generic ABI.
    assert!(game <= GAME_DUCK_RACE && game != GAME_BINGO, E_GAME_NOT_SUPPORTED);
    if (game == GAME_DICE) {
        assert!(target >= 5 && target <= 95, E_INVALID_TARGET);
    } else if (game == GAME_PLINKO) {
        assert!(target <= 2, E_INVALID_TARGET);
        assert!(max_payout_bps >= PLINKO_MAX_PAYOUT_BPS, E_INVALID_LIMITS);
    } else if (game == GAME_COINFLIP || game == GAME_HILO || game == GAME_BACCARAT) {
        assert!(target <= 1, E_INVALID_TARGET);
    } else if (game == GAME_RPS) {
        assert!(target <= 2, E_INVALID_TARGET);
    } else if (game == GAME_LIMBO || game == GAME_RANGE) {
        assert!(target >= 2 && target <= 50, E_INVALID_TARGET);
    } else if (game == GAME_MINES) {
        assert!(target <= 99, E_INVALID_TARGET);
        assert!(max_payout_bps >= MINES_FIXED_PAYOUT_BPS, E_INVALID_LIMITS);
    } else if (game == GAME_TOWER) {
        assert!(target <= 2, E_INVALID_TARGET);
    } else if (game == GAME_KENO) {
        assert!(target <= 9, E_INVALID_TARGET);
    } else if (game == GAME_CRASH) {
        assert!(target >= 2 && target <= 5, E_INVALID_TARGET);
    } else if (game == GAME_SIC_BO || game == GAME_CASINO_WAR || game == GAME_DRAGON_TIGER) {
        assert!(target <= 1, E_INVALID_TARGET);
    } else if (game == GAME_CRAPS) {
        assert!(target == 0, E_INVALID_TARGET);
    } else if (game == GAME_DARTS) {
        assert!(target <= 3, E_INVALID_TARGET);
    } else if (game == GAME_THREE_DOORS) {
        assert!(target <= 2, E_INVALID_TARGET);
    } else if (game == GAME_TEDDY_PICKER) {
        assert!(target <= 3, E_INVALID_TARGET);
        assert!(max_payout_bps >= TEDDY_MAX_PAYOUT_BPS, E_INVALID_LIMITS);
    } else if (game == GAME_DUCK_RACE) {
        assert!(target <= 3, E_INVALID_TARGET);
    };
    if (game >= GAME_CRASH) {
        assert!(
            house_pack_payout_cap_sufficient(game, target, max_payout_bps),
            E_INVALID_LIMITS,
        );
    };
}

fun house_pack_required_payout_bps(game: u8, target: u8): u64 {
    if (game == GAME_CRASH) {
        (target as u64) * 95
    } else if (game == GAME_SIC_BO) {
        SIC_BO_PAYOUT_BPS
    } else if (game == GAME_CRAPS) {
        CRAPS_PASS_PAYOUT_BPS
    } else if (game == GAME_CASINO_WAR || game == GAME_DRAGON_TIGER) {
        RANK_DUEL_PAYOUT_BPS
    } else if (game == GAME_BINGO) {
        BINGO_PAYOUT_BPS
    } else if (game == GAME_DARTS) {
        DARTS_PAYOUT_BPS
    } else if (game == GAME_THREE_DOORS) {
        THREE_DOORS_PAYOUT_BPS
    } else if (game == GAME_TEDDY_PICKER) {
        TEDDY_MAX_PAYOUT_BPS
    } else if (game == GAME_DUCK_RACE) {
        DUCK_RACE_PAYOUT_BPS
    } else {
        0
    }
}

fun house_pack_payout_cap_sufficient(game: u8, target: u8, max_payout_bps: u64): bool {
    max_payout_bps >= house_pack_required_payout_bps(game, target)
}

fun house_has_reserve_room(vault: u64, locked: u64, requested: u64): bool {
    if (vault < locked) {
        false
    } else {
        requested <= vault - locked
    }
}

fun settle_sui_commitment(
    commitment: RoundCommitment<SUI>,
    house: &mut House,
    revenue: &RevenueConfig,
    randomness: &Random,
    ctx: &mut TxContext,
) {
    let mut commitment = commitment;
    let fallback_reserve = legacy_round_reserve(
        commitment.wager,
        commitment.game,
        commitment.target,
        commitment.above,
        commitment.max_payout_bps,
    );
    let (house_id, reserve, reserve_tracked) = take_wager_metadata(
        &mut commitment.id,
        object::uid_to_inner(&house.id),
        fallback_reserve,
    );
    let RoundCommitment {
        id,
        player,
        stake,
        wager,
        game,
        target,
        above,
        max_payout_bps,
        reveal_deadline_ms: _,
    } = commitment;
    assert!(house_id == object::uid_to_inner(&house.id), E_INVALID_HOUSE);
    let mut generator = random::new_generator(randomness, ctx);
    let (outcome, won, payout_bps) = resolve_round(&mut generator, game, target, above);
    let payout_bps = if (payout_bps > max_payout_bps) {
        max_payout_bps
    } else {
        payout_bps
    };
    let payout = if (won) { wager * payout_bps / 100 } else { 0 };
    let fee = wager * revenue.fee_bps / BASIS_POINTS;
    assert!(payout <= reserve && fee <= reserve - payout, E_INSUFFICIENT_VAULT);
    if (reserve_tracked) {
        assert!(reserve <= locked_reserve(&house.id), E_INSUFFICIENT_VAULT);
        release_locked_reserve(&mut house.id, reserve);
    };
    balance::join(&mut house.vault, stake);
    let vault_value = balance::value(&house.vault);
    assert!(payout <= vault_value && fee <= vault_value - payout, E_INSUFFICIENT_VAULT);
    house.round = house.round + 1;
    if (payout > 0) {
        let payout_uid = object::new(ctx);
        let payout_id = object::uid_to_inner(&payout_uid);
        let payout_balance = balance::split(&mut house.vault, payout);
        transfer::transfer(RoundPayout {
            id: payout_uid,
            player,
            amount: payout,
            payout: payout_balance,
        }, player);
        event::emit(RoundPayoutCreatedEvent {
            payout_id,
            player,
            amount: payout,
            round: house.round,
        });
    };
    let revenue_coin = coin::from_balance(balance::split(&mut house.vault, fee), ctx);
    transfer::public_transfer(revenue_coin, revenue.recipient);
    let commitment_id = object::uid_to_inner(&id);
    object::delete(id);
    event::emit(PlayEvent {
        player,
        game,
        outcome,
        stake: wager,
        payout,
        won,
        round: house.round,
    });
    event::emit(RevenueEvent {
        player,
        recipient: revenue.recipient,
        game,
        stake: wager,
        fee,
        round: house.round,
    });
    event::emit(RoundRevealedEvent {
        commitment_id,
        player,
        game,
        outcome,
        stake: wager,
        payout,
        won,
        round: house.round,
    });
}

fun settle_jason_commitment(
    commitment: RoundCommitment<SUIPUMP>,
    house: &mut JasonHouse,
    revenue: &RevenueConfig,
    randomness: &Random,
    ctx: &mut TxContext,
) {
    let mut commitment = commitment;
    let fallback_reserve = legacy_round_reserve(
        commitment.wager,
        commitment.game,
        commitment.target,
        commitment.above,
        commitment.max_payout_bps,
    );
    let (house_id, reserve, reserve_tracked) = take_wager_metadata(
        &mut commitment.id,
        object::uid_to_inner(&house.id),
        fallback_reserve,
    );
    let RoundCommitment {
        id,
        player,
        stake,
        wager,
        game,
        target,
        above,
        max_payout_bps,
        reveal_deadline_ms: _,
    } = commitment;
    assert!(house_id == object::uid_to_inner(&house.id), E_INVALID_HOUSE);
    let mut generator = random::new_generator(randomness, ctx);
    let (outcome, won, payout_bps) = resolve_round(&mut generator, game, target, above);
    let payout_bps = if (payout_bps > max_payout_bps) {
        max_payout_bps
    } else {
        payout_bps
    };
    let payout = if (won) { wager * payout_bps / 100 } else { 0 };
    let fee = wager * revenue.fee_bps / BASIS_POINTS;
    assert!(payout <= reserve && fee <= reserve - payout, E_INSUFFICIENT_VAULT);
    if (reserve_tracked) {
        assert!(reserve <= locked_reserve(&house.id), E_INSUFFICIENT_VAULT);
        release_locked_reserve(&mut house.id, reserve);
    };
    balance::join(&mut house.vault, stake);
    let vault_value = balance::value(&house.vault);
    assert!(payout <= vault_value && fee <= vault_value - payout, E_INSUFFICIENT_VAULT);
    house.round = house.round + 1;
    if (payout > 0) {
        let payout_uid = object::new(ctx);
        let payout_id = object::uid_to_inner(&payout_uid);
        let payout_balance = balance::split(&mut house.vault, payout);
        transfer::transfer(RoundPayout {
            id: payout_uid,
            player,
            amount: payout,
            payout: payout_balance,
        }, player);
        event::emit(RoundPayoutCreatedEvent {
            payout_id,
            player,
            amount: payout,
            round: house.round,
        });
    };
    let revenue_coin = coin::from_balance(balance::split(&mut house.vault, fee), ctx);
    transfer::public_transfer(revenue_coin, revenue.recipient);
    let commitment_id = object::uid_to_inner(&id);
    object::delete(id);
    event::emit(PlayEvent {
        player,
        game,
        outcome,
        stake: wager,
        payout,
        won,
        round: house.round,
    });
    event::emit(RevenueEvent {
        player,
        recipient: revenue.recipient,
        game,
        stake: wager,
        fee,
        round: house.round,
    });
    event::emit(RoundRevealedEvent {
        commitment_id,
        player,
        game,
        outcome,
        stake: wager,
        payout,
        won,
        round: house.round,
    });
}

fun empty_jason_blackjack_table_v2_seat(): JasonBlackjackTableV2Seat {
    JasonBlackjackTableV2Seat {
        occupied: false,
        ready: false,
        player: @0x0,
        stake: balance::zero<SUIPUMP>(),
        wager: 0,
        player_cards: vector::empty<u8>(),
        status: BLACKJACK_TABLE_SEAT_SETTLED,
        result: BLACKJACK_RESULT_LOSS,
        payout: 0,
        fee: 0,
        action_seq: 0,
        timed_out: false,
    }
}

fun first_v2_active_seat(table: &JasonBlackjackTableV2): u8 {
    let mut index = 0u64;
    while (index < BLACKJACK_TABLE_MAX_SEATS) {
        let seat = vector::borrow(&table.seats, index);
        if (seat.occupied && seat.status == BLACKJACK_TABLE_SEAT_ACTIVE) {
            return index as u8
        };
        index = index + 1;
    };
    BLACKJACK_TABLE_V2_NO_TURN
}

fun next_v2_active_seat(table: &JasonBlackjackTableV2, current: u8): u8 {
    let mut offset = 1u64;
    while (offset <= BLACKJACK_TABLE_MAX_SEATS) {
        let index = ((current as u64 + offset) % BLACKJACK_TABLE_MAX_SEATS);
        let seat = vector::borrow(&table.seats, index);
        if (seat.occupied && seat.status == BLACKJACK_TABLE_SEAT_ACTIVE) {
            return index as u8
        };
        offset = offset + 1;
    };
    BLACKJACK_TABLE_V2_NO_TURN
}

fun all_v2_seats_settled(table: &JasonBlackjackTableV2): bool {
    let mut index = 0u64;
    let mut occupied = 0u64;
    while (index < BLACKJACK_TABLE_MAX_SEATS) {
        let seat = vector::borrow(&table.seats, index);
        if (seat.occupied) {
            occupied = occupied + 1;
            if (seat.status != BLACKJACK_TABLE_SEAT_SETTLED) {
                return false
            };
        };
        index = index + 1;
    };
    occupied > 0
}

fun advance_v2_turn(table: &mut JasonBlackjackTableV2, now_ms: u64) {
    let next = next_v2_active_seat(table, table.turn_seat);
    table.turn_seat = next;
    table.turn_deadline_ms = if (next == BLACKJACK_TABLE_V2_NO_TURN) {
        0
    } else {
        now_ms + BLACKJACK_TABLE_V2_TURN_MS
    };
}

/// Create a new versioned shared six-seat JASON Blackjack table. The creator
/// becomes the host and the lobby has a public expiry so joined wagers cannot
/// be trapped by an abandoned host.
entry fun create_jason_blackjack_table_v2(
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let now_ms = clock::timestamp_ms(clock);
    let host = tx_context::sender(ctx);
    let mut seats = vector::empty<JasonBlackjackTableV2Seat>();
    let mut index = 0u64;
    while (index < BLACKJACK_TABLE_MAX_SEATS) {
        vector::push_back(&mut seats, empty_jason_blackjack_table_v2_seat());
        index = index + 1;
    };
    let table = JasonBlackjackTableV2 {
        id: object::new(ctx),
        schema_version: BLACKJACK_TABLE_V2_SCHEMA,
        host,
        phase: BLACKJACK_TABLE_V2_LOBBY,
        round: 0,
        action_seq: 0,
        turn_seat: BLACKJACK_TABLE_V2_NO_TURN,
        turn_deadline_ms: 0,
        lobby_deadline_ms: now_ms + BLACKJACK_TABLE_V2_LOBBY_MS,
        dealer_cards: vector::empty<u8>(),
        dealer_resolved: false,
        seats,
    };
    let table_id = object::uid_to_inner(&table.id);
    event::emit(JasonBlackjackTableV2CreatedEvent {
        table_id,
        schema_version: BLACKJACK_TABLE_V2_SCHEMA,
        host,
        lobby_deadline_ms: table.lobby_deadline_ms,
    });
    transfer::share_object(table);
}

/// Join the first empty V2 seat with an exact JASON wager. Wagers remain in
/// the table until the round settles or a lobby cancellation refunds them.
entry fun join_jason_blackjack_table_v2(
    table: &mut JasonBlackjackTableV2,
    house: &JasonHouse,
    revenue: &RevenueConfig,
    stake: Coin<SUIPUMP>,
    ctx: &mut TxContext,
) {
    let player = tx_context::sender(ctx);
    assert!(table.schema_version == BLACKJACK_TABLE_V2_SCHEMA, E_TABLE_NOT_AVAILABLE);
    assert!(table.phase == BLACKJACK_TABLE_V2_LOBBY, E_TABLE_NOT_AVAILABLE);
    assert!(!house.paused, E_PAUSED);
    assert!(
        revenue.recipient == REVENUE_RECIPIENT && revenue.fee_bps == REVENUE_FEE_BPS,
        E_INVALID_REVENUE_CONFIG,
    );
    let mut seat_index = BLACKJACK_TABLE_MAX_SEATS;
    let mut index = 0u64;
    while (index < BLACKJACK_TABLE_MAX_SEATS) {
        let seat = vector::borrow(&table.seats, index);
        if (!seat.occupied && seat_index == BLACKJACK_TABLE_MAX_SEATS) {
            seat_index = index;
        };
        if (seat.occupied) {
            assert!(seat.player != player, E_TABLE_NOT_AVAILABLE);
        };
        index = index + 1;
    };
    assert!(seat_index < BLACKJACK_TABLE_MAX_SEATS, E_TABLE_NOT_AVAILABLE);
    let amount = coin::value(&stake);
    assert!(amount >= house.min_bet && amount <= house.max_bet, E_INVALID_STAKE);
    let fee = amount * revenue.fee_bps / BASIS_POINTS;
    assert!(fee > 0, E_INVALID_STAKE);
    assert!(
        balance::value(&house.vault) >= amount * BLACKJACK_NATURAL_PAYOUT_BPS / 100 + fee,
        E_INSUFFICIENT_VAULT,
    );
    {
        let seat = vector::borrow_mut(&mut table.seats, seat_index);
        seat.occupied = true;
        seat.ready = false;
        seat.player = player;
        balance::join(&mut seat.stake, coin::into_balance(stake));
        seat.wager = amount;
        seat.status = BLACKJACK_TABLE_SEAT_ACTIVE;
        seat.result = BLACKJACK_RESULT_LOSS;
        seat.payout = 0;
        seat.fee = 0;
        seat.action_seq = 0;
        seat.timed_out = false;
    };
    table.action_seq = table.action_seq + 1;
    {
        let seat = vector::borrow_mut(&mut table.seats, seat_index);
        seat.action_seq = table.action_seq;
    };
    event::emit(JasonBlackjackTableV2JoinedEvent {
        table_id: object::uid_to_inner(&table.id),
        schema_version: table.schema_version,
        round: table.round,
        action_seq: table.action_seq,
        seat: seat_index as u8,
        player,
        stake: amount,
    });
}

/// Mark a joined seat ready or unready before the host starts the deal.
entry fun set_jason_blackjack_table_v2_ready(
    table: &mut JasonBlackjackTableV2,
    ready: bool,
    ctx: &mut TxContext,
) {
    let player = tx_context::sender(ctx);
    assert!(table.schema_version == BLACKJACK_TABLE_V2_SCHEMA, E_TABLE_NOT_AVAILABLE);
    assert!(table.phase == BLACKJACK_TABLE_V2_LOBBY, E_TABLE_NOT_AVAILABLE);
    let mut index = 0u64;
    let mut found = false;
    while (index < BLACKJACK_TABLE_MAX_SEATS) {
        let seat = vector::borrow(&table.seats, index);
        if (seat.occupied && seat.player == player) {
            found = true;
        };
        index = index + 1;
    };
    assert!(found, E_TABLE_INVALID_SEAT);
    index = 0;
    while (index < BLACKJACK_TABLE_MAX_SEATS) {
        let belongs_to_player = {
            let seat = vector::borrow(&table.seats, index);
            seat.occupied && seat.player == player
        };
        if (belongs_to_player) {
            {
                let seat = vector::borrow_mut(&mut table.seats, index);
                seat.ready = ready;
            };
            table.action_seq = table.action_seq + 1;
            event::emit(JasonBlackjackTableV2ReadyEvent {
                table_id: object::uid_to_inner(&table.id),
                schema_version: table.schema_version,
                round: table.round,
                action_seq: table.action_seq,
                seat: index as u8,
                player,
                ready,
            });
            return
        };
        index = index + 1;
    };
}

/// Transfer lobby host authority to another occupied player.
entry fun transfer_jason_blackjack_table_v2_host(
    table: &mut JasonBlackjackTableV2,
    new_host: address,
    ctx: &mut TxContext,
) {
    let sender = tx_context::sender(ctx);
    assert!(table.schema_version == BLACKJACK_TABLE_V2_SCHEMA, E_TABLE_NOT_AVAILABLE);
    assert!(table.phase == BLACKJACK_TABLE_V2_LOBBY, E_TABLE_NOT_AVAILABLE);
    assert!(sender == table.host, E_TABLE_NOT_HOST);
    assert!(new_host != @0x0, E_TABLE_INVALID_SEAT);
    let mut found = false;
    let mut index = 0u64;
    while (index < BLACKJACK_TABLE_MAX_SEATS) {
        let seat = vector::borrow(&table.seats, index);
        if (seat.occupied && seat.player == new_host) {
            found = true;
        };
        index = index + 1;
    };
    assert!(found, E_TABLE_INVALID_SEAT);
    table.host = new_host;
    table.action_seq = table.action_seq + 1;
    event::emit(JasonBlackjackTableV2HostTransferredEvent {
        table_id: object::uid_to_inner(&table.id),
        schema_version: table.schema_version,
        round: table.round,
        action_seq: table.action_seq,
        old_host: sender,
        new_host,
    });
}

/// Start a V2 round after at least one joined player has explicitly marked
/// themselves ready. The first occupied seat receives the first turn.
entry fun start_jason_blackjack_table_v2(
    table: &mut JasonBlackjackTableV2,
    house: &JasonHouse,
    revenue: &RevenueConfig,
    randomness: &Random,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let sender = tx_context::sender(ctx);
    assert!(table.schema_version == BLACKJACK_TABLE_V2_SCHEMA, E_TABLE_NOT_AVAILABLE);
    assert!(table.phase == BLACKJACK_TABLE_V2_LOBBY, E_TABLE_NOT_AVAILABLE);
    assert!(sender == table.host, E_TABLE_NOT_HOST);
    assert!(!house.paused, E_PAUSED);
    assert!(
        revenue.recipient == REVENUE_RECIPIENT && revenue.fee_bps == REVENUE_FEE_BPS,
        E_INVALID_REVENUE_CONFIG,
    );
    let mut occupied_count = 0u64;
    let mut required_liquidity = 0u64;
    let mut index = 0u64;
    while (index < BLACKJACK_TABLE_MAX_SEATS) {
        let seat = vector::borrow(&table.seats, index);
        if (seat.occupied) {
            occupied_count = occupied_count + 1;
            assert!(seat.ready, E_TABLE_NOT_READY);
            let fee = seat.wager * revenue.fee_bps / BASIS_POINTS;
            required_liquidity = required_liquidity + seat.wager * BLACKJACK_NATURAL_PAYOUT_BPS / 100 + fee;
        };
        index = index + 1;
    };
    assert!(occupied_count >= 1, E_TABLE_NOT_READY);
    assert!(balance::value(&house.vault) >= required_liquidity, E_INSUFFICIENT_VAULT);
    let mut generator = random::new_generator(randomness, ctx);
    vector::push_back(&mut table.dealer_cards, blackjack_draw(&mut generator));
    vector::push_back(&mut table.dealer_cards, blackjack_draw(&mut generator));
    index = 0;
    while (index < BLACKJACK_TABLE_MAX_SEATS) {
        let seat = vector::borrow_mut(&mut table.seats, index);
        if (seat.occupied) {
            vector::push_back(&mut seat.player_cards, blackjack_draw(&mut generator));
            vector::push_back(&mut seat.player_cards, blackjack_draw(&mut generator));
            seat.status = BLACKJACK_TABLE_SEAT_ACTIVE;
        };
        index = index + 1;
    };
    table.phase = BLACKJACK_TABLE_V2_ACTIVE;
    table.round = table.round + 1;
    table.action_seq = table.action_seq + 1;
    table.turn_seat = first_v2_active_seat(table);
    table.turn_deadline_ms = clock::timestamp_ms(clock) + BLACKJACK_TABLE_V2_TURN_MS;
    event::emit(JasonBlackjackTableV2StartedEvent {
        table_id: object::uid_to_inner(&table.id),
        schema_version: table.schema_version,
        round: table.round,
        action_seq: table.action_seq,
        seat_count: occupied_count as u8,
        turn_seat: table.turn_seat,
        turn_deadline_ms: table.turn_deadline_ms,
        dealer_up_card: *vector::borrow(&table.dealer_cards, 0),
    });
}

/// Cancel an unstarted lobby and refund every joined seat. The object remains
/// as a cancelled audit record.
entry fun cancel_jason_blackjack_table_v2(
    table: &mut JasonBlackjackTableV2,
    ctx: &mut TxContext,
) {
    let sender = tx_context::sender(ctx);
    assert!(table.schema_version == BLACKJACK_TABLE_V2_SCHEMA, E_TABLE_NOT_AVAILABLE);
    assert!(table.phase == BLACKJACK_TABLE_V2_LOBBY, E_TABLE_NOT_AVAILABLE);
    assert!(sender == table.host, E_TABLE_NOT_HOST);
    refund_v2_lobby(table, ctx);
    table.phase = BLACKJACK_TABLE_V2_CANCELLED;
    table.action_seq = table.action_seq + 1;
    event::emit(JasonBlackjackTableV2CancelledEvent {
        table_id: object::uid_to_inner(&table.id),
        schema_version: table.schema_version,
        round: table.round,
        action_seq: table.action_seq,
        cancelled_by: sender,
        expired: false,
    });
}

/// Anyone may cancel an abandoned lobby after its on-chain deadline.
entry fun cancel_expired_jason_blackjack_table_v2(
    table: &mut JasonBlackjackTableV2,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let now_ms = clock::timestamp_ms(clock);
    let sender = tx_context::sender(ctx);
    assert!(table.schema_version == BLACKJACK_TABLE_V2_SCHEMA, E_TABLE_NOT_AVAILABLE);
    assert!(table.phase == BLACKJACK_TABLE_V2_LOBBY, E_TABLE_NOT_AVAILABLE);
    assert!(now_ms >= table.lobby_deadline_ms, E_TABLE_NOT_READY);
    refund_v2_lobby(table, ctx);
    table.phase = BLACKJACK_TABLE_V2_CANCELLED;
    table.action_seq = table.action_seq + 1;
    event::emit(JasonBlackjackTableV2CancelledEvent {
        table_id: object::uid_to_inner(&table.id),
        schema_version: table.schema_version,
        round: table.round,
        action_seq: table.action_seq,
        cancelled_by: sender,
        expired: true,
    });
}

fun refund_v2_lobby(table: &mut JasonBlackjackTableV2, ctx: &mut TxContext) {
    let mut index = 0u64;
    while (index < BLACKJACK_TABLE_MAX_SEATS) {
        let seat = vector::borrow_mut(&mut table.seats, index);
        if (seat.occupied) {
            let player = seat.player;
            let held = balance::withdraw_all(&mut seat.stake);
            transfer::public_transfer(coin::from_balance(held, ctx), player);
            seat.occupied = false;
            seat.ready = false;
            seat.player = @0x0;
            seat.wager = 0;
            seat.status = BLACKJACK_TABLE_SEAT_SETTLED;
        };
        index = index + 1;
    };
}

/// Reset a completed round back to the lobby. Payouts have already been
/// transferred, so every player must explicitly join and stake the rematch.
entry fun rematch_jason_blackjack_table_v2(
    table: &mut JasonBlackjackTableV2,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let sender = tx_context::sender(ctx);
    assert!(table.schema_version == BLACKJACK_TABLE_V2_SCHEMA, E_TABLE_NOT_AVAILABLE);
    assert!(table.phase == BLACKJACK_TABLE_V2_COMPLETE, E_TABLE_NOT_AVAILABLE);
    assert!(sender == table.host, E_TABLE_NOT_HOST);
    let mut index = 0u64;
    while (index < BLACKJACK_TABLE_MAX_SEATS) {
        let seat = vector::borrow_mut(&mut table.seats, index);
        seat.occupied = false;
        seat.ready = false;
        seat.player = @0x0;
        seat.wager = 0;
        seat.player_cards = vector::empty<u8>();
        seat.status = BLACKJACK_TABLE_SEAT_SETTLED;
        seat.result = BLACKJACK_RESULT_LOSS;
        seat.payout = 0;
        seat.fee = 0;
        seat.action_seq = 0;
        seat.timed_out = false;
        index = index + 1;
    };
    table.dealer_cards = vector::empty<u8>();
    table.dealer_resolved = false;
    table.phase = BLACKJACK_TABLE_V2_LOBBY;
    table.turn_seat = BLACKJACK_TABLE_V2_NO_TURN;
    table.turn_deadline_ms = 0;
    table.lobby_deadline_ms = clock::timestamp_ms(clock) + BLACKJACK_TABLE_V2_LOBBY_MS;
    table.action_seq = table.action_seq + 1;
    event::emit(JasonBlackjackTableV2RematchEvent {
        table_id: object::uid_to_inner(&table.id),
        schema_version: table.schema_version,
        round: table.round,
        action_seq: table.action_seq,
    });
}

/// Create a shared six-seat JASON Blackjack table. The creator becomes the
/// host and may start the table after players have joined.
entry fun create_jason_blackjack_table(ctx: &mut TxContext) {
    let host = tx_context::sender(ctx);
    let table = JasonBlackjackTable {
        id: object::new(ctx),
        host,
        phase: BLACKJACK_TABLE_LOBBY,
        round: 0,
        dealer_cards: vector::empty<u8>(),
        dealer_resolved: false,
        seats: vector::empty<JasonBlackjackTableSeat>(),
    };
    let table_id = object::uid_to_inner(&table.id);
    event::emit(JasonBlackjackTableCreatedEvent { table_id, host });
    transfer::share_object(table);
}

/// Join a lobby seat with an exact JASON wager. Stakes remain escrowed in the
/// shared table until that seat settles or the host cancels the lobby.
entry fun join_jason_blackjack_table(
    table: &mut JasonBlackjackTable,
    house: &JasonHouse,
    revenue: &RevenueConfig,
    stake: Coin<SUIPUMP>,
    ctx: &mut TxContext,
) {
    let player = tx_context::sender(ctx);
    assert!(table.phase == BLACKJACK_TABLE_LOBBY, E_TABLE_NOT_AVAILABLE);
    assert!(!house.paused, E_PAUSED);
    assert!(
        revenue.recipient == REVENUE_RECIPIENT && revenue.fee_bps == REVENUE_FEE_BPS,
        E_INVALID_REVENUE_CONFIG,
    );
    let seat_index = vector::length(&table.seats);
    assert!(seat_index < BLACKJACK_TABLE_MAX_SEATS, E_TABLE_NOT_AVAILABLE);
    let mut index = 0u64;
    while (index < seat_index) {
        let existing = vector::borrow(&table.seats, index);
        assert!(existing.player != player, E_TABLE_NOT_AVAILABLE);
        index = index + 1;
    };
    let amount = coin::value(&stake);
    assert!(amount >= house.min_bet && amount <= house.max_bet, E_INVALID_STAKE);
    let fee = amount * revenue.fee_bps / BASIS_POINTS;
    assert!(fee > 0, E_INVALID_STAKE);
    assert!(
        balance::value(&house.vault) >= amount * BLACKJACK_NATURAL_PAYOUT_BPS / 100 + fee,
        E_INSUFFICIENT_VAULT,
    );
    vector::push_back(&mut table.seats, JasonBlackjackTableSeat {
        occupied: true,
        player,
        stake: coin::into_balance(stake),
        wager: amount,
        player_cards: vector::empty<u8>(),
        status: BLACKJACK_TABLE_SEAT_ACTIVE,
        result: BLACKJACK_RESULT_LOSS,
        payout: 0,
        fee: 0,
    });
    event::emit(JasonBlackjackTableJoinedEvent {
        table_id: object::uid_to_inner(&table.id),
        round: table.round,
        seat: seat_index as u8,
        player,
        stake: amount,
    });
}

/// The host deals one common dealer hand and two cards to every occupied seat.
/// No player may join after this transition, so the six-seat reserve can be
/// checked atomically before any actions are accepted.
entry fun start_jason_blackjack_table(
    table: &mut JasonBlackjackTable,
    house: &JasonHouse,
    revenue: &RevenueConfig,
    randomness: &Random,
    ctx: &mut TxContext,
) {
    let sender = tx_context::sender(ctx);
    assert!(table.phase == BLACKJACK_TABLE_LOBBY, E_TABLE_NOT_AVAILABLE);
    assert!(sender == table.host, E_TABLE_NOT_HOST);
    assert!(vector::length(&table.seats) > 0, E_TABLE_NOT_READY);
    assert!(!house.paused, E_PAUSED);
    assert!(
        revenue.recipient == REVENUE_RECIPIENT && revenue.fee_bps == REVENUE_FEE_BPS,
        E_INVALID_REVENUE_CONFIG,
    );
    let mut required_liquidity = 0u64;
    let mut index = 0u64;
    let seat_count = vector::length(&table.seats);
    while (index < seat_count) {
        let seat = vector::borrow(&table.seats, index);
        let fee = seat.wager * revenue.fee_bps / BASIS_POINTS;
            required_liquidity = required_liquidity + seat.wager * BLACKJACK_NATURAL_PAYOUT_BPS / 100 + fee;
        index = index + 1;
    };
    assert!(balance::value(&house.vault) >= required_liquidity, E_INSUFFICIENT_VAULT);

    let mut generator = random::new_generator(randomness, ctx);
    vector::push_back(&mut table.dealer_cards, blackjack_draw(&mut generator));
    vector::push_back(&mut table.dealer_cards, blackjack_draw(&mut generator));
    index = 0;
    while (index < seat_count) {
        let seat = vector::borrow_mut(&mut table.seats, index);
        vector::push_back(&mut seat.player_cards, blackjack_draw(&mut generator));
        vector::push_back(&mut seat.player_cards, blackjack_draw(&mut generator));
        seat.status = BLACKJACK_TABLE_SEAT_ACTIVE;
        index = index + 1;
    };
    table.phase = BLACKJACK_TABLE_ACTIVE;
    table.round = table.round + 1;
    event::emit(JasonBlackjackTableStartedEvent {
        table_id: object::uid_to_inner(&table.id),
        round: table.round,
        seat_count: seat_count as u8,
        dealer_up_card: *vector::borrow(&table.dealer_cards, 0),
    });
}

entry fun hit_jason_blackjack_table_v2(
    table: &mut JasonBlackjackTableV2,
    house: &mut JasonHouse,
    revenue: &RevenueConfig,
    randomness: &Random,
    clock: &Clock,
    seat_index: u8,
    expected_action_seq: u64,
    ctx: &mut TxContext,
) {
    let index = seat_index as u64;
    let now_ms = clock::timestamp_ms(clock);
    let sender = tx_context::sender(ctx);
    assert!(table.schema_version == BLACKJACK_TABLE_V2_SCHEMA, E_TABLE_NOT_AVAILABLE);
    assert!(table.phase == BLACKJACK_TABLE_V2_ACTIVE, E_TABLE_NOT_AVAILABLE);
    assert!(expected_action_seq == table.action_seq, E_TABLE_NOT_READY);
    assert!(seat_index == table.turn_seat, E_TABLE_NOT_READY);
    assert!(now_ms < table.turn_deadline_ms, E_TABLE_NOT_READY);
    assert!(index < BLACKJACK_TABLE_MAX_SEATS, E_TABLE_INVALID_SEAT);
    {
        let seat = vector::borrow(&table.seats, index);
        assert!(seat.occupied && seat.player == sender, E_TABLE_INVALID_SEAT);
        assert!(seat.status == BLACKJACK_TABLE_SEAT_ACTIVE, E_TABLE_NOT_READY);
    };
    assert!(!house.paused, E_PAUSED);
    assert!(
        revenue.recipient == REVENUE_RECIPIENT && revenue.fee_bps == REVENUE_FEE_BPS,
        E_INVALID_REVENUE_CONFIG,
    );
    let mut generator = random::new_generator(randomness, ctx);
    let card = blackjack_draw(&mut generator);
    let player_total = {
        let seat = vector::borrow_mut(&mut table.seats, index);
        vector::push_back(&mut seat.player_cards, card);
        blackjack_hand_total(&seat.player_cards)
    };
    let busted = player_total > 21;
    if (busted) {
        let seat = vector::borrow_mut(&mut table.seats, index);
        seat.status = BLACKJACK_TABLE_SEAT_SETTLED;
        seat.result = BLACKJACK_RESULT_LOSS;
    };
    table.action_seq = table.action_seq + 1;
    {
        let seat = vector::borrow_mut(&mut table.seats, index);
        seat.action_seq = table.action_seq;
    };
    let completed = all_v2_seats_settled(table);
    if (completed) {
        table.turn_seat = BLACKJACK_TABLE_V2_NO_TURN;
        table.turn_deadline_ms = 0;
    } else {
        advance_v2_turn(table, now_ms);
    };
    event::emit(JasonBlackjackTableV2ActionEvent {
        table_id: object::uid_to_inner(&table.id),
        schema_version: table.schema_version,
        round: table.round,
        action_seq: table.action_seq,
        seat: seat_index,
        player: sender,
        action: if (busted) { BLACKJACK_ACTION_BUST } else { BLACKJACK_ACTION_HIT },
        card,
        player_total,
        turn_seat: table.turn_seat,
        turn_deadline_ms: table.turn_deadline_ms,
        timed_out: false,
    });
    if (completed) {
        settle_jason_blackjack_table_v2(table, house, revenue, &mut generator, ctx);
    };
}

entry fun stand_jason_blackjack_table_v2(
    table: &mut JasonBlackjackTableV2,
    house: &mut JasonHouse,
    revenue: &RevenueConfig,
    randomness: &Random,
    clock: &Clock,
    seat_index: u8,
    expected_action_seq: u64,
    ctx: &mut TxContext,
) {
    let index = seat_index as u64;
    let now_ms = clock::timestamp_ms(clock);
    let sender = tx_context::sender(ctx);
    assert!(table.schema_version == BLACKJACK_TABLE_V2_SCHEMA, E_TABLE_NOT_AVAILABLE);
    assert!(table.phase == BLACKJACK_TABLE_V2_ACTIVE, E_TABLE_NOT_AVAILABLE);
    assert!(expected_action_seq == table.action_seq, E_TABLE_NOT_READY);
    assert!(seat_index == table.turn_seat, E_TABLE_NOT_READY);
    assert!(now_ms < table.turn_deadline_ms, E_TABLE_NOT_READY);
    assert!(index < BLACKJACK_TABLE_MAX_SEATS, E_TABLE_INVALID_SEAT);
    {
        let seat = vector::borrow(&table.seats, index);
        assert!(seat.occupied && seat.player == sender, E_TABLE_INVALID_SEAT);
        assert!(seat.status == BLACKJACK_TABLE_SEAT_ACTIVE, E_TABLE_NOT_READY);
    };
    assert!(!house.paused, E_PAUSED);
    assert!(
        revenue.recipient == REVENUE_RECIPIENT && revenue.fee_bps == REVENUE_FEE_BPS,
        E_INVALID_REVENUE_CONFIG,
    );
    let mut generator = random::new_generator(randomness, ctx);
    let player_total = {
        let seat = vector::borrow_mut(&mut table.seats, index);
        seat.status = BLACKJACK_TABLE_SEAT_SETTLED;
        blackjack_hand_total(&seat.player_cards)
    };
    table.action_seq = table.action_seq + 1;
    {
        let seat = vector::borrow_mut(&mut table.seats, index);
        seat.action_seq = table.action_seq;
    };
    let completed = all_v2_seats_settled(table);
    if (completed) {
        table.turn_seat = BLACKJACK_TABLE_V2_NO_TURN;
        table.turn_deadline_ms = 0;
    } else {
        advance_v2_turn(table, now_ms);
    };
    event::emit(JasonBlackjackTableV2ActionEvent {
        table_id: object::uid_to_inner(&table.id),
        schema_version: table.schema_version,
        round: table.round,
        action_seq: table.action_seq,
        seat: seat_index,
        player: sender,
        action: BLACKJACK_ACTION_STAND,
        card: 0,
        player_total,
        turn_seat: table.turn_seat,
        turn_deadline_ms: table.turn_deadline_ms,
        timed_out: false,
    });
    if (completed) {
        settle_jason_blackjack_table_v2(table, house, revenue, &mut generator, ctx);
    };
}

entry fun forfeit_jason_blackjack_table_v2(
    table: &mut JasonBlackjackTableV2,
    house: &mut JasonHouse,
    revenue: &RevenueConfig,
    randomness: &Random,
    clock: &Clock,
    seat_index: u8,
    expected_action_seq: u64,
    ctx: &mut TxContext,
) {
    forfeit_jason_blackjack_table_v2_internal(
        table, house, revenue, randomness, clock, seat_index, expected_action_seq, false, ctx,
    );
}

/// Anyone can call this after the authoritative on-chain deadline.
entry fun timeout_jason_blackjack_table_v2(
    table: &mut JasonBlackjackTableV2,
    house: &mut JasonHouse,
    revenue: &RevenueConfig,
    randomness: &Random,
    clock: &Clock,
    expected_action_seq: u64,
    ctx: &mut TxContext,
) {
    assert!(table.turn_seat != BLACKJACK_TABLE_V2_NO_TURN, E_TABLE_NOT_READY);
    let seat_index = table.turn_seat;
    forfeit_jason_blackjack_table_v2_internal(
        table,
        house,
        revenue,
        randomness,
        clock,
        seat_index,
        expected_action_seq,
        true,
        ctx,
    );
}

fun forfeit_jason_blackjack_table_v2_internal(
    table: &mut JasonBlackjackTableV2,
    house: &mut JasonHouse,
    revenue: &RevenueConfig,
    randomness: &Random,
    clock: &Clock,
    seat_index: u8,
    expected_action_seq: u64,
    timed_out: bool,
    ctx: &mut TxContext,
) {
    let index = seat_index as u64;
    let now_ms = clock::timestamp_ms(clock);
    let sender = tx_context::sender(ctx);
    assert!(table.schema_version == BLACKJACK_TABLE_V2_SCHEMA, E_TABLE_NOT_AVAILABLE);
    assert!(table.phase == BLACKJACK_TABLE_V2_ACTIVE, E_TABLE_NOT_AVAILABLE);
    assert!(expected_action_seq == table.action_seq, E_TABLE_NOT_READY);
    assert!(seat_index == table.turn_seat, E_TABLE_NOT_READY);
    assert!(index < BLACKJACK_TABLE_MAX_SEATS, E_TABLE_INVALID_SEAT);
    if (timed_out) {
        assert!(now_ms >= table.turn_deadline_ms, E_TABLE_NOT_READY);
    };
    let action_player = {
        let seat = vector::borrow(&table.seats, index);
        assert!(seat.occupied, E_TABLE_INVALID_SEAT);
        if (!timed_out) {
            assert!(seat.player == sender, E_TABLE_INVALID_SEAT);
        };
        assert!(seat.status == BLACKJACK_TABLE_SEAT_ACTIVE, E_TABLE_NOT_READY);
        seat.player
    };
    assert!(!house.paused, E_PAUSED);
    assert!(
        revenue.recipient == REVENUE_RECIPIENT && revenue.fee_bps == REVENUE_FEE_BPS,
        E_INVALID_REVENUE_CONFIG,
    );
    let mut generator = random::new_generator(randomness, ctx);
    let player_total = {
        let seat = vector::borrow_mut(&mut table.seats, index);
        seat.status = BLACKJACK_TABLE_SEAT_SETTLED;
        seat.result = BLACKJACK_RESULT_FORFEIT;
        seat.timed_out = timed_out;
        blackjack_hand_total(&seat.player_cards)
    };
    table.action_seq = table.action_seq + 1;
    {
        let seat = vector::borrow_mut(&mut table.seats, index);
        seat.action_seq = table.action_seq;
    };
    let completed = all_v2_seats_settled(table);
    if (completed) {
        table.turn_seat = BLACKJACK_TABLE_V2_NO_TURN;
        table.turn_deadline_ms = 0;
    } else {
        advance_v2_turn(table, now_ms);
    };
    event::emit(JasonBlackjackTableV2ActionEvent {
        table_id: object::uid_to_inner(&table.id),
        schema_version: table.schema_version,
        round: table.round,
        action_seq: table.action_seq,
        seat: seat_index,
        player: action_player,
        action: BLACKJACK_ACTION_FORFEIT,
        card: 0,
        player_total,
        turn_seat: table.turn_seat,
        turn_deadline_ms: table.turn_deadline_ms,
        timed_out,
    });
    if (completed) {
        settle_jason_blackjack_table_v2(table, house, revenue, &mut generator, ctx);
    };
}

fun settle_jason_blackjack_table_v2(
    table: &mut JasonBlackjackTableV2,
    house: &mut JasonHouse,
    revenue: &RevenueConfig,
    generator: &mut RandomGenerator,
    ctx: &mut TxContext,
) {
    let mut dealer_total = blackjack_hand_total(&table.dealer_cards);
    while (dealer_total < 17) {
        vector::push_back(&mut table.dealer_cards, blackjack_draw(generator));
        dealer_total = blackjack_hand_total(&table.dealer_cards);
    };
    table.dealer_resolved = true;
    house.round = house.round + 1;
    let settlement_round = house.round;
    let table_id = object::uid_to_inner(&table.id);
    let mut index = 0u64;
    while (index < BLACKJACK_TABLE_MAX_SEATS) {
        let occupied = {
            let seat = vector::borrow(&table.seats, index);
            seat.occupied
        };
        if (occupied) {
        let (player, wager, player_total, held, previous_result) = {
            let seat = vector::borrow_mut(&mut table.seats, index);
            let player = seat.player;
            let wager = seat.wager;
            let player_total = blackjack_hand_total(&seat.player_cards);
            let previous_result = seat.result;
            let held = balance::withdraw_all(&mut seat.stake);
            (player, wager, player_total, held, previous_result)
        };
        let result = if (previous_result == BLACKJACK_RESULT_FORFEIT || player_total > 21) {
            previous_result
        } else {
            let seat = vector::borrow(&table.seats, index);
            blackjack_result(&seat.player_cards, player_total, &table.dealer_cards, dealer_total)
        };
        let fee = if (result == BLACKJACK_RESULT_FORFEIT) {
            0
        } else {
            wager * revenue.fee_bps / BASIS_POINTS
        };
        let payout_bps = blackjack_payout_bps(result);
        let payout = wager * payout_bps / 100;
        balance::join(&mut house.vault, held);
        let vault_value = balance::value(&house.vault);
        assert!(payout <= vault_value && fee <= vault_value - payout, E_INSUFFICIENT_VAULT);
        if (payout > 0) {
            let payout_uid = object::new(ctx);
            let payout_id = object::uid_to_inner(&payout_uid);
            let payout_balance = balance::split(&mut house.vault, payout);
            transfer::transfer(RoundPayout {
                id: payout_uid,
                player,
                amount: payout,
                payout: payout_balance,
            }, player);
            event::emit(RoundPayoutCreatedEvent {
                payout_id,
                player,
                amount: payout,
                round: settlement_round,
            });
        };
        if (fee > 0) {
            let revenue_coin = coin::from_balance(balance::split(&mut house.vault, fee), ctx);
            transfer::public_transfer(revenue_coin, revenue.recipient);
        };
        {
            let seat = vector::borrow_mut(&mut table.seats, index);
            seat.status = BLACKJACK_TABLE_SEAT_SETTLED;
            seat.result = result;
            seat.payout = payout;
            seat.fee = fee;
        };
        event::emit(JasonBlackjackTableV2SettledEvent {
            table_id,
            schema_version: table.schema_version,
            round: table.round,
            action_seq: table.action_seq,
            seat: index as u8,
            player,
            stake: wager,
            player_total,
            dealer_total,
            result,
            payout,
            fee,
        });
        if (fee > 0) {
            event::emit(RevenueEvent {
                player,
                recipient: revenue.recipient,
                game: GAME_BLACKJACK,
                stake: wager,
                fee,
                round: settlement_round,
            });
        };
        };
        index = index + 1;
    };
    table.phase = BLACKJACK_TABLE_V2_COMPLETE;
    table.turn_seat = BLACKJACK_TABLE_V2_NO_TURN;
    table.turn_deadline_ms = 0;
}

entry fun hit_jason_blackjack_table(
    table: &mut JasonBlackjackTable,
    house: &mut JasonHouse,
    revenue: &RevenueConfig,
    randomness: &Random,
    seat_index: u8,
    ctx: &mut TxContext,
) {
    let index = seat_index as u64;
    assert!(table.phase == BLACKJACK_TABLE_ACTIVE, E_TABLE_NOT_AVAILABLE);
    assert!(index < vector::length(&table.seats), E_TABLE_INVALID_SEAT);
    assert!(!house.paused, E_PAUSED);
    assert!(
        revenue.recipient == REVENUE_RECIPIENT && revenue.fee_bps == REVENUE_FEE_BPS,
        E_INVALID_REVENUE_CONFIG,
    );
    let sender = tx_context::sender(ctx);
    {
        let seat = vector::borrow(&table.seats, index);
        assert!(seat.occupied && seat.player == sender, E_TABLE_INVALID_SEAT);
        assert!(seat.status == BLACKJACK_TABLE_SEAT_ACTIVE, E_TABLE_NOT_READY);
    };
    let mut generator = random::new_generator(randomness, ctx);
    let card = blackjack_draw(&mut generator);
    let mut player_total = 0u64;
    let mut busted = false;
    {
        let seat = vector::borrow_mut(&mut table.seats, index);
        vector::push_back(&mut seat.player_cards, card);
        player_total = blackjack_hand_total(&seat.player_cards);
        if (player_total > 21) {
            seat.status = BLACKJACK_TABLE_SEAT_SETTLED;
            seat.result = BLACKJACK_RESULT_LOSS;
            busted = true;
        };
    };
    let dealer_total = blackjack_hand_total(&table.dealer_cards);
    event::emit(JasonBlackjackTableActionEvent {
        table_id: object::uid_to_inner(&table.id),
        round: table.round,
        seat: seat_index,
        player: sender,
        action: if (busted) { BLACKJACK_ACTION_BUST } else { BLACKJACK_ACTION_HIT },
        card,
        player_total,
        dealer_total,
        status: if (busted) { BLACKJACK_TABLE_SEAT_SETTLED } else { BLACKJACK_TABLE_SEAT_ACTIVE },
    });
    if (busted) {
        settle_jason_blackjack_table_seat(
            table,
            house,
            revenue,
            index,
            player_total,
            dealer_total,
            BLACKJACK_RESULT_LOSS,
            ctx,
        );
    };
}

entry fun stand_jason_blackjack_table(
    table: &mut JasonBlackjackTable,
    house: &mut JasonHouse,
    revenue: &RevenueConfig,
    randomness: &Random,
    seat_index: u8,
    ctx: &mut TxContext,
) {
    let index = seat_index as u64;
    assert!(table.phase == BLACKJACK_TABLE_ACTIVE, E_TABLE_NOT_AVAILABLE);
    assert!(index < vector::length(&table.seats), E_TABLE_INVALID_SEAT);
    assert!(!house.paused, E_PAUSED);
    assert!(
        revenue.recipient == REVENUE_RECIPIENT && revenue.fee_bps == REVENUE_FEE_BPS,
        E_INVALID_REVENUE_CONFIG,
    );
    let sender = tx_context::sender(ctx);
    {
        let seat = vector::borrow(&table.seats, index);
        assert!(seat.occupied && seat.player == sender, E_TABLE_INVALID_SEAT);
        assert!(seat.status == BLACKJACK_TABLE_SEAT_ACTIVE, E_TABLE_NOT_READY);
    };
    if (!table.dealer_resolved) {
        let mut generator = random::new_generator(randomness, ctx);
        let mut dealer_total = blackjack_hand_total(&table.dealer_cards);
        while (dealer_total < 17) {
            vector::push_back(&mut table.dealer_cards, blackjack_draw(&mut generator));
            dealer_total = blackjack_hand_total(&table.dealer_cards);
        };
        table.dealer_resolved = true;
    };
    let player_total = {
        let seat = vector::borrow(&table.seats, index);
        blackjack_hand_total(&seat.player_cards)
    };
    let dealer_total = blackjack_hand_total(&table.dealer_cards);
    let result = {
        let seat = vector::borrow(&table.seats, index);
        blackjack_result(&seat.player_cards, player_total, &table.dealer_cards, dealer_total)
    };
    {
        let seat = vector::borrow_mut(&mut table.seats, index);
        seat.status = BLACKJACK_TABLE_SEAT_SETTLED;
        seat.result = result;
    };
    event::emit(JasonBlackjackTableActionEvent {
        table_id: object::uid_to_inner(&table.id),
        round: table.round,
        seat: seat_index,
        player: sender,
        action: BLACKJACK_ACTION_STAND,
        card: 0,
        player_total,
        dealer_total,
        status: BLACKJACK_TABLE_SEAT_SETTLED,
    });
    settle_jason_blackjack_table_seat(
        table,
        house,
        revenue,
        index,
        player_total,
        dealer_total,
        result,
        ctx,
    );
}

entry fun forfeit_jason_blackjack_table(
    table: &mut JasonBlackjackTable,
    house: &mut JasonHouse,
    seat_index: u8,
    ctx: &mut TxContext,
) {
    let index = seat_index as u64;
    assert!(table.phase == BLACKJACK_TABLE_ACTIVE, E_TABLE_NOT_AVAILABLE);
    assert!(index < vector::length(&table.seats), E_TABLE_INVALID_SEAT);
    let sender = tx_context::sender(ctx);
    let (player_total, dealer_total, wager, held) = {
        let seat = vector::borrow_mut(&mut table.seats, index);
        assert!(seat.occupied && seat.player == sender, E_TABLE_INVALID_SEAT);
        assert!(seat.status == BLACKJACK_TABLE_SEAT_ACTIVE, E_TABLE_NOT_READY);
        let player_total = blackjack_hand_total(&seat.player_cards);
        let dealer_total = blackjack_hand_total(&table.dealer_cards);
        let wager = seat.wager;
        let held = balance::withdraw_all(&mut seat.stake);
        seat.status = BLACKJACK_TABLE_SEAT_SETTLED;
        seat.result = BLACKJACK_RESULT_FORFEIT;
        (player_total, dealer_total, wager, held)
    };
    balance::join(&mut house.vault, held);
    house.round = house.round + 1;
    event::emit(JasonBlackjackTableSettledEvent {
        table_id: object::uid_to_inner(&table.id),
        round: table.round,
        seat: seat_index,
        player: sender,
        stake: wager,
        player_total,
        dealer_total,
        result: BLACKJACK_RESULT_FORFEIT,
        payout: 0,
        fee: 0,
    });
}

/// Cancel an unstarted table and refund every joined seat. The shared object
/// remains as a cancelled audit record rather than being deleted.
entry fun cancel_jason_blackjack_table(
    table: &mut JasonBlackjackTable,
    ctx: &mut TxContext,
) {
    let sender = tx_context::sender(ctx);
    assert!(table.phase == BLACKJACK_TABLE_LOBBY, E_TABLE_NOT_AVAILABLE);
    assert!(sender == table.host, E_TABLE_NOT_HOST);
    let mut index = 0u64;
    let seat_count = vector::length(&table.seats);
    while (index < seat_count) {
        {
            let seat = vector::borrow_mut(&mut table.seats, index);
            if (seat.occupied) {
                let player = seat.player;
                let held = balance::withdraw_all(&mut seat.stake);
                seat.occupied = false;
                seat.status = BLACKJACK_TABLE_SEAT_SETTLED;
                transfer::public_transfer(coin::from_balance(held, ctx), player);
            };
        };
        index = index + 1;
    };
    table.phase = BLACKJACK_TABLE_CANCELLED;
    event::emit(JasonBlackjackTableCancelledEvent {
        table_id: object::uid_to_inner(&table.id),
        host: sender,
        round: table.round,
    });
}

fun settle_jason_blackjack_table_seat(
    table: &mut JasonBlackjackTable,
    house: &mut JasonHouse,
    revenue: &RevenueConfig,
    index: u64,
    player_total: u64,
    dealer_total: u64,
    result: u8,
    ctx: &mut TxContext,
) {
    let (player, wager, held) = {
        let seat = vector::borrow_mut(&mut table.seats, index);
        let player = seat.player;
        let wager = seat.wager;
        let held = balance::withdraw_all(&mut seat.stake);
        (player, wager, held)
    };
    let fee = wager * revenue.fee_bps / BASIS_POINTS;
    let payout_bps = blackjack_payout_bps(result);
    let payout = wager * payout_bps / 100;
    balance::join(&mut house.vault, held);
    let vault_value = balance::value(&house.vault);
    assert!(payout <= vault_value && fee <= vault_value - payout, E_INSUFFICIENT_VAULT);
    house.round = house.round + 1;
    if (payout > 0) {
        let payout_uid = object::new(ctx);
        let payout_id = object::uid_to_inner(&payout_uid);
        let payout_balance = balance::split(&mut house.vault, payout);
        transfer::transfer(RoundPayout {
            id: payout_uid,
            player,
            amount: payout,
            payout: payout_balance,
        }, player);
        event::emit(RoundPayoutCreatedEvent {
            payout_id,
            player,
            amount: payout,
            round: house.round,
        });
    };
    let revenue_coin = coin::from_balance(balance::split(&mut house.vault, fee), ctx);
    transfer::public_transfer(revenue_coin, revenue.recipient);
    {
        let seat = vector::borrow_mut(&mut table.seats, index);
        seat.payout = payout;
        seat.fee = fee;
        seat.status = BLACKJACK_TABLE_SEAT_SETTLED;
        seat.result = result;
    };
    event::emit(JasonBlackjackTableSettledEvent {
        table_id: object::uid_to_inner(&table.id),
        round: table.round,
        seat: index as u8,
        player,
        stake: wager,
        player_total,
        dealer_total,
        result,
        payout,
        fee,
    });
    event::emit(RevenueEvent {
        player,
        recipient: revenue.recipient,
        game: GAME_BLACKJACK,
        stake: wager,
        fee,
        round: house.round,
    });
}

fun settle_blackjack_sui(
    session: BlackjackSession,
    house: &mut House,
    revenue: &RevenueConfig,
    player_total: u64,
    dealer_total: u64,
    result: u8,
    ctx: &mut TxContext,
) {
    let mut session = session;
    let fallback_reserve = blackjack_reserve(session.wager);
    let (house_id, reserve, reserve_tracked) = take_wager_metadata(
        &mut session.id,
        object::uid_to_inner(&house.id),
        fallback_reserve,
    );
    let BlackjackSession {
        id,
        player,
        stake,
        wager,
        player_cards,
        dealer_cards,
        status: _,
    } = session;
    assert!(house_id == object::uid_to_inner(&house.id), E_INVALID_HOUSE);
    let session_id = object::uid_to_inner(&id);
    let fee = wager * revenue.fee_bps / BASIS_POINTS;
    let payout_bps = blackjack_payout_bps(result);
    let payout = wager * payout_bps / 100;
    assert!(payout <= reserve && fee <= reserve - payout, E_INSUFFICIENT_VAULT);
    if (reserve_tracked) {
        assert!(reserve <= locked_reserve(&house.id), E_INSUFFICIENT_VAULT);
        release_locked_reserve(&mut house.id, reserve);
    };
    balance::join(&mut house.vault, stake);
    let vault_value = balance::value(&house.vault);
    assert!(payout <= vault_value && fee <= vault_value - payout, E_INSUFFICIENT_VAULT);
    house.round = house.round + 1;
    if (payout > 0) {
        let payout_uid = object::new(ctx);
        let payout_id = object::uid_to_inner(&payout_uid);
        let payout_balance = balance::split(&mut house.vault, payout);
        transfer::transfer(RoundPayout {
            id: payout_uid,
            player,
            amount: payout,
            payout: payout_balance,
        }, player);
        event::emit(RoundPayoutCreatedEvent {
            payout_id,
            player,
            amount: payout,
            round: house.round,
        });
    };
    let revenue_coin = coin::from_balance(balance::split(&mut house.vault, fee), ctx);
    transfer::public_transfer(revenue_coin, revenue.recipient);
    object::delete(id);
    event::emit(BlackjackSettledEvent {
        session_id,
        player,
        stake: wager,
        player_total,
        dealer_total,
        result,
        payout,
        fee,
        round: house.round,
    });
    event::emit(BlackjackSettlementCardsEvent {
        session_id,
        player,
        player_cards,
        dealer_cards,
    });
    event::emit(RevenueEvent {
        player,
        recipient: revenue.recipient,
        game: GAME_BLACKJACK,
        stake: wager,
        fee,
        round: house.round,
    });
}

fun forfeit_blackjack_sui(
    session: BlackjackSession,
    house: &mut House,
    player_total: u64,
    dealer_total: u64,
    ctx: &mut TxContext,
) {
    let mut session = session;
    let fallback_reserve = blackjack_reserve(session.wager);
    let (house_id, reserve, reserve_tracked) = take_wager_metadata(
        &mut session.id,
        object::uid_to_inner(&house.id),
        fallback_reserve,
    );
    let BlackjackSession {
        id,
        player,
        stake,
        wager,
        player_cards,
        dealer_cards,
        status: _,
    } = session;
    assert!(house_id == object::uid_to_inner(&house.id), E_INVALID_HOUSE);
    let session_id = object::uid_to_inner(&id);
    if (reserve_tracked) {
        assert!(reserve <= locked_reserve(&house.id), E_INSUFFICIENT_VAULT);
        release_locked_reserve(&mut house.id, reserve);
    };
    balance::join(&mut house.vault, stake);
    house.round = house.round + 1;
    object::delete(id);
    event::emit(BlackjackSettledEvent {
        session_id,
        player,
        stake: wager,
        player_total,
        dealer_total,
        result: BLACKJACK_RESULT_FORFEIT,
        payout: 0,
        fee: 0,
        round: house.round,
    });
    event::emit(BlackjackSettlementCardsEvent {
        session_id,
        player,
        player_cards,
        dealer_cards,
    });
}

fun settle_blackjack_jason(
    session: JasonBlackjackSession,
    house: &mut JasonHouse,
    revenue: &RevenueConfig,
    player_total: u64,
    dealer_total: u64,
    result: u8,
    ctx: &mut TxContext,
) {
    let mut session = session;
    let fallback_reserve = blackjack_reserve(session.wager);
    let (house_id, reserve, reserve_tracked) = take_wager_metadata(
        &mut session.id,
        object::uid_to_inner(&house.id),
        fallback_reserve,
    );
    let JasonBlackjackSession {
        id,
        player,
        stake,
        wager,
        player_cards,
        dealer_cards,
        status: _,
    } = session;
    assert!(house_id == object::uid_to_inner(&house.id), E_INVALID_HOUSE);
    let session_id = object::uid_to_inner(&id);
    let fee = wager * revenue.fee_bps / BASIS_POINTS;
    let payout_bps = blackjack_payout_bps(result);
    let payout = wager * payout_bps / 100;
    assert!(payout <= reserve && fee <= reserve - payout, E_INSUFFICIENT_VAULT);
    if (reserve_tracked) {
        assert!(reserve <= locked_reserve(&house.id), E_INSUFFICIENT_VAULT);
        release_locked_reserve(&mut house.id, reserve);
    };
    balance::join(&mut house.vault, stake);
    let vault_value = balance::value(&house.vault);
    assert!(payout <= vault_value && fee <= vault_value - payout, E_INSUFFICIENT_VAULT);
    house.round = house.round + 1;
    if (payout > 0) {
        let payout_uid = object::new(ctx);
        let payout_id = object::uid_to_inner(&payout_uid);
        let payout_balance = balance::split(&mut house.vault, payout);
        transfer::transfer(RoundPayout {
            id: payout_uid,
            player,
            amount: payout,
            payout: payout_balance,
        }, player);
        event::emit(RoundPayoutCreatedEvent {
            payout_id,
            player,
            amount: payout,
            round: house.round,
        });
    };
    let revenue_coin = coin::from_balance(balance::split(&mut house.vault, fee), ctx);
    transfer::public_transfer(revenue_coin, revenue.recipient);
    object::delete(id);
    event::emit(BlackjackSettledEvent {
        session_id,
        player,
        stake: wager,
        player_total,
        dealer_total,
        result,
        payout,
        fee,
        round: house.round,
    });
    event::emit(BlackjackSettlementCardsEvent {
        session_id,
        player,
        player_cards,
        dealer_cards,
    });
    event::emit(RevenueEvent {
        player,
        recipient: revenue.recipient,
        game: GAME_BLACKJACK,
        stake: wager,
        fee,
        round: house.round,
    });
}

fun blackjack_draw(generator: &mut RandomGenerator): u8 {
    random::generate_u8_in_range(generator, 1, 13)
}

fun blackjack_hand_total(cards: &vector<u8>): u64 {
    let mut total = 0u64;
    let mut aces = 0u64;
    let mut index = 0u64;
    while (index < vector::length(cards)) {
        let rank = *vector::borrow(cards, index);
        total = total + blackjack_card_value(rank);
        if (rank == 1) {
            aces = aces + 1;
        };
        index = index + 1;
    };
    while (total > 21 && aces > 0) {
        total = total - 10;
        aces = aces - 1;
    };
    total
}

fun blackjack_result(
    player_cards: &vector<u8>,
    player_total: u64,
    dealer_cards: &vector<u8>,
    dealer_total: u64,
): u8 {
    let player_natural = vector::length(player_cards) == 2 && player_total == 21;
    let dealer_natural = vector::length(dealer_cards) == 2 && dealer_total == 21;
    if (player_natural && !dealer_natural) {
        BLACKJACK_RESULT_NATURAL
    } else if (player_total > 21) {
        BLACKJACK_RESULT_LOSS
    } else if (dealer_total > 21 || player_total > dealer_total) {
        BLACKJACK_RESULT_WIN
    } else if (player_total == dealer_total) {
        BLACKJACK_RESULT_PUSH
    } else {
        BLACKJACK_RESULT_LOSS
    }
}

/// Reserve the maximum payout for this wager before accepting its stake.
/// The incoming stake is intentionally excluded from the reserve check: a
/// wager must be backed by pre-existing house liquidity, not by itself.
fun worst_case_payout_bps(
    game: u8,
    target: u8,
    above: bool,
    max_payout_bps: u64,
): u64 {
    assert!(game <= GAME_DUCK_RACE, E_GAME_NOT_SUPPORTED);
    let game_payout_bps = if (game == GAME_JACKPOT) {
        1_960
    } else if (game == GAME_WHEEL) {
        390
    } else if (game == GAME_BLACKJACK) {
        230
    } else if (game == GAME_PLINKO) {
        plinko_max_payout_bps(target)
    } else if (game == GAME_COINFLIP) {
        COINFLIP_PAYOUT_BPS
    } else if (game == GAME_HILO) {
        196
    } else if (game == GAME_RPS) {
        RPS_WIN_PAYOUT_BPS
    } else if (game == GAME_TOWER) {
        TOWER_PAYOUT_BPS
    } else if (game == GAME_BACCARAT) {
        BACCARAT_BANKER_PAYOUT_BPS
    } else if (game == GAME_MINES) {
        MINES_FIXED_PAYOUT_BPS
    } else if (game == GAME_KENO) {
        950
    } else if (game == GAME_LIMBO || game == GAME_RANGE) {
        LIMBO_RANGE_BASE_PAYOUT_BPS / 2
    } else if (game == GAME_CRASH) {
        (target as u64) * 95
    } else if (game == GAME_SIC_BO) {
        SIC_BO_PAYOUT_BPS
    } else if (game == GAME_CRAPS) {
        CRAPS_PASS_PAYOUT_BPS
    } else if (game == GAME_CASINO_WAR || game == GAME_DRAGON_TIGER) {
        RANK_DUEL_PAYOUT_BPS
    } else if (game == GAME_BINGO) {
        BINGO_PAYOUT_BPS
    } else if (game == GAME_DARTS) {
        DARTS_PAYOUT_BPS
    } else if (game == GAME_THREE_DOORS) {
        THREE_DOORS_PAYOUT_BPS
    } else if (game == GAME_TEDDY_PICKER) {
        TEDDY_MAX_PAYOUT_BPS
    } else if (game == GAME_DUCK_RACE) {
        DUCK_RACE_PAYOUT_BPS
    } else {
        let chance = if (above) { 100 - target } else { target };
        DICE_BASE_PAYOUT_BPS / (chance as u64)
    };
    if (game_payout_bps > max_payout_bps) {
        max_payout_bps
    } else {
        game_payout_bps
    }
}

fun resolve_round(
    generator: &mut RandomGenerator,
    game: u8,
    target: u8,
    above: bool,
): (u64, bool, u64) {
    assert!(game <= GAME_DUCK_RACE && game != GAME_BINGO, E_GAME_NOT_SUPPORTED);
    if (game == GAME_JACKPOT) {
        let first = random::generate_u8_in_range(generator, 0, 9);
        let second = random::generate_u8_in_range(generator, 0, 9);
        let third = random::generate_u8_in_range(generator, 0, 9);
        let payout = jackpot_payout(first, second, third);
        ((first as u64) * 100 + (second as u64) * 10 + (third as u64), payout > 0, payout)
    } else if (game == GAME_WHEEL) {
        let slot = random::generate_u8_in_range(generator, 0, 11);
        let payout = wheel_payout(slot);
        (slot as u64, payout > 0, payout)
    } else if (game == GAME_DICE) {
        let roll = random::generate_u8_in_range(generator, 1, 100);
        let payout = dice_payout(target, above);
        let won = if (above) { roll > target } else { roll <= target };
        (roll as u64, won, payout)
    } else if (game == GAME_BLACKJACK) {
        resolve_blackjack(generator)
    } else if (game == GAME_PLINKO) {
        resolve_plinko(generator, target)
    } else if (game == GAME_COINFLIP) {
        resolve_coinflip(generator, target)
    } else if (game == GAME_RPS) {
        resolve_rps(generator, target)
    } else if (game == GAME_LIMBO) {
        resolve_limbo(generator, target)
    } else if (game == GAME_MINES) {
        resolve_mines(generator, target)
    } else if (game == GAME_KENO) {
        resolve_keno(generator, target)
    } else if (game == GAME_HILO) {
        resolve_hilo(generator, target)
    } else if (game == GAME_RANGE) {
        resolve_range(generator, target)
    } else if (game == GAME_TOWER) {
        resolve_tower(generator, target)
    } else if (game == GAME_BACCARAT) {
        resolve_baccarat(generator, target)
    } else if (game == GAME_CRASH) {
        resolve_crash(generator, target)
    } else if (game == GAME_SIC_BO) {
        resolve_sic_bo(generator, target)
    } else if (game == GAME_CRAPS) {
        resolve_craps(generator)
    } else if (game == GAME_CASINO_WAR) {
        resolve_rank_duel(generator, target)
    } else if (game == GAME_DRAGON_TIGER) {
        resolve_rank_duel(generator, target)
    } else if (game == GAME_DARTS) {
        resolve_darts(generator, target)
    } else if (game == GAME_THREE_DOORS) {
        resolve_three_doors(generator, target)
    } else if (game == GAME_TEDDY_PICKER) {
        resolve_teddy_picker(generator)
    } else if (game == GAME_DUCK_RACE) {
        resolve_duck_race(generator, target)
    } else {
        abort E_GAME_NOT_SUPPORTED
    }
}

/// Crash rolls a discrete crash point. A cash-out at 2x–5x wins with
/// probability 1 / multiplier and returns 95% of that multiplier.
fun resolve_crash(generator: &mut RandomGenerator, cashout: u8): (u64, bool, u64) {
    let signal = random::generate_u8_in_range(generator, 1, 100);
    let win_at = 100 / cashout;
    let won = signal <= win_at;
    let payout = if (won) { (cashout as u64) * 95 } else { 0 };
    (signal as u64, won, payout)
}

/// Sic Bo uses a single low/high wager on three independently generated dice.
/// All triples lose on both sides, including triples inside the total ranges.
fun resolve_sic_bo(generator: &mut RandomGenerator, side: u8): (u64, bool, u64) {
    let first = random::generate_u8_in_range(generator, 1, 6);
    let second = random::generate_u8_in_range(generator, 1, 6);
    let third = random::generate_u8_in_range(generator, 1, 6);
    let won = sic_bo_wins(first, second, third, side);
    // Preserve the exact dice in the confirmed event so clients can verify
    // that every triple loses, including triples whose total is low or high.
    let encoded_dice = encode_sic_bo_outcome(first, second, third);
    (encoded_dice, won, if (won) { SIC_BO_PAYOUT_BPS } else { 0 })
}

fun encode_sic_bo_outcome(first: u8, second: u8, third: u8): u64 {
    (first as u64) * 100 + (second as u64) * 10 + (third as u64)
}

fun sic_bo_wins(first: u8, second: u8, third: u8, side: u8): bool {
    if (first == second && second == third) return false;
    let total = first + second + third;
    let won = if (side == 0) {
        total >= 4 && total <= 10
    } else {
        total >= 11 && total <= 17
    };
    won
}

/// Craps pass-line resolution is bounded to avoid unbounded gas use. If the
/// point does not resolve within 32 rolls, the round settles as a seven-out.
fun resolve_craps(generator: &mut RandomGenerator): (u64, bool, u64) {
    let come_out = roll_craps_dice(generator);
    if (come_out == 7 || come_out == 11) {
        ((come_out as u64) * 100 + (come_out as u64), true, CRAPS_PASS_PAYOUT_BPS)
    } else if (come_out == 2 || come_out == 3 || come_out == 12) {
        ((come_out as u64) * 100 + (come_out as u64), false, 0)
    } else {
        let mut final_roll = 0u8;
        let mut rolls = 0u8;
        while (rolls < 32 && final_roll != come_out && final_roll != 7) {
            final_roll = roll_craps_dice(generator);
            rolls = rolls + 1;
        };
        let won = final_roll == come_out;
        let resolved_roll = if (won) { come_out } else { 7 };
        ((come_out as u64) * 100 + (resolved_roll as u64), won, if (won) { CRAPS_PASS_PAYOUT_BPS } else { 0 })
    }
}

fun roll_craps_dice(generator: &mut RandomGenerator): u8 {
    random::generate_u8_in_range(generator, 1, 6)
        + random::generate_u8_in_range(generator, 1, 6)
}

/// The caller chooses the left or right card. Outcome encodes both ranks:
/// player_rank * 100 + house_rank. A tie pushes at 1.00x.
fun resolve_rank_duel(generator: &mut RandomGenerator, side: u8): (u64, bool, u64) {
    let player = random::generate_u8_in_range(generator, 1, 13);
    let house = random::generate_u8_in_range(generator, 1, 13);
    let tie = player == house;
    let player_value = if (player == 1) { 14 } else { player };
    let house_value = if (house == 1) { 14 } else { house };
    let player_wins = player_value > house_value;
    let won = tie || (side == 0 && player_wins) || (side == 1 && !player_wins);
    let payout = if (tie) {
        100
    } else if (won) {
        RANK_DUEL_PAYOUT_BPS
    } else {
        0
    };
    ((player as u64) * 100 + (house as u64), won, payout)
}

fun jason_bingo_number_pool(): vector<u8> {
    let mut pool = vector::empty<u8>();
    let mut number = 1;
    while (number <= BINGO_POOL_SIZE) {
        vector::push_back(&mut pool, number as u8);
        number = number + 1;
    };
    pool
}

/// Partial Fisher-Yates sampling gives unique numbers without rejection loops.
fun jason_bingo_sample_unique(
    generator: &mut RandomGenerator,
    pool: &mut vector<u8>,
    sample_count: u64,
): vector<u8> {
    assert!(sample_count <= vector::length(pool), E_BINGO_INVALID_ROUND);
    let mut sample = vector::empty<u8>();
    let mut index = 0;
    while (index < sample_count) {
        let remaining = vector::length(pool) - index - 1;
        let offset = random::generate_u8_in_range(generator, 0, remaining as u8) as u64;
        let selected = index + offset;
        let current_value = *vector::borrow(pool, index);
        let selected_value = *vector::borrow(pool, selected);
        *vector::borrow_mut(pool, index) = selected_value;
        *vector::borrow_mut(pool, selected) = current_value;
        vector::push_back(&mut sample, selected_value);
        index = index + 1;
    };
    sample
}

fun generate_jason_bingo_cards(generator: &mut RandomGenerator, card_count: u64): vector<u8> {
    let mut cards = vector::empty<u8>();
    let mut index = 0;
    while (index < card_count) {
        let mut pool = jason_bingo_number_pool();
        let card = jason_bingo_sample_unique(generator, &mut pool, BINGO_NUMBERS_PER_CARD);
        vector::append(&mut cards, card);
        index = index + 1;
    };
    cards
}

fun generate_jason_bingo_draw(generator: &mut RandomGenerator): vector<u8> {
    let mut pool = jason_bingo_number_pool();
    jason_bingo_sample_unique(generator, &mut pool, BINGO_DRAW_COUNT)
}

fun score_jason_bingo_cards(
    cards: &vector<u8>,
    draws: &vector<u8>,
    card_count: u64,
): (vector<u8>, vector<u8>, u64) {
    assert!(
        vector::length(cards) == card_count * BINGO_NUMBERS_PER_CARD
            && vector::length(draws) == BINGO_DRAW_COUNT,
        E_BINGO_INVALID_ROUND,
    );
    let mut drawn = vector::empty<bool>();
    let mut number = 0;
    while (number <= BINGO_POOL_SIZE) {
        vector::push_back(&mut drawn, false);
        number = number + 1;
    };
    let mut draw_index = 0;
    while (draw_index < vector::length(draws)) {
        let draw = *vector::borrow(draws, draw_index);
        assert!(draw > 0 && (draw as u64) <= BINGO_POOL_SIZE, E_BINGO_INVALID_ROUND);
        *vector::borrow_mut(&mut drawn, draw as u64) = true;
        draw_index = draw_index + 1;
    };

    let mut hits = vector::empty<u8>();
    let mut winning_cards = vector::empty<u8>();
    let mut winning_count = 0;
    let mut card_index = 0;
    while (card_index < card_count) {
        let mut hit_count = 0;
        let mut number_index = 0;
        while (number_index < BINGO_NUMBERS_PER_CARD) {
            let number = *vector::borrow(cards, card_index * BINGO_NUMBERS_PER_CARD + number_index);
            assert!(number > 0 && (number as u64) <= BINGO_POOL_SIZE, E_BINGO_INVALID_ROUND);
            if (*vector::borrow(&drawn, number as u64)) {
                hit_count = hit_count + 1;
            };
            number_index = number_index + 1;
        };
        let won = hit_count >= BINGO_WIN_HITS;
        vector::push_back(&mut hits, hit_count as u8);
        vector::push_back(&mut winning_cards, if (won) { 1 } else { 0 });
        if (won) winning_count = winning_count + 1;
        card_index = card_index + 1;
    };
    (hits, winning_cards, winning_count)
}

fun resolve_darts(generator: &mut RandomGenerator, zone: u8): (u64, bool, u64) {
    let hit = random::generate_u8_in_range(generator, 0, 3);
    let won = hit == zone;
    (hit as u64, won, if (won) { DARTS_PAYOUT_BPS } else { 0 })
}

fun resolve_three_doors(generator: &mut RandomGenerator, door: u8): (u64, bool, u64) {
    let prize_door = random::generate_u8_in_range(generator, 0, 2);
    let won = prize_door == door;
    (prize_door as u64, won, if (won) { THREE_DOORS_PAYOUT_BPS } else { 0 })
}

/// Capsule prizes use a fixed, public 100-slot table: 35 empty, 30 standard,
/// 20 rare, 10 premium, and 5 legendary outcomes.
fun teddy_picker_payout(outcome: u8): u64 {
    if (outcome < 35) {
        0
    } else if (outcome < 65) {
        100
    } else if (outcome < 85) {
        150
    } else if (outcome < 95) {
        200
    } else {
        TEDDY_MAX_PAYOUT_BPS
    }
}

fun resolve_teddy_picker(generator: &mut RandomGenerator): (u64, bool, u64) {
    let prize = random::generate_u8_in_range(generator, 0, 99);
    let payout = teddy_picker_payout(prize);
    (prize as u64, payout > 0, payout)
}

/// A single-player duck race: four equally likely lanes, with a fixed 3.80x
/// gross return on an exact winner prediction. This is not a shared pool.
fun resolve_duck_race(generator: &mut RandomGenerator, lane: u8): (u64, bool, u64) {
    let winner = random::generate_u8_in_range(generator, 0, 3);
    let won = winner == lane;
    (winner as u64, won, if (won) { DUCK_RACE_PAYOUT_BPS } else { 0 })
}

/// Resolve a single-transaction Blackjack hand. The player and dealer each
/// receive two cards; the dealer does not expose any browser-controlled state.
/// The outcome encodes player total * 100 + dealer total.
fun resolve_blackjack(generator: &mut RandomGenerator): (u64, bool, u64) {
    let player_first = random::generate_u8_in_range(generator, 1, 13);
    let player_second = random::generate_u8_in_range(generator, 1, 13);
    let dealer_first = random::generate_u8_in_range(generator, 1, 13);
    let dealer_second = random::generate_u8_in_range(generator, 1, 13);
    let player_total = blackjack_total(player_first, player_second);
    let dealer_total = blackjack_total(dealer_first, dealer_second);
    let player_natural = player_total == 21;
    let push = player_total == dealer_total && player_total <= 21;
    let won = player_total <= 21 && !push && (player_total > dealer_total || dealer_total > 21);
    let payout = if (push) {
        BLACKJACK_PUSH_PAYOUT_BPS
    } else if (won) {
        if (player_natural) {
            BLACKJACK_NATURAL_PAYOUT_BPS
        } else {
            BLACKJACK_WIN_PAYOUT_BPS
        }
    } else {
        0
    };
    (player_total * 100 + dealer_total, won || push, payout)
}

fun blackjack_payout_bps(result: u8): u64 {
    if (result == BLACKJACK_RESULT_NATURAL) {
        BLACKJACK_NATURAL_PAYOUT_BPS
    } else if (result == BLACKJACK_RESULT_WIN) {
        BLACKJACK_WIN_PAYOUT_BPS
    } else if (result == BLACKJACK_RESULT_PUSH) {
        BLACKJACK_PUSH_PAYOUT_BPS
    } else {
        0
    }
}

fun blackjack_card_value(rank: u8): u64 {
    if (rank == 1) {
        11
    } else if (rank >= 10) {
        10
    } else {
        rank as u64
    }
}

fun blackjack_total(first: u8, second: u8): u64 {
    let mut total = blackjack_card_value(first) + blackjack_card_value(second);
    let mut aces = if (first == 1) { 1 } else { 0 };
    if (second == 1) {
        aces = aces + 1;
    };
    while (total > 21 && aces > 0) {
        total = total - 10;
        aces = aces - 1;
    };
    total
}

/// Plinko uses eight protocol-random left/right decisions. The result encodes
/// risk * 10 + landing bin, giving the frontend an auditable bucket result.
fun resolve_plinko(generator: &mut RandomGenerator, risk: u8): (u64, bool, u64) {
    let mut bin = 0u8;
    let mut step = 0u8;
    while (step < 8) {
        bin = bin + random::generate_u8_in_range(generator, 0, 1);
        step = step + 1;
    };
    let payout = plinko_payout(risk, bin);
    ((risk as u64) * 10 + (bin as u64), payout > 0, payout)
}

fun resolve_coinflip(generator: &mut RandomGenerator, choice: u8): (u64, bool, u64) {
    let outcome = random::generate_u8_in_range(generator, 0, 1);
    let won = outcome == choice;
    (outcome as u64, won, if (won) { COINFLIP_PAYOUT_BPS } else { 0 })
}

fun resolve_rps(generator: &mut RandomGenerator, choice: u8): (u64, bool, u64) {
    let outcome = random::generate_u8_in_range(generator, 0, 2);
    let won = outcome == choice || outcome == (choice + 2) % 3;
    let payout = if (outcome == choice) { 100 } else if (won) { RPS_WIN_PAYOUT_BPS } else { 0 };
    (outcome as u64, won, payout)
}

fun resolve_limbo(generator: &mut RandomGenerator, target: u8): (u64, bool, u64) {
    let outcome = random::generate_u8_in_range(generator, 1, 100);
    let won = outcome <= target;
    let payout = if (won) { LIMBO_RANGE_BASE_PAYOUT_BPS / (target as u64) } else { 0 };
    (outcome as u64, won, payout)
}

fun resolve_mines(generator: &mut RandomGenerator, selected_box: u8): (u64, bool, u64) {
    // Emit the seed so the frontend can reconstruct the same board after
    // settlement. The selected box remains the player's signed input.
    let seed = random::generate_u8_in_range(generator, 0, 99);
    let board_position = ((selected_box as u64) + (seed as u64)) % 100;
    let safe = board_position >= MINES_FIXED_MINE_COUNT;
    let payout = if (safe) { MINES_FIXED_PAYOUT_BPS } else { 0 };
    (seed as u64, safe, payout)
}

fun resolve_keno(generator: &mut RandomGenerator, choice: u8): (u64, bool, u64) {
    let outcome = random::generate_u8_in_range(generator, 0, 9);
    let won = outcome == choice;
    (outcome as u64, won, if (won) { 950 } else { 0 })
}

fun resolve_hilo(generator: &mut RandomGenerator, choice: u8): (u64, bool, u64) {
    let outcome = random::generate_u8_in_range(generator, 1, 13);
    let won = if (choice == 0) { outcome <= 6 } else { outcome >= 8 };
    (outcome as u64, won, if (won) { 196 } else { 0 })
}

fun resolve_range(generator: &mut RandomGenerator, width: u8): (u64, bool, u64) {
    // Exactly 100 equally likely outcomes. The previous inclusive 0..100
    // range gave every band one extra winning value and made narrow bands
    // strongly user-positive.
    let outcome = random::generate_u8_in_range(generator, 0, 99);
    let lower = 50 - (width / 2);
    let upper = lower + width - 1;
    let won = outcome >= lower && outcome <= upper;
    let payout = if (won) { LIMBO_RANGE_BASE_PAYOUT_BPS / (width as u64) } else { 0 };
    (outcome as u64, won, payout)
}

fun resolve_tower(generator: &mut RandomGenerator, floor: u8): (u64, bool, u64) {
    let outcome = random::generate_u8_in_range(generator, 0, 2);
    let won = outcome == floor;
    let payout = if (won) { TOWER_PAYOUT_BPS } else { 0 };
    (outcome as u64, won, payout)
}

fun resolve_baccarat(generator: &mut RandomGenerator, choice: u8): (u64, bool, u64) {
    let player = random::generate_u8_in_range(generator, 0, 9);
    let banker = random::generate_u8_in_range(generator, 0, 9);
    let outcome = if (player > banker) { 0 } else if (banker > player) { 1 } else { 2 };
    let won = outcome == choice || outcome == 2;
    let payout = if (outcome == 2) {
        100
    } else if (won) {
        if (choice == 1) { BACCARAT_BANKER_PAYOUT_BPS } else { BACCARAT_PLAYER_PAYOUT_BPS }
    } else {
        0
    };
    (outcome as u64, won, payout)
}

fun plinko_max_payout_bps(risk: u8): u64 {
    if (risk == 0) {
        270
    } else {
        500
    }
}

fun plinko_payout(risk: u8, bin: u8): u64 {
    if (risk == 0) {
        if (bin == 0 || bin == 8) {
            270
        } else if (bin == 1 || bin == 7) {
            135
        } else if (bin == 2 || bin == 6) {
            110
        } else if (bin == 3 || bin == 5) {
            90
        } else {
            70
        }
    } else if (risk == 1) {
        if (bin == 0 || bin == 8) {
            500
        } else if (bin == 1 || bin == 7) {
            250
        } else if (bin == 2 || bin == 6) {
            150
        } else if (bin == 3 || bin == 5) {
            75
        } else {
            0
        }
    } else if (bin == 0 || bin == 8) {
        500
    } else if (bin == 1 || bin == 7) {
        300
    } else if (bin == 2 || bin == 6) {
        120
    } else {
        0
    }
}

#[test]
fun test_wheel_payouts() {
    assert!(wheel_payout(0) == 150, 0);
    assert!(wheel_payout(1) == 0, 1);
    assert!(wheel_payout(2) == 150, 2);
    assert!(wheel_payout(3) == 0, 3);
    assert!(wheel_payout(4) == 150, 4);
    assert!(wheel_payout(5) == 0, 5);
    assert!(wheel_payout(6) == 150, 6);
    assert!(wheel_payout(7) == 0, 7);
    assert!(wheel_payout(8) == 150, 8);
    assert!(wheel_payout(9) == 0, 9);
    assert!(wheel_payout(10) == 390, 10);
    assert!(wheel_payout(11) == 0, 11);
}

#[test]
fun test_dice_probability_bound() {
    assert!(dice_payout(50, false) == 190, 12);
    assert!(dice_payout(50, true) == 190, 13);
    assert!(dice_payout(5, false) == 1_900, 14);
    assert!(dice_payout(5, true) == 100, 15);
    assert!(dice_payout(95, false) == 100, 16);
    assert!(dice_payout(95, true) == 1_900, 17);
}

#[test]
fun test_jackpot_payouts() {
    assert!(jackpot_payout(7, 7, 7) == 1_960, 18);
    assert!(jackpot_payout(4, 4, 4) == 1_000, 19);
    assert!(jackpot_payout(4, 4, 9) == 300, 20);
    assert!(jackpot_payout(1, 2, 3) == 200, 21);
    assert!(jackpot_payout(9, 0, 1) == 200, 22);
    assert!(jackpot_payout(1, 2, 4) == 0, 23);
}

#[test]
fun test_revenue_fee_rounding() {
    assert!(revenue_fee_for_test(1_000_000) == 25_000, 24);
    assert!(revenue_fee_for_test(1_234_567) == 30_864, 25);
}

#[test]
fun test_worst_case_liquidity_math() {
    assert!(worst_case_payout_bps(GAME_JACKPOT, 0, false, 500) == 500, 26);
    assert!(worst_case_payout_bps(GAME_WHEEL, 0, false, 500) == 390, 27);
    assert!(worst_case_payout_bps(GAME_DICE, 50, false, 500) == 190, 28);
    assert!(worst_case_payout_bps(GAME_DICE, 5, false, 500) == 500, 29);
    assert!(worst_case_payout_bps(GAME_DICE, 95, true, 500) == 500, 30);
    assert!(worst_case_payout_bps(GAME_BLACKJACK, 0, false, 500) == 230, 35);
    assert!(worst_case_payout_bps(GAME_RPS, 0, false, 500) == 185, 39);
    assert!(worst_case_payout_bps(GAME_BACCARAT, 0, false, 500) == 190, 40);
    assert!(worst_case_payout_bps(GAME_PLINKO, 0, false, 500) == 270, 36);
    assert!(worst_case_payout_bps(GAME_PLINKO, 1, false, 500) == 500, 37);
}

#[test]
fun test_five_x_cap_is_allowed_for_all_games() {
    assert!(DEFAULT_JASON_MAX_PAYOUT_BPS == 500, 31);
    assert!(MAX_ALLOWED_PAYOUT_BPS >= 500, 32);
    assert!(wheel_payout(10) == 390, 33);
    assert!(jackpot_payout(7, 7, 7) == 1_960, 34);
    assert!(worst_case_payout_bps(GAME_DICE, 5, false, DEFAULT_JASON_MAX_PAYOUT_BPS) == 500, 35);
    assert!(plinko_payout(0, 4) == 70, 36);
    assert!(plinko_payout(1, 0) == 500, 37);
    assert!(plinko_payout(2, 4) == 0, 38);
}

#[test]
fun test_blackjack_card_values_and_aces() {
    assert!(blackjack_card_value(1) == 11, 39);
    assert!(blackjack_card_value(10) == 10, 40);
    assert!(blackjack_card_value(13) == 10, 41);
    assert!(blackjack_total(1, 10) == 21, 42);
    assert!(blackjack_total(1, 9) == 20, 43);
    assert!(blackjack_total(1, 1) == 12, 44);
}

#[test]
fun test_bounded_blackjack_payout_schedule() {
    assert!(blackjack_payout_bps(BLACKJACK_RESULT_LOSS) == 0, 45);
    assert!(blackjack_payout_bps(BLACKJACK_RESULT_WIN) == 185, 46);
    assert!(blackjack_payout_bps(BLACKJACK_RESULT_PUSH) == 100, 47);
    assert!(blackjack_payout_bps(BLACKJACK_RESULT_NATURAL) == 230, 48);
    assert!(BLACKJACK_NATURAL_PAYOUT_BPS < 250, 49);
}

#[test]
fun test_bounded_new_game_payouts() {
    assert!(RPS_WIN_PAYOUT_BPS == 185, 50);
    assert!((100 + RPS_WIN_PAYOUT_BPS) / 3 <= 95, 51);
    assert!(BACCARAT_PLAYER_PAYOUT_BPS == 190, 52);
    assert!(BACCARAT_BANKER_PAYOUT_BPS == 190, 53);
    assert!((45 * BACCARAT_BANKER_PAYOUT_BPS + 10 * 100) <= 9_550, 54);
}

#[test]
fun test_jason_house_game_pack_payouts() {
    assert!(worst_case_payout_bps(GAME_CRASH, 2, false, 500) == 190, 55);
    assert!(worst_case_payout_bps(GAME_CRASH, 5, false, 500) == 475, 56);
    assert!(worst_case_payout_bps(GAME_SIC_BO, 0, false, 500) == SIC_BO_PAYOUT_BPS, 57);
    assert!(worst_case_payout_bps(GAME_CRAPS, 0, false, 500) == CRAPS_PASS_PAYOUT_BPS, 58);
    assert!(worst_case_payout_bps(GAME_CASINO_WAR, 0, false, 500) == RANK_DUEL_PAYOUT_BPS, 59);
    assert!(worst_case_payout_bps(GAME_DRAGON_TIGER, 1, false, 500) == RANK_DUEL_PAYOUT_BPS, 60);
    assert!(worst_case_payout_bps(GAME_BINGO, 3, false, 500) == BINGO_PAYOUT_BPS, 61);
    assert!(worst_case_payout_bps(GAME_DARTS, 2, false, 500) == DARTS_PAYOUT_BPS, 62);
    assert!(worst_case_payout_bps(GAME_THREE_DOORS, 1, false, 500) == THREE_DOORS_PAYOUT_BPS, 63);
    assert!(worst_case_payout_bps(GAME_TEDDY_PICKER, 0, false, 500) == TEDDY_MAX_PAYOUT_BPS, 64);
    assert!(worst_case_payout_bps(GAME_DUCK_RACE, 3, false, 500) == DUCK_RACE_PAYOUT_BPS, 73);
    assert!(teddy_picker_payout(34) == 0, 65);
    assert!(teddy_picker_payout(35) == 100, 66);
    assert!(teddy_picker_payout(65) == 150, 67);
    assert!(teddy_picker_payout(85) == 200, 68);
    assert!(teddy_picker_payout(95) == 300, 69);
    assert!((30 * 100 + 20 * 150 + 10 * 200 + 5 * 300) == 9_500, 70);
    assert!(105 * SIC_BO_PAYOUT_BPS <= 216 * 95, 71);
    assert!(78 * RANK_DUEL_PAYOUT_BPS + 13 * 100 <= 169 * 95, 72);
    assert!(DUCK_RACE_PAYOUT_BPS / 4 == 95, 74);
}

#[test]
fun test_sic_bo_exhaustive_totals_and_triples() {
    let mut low_wins = 0u64;
    let mut high_wins = 0u64;
    let mut first = 1u8;
    while (first <= 6) {
        let mut second = 1u8;
        while (second <= 6) {
            let mut third = 1u8;
            while (third <= 6) {
                let low = sic_bo_wins(first, second, third, 0);
                let high = sic_bo_wins(first, second, third, 1);
                let encoded = encode_sic_bo_outcome(first, second, third);
                assert!(encoded / 100 == first as u64, 79);
                assert!((encoded / 10) % 10 == second as u64, 80);
                assert!(encoded % 10 == third as u64, 81);
                assert!(!(low && high), 75);
                if (first == second && second == third) {
                    assert!(!low && !high, 76);
                };
                if (low) low_wins = low_wins + 1;
                if (high) high_wins = high_wins + 1;
                third = third + 1;
            };
            second = second + 1;
        };
        first = first + 1;
    };
    assert!(low_wins == 105 && high_wins == 105, 77);
    assert!(low_wins * SIC_BO_PAYOUT_BPS <= 216 * 95, 78);
}

/// Exercise the actual randomness dispatch, not only the advertised constants.
/// Every valid selection must produce an outcome whose claim fits its reserve.
#[test]
fun test_house_pack_random_dispatch_and_reserve_bounds() {
    let mut generator = random::new_generator_for_testing();
    let mut game = GAME_CRASH;
    while (game <= GAME_DUCK_RACE) {
        let mut target = if (game == GAME_CRASH) { 2u8 } else { 0u8 };
        let max_target = if (game == GAME_CRASH) { 5 }
            else if (game == GAME_CRAPS) { 0 }
            else if (game == GAME_SIC_BO || game == GAME_CASINO_WAR || game == GAME_DRAGON_TIGER) { 1 }
            else if (game == GAME_THREE_DOORS) { 2 }
            else { 3 };
        while (target <= max_target) {
            validate_round(game, target, false, 500);
            let reserve = worst_case_payout_bps(game, target, false, 500);
            let mut sample = 0u8;
            while (sample < 32) {
                let (outcome, won, payout) = resolve_round(&mut generator, game, target, false);
                assert!(payout <= reserve, 79);
                assert!(won == (payout > 0), 80);
                if (game == GAME_CRASH) {
                    assert!(outcome >= 1 && outcome <= 100, 82);
                    assert!(won == (outcome <= (100 / target as u64)), 83);
                    assert!(payout == if (won) { (target as u64) * 95 } else { 0 }, 119);
                } else if (game == GAME_SIC_BO) {
                    let first = (outcome / 100) as u8;
                    let second = ((outcome / 10) % 10) as u8;
                    let third = (outcome % 10) as u8;
                    assert!(first >= 1 && first <= 6, 84);
                    assert!(second >= 1 && second <= 6, 85);
                    assert!(third >= 1 && third <= 6, 86);
                    assert!(outcome == encode_sic_bo_outcome(first, second, third), 87);
                    assert!(won == sic_bo_wins(first, second, third, target), 88);
                    assert!(payout == if (won) { SIC_BO_PAYOUT_BPS } else { 0 }, 120);
                } else if (game == GAME_CRAPS) {
                    let come_out = outcome / 100;
                    let final_roll = outcome % 100;
                    assert!(come_out >= 2 && come_out <= 12, 89);
                    assert!(final_roll >= 2 && final_roll <= 12, 90);
                    let expected_win = come_out == 7 || come_out == 11
                        || (come_out != 2 && come_out != 3 && come_out != 12 && final_roll == come_out);
                    assert!(won == expected_win, 121);
                    assert!(payout == if (won) { CRAPS_PASS_PAYOUT_BPS } else { 0 }, 122);
                } else if (game == GAME_CASINO_WAR || game == GAME_DRAGON_TIGER) {
                    assert!(outcome / 100 >= 1 && outcome / 100 <= 13, 91);
                    assert!(outcome % 100 >= 1 && outcome % 100 <= 13, 92);
                    let player_rank = outcome / 100;
                    let house_rank = outcome % 100;
                    let player_value = if (player_rank == 1) { 14 } else { player_rank };
                    let house_value = if (house_rank == 1) { 14 } else { house_rank };
                    let selected_side_wins = if (target == 0) {
                        player_value > house_value
                    } else {
                        house_value > player_value
                    };
                    let expected_win = player_rank == house_rank || selected_side_wins;
                    assert!(won == expected_win, 123);
                    let expected_payout = if (player_rank == house_rank) { 100 }
                        else if (won) { RANK_DUEL_PAYOUT_BPS }
                        else { 0 };
                    assert!(payout == expected_payout, 124);
                } else if (game == GAME_TEDDY_PICKER) {
                    assert!(outcome < 100, 94);
                    assert!(payout == teddy_picker_payout(outcome as u8), 95);
                } else {
                    let lanes = if (game == GAME_THREE_DOORS) { 3 } else { 4 };
                    assert!(outcome < lanes, 96);
                    assert!(won == (outcome == target as u64), 97);
                    let scheduled_payout = if (game == GAME_THREE_DOORS) { THREE_DOORS_PAYOUT_BPS }
                        else if (game == GAME_DUCK_RACE) { DUCK_RACE_PAYOUT_BPS }
                        else if (game == GAME_BINGO) { BINGO_PAYOUT_BPS }
                        else { DARTS_PAYOUT_BPS };
                    assert!(payout == if (won) { scheduled_payout } else { 0 }, 125);
                };
                sample = sample + 1;
            };
            target = target + 1;
        };
        game = if (game + 1 == GAME_BINGO) { game + 2 } else { game + 1 };
    };
}

#[test]
#[expected_failure(abort_code = E_INVALID_TARGET)]
fun test_house_pack_rejects_invalid_crash_cashout() {
    validate_round(GAME_CRASH, 1, false, 500);
}

#[test]
#[expected_failure(abort_code = E_INVALID_TARGET)]
fun test_house_pack_rejects_invalid_door() {
    validate_round(GAME_THREE_DOORS, 3, false, 500);
}

#[test]
#[expected_failure(abort_code = E_INVALID_LIMITS)]
fun test_house_pack_rejects_underreserved_teddy_cap() {
    validate_round(GAME_TEDDY_PICKER, 0, false, TEDDY_MAX_PAYOUT_BPS - 1);
}

#[test]
fun test_house_pack_minimum_caps_and_reserve_boundaries() {
    let mut game = GAME_CRASH;
    while (game <= GAME_DUCK_RACE) {
        let min_target = if (game == GAME_CRASH) { 2u8 } else { 0u8 };
        let max_target = if (game == GAME_CRASH) { 5u8 }
            else if (game == GAME_CRAPS) { 0u8 }
            else if (game == GAME_SIC_BO || game == GAME_CASINO_WAR || game == GAME_DRAGON_TIGER) { 1u8 }
            else if (game == GAME_THREE_DOORS) { 2u8 }
            else { 3u8 };
        let mut target = min_target;
        while (target <= max_target) {
            let required = house_pack_required_payout_bps(game, target);
            assert!(house_pack_payout_cap_sufficient(game, target, required), 104);
            if (required > 0) {
                assert!(!house_pack_payout_cap_sufficient(game, target, required - 1), 105);
            };
            validate_round(game, target, false, required);
            target = target + 1;
        };
        game = if (game + 1 == GAME_BINGO) { game + 2 } else { game + 1 };
    };
    assert!(house_has_reserve_room(1_000, 600, 400), 106);
    assert!(!house_has_reserve_room(1_000, 600, 401), 107);
    assert!(!house_has_reserve_room(500, 501, 0), 108);
    assert!(house_has_reserve_room(0, 0, 0), 109);
    let mut ctx = tx_context::dummy();
    let mut reserve_uid = object::new(&mut ctx);
    add_locked_reserve(&mut reserve_uid, 100);
    add_locked_reserve(&mut reserve_uid, 300);
    assert!(locked_reserve(&reserve_uid) == 400, 116);
    release_locked_reserve(&mut reserve_uid, 100);
    assert!(locked_reserve(&reserve_uid) == 300, 117);
    release_locked_reserve(&mut reserve_uid, 300);
    assert!(locked_reserve(&reserve_uid) == 0, 118);
    object::delete(reserve_uid);
}

#[test]
#[expected_failure(abort_code = E_INVALID_TARGET)]
fun test_house_pack_rejects_invalid_sic_bo_side() {
    validate_round(GAME_SIC_BO, 2, false, 500);
}

#[test]
#[expected_failure(abort_code = E_INVALID_TARGET)]
fun test_house_pack_rejects_invalid_craps_target() {
    validate_round(GAME_CRAPS, 1, false, 500);
}

#[test]
#[expected_failure(abort_code = E_INVALID_TARGET)]
fun test_house_pack_rejects_invalid_casino_war_side() {
    validate_round(GAME_CASINO_WAR, 2, false, 500);
}

#[test]
#[expected_failure(abort_code = E_INVALID_TARGET)]
fun test_house_pack_rejects_invalid_dragon_tiger_side() {
    validate_round(GAME_DRAGON_TIGER, 2, false, 500);
}

#[test]
#[expected_failure(abort_code = E_GAME_NOT_SUPPORTED)]
fun test_generic_bingo_path_is_disabled() {
    validate_round(GAME_BINGO, 4, false, 500);
}

#[test]
#[expected_failure(abort_code = E_INVALID_TARGET)]
fun test_house_pack_rejects_invalid_darts_zone() {
    validate_round(GAME_DARTS, 4, false, 500);
}

#[test]
#[expected_failure(abort_code = E_INVALID_TARGET)]
fun test_house_pack_rejects_invalid_teddy_lane() {
    validate_round(GAME_TEDDY_PICKER, 4, false, 500);
}

#[test]
#[expected_failure(abort_code = E_INVALID_TARGET)]
fun test_house_pack_rejects_invalid_duck_lane() {
    validate_round(GAME_DUCK_RACE, 4, false, 500);
}

#[test]
#[expected_failure(abort_code = E_INVALID_LIMITS)]
fun test_house_pack_rejects_underreserved_crash_cap() {
    validate_round(GAME_CRASH, 5, false, 474);
}

#[test]
#[expected_failure(abort_code = E_INVALID_LIMITS)]
fun test_house_pack_rejects_underreserved_sic_bo_cap() {
    validate_round(GAME_SIC_BO, 0, false, SIC_BO_PAYOUT_BPS - 1);
}

#[test]
#[expected_failure(abort_code = E_INVALID_LIMITS)]
fun test_house_pack_rejects_underreserved_craps_cap() {
    validate_round(GAME_CRAPS, 0, false, CRAPS_PASS_PAYOUT_BPS - 1);
}

#[test]
#[expected_failure(abort_code = E_INVALID_LIMITS)]
fun test_house_pack_rejects_underreserved_rank_duel_cap() {
    validate_round(GAME_CASINO_WAR, 0, false, RANK_DUEL_PAYOUT_BPS - 1);
}

#[test]
#[expected_failure(abort_code = E_INVALID_LIMITS)]
fun test_house_pack_rejects_underreserved_dragon_tiger_cap() {
    validate_round(GAME_DRAGON_TIGER, 1, false, RANK_DUEL_PAYOUT_BPS - 1);
}

#[test]
#[expected_failure(abort_code = E_GAME_NOT_SUPPORTED)]
fun test_generic_bingo_path_is_disabled_even_with_a_low_cap() {
    validate_round(GAME_BINGO, 0, false, BINGO_PAYOUT_BPS - 1);
}

#[test]
fun test_jason_bingo_uses_100_numbers_20_draws_and_ten_hit_threshold() {
    let mut cards = vector::empty<u8>();
    let mut number = 1u64;
    while (number <= 200) {
        vector::push_back(&mut cards, number as u8);
        number = number + 1;
    };
    let mut draws = vector::empty<u8>();
    let mut index = 1u64;
    while (index <= 9) {
        vector::push_back(&mut draws, index as u8);
        index = index + 1;
    };
    index = 101;
    while (index <= 111) {
        vector::push_back(&mut draws, index as u8);
        index = index + 1;
    };
    let (hits, winners, winning_count) = score_jason_bingo_cards(&cards, &draws, 2);
    assert!(vector::length(&hits) == 2 && *vector::borrow(&hits, 0) == 9, 150);
    assert!(*vector::borrow(&hits, 1) == 11, 151);
    assert!(*vector::borrow(&winners, 0) == 0 && *vector::borrow(&winners, 1) == 1, 152);
    assert!(winning_count == 1, 153);
    assert!(BINGO_PAYOUT_BPS == 160, 154);
    assert!(BINGO_CARD_PRICE * BINGO_PAYOUT_BPS / 100 == 160_000_000, 155);
    assert!(BINGO_CARD_PRICE * BINGO_PAYOUT_BPS / 100
        + BINGO_CARD_PRICE * REVENUE_FEE_BPS / BASIS_POINTS == 162_500_000, 156);
}

#[test]
fun test_jason_bingo_random_cards_and_draws_are_unique_and_bounded() {
    let mut generator = random::new_generator_for_testing();
    let cards = generate_jason_bingo_cards(&mut generator, 2);
    let draws = generate_jason_bingo_draw(&mut generator);
    assert!(vector::length(&cards) == 200 && vector::length(&draws) == 20, 157);
    let mut card_index = 0;
    while (card_index < 2) {
        let mut left = 0;
        while (left < 100) {
            let value = *vector::borrow(&cards, card_index * 100 + left);
            assert!(value > 0 && (value as u64) <= BINGO_POOL_SIZE, 158);
            let mut right = left + 1;
            while (right < 100) {
                assert!(
                    value != *vector::borrow(&cards, card_index * 100 + right),
                    159,
                );
                right = right + 1;
            };
            left = left + 1;
        };
        card_index = card_index + 1;
    };
    let mut left = 0;
    while (left < BINGO_DRAW_COUNT) {
        let value = *vector::borrow(&draws, left);
        assert!(value > 0 && (value as u64) <= BINGO_POOL_SIZE, 160);
        let mut right = left + 1;
        while (right < BINGO_DRAW_COUNT) {
            assert!(value != *vector::borrow(&draws, right), 161);
            right = right + 1;
        };
        left = left + 1;
    };
}

#[test]
#[expected_failure(abort_code = E_INVALID_LIMITS)]
fun test_house_pack_rejects_underreserved_darts_cap() {
    validate_round(GAME_DARTS, 0, false, DARTS_PAYOUT_BPS - 1);
}

#[test]
#[expected_failure(abort_code = E_INVALID_LIMITS)]
fun test_house_pack_rejects_underreserved_doors_cap() {
    validate_round(GAME_THREE_DOORS, 0, false, THREE_DOORS_PAYOUT_BPS - 1);
}

#[test]
#[expected_failure(abort_code = E_INVALID_LIMITS)]
fun test_house_pack_rejects_underreserved_duck_race_cap() {
    validate_round(GAME_DUCK_RACE, 0, false, DUCK_RACE_PAYOUT_BPS - 1);
}

#[test]
#[expected_failure(abort_code = E_INSUFFICIENT_VAULT)]
fun test_sui_house_cannot_unpause_without_reserve() {
    let mut ctx = tx_context::dummy();
    let mut house = House {
        id: object::new(&mut ctx),
        vault: balance::zero<SUI>(),
        min_bet: 1_000_000,
        max_bet: 10_000_000,
        max_payout_bps: 500,
        paused: true,
        round: 0,
    };
    let admin_cap = AdminCap { id: object::new(&mut ctx) };
    set_paused(&mut house, false, &admin_cap);
    transfer::share_object(house);
    transfer::transfer(admin_cap, @0xA11CE);
}

#[test]
fun test_sui_house_unpause_counts_locked_reserve() {
    let mut ctx = tx_context::dummy();
    let max_bet = 10_000_000u64;
    let locked = 1_000_000u64;
    let required = max_bet * 500 / 100 + max_bet * REVENUE_FEE_BPS / BASIS_POINTS;
    let funds = coin::mint_for_testing<SUI>(required + locked, &mut ctx);
    let mut house = House {
        id: object::new(&mut ctx),
        vault: coin::into_balance(funds),
        min_bet: 1_000_000,
        max_bet,
        max_payout_bps: 500,
        paused: true,
        round: 0,
    };
    add_locked_reserve(&mut house.id, locked);
    let admin_cap = AdminCap { id: object::new(&mut ctx) };
    set_paused(&mut house, false, &admin_cap);
    assert!(!house.paused, 130);
    transfer::share_object(house);
    transfer::transfer(admin_cap, @0xA11CE);
}

#[test]
#[expected_failure(abort_code = E_INSUFFICIENT_VAULT)]
fun test_jason_house_cannot_unpause_without_reserve() {
    let mut ctx = tx_context::dummy();
    let mut house = JasonHouse {
        id: object::new(&mut ctx),
        vault: balance::zero<SUIPUMP>(),
        min_bet: 1_000_000,
        max_bet: 10_000_000,
        max_payout_bps: 500,
        paused: true,
        round: 0,
    };
    let admin_cap = AdminCap { id: object::new(&mut ctx) };
    set_jason_paused(&mut house, false, &admin_cap);
    transfer::share_object(house);
    transfer::transfer(admin_cap, @0xA11CE);
}

#[test]
fun test_jason_house_unpause_counts_locked_reserve() {
    let mut ctx = tx_context::dummy();
    let max_bet = 10_000_000u64;
    let locked = 1_000_000u64;
    let required = max_bet * 500 / 100 + max_bet * REVENUE_FEE_BPS / BASIS_POINTS;
    let funds = coin::mint_for_testing<SUIPUMP>(required + locked, &mut ctx);
    let mut house = JasonHouse {
        id: object::new(&mut ctx),
        vault: coin::into_balance(funds),
        min_bet: 1_000_000,
        max_bet,
        max_payout_bps: 500,
        paused: true,
        round: 0,
    };
    add_locked_reserve(&mut house.id, locked);
    let admin_cap = AdminCap { id: object::new(&mut ctx) };
    set_jason_paused(&mut house, false, &admin_cap);
    assert!(!house.paused, 131);
    transfer::share_object(house);
    transfer::transfer(admin_cap, @0xA11CE);
}

#[test]
#[expected_failure(abort_code = E_INSUFFICIENT_VAULT)]
fun test_active_sui_house_cannot_raise_limits_past_free_vault() {
    let mut ctx = tx_context::dummy();
    let funds = coin::mint_for_testing<SUI>(10_000_000, &mut ctx);
    let mut house = House {
        id: object::new(&mut ctx),
        vault: coin::into_balance(funds),
        min_bet: 1_000_000,
        max_bet: 1_000_000,
        max_payout_bps: 500,
        paused: false,
        round: 0,
    };
    let admin_cap = AdminCap { id: object::new(&mut ctx) };
    set_limits(&mut house, 1_000_000, 10_000_000, 500, &admin_cap);
    transfer::share_object(house);
    transfer::transfer(admin_cap, @0xA11CE);
}

#[test]
#[expected_failure(abort_code = E_INSUFFICIENT_VAULT)]
fun test_active_jason_house_cannot_raise_limits_past_free_vault() {
    let mut ctx = tx_context::dummy();
    let funds = coin::mint_for_testing<SUIPUMP>(10_000_000, &mut ctx);
    let mut house = JasonHouse {
        id: object::new(&mut ctx),
        vault: coin::into_balance(funds),
        min_bet: 1_000_000,
        max_bet: 1_000_000,
        max_payout_bps: 500,
        paused: false,
        round: 0,
    };
    let admin_cap = AdminCap { id: object::new(&mut ctx) };
    set_jason_limits(&mut house, 1_000_000, 10_000_000, 500, &admin_cap);
    transfer::share_object(house);
    transfer::transfer(admin_cap, @0xA11CE);
}

#[test]
#[expected_failure(abort_code = E_INSUFFICIENT_VAULT)]
fun test_house_pack_underfunded_sui_commit_aborts_atomically() {
    let mut ctx = tx_context::dummy();
    let house_funds = coin::mint_for_testing<SUI>(1_000_000, &mut ctx);
    let mut house = House {
        id: object::new(&mut ctx),
        vault: coin::into_balance(house_funds),
        min_bet: 1_000_000,
        max_bet: 10_000_000,
        max_payout_bps: 500,
        paused: false,
        round: 0,
    };
    let revenue = RevenueConfig {
        id: object::new(&mut ctx),
        recipient: REVENUE_RECIPIENT,
        fee_bps: REVENUE_FEE_BPS,
    };
    let clock = clock::create_for_testing(&mut ctx);
    let stake = coin::mint_for_testing<SUI>(1_000_000, &mut ctx);
    commit_sui_round(&mut house, &revenue, GAME_CRASH, 5, false, stake, &clock, &mut ctx);
    transfer::share_object(house);
    transfer::share_object(revenue);
    clock::destroy_for_testing(clock);
}

#[test]
#[expected_failure(abort_code = E_INSUFFICIENT_VAULT)]
fun test_house_pack_underfunded_jason_commit_aborts_atomically() {
    let mut ctx = tx_context::dummy();
    let house_funds = coin::mint_for_testing<SUIPUMP>(1_000_000, &mut ctx);
    let mut house = JasonHouse {
        id: object::new(&mut ctx),
        vault: coin::into_balance(house_funds),
        min_bet: 1_000_000,
        max_bet: 10_000_000,
        max_payout_bps: 500,
        paused: false,
        round: 0,
    };
    let revenue = RevenueConfig {
        id: object::new(&mut ctx),
        recipient: REVENUE_RECIPIENT,
        fee_bps: REVENUE_FEE_BPS,
    };
    let clock = clock::create_for_testing(&mut ctx);
    let stake = coin::mint_for_testing<SUIPUMP>(1_000_000, &mut ctx);
    commit_jason_round(&mut house, &revenue, GAME_CRASH, 5, false, stake, &clock, &mut ctx);
    transfer::share_object(house);
    transfer::share_object(revenue);
    clock::destroy_for_testing(clock);
}

#[test]
fun test_house_pack_expiry_releases_both_asset_reserves() {
    let player = @0xA11CE;
    let mut scenario = test_scenario::begin(@0x0);
    let ctx = scenario.ctx();
    let starting_vault = 1_000_000_000;
    let house_funds = coin::mint_for_testing<SUI>(starting_vault, ctx);
    let jason_funds = coin::mint_for_testing<SUIPUMP>(starting_vault, ctx);
    transfer::share_object(House {
        id: object::new(ctx),
        vault: coin::into_balance(house_funds),
        min_bet: 1_000_000,
        max_bet: 10_000_000,
        max_payout_bps: 500,
        paused: false,
        round: 0,
    });
    transfer::share_object(JasonHouse {
        id: object::new(ctx),
        vault: coin::into_balance(jason_funds),
        min_bet: 1_000_000,
        max_bet: 10_000_000,
        max_payout_bps: 500,
        paused: false,
        round: 0,
    });
    transfer::share_object(RevenueConfig {
        id: object::new(ctx),
        recipient: REVENUE_RECIPIENT,
        fee_bps: REVENUE_FEE_BPS,
    });
    let clock = clock::create_for_testing(ctx);
    clock::share_for_testing(clock);
    let wager = 1_234_567;
    let fee = wager * REVENUE_FEE_BPS / BASIS_POINTS;

    scenario.next_tx(player);
    let mut sui_house = scenario.take_shared<House>();
    let mut jason_house = scenario.take_shared<JasonHouse>();
    let revenue = scenario.take_shared<RevenueConfig>();
    let clock = scenario.take_shared<Clock>();
    let sui_stake = coin::mint_for_testing<SUI>(wager, scenario.ctx());
    let jason_stake = coin::mint_for_testing<SUIPUMP>(wager, scenario.ctx());
    commit_sui_round(&mut sui_house, &revenue, GAME_CRASH, 5, false, sui_stake, &clock, scenario.ctx());
    commit_jason_round(&mut jason_house, &revenue, GAME_DUCK_RACE, 2, false, jason_stake, &clock, scenario.ctx());
    assert!(locked_reserve(&sui_house.id) > 0, 110);
    assert!(locked_reserve(&jason_house.id) > 0, 111);
    test_scenario::return_shared(sui_house);
    test_scenario::return_shared(jason_house);
    test_scenario::return_shared(revenue);
    test_scenario::return_shared(clock);

    scenario.next_tx(player);
    let mut sui_house = scenario.take_shared<House>();
    let mut jason_house = scenario.take_shared<JasonHouse>();
    let revenue = scenario.take_shared<RevenueConfig>();
    let mut clock = scenario.take_shared<Clock>();
    clock::increment_for_testing(&mut clock, ROUND_REVEAL_WINDOW_MS + 1);
    let sui_commitment = scenario.take_from_sender<RoundCommitment<SUI>>();
    let jason_commitment = scenario.take_from_sender<RoundCommitment<SUIPUMP>>();
    expire_sui_round(sui_commitment, &mut sui_house, &revenue, &clock, scenario.ctx());
    expire_jason_round(jason_commitment, &mut jason_house, &revenue, &clock, scenario.ctx());
    assert!(locked_reserve(&sui_house.id) == 0 && locked_reserve(&jason_house.id) == 0, 112);
    assert!(sui_house.round == 1 && jason_house.round == 1, 113);
    assert!(balance::value(&sui_house.vault) == starting_vault + wager - fee, 114);
    assert!(balance::value(&jason_house.vault) == starting_vault + wager - fee, 115);
    test_scenario::return_shared(sui_house);
    test_scenario::return_shared(jason_house);
    test_scenario::return_shared(revenue);
    test_scenario::return_shared(clock);
    scenario.end();
}

/// Full multi-transaction escrow/reveal/claim coverage for both real coin types.
/// Coins and randomness here are test-only; this never accesses a live House.
#[test]
fun test_house_pack_sui_and_jason_escrow_reveal_claim() {
    let player = @0xA11CE;
    let mut scenario = test_scenario::begin(@0x0);
    let ctx = scenario.ctx();
    let sui_funds = coin::mint_for_testing<SUI>(1_000_000_000_000, ctx);
    let jason_funds = coin::mint_for_testing<SUIPUMP>(1_000_000_000_000, ctx);
    transfer::share_object(House {
        id: object::new(ctx), vault: coin::into_balance(sui_funds),
        min_bet: 1_000_000, max_bet: 10_000_000, max_payout_bps: 500,
        paused: false, round: 0,
    });
    transfer::share_object(JasonHouse {
        id: object::new(ctx), vault: coin::into_balance(jason_funds),
        min_bet: 1_000_000, max_bet: 10_000_000, max_payout_bps: 500,
        paused: false, round: 0,
    });
    transfer::share_object(RevenueConfig {
        id: object::new(ctx), recipient: REVENUE_RECIPIENT, fee_bps: REVENUE_FEE_BPS,
    });
    random::create_for_testing(ctx);
    let clock = clock::create_for_testing(ctx);
    clock::share_for_testing(clock);
    let wager = 1_234_567;
    let fee = wager * REVENUE_FEE_BPS / BASIS_POINTS;
    let mut game = GAME_CRASH;
    while (game <= GAME_DUCK_RACE) {
        scenario.next_tx(player);
        let mut sui_house = scenario.take_shared<House>();
        let mut jason_house = scenario.take_shared<JasonHouse>();
        let revenue = scenario.take_shared<RevenueConfig>();
        let clock = scenario.take_shared<Clock>();
        let target = if (game == GAME_CRASH) { 3 } else { 0 };
        let sui_before = balance::value(&sui_house.vault);
        let jason_before = balance::value(&jason_house.vault);
        let reserve = wager * worst_case_payout_bps(game, target, false, 500) / 100 + fee;
        let sui_stake = coin::mint_for_testing<SUI>(wager, scenario.ctx());
        let jason_stake = coin::mint_for_testing<SUIPUMP>(wager, scenario.ctx());
        commit_sui_round(&mut sui_house, &revenue, game, target, false, sui_stake, &clock, scenario.ctx());
        commit_jason_round(&mut jason_house, &revenue, game, target, false, jason_stake, &clock, scenario.ctx());
        assert!(balance::value(&sui_house.vault) == sui_before, 94);
        assert!(balance::value(&jason_house.vault) == jason_before, 95);
        assert!(locked_reserve(&sui_house.id) == reserve, 96);
        assert!(locked_reserve(&jason_house.id) == reserve, 97);
        test_scenario::return_shared(sui_house);
        test_scenario::return_shared(jason_house);
        test_scenario::return_shared(revenue);
        test_scenario::return_shared(clock);

        scenario.next_tx(player);
        let mut sui_house = scenario.take_shared<House>();
        let mut jason_house = scenario.take_shared<JasonHouse>();
        let revenue = scenario.take_shared<RevenueConfig>();
        let clock = scenario.take_shared<Clock>();
        let randomness = scenario.take_shared<Random>();
        let sui_commitment = scenario.take_from_sender<RoundCommitment<SUI>>();
        let jason_commitment = scenario.take_from_sender<RoundCommitment<SUIPUMP>>();
        reveal_sui_round_safe(sui_commitment, &mut sui_house, &revenue, &randomness, &clock, scenario.ctx());
        reveal_jason_round_safe(jason_commitment, &mut jason_house, &revenue, &randomness, &clock, scenario.ctx());
        let sui_payout = sui_before + wager - fee - balance::value(&sui_house.vault);
        let jason_payout = jason_before + wager - fee - balance::value(&jason_house.vault);
        assert!(sui_payout + fee <= reserve && jason_payout + fee <= reserve, 98);
        assert!(locked_reserve(&sui_house.id) == 0 && locked_reserve(&jason_house.id) == 0, 99);
        let expected_round = (game - GAME_CRASH + 1) as u64
            - if (game > GAME_BINGO) { 1 } else { 0 };
        assert!(sui_house.round == expected_round, 100);
        assert!(jason_house.round == sui_house.round, 101);
        test_scenario::return_shared(sui_house);
        test_scenario::return_shared(jason_house);
        test_scenario::return_shared(revenue);
        test_scenario::return_shared(clock);
        test_scenario::return_shared(randomness);

        scenario.next_tx(player);
        if (sui_payout > 0) {
            let payout = scenario.take_from_sender<RoundPayout<SUI>>();
            assert!(payout.amount == sui_payout, 102);
            claim_sui_payout(payout, scenario.ctx());
        };
        if (jason_payout > 0) {
            let payout = scenario.take_from_sender<RoundPayout<SUIPUMP>>();
            assert!(payout.amount == jason_payout, 103);
            claim_jason_payout(payout, scenario.ctx());
        };
        game = if (game + 1 == GAME_BINGO) { game + 2 } else { game + 1 };
    };
    scenario.end();
}

#[test]
fun test_paid_jason_bingo_purchase_is_committed_before_keeper_settlement() {
    let admin = @0xA11CE;
    let player = @0xB0B;
    let keeper_address = @0xCAFE;
    let mut scenario = test_scenario::begin(@0x0);
    random::create_for_testing(scenario.ctx());
    scenario.next_tx(admin);
    let ctx = scenario.ctx();
    let starting_vault = 200_000_000;
    let house_funds = coin::mint_for_testing<SUIPUMP>(starting_vault, ctx);
    let mut house = JasonHouse {
        id: object::new(ctx),
        vault: coin::into_balance(house_funds),
        min_bet: 1_000_000,
        max_bet: 1_000_000_000,
        max_payout_bps: 500,
        paused: false,
        round: 0,
    };
    let revenue = RevenueConfig {
        id: object::new(ctx),
        recipient: REVENUE_RECIPIENT,
        fee_bps: REVENUE_FEE_BPS,
    };
    let admin_cap = AdminCap { id: object::new(ctx) };
    set_jason_bingo_keeper(&mut house, keeper_address, &admin_cap, ctx);
    assert!(!jason_bingo_enabled(&house.id), 175);
    set_jason_bingo_enabled(&mut house, true, &admin_cap);
    transfer::share_object(house);
    transfer::share_object(revenue);
    transfer::transfer(admin_cap, admin);

    scenario.next_tx(player);
    let mut house = scenario.take_shared<JasonHouse>();
    let revenue = scenario.take_shared<RevenueConfig>();
    let stake = coin::mint_for_testing<SUIPUMP>(BINGO_CARD_PRICE, scenario.ctx());
    buy_jason_bingo_cards(&mut house, &revenue, 1, stake, scenario.ctx());
    assert!(balance::value(&house.vault) == starting_vault, 162);
    assert!(locked_reserve(&house.id) == 162_500_000, 163);
    let pending_key = JasonBingoPendingRoundsKey { marker: true };
    let pending_rounds: &vector<ID> = dynamic_field::borrow(&house.id, pending_key);
    assert!(
        vector::length(pending_rounds) == 1,
        164,
    );
    test_scenario::return_shared(house);
    test_scenario::return_shared(revenue);

    scenario.next_tx(keeper_address);
    let mut house = scenario.take_shared<JasonHouse>();
    let revenue = scenario.take_shared<RevenueConfig>();
    let randomness = scenario.take_shared<Random>();
    let mut bingo_round = scenario.take_shared<JasonBingoRound>();
    let keeper = scenario.take_from_sender<JasonBingoKeeperCap>();
    assert!(
        bingo_round.phase == BINGO_PENDING
            && vector::is_empty(&bingo_round.card_numbers)
            && vector::is_empty(&bingo_round.draw_numbers),
        165,
    );
    settle_jason_bingo_round(
        &mut bingo_round,
        &mut house,
        &revenue,
        &keeper,
        &randomness,
        scenario.ctx(),
    );
    let fee = BINGO_CARD_PRICE * REVENUE_FEE_BPS / BASIS_POINTS;
    assert!(bingo_round.phase == BINGO_SETTLED, 166);
    assert!(bingo_round.house_round == 1 && house.round == 1, 167);
    assert!(vector::length(&bingo_round.card_numbers) == BINGO_NUMBERS_PER_CARD, 168);
    assert!(vector::length(&bingo_round.draw_numbers) == BINGO_DRAW_COUNT, 169);
    assert!(bingo_round.fee_amount == fee && balance::value(&bingo_round.payout) == bingo_round.payout_amount, 170);
    assert!(
        balance::value(&house.vault)
            == starting_vault + BINGO_CARD_PRICE - fee - bingo_round.payout_amount,
        171,
    );
    assert!(locked_reserve(&house.id) == 0, 172);
    assert!(!dynamic_field::exists_<JasonBingoPendingRoundsKey>(&house.id, pending_key), 173);
    test_scenario::return_shared(house);
    test_scenario::return_shared(revenue);
    test_scenario::return_shared(randomness);
    test_scenario::return_shared(bingo_round);
    transfer::transfer(keeper, keeper_address);

    scenario.next_tx(player);
    let mut bingo_round = scenario.take_shared<JasonBingoRound>();
    if (bingo_round.payout_amount > 0) {
        claim_jason_bingo_payout(&mut bingo_round, scenario.ctx());
        assert!(bingo_round.payout_claimed, 174);
    };
    test_scenario::return_shared(bingo_round);
    scenario.end();
}

fun wheel_payout(slot: u8): u64 {
    if (slot == 0 || slot == 8) {
        150
    } else if (slot == 2) {
        150
    } else if (slot == 4) {
        150
    } else if (slot == 6) {
        150
    } else if (slot == 10) {
        390
    } else {
        0
    }
}

fun dice_payout(target: u8, above: bool): u64 {
    let chance = if (above) { 100 - target } else { target };
    DICE_BASE_PAYOUT_BPS / (chance as u64)
}

fun jackpot_payout(first: u8, second: u8, third: u8): u64 {
    let matched = first == second && second == third;
    let pair = first == second || second == third || first == third;
    let sequence = (first + 1) % 10 == second && (second + 1) % 10 == third;
    if (matched && first == 7) {
        1_960
    } else if (matched) {
        1_000
    } else if (pair) {
        300
    } else if (sequence) {
        200
    } else {
        0
    }
}

fun revenue_fee_for_test(amount: u64): u64 {
    amount * REVENUE_FEE_BPS / BASIS_POINTS
}