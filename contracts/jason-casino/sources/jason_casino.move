module jason_casino::casino;

use sui::balance::{Self, Balance};
use sui::clock::{Self, Clock};
use sui::coin::{Self, Coin};
use sui::event;
use sui::object::{Self, UID};
use sui::random::{Self, Random, RandomGenerator};
use sui::sui::SUI;
use sui::transfer;
use sui::tx_context::{Self, TxContext};
use suipump::suipump::SUIPUMP;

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
const RPS_WIN_PAYOUT_BPS: u64 = 194;
const BACCARAT_PLAYER_PAYOUT_BPS: u64 = 190;
const BACCARAT_BANKER_PAYOUT_BPS: u64 = 195;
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

const MIN_ALLOWED_BET: u64 = 1_000_000;
const MAX_ALLOWED_BET: u64 = 100_000_000_000;
const MAX_ALLOWED_PAYOUT_BPS: u64 = 2_500;
const REVENUE_FEE_BPS: u64 = 250;
const BASIS_POINTS: u64 = 10_000;
/// Payout values use hundredths of a stake (196 = 1.96x). Every published
/// game rule is bounded at or below a 98% expected return before the separate
/// protocol fee. Results are still generated exclusively from Sui protocol
/// randomness.
const TARGET_RTP_BPS: u64 = 9_800;
const JASON_DECIMALS: u8 = 6;
const JASON_MIN_BET: u64 = 1_000_000;
const JASON_MAX_BET: u64 = 10_000_000_000;
const DEFAULT_JASON_MAX_PAYOUT_BPS: u64 = 500;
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
/// preserves the layout and storage of the existing SUI House on upgrade.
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

fun init(ctx: &mut TxContext) {
    let sender = tx_context::sender(ctx);
    let house = House {
        id: object::new(ctx),
        vault: balance::zero<SUI>(),
        min_bet: MIN_ALLOWED_BET,
        max_bet: 10_000_000_000,
        max_payout_bps: 1_960,
        paused: false,
        round: 0,
    };
    transfer::share_object(house);
    transfer::transfer(AdminCap { id: object::new(ctx) }, sender);
}

/// Fund the shared vault. This is deliberately capability-gated so users
/// cannot accidentally deposit into an unverified house.
public entry fun deposit(house: &mut House, funds: Coin<SUI>, _: &AdminCap) {
    let amount = coin::value(&funds);
    balance::join(&mut house.vault, coin::into_balance(funds));
    event::emit(DepositEvent {
        amount,
        vault_balance: balance::value(&house.vault),
    });
}

/// Withdraw only an explicit amount. This does not bypass the play limits;
/// operators should keep enough liquidity in the vault for advertised payouts.
public entry fun withdraw(house: &mut House, amount: u64, _: &AdminCap, ctx: &mut TxContext) {
    assert!(house.paused, E_HOUSE_NOT_PAUSED);
    assert!(amount <= balance::value(&house.vault), E_INSUFFICIENT_VAULT);
    let funds = coin::from_balance(balance::split(&mut house.vault, amount), ctx);
    transfer::public_transfer(funds, REVENUE_RECIPIENT);
    event::emit(HouseWithdrawalEvent {
        recipient: REVENUE_RECIPIENT,
        amount,
    });
}

public entry fun set_paused(house: &mut House, paused: bool, _: &AdminCap) {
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
public entry fun set_limits(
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
public entry fun create_revenue_config(_: &AdminCap, ctx: &mut TxContext) {
    transfer::share_object(RevenueConfig {
        id: object::new(ctx),
        recipient: REVENUE_RECIPIENT,
        fee_bps: REVENUE_FEE_BPS,
    });
}

/// Create the JASON House after this package is upgraded. It starts paused so
/// funding, limits, and custody can be reviewed before the first round.
public entry fun create_jason_house(_: &AdminCap, ctx: &mut TxContext) {
    transfer::share_object(JasonHouse {
        id: object::new(ctx),
        vault: balance::zero<SUIPUMP>(),
        min_bet: JASON_MIN_BET,
        max_bet: JASON_MAX_BET,
        max_payout_bps: DEFAULT_JASON_MAX_PAYOUT_BPS,
        paused: true,
        round: 0,
    });
}

public entry fun deposit_jason(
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

public entry fun withdraw_jason(
    house: &mut JasonHouse,
    amount: u64,
    _: &AdminCap,
    ctx: &mut TxContext,
) {
    assert!(house.paused, E_HOUSE_NOT_PAUSED);
    assert!(amount <= balance::value(&house.vault), E_INSUFFICIENT_VAULT);
    let funds = coin::from_balance(balance::split(&mut house.vault, amount), ctx);
    transfer::public_transfer(funds, REVENUE_RECIPIENT);
    event::emit(HouseWithdrawalEvent {
        recipient: REVENUE_RECIPIENT,
        amount,
    });
}

public entry fun set_jason_paused(house: &mut JasonHouse, paused: bool, _: &AdminCap) {
    let old_paused = house.paused;
    house.paused = paused;
    if (old_paused != paused) {
        event::emit(JasonPauseChangeEvent {
            old_paused,
            new_paused: paused,
        });
    };
}

public entry fun set_jason_limits(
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

/// Play with a JASON coin. The same on-chain random outcome, payout cap,
/// pre-existing-liquidity check, and fixed 2.5% fee apply as for SUI.
entry fun play_jason_with_revenue(
    house: &mut JasonHouse,
    revenue: &RevenueConfig,
    randomness: &Random,
    game: u8,
    target: u8,
    above: bool,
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
    assert!(game <= GAME_CRASH, E_GAME_NOT_SUPPORTED);
    if (game == GAME_DICE) {
        assert!(target >= 5 && target <= 95, E_INVALID_TARGET);
    } else if (game == GAME_PLINKO) {
        assert!(target <= 2, E_INVALID_TARGET);
    } else if (game == GAME_COINFLIP || game == GAME_HILO || game == GAME_BACCARAT) {
        assert!(target <= 1, E_INVALID_TARGET);
    } else if (game == GAME_RPS) {
        assert!(target <= 2, E_INVALID_TARGET);
    } else if (game == GAME_LIMBO || game == GAME_RANGE) {
        assert!(target >= 2 && target <= 50, E_INVALID_TARGET);
    } else if (game == GAME_MINES || game == GAME_TOWER) {
        assert!(target <= 2, E_INVALID_TARGET);
    } else if (game == GAME_KENO) {
        assert!(target <= 9, E_INVALID_TARGET);
    } else if (game == GAME_CRASH) {
        assert!(target >= 2 && target <= 20, E_INVALID_TARGET);
    };

    let fee = amount * revenue.fee_bps / BASIS_POINTS;
    assert!(fee > 0, E_INVALID_STAKE);
    let worst_case_payout_bps = worst_case_payout_bps(game, target, above, house.max_payout_bps);
    let required_liquidity = amount * worst_case_payout_bps / 100 + fee;
    assert!(
        balance::value(&house.vault) >= required_liquidity,
        E_INSUFFICIENT_VAULT,
    );

    balance::join(&mut house.vault, coin::into_balance(stake));
    let mut generator = random::new_generator(randomness, ctx);
    let (outcome, won, payout_bps) = resolve_round(&mut generator, game, target, above);
    let payout_bps = if (payout_bps > house.max_payout_bps) {
        house.max_payout_bps
    } else {
        payout_bps
    };
    let payout = if (won) {
        amount * payout_bps / 100
    } else {
        0
    };
    let vault_value = balance::value(&house.vault);
    assert!(payout <= vault_value, E_INSUFFICIENT_VAULT);
    assert!(fee <= vault_value - payout, E_INSUFFICIENT_VAULT);

    house.round = house.round + 1;
    if (payout > 0) {
        let winnings = coin::from_balance(balance::split(&mut house.vault, payout), ctx);
        transfer::public_transfer(winnings, tx_context::sender(ctx));
    };
    let revenue_coin = coin::from_balance(balance::split(&mut house.vault, fee), ctx);
    transfer::public_transfer(revenue_coin, revenue.recipient);

    event::emit(PlayEvent {
        player: tx_context::sender(ctx),
        game,
        outcome,
        stake: amount,
        payout,
        won,
        round: house.round,
    });
    event::emit(RevenueEvent {
        player: tx_context::sender(ctx),
        recipient: revenue.recipient,
        game,
        stake: amount,
        fee,
        round: house.round,
    });
}

/// Open a full Blackjack hand. The session is owned by the player, while the
/// wager is held in Move until the player stands, busts, or forfeits.
public entry fun open_blackjack(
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
    assert!(
        balance::value(&house.vault) >= amount * BLACKJACK_NATURAL_PAYOUT_BPS / 100 + fee,
        E_INSUFFICIENT_VAULT,
    );

    let sender = tx_context::sender(ctx);
    let mut generator = random::new_generator(randomness, ctx);
    let mut player_cards = vector::empty<u8>();
    let mut dealer_cards = vector::empty<u8>();
    vector::push_back(&mut player_cards, blackjack_draw(&mut generator));
    vector::push_back(&mut player_cards, blackjack_draw(&mut generator));
    vector::push_back(&mut dealer_cards, blackjack_draw(&mut generator));
    vector::push_back(&mut dealer_cards, blackjack_draw(&mut generator));
    let player_total = blackjack_hand_total(&player_cards);
    let session = BlackjackSession {
        id: object::new(ctx),
        player: sender,
        stake: coin::into_balance(stake),
        wager: amount,
        player_cards,
        dealer_cards,
        status: BLACKJACK_ACTIVE,
    };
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
public entry fun hit_blackjack(
    session: BlackjackSession,
    house: &mut House,
    revenue: &RevenueConfig,
    randomness: &Random,
    ctx: &mut TxContext,
) {
    assert!(session.player == tx_context::sender(ctx), E_INVALID_STAKE);
    assert!(session.status == BLACKJACK_ACTIVE, E_INVALID_STAKE);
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
public entry fun stand_blackjack(
    session: BlackjackSession,
    house: &mut House,
    revenue: &RevenueConfig,
    randomness: &Random,
    ctx: &mut TxContext,
) {
    assert!(session.player == tx_context::sender(ctx), E_INVALID_STAKE);
    assert!(session.status == BLACKJACK_ACTIVE, E_INVALID_STAKE);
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
public entry fun forfeit_blackjack(
    session: BlackjackSession,
    house: &mut House,
    ctx: &mut TxContext,
) {
    assert!(session.player == tx_context::sender(ctx), E_INVALID_STAKE);
    assert!(session.status == BLACKJACK_ACTIVE, E_INVALID_STAKE);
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
public entry fun open_jason_blackjack(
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
    assert!(
        balance::value(&house.vault) >= amount * BLACKJACK_NATURAL_PAYOUT_BPS / 100 + fee,
        E_INSUFFICIENT_VAULT,
    );

    let sender = tx_context::sender(ctx);
    let mut generator = random::new_generator(randomness, ctx);
    let mut player_cards = vector::empty<u8>();
    let mut dealer_cards = vector::empty<u8>();
    vector::push_back(&mut player_cards, blackjack_draw(&mut generator));
    vector::push_back(&mut player_cards, blackjack_draw(&mut generator));
    vector::push_back(&mut dealer_cards, blackjack_draw(&mut generator));
    vector::push_back(&mut dealer_cards, blackjack_draw(&mut generator));
    let player_total = blackjack_hand_total(&player_cards);
    let session = JasonBlackjackSession {
        id: object::new(ctx),
        player: sender,
        stake: coin::into_balance(stake),
        wager: amount,
        player_cards,
        dealer_cards,
        status: BLACKJACK_ACTIVE,
    };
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

public entry fun hit_jason_blackjack(
    session: JasonBlackjackSession,
    house: &mut JasonHouse,
    revenue: &RevenueConfig,
    randomness: &Random,
    ctx: &mut TxContext,
) {
    assert!(session.player == tx_context::sender(ctx), E_INVALID_STAKE);
    assert!(session.status == BLACKJACK_ACTIVE, E_INVALID_STAKE);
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

public entry fun stand_jason_blackjack(
    session: JasonBlackjackSession,
    house: &mut JasonHouse,
    revenue: &RevenueConfig,
    randomness: &Random,
    ctx: &mut TxContext,
) {
    assert!(session.player == tx_context::sender(ctx), E_INVALID_STAKE);
    assert!(session.status == BLACKJACK_ACTIVE, E_INVALID_STAKE);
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

public entry fun forfeit_jason_blackjack(
    session: JasonBlackjackSession,
    house: &mut JasonHouse,
    ctx: &mut TxContext,
) {
    assert!(session.player == tx_context::sender(ctx), E_INVALID_STAKE);
    assert!(session.status == BLACKJACK_ACTIVE, E_INVALID_STAKE);
    let JasonBlackjackSession {
        id,
        player,
        stake,
        wager,
        player_cards,
        dealer_cards,
        status: _,
    } = session;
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
public entry fun play(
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

/// Play one round using Sui's protocol randomness and pay a fixed 2.5% fee
/// atomically to the package-configured revenue recipient. The payout is
/// calculated from the full stake; the fee is an additional, explicit house
/// outflow. If either payout or fee is underfunded, the whole transaction
/// aborts and the wager is not accepted.
entry fun play_with_revenue(
    house: &mut House,
    revenue: &RevenueConfig,
    randomness: &Random,
    game: u8,
    target: u8,
    above: bool,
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
    assert!(game <= GAME_CRASH, E_GAME_NOT_SUPPORTED);
    if (game == GAME_DICE) {
        assert!(target >= 5 && target <= 95, E_INVALID_TARGET);
    } else if (game == GAME_PLINKO) {
        assert!(target <= 2, E_INVALID_TARGET);
    } else if (game == GAME_COINFLIP || game == GAME_HILO || game == GAME_BACCARAT) {
        assert!(target <= 1, E_INVALID_TARGET);
    } else if (game == GAME_RPS) {
        assert!(target <= 2, E_INVALID_TARGET);
    } else if (game == GAME_LIMBO || game == GAME_RANGE) {
        assert!(target >= 2 && target <= 50, E_INVALID_TARGET);
    } else if (game == GAME_MINES || game == GAME_TOWER) {
        assert!(target <= 2, E_INVALID_TARGET);
    } else if (game == GAME_KENO) {
        assert!(target <= 9, E_INVALID_TARGET);
    } else if (game == GAME_CRASH) {
        assert!(target >= 2 && target <= 20, E_INVALID_TARGET);
    };

    let fee = amount * revenue.fee_bps / BASIS_POINTS;
    assert!(fee > 0, E_INVALID_STAKE);
    let worst_case_payout_bps = worst_case_payout_bps(game, target, above, house.max_payout_bps);
    let required_liquidity = amount * worst_case_payout_bps / 100 + fee;
    assert!(
        balance::value(&house.vault) >= required_liquidity,
        E_INSUFFICIENT_VAULT,
    );

    balance::join(&mut house.vault, coin::into_balance(stake));
    let mut generator = random::new_generator(randomness, ctx);
    let (outcome, won, payout_bps) = resolve_round(&mut generator, game, target, above);
    let payout_bps = if (payout_bps > house.max_payout_bps) {
        house.max_payout_bps
    } else {
        payout_bps
    };
    let payout = if (won) {
        amount * payout_bps / 100
    } else {
        0
    };
    let vault_value = balance::value(&house.vault);
    assert!(payout <= vault_value, E_INSUFFICIENT_VAULT);
    assert!(fee <= vault_value - payout, E_INSUFFICIENT_VAULT);

    house.round = house.round + 1;
    if (payout > 0) {
        let winnings = coin::from_balance(balance::split(&mut house.vault, payout), ctx);
        transfer::public_transfer(winnings, tx_context::sender(ctx));
    };
    let revenue_coin = coin::from_balance(balance::split(&mut house.vault, fee), ctx);
    transfer::public_transfer(revenue_coin, revenue.recipient);

    event::emit(PlayEvent {
        player: tx_context::sender(ctx),
        game,
        outcome,
        stake: amount,
        payout,
        won,
        round: house.round,
    });
    event::emit(RevenueEvent {
        player: tx_context::sender(ctx),
        recipient: revenue.recipient,
        game,
        stake: amount,
        fee,
        round: house.round,
    });
}

/// Play one SUI round in a single approval while keeping the random payout
/// out of the wallet's simulated token delta. A winning round transfers an
/// owned RoundPayout object; the player must approve claim_sui_payout later.
public entry fun play_sui_round_claimable(
    house: &mut House,
    revenue: &RevenueConfig,
    game: u8,
    target: u8,
    above: bool,
    stake: Coin<SUI>,
    randomness: &Random,
    ctx: &mut TxContext,
) {
    assert!(!house.paused, E_PAUSED);
    assert!(
        revenue.recipient == REVENUE_RECIPIENT && revenue.fee_bps == REVENUE_FEE_BPS,
        E_INVALID_REVENUE_CONFIG,
    );
    let amount = coin::value(&stake);
    assert!(amount >= house.min_bet && amount <= house.max_bet, E_INVALID_STAKE);
    validate_round(game, target, above);
    let fee = amount * revenue.fee_bps / BASIS_POINTS;
    assert!(fee > 0, E_INVALID_STAKE);
    let worst_case = worst_case_payout_bps(game, target, above, house.max_payout_bps);
    assert!(
        balance::value(&house.vault) >= amount * worst_case / 100 + fee,
        E_INSUFFICIENT_VAULT,
    );

    balance::join(&mut house.vault, coin::into_balance(stake));
    let mut generator = random::new_generator(randomness, ctx);
    let (outcome, won, payout_bps) = resolve_round(&mut generator, game, target, above);
    let payout_bps = if (payout_bps > house.max_payout_bps) {
        house.max_payout_bps
    } else {
        payout_bps
    };
    let payout = if (won) { amount * payout_bps / 100 } else { 0 };
    let vault_value = balance::value(&house.vault);
    assert!(payout <= vault_value && fee <= vault_value - payout, E_INSUFFICIENT_VAULT);

    let player = tx_context::sender(ctx);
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
    event::emit(PlayEvent {
        player,
        game,
        outcome,
        stake: amount,
        payout,
        won,
        round: house.round,
    });
    event::emit(RevenueEvent {
        player,
        recipient: revenue.recipient,
        game,
        stake: amount,
        fee,
        round: house.round,
    });
}

/// JASON equivalent of play_sui_round_claimable.
public entry fun play_jason_round_claimable(
    house: &mut JasonHouse,
    revenue: &RevenueConfig,
    game: u8,
    target: u8,
    above: bool,
    stake: Coin<SUIPUMP>,
    randomness: &Random,
    ctx: &mut TxContext,
) {
    assert!(!house.paused, E_PAUSED);
    assert!(
        revenue.recipient == REVENUE_RECIPIENT && revenue.fee_bps == REVENUE_FEE_BPS,
        E_INVALID_REVENUE_CONFIG,
    );
    let amount = coin::value(&stake);
    assert!(amount >= house.min_bet && amount <= house.max_bet, E_INVALID_STAKE);
    validate_round(game, target, above);
    let fee = amount * revenue.fee_bps / BASIS_POINTS;
    assert!(fee > 0, E_INVALID_STAKE);
    let worst_case = worst_case_payout_bps(game, target, above, house.max_payout_bps);
    assert!(
        balance::value(&house.vault) >= amount * worst_case / 100 + fee,
        E_INSUFFICIENT_VAULT,
    );

    balance::join(&mut house.vault, coin::into_balance(stake));
    let mut generator = random::new_generator(randomness, ctx);
    let (outcome, won, payout_bps) = resolve_round(&mut generator, game, target, above);
    let payout_bps = if (payout_bps > house.max_payout_bps) {
        house.max_payout_bps
    } else {
        payout_bps
    };
    let payout = if (won) { amount * payout_bps / 100 } else { 0 };
    let vault_value = balance::value(&house.vault);
    assert!(payout <= vault_value && fee <= vault_value - payout, E_INSUFFICIENT_VAULT);

    let player = tx_context::sender(ctx);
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
    event::emit(PlayEvent {
        player,
        game,
        outcome,
        stake: amount,
        payout,
        won,
        round: house.round,
    });
    event::emit(RevenueEvent {
        player,
        recipient: revenue.recipient,
        game,
        stake: amount,
        fee,
        round: house.round,
    });
}

/// Commit a SUI wager without resolving it. The stake is moved into an owned
/// commitment object and cannot be recovered by rejecting a later reveal.
public entry fun commit_sui_round(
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
    validate_round(game, target, above);
    let fee = amount * revenue.fee_bps / BASIS_POINTS;
    assert!(fee > 0, E_INVALID_STAKE);
    let worst_case = worst_case_payout_bps(game, target, above, house.max_payout_bps);
    assert!(
        balance::value(&house.vault) >= amount * worst_case / 100 + fee,
        E_INSUFFICIENT_VAULT,
    );

    let player = tx_context::sender(ctx);
    let commitment = RoundCommitment<SUI> {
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

/// Reveal and settle a previously committed SUI wager. Protocol randomness is
/// only consumed here, after the stake is already locked in RoundCommitment.
public entry fun reveal_sui_round(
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
public entry fun claim_sui_payout(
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
public entry fun expire_sui_round(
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
    let fee = wager * revenue.fee_bps / BASIS_POINTS;
    balance::join(&mut house.vault, stake);
    assert!(fee <= balance::value(&house.vault), E_INSUFFICIENT_VAULT);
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
public entry fun commit_jason_round(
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
    validate_round(game, target, above);
    let fee = amount * revenue.fee_bps / BASIS_POINTS;
    assert!(fee > 0, E_INVALID_STAKE);
    let worst_case = worst_case_payout_bps(game, target, above, house.max_payout_bps);
    assert!(
        balance::value(&house.vault) >= amount * worst_case / 100 + fee,
        E_INSUFFICIENT_VAULT,
    );

    let player = tx_context::sender(ctx);
    let commitment = RoundCommitment<SUIPUMP> {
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

/// Reveal and settle a previously committed JASON wager using protocol
/// randomness after the stake has already been locked.
public entry fun reveal_jason_round(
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
public entry fun claim_jason_payout(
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

/// Expire a JASON commitment after its reveal window. Expiry is permissionless
/// and settles the locked stake as a loss.
public entry fun expire_jason_round(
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
    let fee = wager * revenue.fee_bps / BASIS_POINTS;
    balance::join(&mut house.vault, stake);
    assert!(fee <= balance::value(&house.vault), E_INSUFFICIENT_VAULT);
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

fun validate_round(game: u8, target: u8, _above: bool) {
    assert!(game <= GAME_CRASH, E_GAME_NOT_SUPPORTED);
    if (game == GAME_DICE) {
        assert!(target >= 5 && target <= 95, E_INVALID_TARGET);
    } else if (game == GAME_PLINKO) {
        assert!(target <= 2, E_INVALID_TARGET);
    } else if (game == GAME_COINFLIP || game == GAME_HILO || game == GAME_BACCARAT) {
        assert!(target <= 1, E_INVALID_TARGET);
    } else if (game == GAME_RPS) {
        assert!(target <= 2, E_INVALID_TARGET);
    } else if (game == GAME_LIMBO || game == GAME_RANGE) {
        assert!(target >= 2 && target <= 50, E_INVALID_TARGET);
    } else if (game == GAME_MINES || game == GAME_TOWER) {
        assert!(target <= 2, E_INVALID_TARGET);
    } else if (game == GAME_KENO) {
        assert!(target <= 9, E_INVALID_TARGET);
    } else if (game == GAME_CRASH) {
        assert!(target >= 2 && target <= 20, E_INVALID_TARGET);
    };
}

fun settle_sui_commitment(
    commitment: RoundCommitment<SUI>,
    house: &mut House,
    revenue: &RevenueConfig,
    randomness: &Random,
    ctx: &mut TxContext,
) {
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
    let mut generator = random::new_generator(randomness, ctx);
    let (outcome, won, payout_bps) = resolve_round(&mut generator, game, target, above);
    let payout_bps = if (payout_bps > max_payout_bps) {
        max_payout_bps
    } else {
        payout_bps
    };
    let payout = if (won) { wager * payout_bps / 100 } else { 0 };
    let fee = wager * revenue.fee_bps / BASIS_POINTS;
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
    let mut generator = random::new_generator(randomness, ctx);
    let (outcome, won, payout_bps) = resolve_round(&mut generator, game, target, above);
    let payout_bps = if (payout_bps > max_payout_bps) {
        max_payout_bps
    } else {
        payout_bps
    };
    let payout = if (won) { wager * payout_bps / 100 } else { 0 };
    let fee = wager * revenue.fee_bps / BASIS_POINTS;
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
public entry fun create_jason_blackjack_table_v2(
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
public entry fun join_jason_blackjack_table_v2(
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
public entry fun set_jason_blackjack_table_v2_ready(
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
public entry fun transfer_jason_blackjack_table_v2_host(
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
public entry fun start_jason_blackjack_table_v2(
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
public entry fun cancel_jason_blackjack_table_v2(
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
public entry fun cancel_expired_jason_blackjack_table_v2(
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
public entry fun rematch_jason_blackjack_table_v2(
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
public entry fun create_jason_blackjack_table(ctx: &mut TxContext) {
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
public entry fun join_jason_blackjack_table(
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
public entry fun start_jason_blackjack_table(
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

public entry fun hit_jason_blackjack_table_v2(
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

public entry fun stand_jason_blackjack_table_v2(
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

public entry fun forfeit_jason_blackjack_table_v2(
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
public entry fun timeout_jason_blackjack_table_v2(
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
            let winnings = coin::from_balance(balance::split(&mut house.vault, payout), ctx);
            transfer::public_transfer(winnings, player);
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

public entry fun hit_jason_blackjack_table(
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

public entry fun stand_jason_blackjack_table(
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

public entry fun forfeit_jason_blackjack_table(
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
public entry fun cancel_jason_blackjack_table(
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
        let winnings = coin::from_balance(balance::split(&mut house.vault, payout), ctx);
        transfer::public_transfer(winnings, player);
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
    let BlackjackSession {
        id,
        player,
        stake,
        wager,
        player_cards,
        dealer_cards,
        status: _,
    } = session;
    let session_id = object::uid_to_inner(&id);
    let fee = wager * revenue.fee_bps / BASIS_POINTS;
    let payout_bps = blackjack_payout_bps(result);
    let payout = wager * payout_bps / 100;
    balance::join(&mut house.vault, stake);
    let vault_value = balance::value(&house.vault);
    assert!(payout <= vault_value && fee <= vault_value - payout, E_INSUFFICIENT_VAULT);
    house.round = house.round + 1;
    if (payout > 0) {
        let winnings = coin::from_balance(balance::split(&mut house.vault, payout), ctx);
        transfer::public_transfer(winnings, player);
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
    let BlackjackSession {
        id,
        player,
        stake,
        wager,
        player_cards,
        dealer_cards,
        status: _,
    } = session;
    let session_id = object::uid_to_inner(&id);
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
    let JasonBlackjackSession {
        id,
        player,
        stake,
        wager,
        player_cards,
        dealer_cards,
        status: _,
    } = session;
    let session_id = object::uid_to_inner(&id);
    let fee = wager * revenue.fee_bps / BASIS_POINTS;
    let payout_bps = blackjack_payout_bps(result);
    let payout = wager * payout_bps / 100;
    balance::join(&mut house.vault, stake);
    let vault_value = balance::value(&house.vault);
    assert!(payout <= vault_value && fee <= vault_value - payout, E_INSUFFICIENT_VAULT);
    house.round = house.round + 1;
    if (payout > 0) {
        let winnings = coin::from_balance(balance::split(&mut house.vault, payout), ctx);
        transfer::public_transfer(winnings, player);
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
    let game_payout_bps = if (game == GAME_JACKPOT) {
        1_960
    } else if (game == GAME_WHEEL) {
        390
    } else if (game == GAME_BLACKJACK) {
        230
    } else if (game == GAME_PLINKO) {
        plinko_max_payout_bps(target)
    } else if (game == GAME_COINFLIP || game == GAME_HILO) {
        196
    } else if (game == GAME_RPS) {
        RPS_WIN_PAYOUT_BPS
    } else if (game == GAME_TOWER) {
        294
    } else if (game == GAME_BACCARAT) {
        BACCARAT_BANKER_PAYOUT_BPS
    } else if (game == GAME_MINES) {
        mines_max_payout_bps(target)
    } else if (game == GAME_KENO) {
        950
    } else if (game == GAME_LIMBO || game == GAME_RANGE) {
        4_900
    } else if (game == GAME_CRASH) {
        121
    } else {
        let chance = if (above) { 100 - target } else { target };
        9_800 / (chance as u64)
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
    } else {
        resolve_crash(generator, target)
    }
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
    (outcome as u64, won, if (won) { 196 } else { 0 })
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
    let payout = if (won) { 9_800 / (target as u64) } else { 0 };
    (outcome as u64, won, payout)
}

fun mines_max_payout_bps(risk: u8): u64 {
    if (risk == 0) { 126 } else if (risk == 1) { 190 } else { 380 }
}

fun resolve_mines(generator: &mut RandomGenerator, risk: u8): (u64, bool, u64) {
    let outcome = random::generate_u8_in_range(generator, 0, 99);
    let safe = if (risk == 0) { outcome >= 25 } else if (risk == 1) { outcome >= 50 } else { outcome >= 75 };
    let payout = if (safe) { mines_max_payout_bps(risk) } else { 0 };
    (outcome as u64, safe, payout)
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
    let payout = if (won) { 9_800 / (width as u64) } else { 0 };
    (outcome as u64, won, payout)
}

fun resolve_tower(generator: &mut RandomGenerator, floor: u8): (u64, bool, u64) {
    let outcome = random::generate_u8_in_range(generator, 0, 2);
    let won = outcome == floor;
    let payout = if (won) { 294 } else { 0 };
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

fun resolve_crash(generator: &mut RandomGenerator, cashout: u8): (u64, bool, u64) {
    let outcome = random::generate_u8_in_range(generator, 1, 100);
    let won = outcome >= cashout;
    // Low targets are reached almost every round, so paying the target
    // multiplier would create a positive-EV game. Targets 2–3 return stake;
    // higher targets use the disclosed 98% target-RTP curve.
    let payout = if (cashout <= 3) { 100 } else { 9_800 / ((101 - cashout) as u64) };
    (outcome as u64, won, if (won) { payout } else { 0 })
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
    assert!(dice_payout(50, false) == 196, 12);
    assert!(dice_payout(50, true) == 196, 13);
    assert!(dice_payout(5, false) == 1_960, 14);
    assert!(dice_payout(5, true) == 103, 15);
    assert!(dice_payout(95, false) == 103, 16);
    assert!(dice_payout(95, true) == 1_960, 17);
}

#[test]
fun test_jackpot_payouts() {
    assert!(jackpot_payout(7, 7, 7) == 500, 18);
    assert!(jackpot_payout(4, 4, 4) == 200, 19);
    assert!(jackpot_payout(4, 4, 9) == 50, 20);
    assert!(jackpot_payout(1, 2, 3) == 33, 21);
    assert!(jackpot_payout(9, 0, 1) == 33, 22);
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
    assert!(worst_case_payout_bps(GAME_WHEEL, 0, false, 500) == 500, 27);
    assert!(worst_case_payout_bps(GAME_DICE, 50, false, 500) == 196, 28);
    assert!(worst_case_payout_bps(GAME_DICE, 5, false, 500) == 500, 29);
    assert!(worst_case_payout_bps(GAME_DICE, 95, true, 500) == 500, 30);
    assert!(worst_case_payout_bps(GAME_BLACKJACK, 0, false, 500) == 230, 35);
    assert!(worst_case_payout_bps(GAME_RPS, 0, false, 500) == 194, 39);
    assert!(worst_case_payout_bps(GAME_BACCARAT, 0, false, 500) == 175, 40);
    assert!(worst_case_payout_bps(GAME_PLINKO, 0, false, 500) == 300, 36);
    assert!(worst_case_payout_bps(GAME_PLINKO, 1, false, 500) == 500, 37);
}

#[test]
fun test_five_x_cap_is_allowed_for_all_games() {
    assert!(DEFAULT_JASON_MAX_PAYOUT_BPS == 500, 31);
    assert!(MAX_ALLOWED_PAYOUT_BPS >= 500, 32);
    assert!(wheel_payout(10) == 390, 33);
    assert!(jackpot_payout(7, 7, 7) == 500, 34);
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
    assert!(RPS_WIN_PAYOUT_BPS == 194, 50);
    assert!((100 + RPS_WIN_PAYOUT_BPS) / 3 <= 98, 51);
    assert!(BACCARAT_PLAYER_PAYOUT_BPS == 190, 52);
    assert!(BACCARAT_BANKER_PAYOUT_BPS == 195, 53);
    assert!((45 * BACCARAT_BANKER_PAYOUT_BPS + 10 * 100) <= 9_800, 54);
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
    9_800 / (chance as u64)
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