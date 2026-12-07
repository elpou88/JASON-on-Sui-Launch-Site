/// Complete Video Poker (5-card Jacks-or-Better) and Three-Card Poker session
/// settlement module for SUI and JASON.
///
/// Security boundaries:
/// - All randomness-consuming entrypoints are private `entry fun` so external
///   Move packages cannot compose them into selective-abort wrappers.
/// - All cards are dealt and redrawn inside Move using Sui protocol `Random`;
///   the browser never supplies card values or outcomes.
/// - Pre-existing bankroll liquidity (`vault - locked_liability`) is checked
///   against the worst-case payout plus 2.5% fee before accepting any stake.
/// - Winning settlements create owned `PokerPayout<T>` claim objects rather than
///   transferring winning balances inside the random-action transaction.
/// - Every active session has a 5-minute deadline with permissionless timeout
///   settlement so locked reserves can never be stranded.
module jason_casino::poker_games;

use jason_casino::poker_draft;
use sui::balance::{Self, Balance};
use sui::clock::{Self, Clock};
use sui::coin::{Self, Coin};
use sui::event;
use sui::object::{Self, ID, UID};
use sui::random::{Self, Random, RandomGenerator};
use sui::sui::SUI;
use sui::transfer;
use sui::tx_context::{Self, TxContext};
use suipump::suipump::SUIPUMP;

const REVENUE_RECIPIENT: address = @0xd2cebe8666352e1ddb3dc7f271340432c983fc81017b3d6f7873dd66881433a4;
const FEE_BPS: u64 = 250;
const BASIS_POINTS: u64 = 10_000;
const PAYOUT_SCALE: u64 = 100;
const SESSION_WINDOW_MS: u64 = 300_000;

const VIDEO_POKER_MAX_RETURN_HUNDREDTHS: u64 = 313;
const THREE_CARD_MAX_RETURN_HUNDREDTHS: u64 = 190;

const PHASE_ACTIVE: u8 = 0;
const PHASE_SETTLED: u8 = 1;
const PHASE_EXPIRED: u8 = 2;

const VIDEO_POKER_NO_PAY: u8 = 0;
const VIDEO_POKER_JACKS_OR_BETTER: u8 = 1;
const VIDEO_POKER_TWO_PAIR: u8 = 2;
const VIDEO_POKER_THREE_OF_A_KIND: u8 = 3;
const VIDEO_POKER_STRAIGHT: u8 = 4;
const VIDEO_POKER_FLUSH: u8 = 5;
const VIDEO_POKER_FULL_HOUSE: u8 = 6;
const VIDEO_POKER_FOUR_OF_A_KIND: u8 = 7;
const VIDEO_POKER_STRAIGHT_FLUSH: u8 = 8;
const VIDEO_POKER_ROYAL_FLUSH: u8 = 9;

const THREE_CARD_LOSS: u8 = 0;
const THREE_CARD_WIN: u8 = 1;
const THREE_CARD_TIE: u8 = 2;
const THREE_CARD_FOLD: u8 = 3;

const E_PAUSED: u64 = 0;
const E_NOT_PAUSED: u64 = 1;
const E_INVALID_STAKE: u64 = 2;
const E_INSUFFICIENT_LIQUIDITY: u64 = 3;
const E_INVALID_PHASE: u64 = 4;
const E_NOT_PLAYER: u64 = 5;
const E_INVALID_HOLD_MASK: u64 = 6;
const E_DEADLINE_PASSED: u64 = 7;
const E_DEADLINE_NOT_REACHED: u64 = 8;
const E_WRONG_BANK: u64 = 9;
const E_INVALID_LIMITS: u64 = 10;

public struct PokerAdminCap has key, store {
    id: UID,
}

public struct PokerBank<phantom T> has key {
    id: UID,
    vault: Balance<T>,
    locked_liability: u64,
    min_bet: u64,
    max_bet: u64,
    paused: bool,
    rounds: u64,
}

/// Owned payout claim created on winning settlement; claimed in a separate tx.
public struct PokerPayout<phantom T> has key {
    id: UID,
    player: address,
    game: u8, // 0 = video_poker, 1 = three_card_poker
    amount: Balance<T>,
}

public struct VideoPokerSession<phantom T> has key {
    id: UID,
    bank_id: ID,
    player: address,
    phase: u8,
    stake_amount: u64,
    reserved_liability: u64,
    initial_hand: vector<u8>,
    final_hand: vector<u8>,
    hold_mask: u8,
    hand_rank: u8,
    payout_amount: u64,
    expires_at_ms: u64,
    stake: Balance<T>,
}

public struct ThreeCardSession<phantom T> has key {
    id: UID,
    bank_id: ID,
    player: address,
    phase: u8,
    stake_amount: u64,
    reserved_liability: u64,
    player_hand: vector<u8>,
    dealer_hand: vector<u8>,
    outcome: u8,
    payout_amount: u64,
    expires_at_ms: u64,
    stake: Balance<T>,
}

public struct VideoPokerDealtEvent has copy, drop {
    session_id: ID,
    bank_id: ID,
    player: address,
    stake_amount: u64,
    initial_hand: vector<u8>,
    expires_at_ms: u64,
}

public struct VideoPokerSettledEvent has copy, drop {
    session_id: ID,
    bank_id: ID,
    player: address,
    hold_mask: u8,
    final_hand: vector<u8>,
    hand_rank: u8,
    gross_payout: u64,
    fee: u64,
    expired: bool,
}

public struct ThreeCardDealtEvent has copy, drop {
    session_id: ID,
    bank_id: ID,
    player: address,
    stake_amount: u64,
    player_hand: vector<u8>,
    expires_at_ms: u64,
}

public struct ThreeCardSettledEvent has copy, drop {
    session_id: ID,
    bank_id: ID,
    player: address,
    player_hand: vector<u8>,
    dealer_hand: vector<u8>,
    outcome: u8,
    gross_payout: u64,
    fee: u64,
    expired: bool,
}

public struct PokerPayoutClaimedEvent has copy, drop {
    payout_id: ID,
    player: address,
    game: u8,
    amount: u64,
}

// === Admin & Bankroll Management ===

entry fun create_poker_admin_cap(ctx: &mut TxContext) {
    assert!(tx_context::sender(ctx) == REVENUE_RECIPIENT, E_NOT_PLAYER);
    transfer::transfer(PokerAdminCap { id: object::new(ctx) }, REVENUE_RECIPIENT);
}

entry fun create_sui_poker_bank(
    _cap: &PokerAdminCap,
    min_bet: u64,
    max_bet: u64,
    ctx: &mut TxContext,
) {
    create_bank<SUI>(min_bet, max_bet, ctx);
}

entry fun create_jason_poker_bank(
    _cap: &PokerAdminCap,
    min_bet: u64,
    max_bet: u64,
    ctx: &mut TxContext,
) {
    create_bank<SUIPUMP>(min_bet, max_bet, ctx);
}

fun create_bank<T>(min_bet: u64, max_bet: u64, ctx: &mut TxContext) {
    assert!(min_bet > 0 && max_bet >= min_bet, E_INVALID_LIMITS);
    transfer::share_object(PokerBank<T> {
        id: object::new(ctx),
        vault: balance::zero<T>(),
        locked_liability: 0,
        min_bet,
        max_bet,
        paused: true, // Always starts paused until explicitly funded and approved
        rounds: 0,
    });
}

entry fun deposit_poker_bank<T>(
    _cap: &PokerAdminCap,
    bank: &mut PokerBank<T>,
    funds: Coin<T>,
) {
    balance::join(&mut bank.vault, coin::into_balance(funds));
}

entry fun set_poker_bank_paused<T>(
    _cap: &PokerAdminCap,
    bank: &mut PokerBank<T>,
    paused: bool,
) {
    bank.paused = paused;
}

entry fun set_poker_bank_limits<T>(
    _cap: &PokerAdminCap,
    bank: &mut PokerBank<T>,
    min_bet: u64,
    max_bet: u64,
) {
    assert!(min_bet > 0 && max_bet >= min_bet, E_INVALID_LIMITS);
    bank.min_bet = min_bet;
    bank.max_bet = max_bet;
}

entry fun withdraw_poker_bank<T>(
    _cap: &PokerAdminCap,
    bank: &mut PokerBank<T>,
    amount: u64,
    ctx: &mut TxContext,
) {
    assert!(bank.paused, E_NOT_PAUSED);
    let available = balance::value(&bank.vault) - bank.locked_liability;
    assert!(amount > 0 && amount <= available, E_INSUFFICIENT_LIQUIDITY);
    let withdrawn = coin::from_balance(balance::split(&mut bank.vault, amount), ctx);
    transfer::public_transfer(withdrawn, REVENUE_RECIPIENT);
}

// === Video Poker (Private Entrypoints) ===

entry fun deal_sui_video_poker(
    bank: &mut PokerBank<SUI>,
    payment: Coin<SUI>,
    r: &Random,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    deal_video_poker(bank, payment, r, clock, ctx);
}

entry fun deal_jason_video_poker(
    bank: &mut PokerBank<SUIPUMP>,
    payment: Coin<SUIPUMP>,
    r: &Random,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    deal_video_poker(bank, payment, r, clock, ctx);
}

fun deal_video_poker<T>(
    bank: &mut PokerBank<T>,
    payment: Coin<T>,
    r: &Random,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    assert!(!bank.paused, E_PAUSED);
    let stake_amount = coin::value(&payment);
    assert!(stake_amount >= bank.min_bet && stake_amount <= bank.max_bet, E_INVALID_STAKE);
    let fee = compute_fee(stake_amount);
    let worst_payout = compute_gross_payout(stake_amount, VIDEO_POKER_MAX_RETURN_HUNDREDTHS);
    let required_reserve = worst_payout + fee;
    let available = balance::value(&bank.vault) - bank.locked_liability;
    assert!(available >= required_reserve, E_INSUFFICIENT_LIQUIDITY);

    bank.locked_liability = bank.locked_liability + required_reserve;
    let mut generator = random::new_generator(r, ctx);
    let initial_hand = draw_unique_cards(&mut generator, &vector::empty<u8>(), 5);
    let expires_at_ms = clock::timestamp_ms(clock) + SESSION_WINDOW_MS;
    let player = tx_context::sender(ctx);
    let bank_id = object::id(bank);

    let session = VideoPokerSession<T> {
        id: object::new(ctx),
        bank_id,
        player,
        phase: PHASE_ACTIVE,
        stake_amount,
        reserved_liability: required_reserve,
        initial_hand,
        final_hand: vector::empty<u8>(),
        hold_mask: 0,
        hand_rank: VIDEO_POKER_NO_PAY,
        payout_amount: 0,
        expires_at_ms,
        stake: coin::into_balance(payment),
    };
    let session_id = object::id(&session);
    event::emit(VideoPokerDealtEvent {
        session_id,
        bank_id,
        player,
        stake_amount,
        initial_hand: session.initial_hand,
        expires_at_ms,
    });
    transfer::share_object(session);
}

entry fun draw_sui_video_poker(
    bank: &mut PokerBank<SUI>,
    session: &mut VideoPokerSession<SUI>,
    hold_mask: u8,
    r: &Random,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    draw_video_poker(bank, session, hold_mask, r, clock, ctx);
}

entry fun draw_jason_video_poker(
    bank: &mut PokerBank<SUIPUMP>,
    session: &mut VideoPokerSession<SUIPUMP>,
    hold_mask: u8,
    r: &Random,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    draw_video_poker(bank, session, hold_mask, r, clock, ctx);
}

fun draw_video_poker<T>(
    bank: &mut PokerBank<T>,
    session: &mut VideoPokerSession<T>,
    hold_mask: u8,
    r: &Random,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    assert!(session.phase == PHASE_ACTIVE, E_INVALID_PHASE);
    assert!(session.bank_id == object::id(bank), E_WRONG_BANK);
    assert!(tx_context::sender(ctx) == session.player, E_NOT_PLAYER);
    assert!(hold_mask <= 31, E_INVALID_HOLD_MASK);
    assert!(clock::timestamp_ms(clock) <= session.expires_at_ms, E_DEADLINE_PASSED);

    let mut replacements_needed: u64 = 0;
    let mut i: u64 = 0;
    while (i < 5) {
        let bit = (1u8 << (i as u8));
        if ((hold_mask & bit) == 0) {
            replacements_needed = replacements_needed + 1;
        };
        i = i + 1;
    };

    let mut generator = random::new_generator(r, ctx);
    let replacements = draw_unique_cards(&mut generator, &session.initial_hand, replacements_needed);
    let mut final_hand = vector::empty<u8>();
    let mut rep_idx: u64 = 0;
    let mut j: u64 = 0;
    while (j < 5) {
        let bit = (1u8 << (j as u8));
        if ((hold_mask & bit) != 0) {
            vector::push_back(&mut final_hand, *vector::borrow(&session.initial_hand, j));
        } else {
            vector::push_back(&mut final_hand, *vector::borrow(&replacements, rep_idx));
            rep_idx = rep_idx + 1;
        };
        j = j + 1;
    };

    let hand_rank = evaluate_video_poker_hand(&final_hand);
    let gross_mult = poker_draft::video_poker_gross_return_bps(hand_rank);
    let gross_payout = compute_gross_payout(session.stake_amount, gross_mult);
    let fee = compute_fee(session.stake_amount);

    settle_bank_and_payout(
        bank,
        &mut session.stake,
        session.reserved_liability,
        session.player,
        0,
        gross_payout,
        fee,
        ctx,
    );

    session.phase = PHASE_SETTLED;
    session.hold_mask = hold_mask;
    session.final_hand = final_hand;
    session.hand_rank = hand_rank;
    session.payout_amount = gross_payout;

    event::emit(VideoPokerSettledEvent {
        session_id: object::id(session),
        bank_id: session.bank_id,
        player: session.player,
        hold_mask,
        final_hand: session.final_hand,
        hand_rank,
        gross_payout,
        fee,
        expired: false,
    });
}

entry fun expire_sui_video_poker(
    bank: &mut PokerBank<SUI>,
    session: &mut VideoPokerSession<SUI>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    expire_video_poker(bank, session, clock, ctx);
}

entry fun expire_jason_video_poker(
    bank: &mut PokerBank<SUIPUMP>,
    session: &mut VideoPokerSession<SUIPUMP>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    expire_video_poker(bank, session, clock, ctx);
}

fun expire_video_poker<T>(
    bank: &mut PokerBank<T>,
    session: &mut VideoPokerSession<T>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    assert!(session.phase == PHASE_ACTIVE, E_INVALID_PHASE);
    assert!(session.bank_id == object::id(bank), E_WRONG_BANK);
    assert!(clock::timestamp_ms(clock) > session.expires_at_ms, E_DEADLINE_NOT_REACHED);

    let fee = compute_fee(session.stake_amount);
    settle_bank_and_payout(
        bank,
        &mut session.stake,
        session.reserved_liability,
        session.player,
        0,
        0,
        fee,
        ctx,
    );

    session.phase = PHASE_EXPIRED;
    session.hand_rank = VIDEO_POKER_NO_PAY;
    session.payout_amount = 0;

    event::emit(VideoPokerSettledEvent {
        session_id: object::id(session),
        bank_id: session.bank_id,
        player: session.player,
        hold_mask: 0,
        final_hand: session.initial_hand,
        hand_rank: VIDEO_POKER_NO_PAY,
        gross_payout: 0,
        fee,
        expired: true,
    });
}

// === Three-Card Poker (Private Entrypoints) ===

entry fun deal_sui_three_card(
    bank: &mut PokerBank<SUI>,
    payment: Coin<SUI>,
    r: &Random,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    deal_three_card(bank, payment, r, clock, ctx);
}

entry fun deal_jason_three_card(
    bank: &mut PokerBank<SUIPUMP>,
    payment: Coin<SUIPUMP>,
    r: &Random,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    deal_three_card(bank, payment, r, clock, ctx);
}

fun deal_three_card<T>(
    bank: &mut PokerBank<T>,
    payment: Coin<T>,
    r: &Random,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    assert!(!bank.paused, E_PAUSED);
    let stake_amount = coin::value(&payment);
    assert!(stake_amount >= bank.min_bet && stake_amount <= bank.max_bet, E_INVALID_STAKE);
    let fee = compute_fee(stake_amount);
    let worst_payout = compute_gross_payout(stake_amount, THREE_CARD_MAX_RETURN_HUNDREDTHS);
    let required_reserve = worst_payout + fee;
    let available = balance::value(&bank.vault) - bank.locked_liability;
    assert!(available >= required_reserve, E_INSUFFICIENT_LIQUIDITY);

    bank.locked_liability = bank.locked_liability + required_reserve;
    let mut generator = random::new_generator(r, ctx);
    let player_hand = draw_unique_cards(&mut generator, &vector::empty<u8>(), 3);
    let expires_at_ms = clock::timestamp_ms(clock) + SESSION_WINDOW_MS;
    let player = tx_context::sender(ctx);
    let bank_id = object::id(bank);

    let session = ThreeCardSession<T> {
        id: object::new(ctx),
        bank_id,
        player,
        phase: PHASE_ACTIVE,
        stake_amount,
        reserved_liability: required_reserve,
        player_hand,
        dealer_hand: vector::empty<u8>(),
        outcome: THREE_CARD_LOSS,
        payout_amount: 0,
        expires_at_ms,
        stake: coin::into_balance(payment),
    };
    let session_id = object::id(&session);
    event::emit(ThreeCardDealtEvent {
        session_id,
        bank_id,
        player,
        stake_amount,
        player_hand: session.player_hand,
        expires_at_ms,
    });
    transfer::share_object(session);
}

entry fun play_sui_three_card(
    bank: &mut PokerBank<SUI>,
    session: &mut ThreeCardSession<SUI>,
    r: &Random,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    play_three_card(bank, session, r, clock, ctx);
}

entry fun play_jason_three_card(
    bank: &mut PokerBank<SUIPUMP>,
    session: &mut ThreeCardSession<SUIPUMP>,
    r: &Random,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    play_three_card(bank, session, r, clock, ctx);
}

fun play_three_card<T>(
    bank: &mut PokerBank<T>,
    session: &mut ThreeCardSession<T>,
    r: &Random,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    assert!(session.phase == PHASE_ACTIVE, E_INVALID_PHASE);
    assert!(session.bank_id == object::id(bank), E_WRONG_BANK);
    assert!(tx_context::sender(ctx) == session.player, E_NOT_PLAYER);
    assert!(clock::timestamp_ms(clock) <= session.expires_at_ms, E_DEADLINE_PASSED);

    let mut generator = random::new_generator(r, ctx);
    let dealer_hand = draw_unique_cards(&mut generator, &session.player_hand, 3);
    let player_score = evaluate_three_card_hand(&session.player_hand);
    let dealer_score = evaluate_three_card_hand(&dealer_hand);
    let outcome = if (player_score > dealer_score) {
        THREE_CARD_WIN
    } else if (player_score == dealer_score) {
        THREE_CARD_TIE
    } else {
        THREE_CARD_LOSS
    };

    let gross_mult = poker_draft::three_card_gross_return_bps(outcome);
    let gross_payout = compute_gross_payout(session.stake_amount, gross_mult);
    let fee = compute_fee(session.stake_amount);

    settle_bank_and_payout(
        bank,
        &mut session.stake,
        session.reserved_liability,
        session.player,
        1,
        gross_payout,
        fee,
        ctx,
    );

    session.phase = PHASE_SETTLED;
    session.dealer_hand = dealer_hand;
    session.outcome = outcome;
    session.payout_amount = gross_payout;

    event::emit(ThreeCardSettledEvent {
        session_id: object::id(session),
        bank_id: session.bank_id,
        player: session.player,
        player_hand: session.player_hand,
        dealer_hand: session.dealer_hand,
        outcome,
        gross_payout,
        fee,
        expired: false,
    });
}

entry fun fold_sui_three_card(
    bank: &mut PokerBank<SUI>,
    session: &mut ThreeCardSession<SUI>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    fold_three_card(bank, session, clock, ctx);
}

entry fun fold_jason_three_card(
    bank: &mut PokerBank<SUIPUMP>,
    session: &mut ThreeCardSession<SUIPUMP>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    fold_three_card(bank, session, clock, ctx);
}

fun fold_three_card<T>(
    bank: &mut PokerBank<T>,
    session: &mut ThreeCardSession<T>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    assert!(session.phase == PHASE_ACTIVE, E_INVALID_PHASE);
    assert!(session.bank_id == object::id(bank), E_WRONG_BANK);
    assert!(tx_context::sender(ctx) == session.player, E_NOT_PLAYER);
    assert!(clock::timestamp_ms(clock) <= session.expires_at_ms, E_DEADLINE_PASSED);

    let fee = compute_fee(session.stake_amount);
    settle_bank_and_payout(
        bank,
        &mut session.stake,
        session.reserved_liability,
        session.player,
        1,
        0,
        fee,
        ctx,
    );

    session.phase = PHASE_SETTLED;
    session.outcome = THREE_CARD_FOLD;
    session.payout_amount = 0;

    event::emit(ThreeCardSettledEvent {
        session_id: object::id(session),
        bank_id: session.bank_id,
        player: session.player,
        player_hand: session.player_hand,
        dealer_hand: vector::empty<u8>(),
        outcome: THREE_CARD_FOLD,
        gross_payout: 0,
        fee,
        expired: false,
    });
}

entry fun expire_sui_three_card(
    bank: &mut PokerBank<SUI>,
    session: &mut ThreeCardSession<SUI>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    expire_three_card(bank, session, clock, ctx);
}

entry fun expire_jason_three_card(
    bank: &mut PokerBank<SUIPUMP>,
    session: &mut ThreeCardSession<SUIPUMP>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    expire_three_card(bank, session, clock, ctx);
}

fun expire_three_card<T>(
    bank: &mut PokerBank<T>,
    session: &mut ThreeCardSession<T>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    assert!(session.phase == PHASE_ACTIVE, E_INVALID_PHASE);
    assert!(session.bank_id == object::id(bank), E_WRONG_BANK);
    assert!(clock::timestamp_ms(clock) > session.expires_at_ms, E_DEADLINE_NOT_REACHED);

    let fee = compute_fee(session.stake_amount);
    settle_bank_and_payout(
        bank,
        &mut session.stake,
        session.reserved_liability,
        session.player,
        1,
        0,
        fee,
        ctx,
    );

    session.phase = PHASE_EXPIRED;
    session.outcome = THREE_CARD_FOLD;
    session.payout_amount = 0;

    event::emit(ThreeCardSettledEvent {
        session_id: object::id(session),
        bank_id: session.bank_id,
        player: session.player,
        player_hand: session.player_hand,
        dealer_hand: vector::empty<u8>(),
        outcome: THREE_CARD_FOLD,
        gross_payout: 0,
        fee,
        expired: true,
    });
}

// === Separate Payout Claim ===

entry fun claim_sui_poker_payout(payout: PokerPayout<SUI>, ctx: &mut TxContext) {
    claim_payout(payout, ctx);
}

entry fun claim_jason_poker_payout(payout: PokerPayout<SUIPUMP>, ctx: &mut TxContext) {
    claim_payout(payout, ctx);
}

fun claim_payout<T>(payout: PokerPayout<T>, ctx: &mut TxContext) {
    let PokerPayout { id, player, game, amount } = payout;
    assert!(tx_context::sender(ctx) == player, E_NOT_PLAYER);
    let payout_id = object::uid_to_inner(&id);
    let value = balance::value(&amount);
    object::delete(id);
    transfer::public_transfer(coin::from_balance(amount, ctx), player);
    event::emit(PokerPayoutClaimedEvent { payout_id, player, game, amount: value });
}

// === Internal Accounting & Card Helpers ===

fun compute_fee(stake_amount: u64): u64 {
    (((stake_amount as u128) * (FEE_BPS as u128)) / (BASIS_POINTS as u128)) as u64
}

fun compute_gross_payout(stake_amount: u64, hundredths: u64): u64 {
    (((stake_amount as u128) * (hundredths as u128)) / (PAYOUT_SCALE as u128)) as u64
}

fun settle_bank_and_payout<T>(
    bank: &mut PokerBank<T>,
    session_stake: &mut Balance<T>,
    reserved_liability: u64,
    player: address,
    game: u8,
    gross_payout: u64,
    fee: u64,
    ctx: &mut TxContext,
) {
    let stake_val = balance::value(session_stake);
    balance::join(&mut bank.vault, balance::split(session_stake, stake_val));
    bank.locked_liability = bank.locked_liability - reserved_liability;
    bank.rounds = bank.rounds + 1;

    if (fee > 0) {
        let fee_coin = coin::from_balance(balance::split(&mut bank.vault, fee), ctx);
        transfer::public_transfer(fee_coin, REVENUE_RECIPIENT);
    };
    if (gross_payout > 0) {
        let payout_balance = balance::split(&mut bank.vault, gross_payout);
        transfer::transfer(
            PokerPayout<T> {
                id: object::new(ctx),
                player,
                game,
                amount: payout_balance,
            },
            player,
        );
    };
}

fun draw_unique_cards(
    generator: &mut RandomGenerator,
    excluded: &vector<u8>,
    count: u64,
): vector<u8> {
    let mut drawn = vector::empty<u8>();
    while (vector::length(&drawn) < count) {
        let candidate = random::generate_u8_in_range(generator, 0, 51);
        if (!contains_u8(excluded, candidate) && !contains_u8(&drawn, candidate)) {
            vector::push_back(&mut drawn, candidate);
        };
    };
    drawn
}

fun contains_u8(values: &vector<u8>, target: u8): bool {
    let mut i: u64 = 0;
    let len = vector::length(values);
    while (i < len) {
        if (*vector::borrow(values, i) == target) return true;
        i = i + 1;
    };
    false
}

/// Evaluates a 5-card hand (cards 0..51, rank = card / 4 where 0=2..12=A, suit = card % 4).
public fun evaluate_video_poker_hand(cards: &vector<u8>): u8 {
    assert!(vector::length(cards) == 5, E_INVALID_HOLD_MASK);
    let mut ranks = vector::empty<u8>();
    let mut counts = vector::empty<u8>();
    let mut k: u64 = 0;
    while (k < 13) {
        vector::push_back(&mut counts, 0);
        k = k + 1;
    };

    let first_suit = (*vector::borrow(cards, 0)) % 4;
    let mut is_flush = true;
    let mut mask: u16 = 0;
    let mut i: u64 = 0;
    while (i < 5) {
        let c = *vector::borrow(cards, i);
        let r = c / 4;
        let s = c % 4;
        if (s != first_suit) { is_flush = false; };
        vector::push_back(&mut ranks, r);
        let cnt_ref = vector::borrow_mut(&mut counts, (r as u64));
        *cnt_ref = *cnt_ref + 1;
        mask = mask | (1u16 << r);
        i = i + 1;
    };

    let mut pairs: u8 = 0;
    let mut trips: u8 = 0;
    let mut quads: u8 = 0;
    let mut jacks_or_better_pair = false;
    let mut r_idx: u64 = 0;
    while (r_idx < 13) {
        let cnt = *vector::borrow(&counts, r_idx);
        if (cnt == 4) {
            quads = quads + 1;
        } else if (cnt == 3) {
            trips = trips + 1;
        } else if (cnt == 2) {
            pairs = pairs + 1;
            if (r_idx >= 9) { // 9=J, 10=Q, 11=K, 12=A
                jacks_or_better_pair = true;
            };
        };
        r_idx = r_idx + 1;
    };

    if (quads == 1) return VIDEO_POKER_FOUR_OF_A_KIND;
    if (trips == 1 && pairs == 1) return VIDEO_POKER_FULL_HOUSE;

    let is_wheel = mask == 4111; // A-2-3-4-5 = 0x100F
    let mut is_straight = is_wheel;
    if (!is_straight && pairs == 0 && trips == 0) {
        let mut shift: u8 = 0;
        while (shift <= 8) {
            if (mask == (31u16 << shift)) {
                is_straight = true;
                break
            };
            shift = shift + 1;
        };
    };

    if (is_straight && is_flush) {
        if (mask == 7936) { // 10-J-Q-K-A = 0x1F00
            return VIDEO_POKER_ROYAL_FLUSH
        };
        return VIDEO_POKER_STRAIGHT_FLUSH
    };
    if (is_flush) return VIDEO_POKER_FLUSH;
    if (is_straight) return VIDEO_POKER_STRAIGHT;
    if (trips == 1) return VIDEO_POKER_THREE_OF_A_KIND;
    if (pairs == 2) return VIDEO_POKER_TWO_PAIR;
    if (jacks_or_better_pair) return VIDEO_POKER_JACKS_OR_BETTER;
    VIDEO_POKER_NO_PAY
}

/// Evaluates a 3-card poker hand into a comparable u64 score:
/// Straight Flush (5) > Three of a Kind (4) > Straight (3) > Flush (2) > Pair (1) > High Card (0).
public fun evaluate_three_card_hand(cards: &vector<u8>): u64 {
    assert!(vector::length(cards) == 3, E_INVALID_HOLD_MASK);
    let c0 = *vector::borrow(cards, 0);
    let c1 = *vector::borrow(cards, 1);
    let c2 = *vector::borrow(cards, 2);

    let mut r0 = (c0 / 4) as u64;
    let mut r1 = (c1 / 4) as u64;
    let mut r2 = (c2 / 4) as u64;
    if (r0 < r1) { let t = r0; r0 = r1; r1 = t; };
    if (r1 < r2) { let t = r1; r1 = r2; r2 = t; };
    if (r0 < r1) { let t = r0; r0 = r1; r1 = t; };

    let s0 = c0 % 4;
    let s1 = c1 % 4;
    let s2 = c2 % 4;
    let is_flush = (s0 == s1) && (s1 == s2);
    let is_wheel = (r0 == 12) && (r1 == 1) && (r2 == 0); // A-2-3
    let is_straight = is_wheel || ((r0 == r1 + 1) && (r1 == r2 + 1));
    let straight_top = if (is_wheel) { 1 } else { r0 };

    if (is_straight && is_flush) {
        (5 << 12) | (straight_top << 8)
    } else if (r0 == r1 && r1 == r2) {
        (4 << 12) | (r0 << 8)
    } else if (is_straight) {
        (3 << 12) | (straight_top << 8)
    } else if (is_flush) {
        (2 << 12) | (r0 << 8) | (r1 << 4) | r2
    } else if (r0 == r1) {
        (1 << 12) | (r0 << 8) | (r2 << 4)
    } else if (r1 == r2) {
        (1 << 12) | (r1 << 8) | (r0 << 4)
    } else {
        (r0 << 8) | (r1 << 4) | r2
    }
}

// === Deterministic Move Unit Tests ===

#[test]
fun test_video_poker_hand_evaluator_all_ranks() {
    // Cards: rank*4 + suit (0=2 .. 8=10, 9=J, 10=Q, 11=K, 12=A)
    let royal = vector[32, 36, 40, 44, 48]; // 10,J,Q,K,A of suit 0
    assert!(evaluate_video_poker_hand(&royal) == VIDEO_POKER_ROYAL_FLUSH, 0);

    let sf = vector[0, 4, 8, 12, 48]; // A-2-3-4-5 wheel straight flush
    assert!(evaluate_video_poker_hand(&sf) == VIDEO_POKER_STRAIGHT_FLUSH, 1);

    let quads = vector[36, 37, 38, 39, 0]; // Four Jacks + 2
    assert!(evaluate_video_poker_hand(&quads) == VIDEO_POKER_FOUR_OF_A_KIND, 2);

    let fh = vector[48, 49, 50, 44, 45]; // AAA KK
    assert!(evaluate_video_poker_hand(&fh) == VIDEO_POKER_FULL_HOUSE, 3);

    let flush = vector[0, 8, 16, 28, 48]; // All suit 0, non-straight
    assert!(evaluate_video_poker_hand(&flush) == VIDEO_POKER_FLUSH, 4);

    let straight = vector[0, 5, 10, 15, 48]; // A-2-3-4-5 offsuit
    assert!(evaluate_video_poker_hand(&straight) == VIDEO_POKER_STRAIGHT, 5);

    let trips = vector[20, 21, 22, 0, 48]; // 777 2 A
    assert!(evaluate_video_poker_hand(&trips) == VIDEO_POKER_THREE_OF_A_KIND, 6);

    let two_pair = vector[0, 1, 8, 9, 48]; // 22 44 A
    assert!(evaluate_video_poker_hand(&two_pair) == VIDEO_POKER_TWO_PAIR, 7);

    let job = vector[36, 37, 0, 8, 16]; // JJ 2 4 6
    assert!(evaluate_video_poker_hand(&job) == VIDEO_POKER_JACKS_OR_BETTER, 8);

    let low_pair = vector[32, 33, 0, 8, 16]; // 10-10 2 4 6 -> NO PAY
    assert!(evaluate_video_poker_hand(&low_pair) == VIDEO_POKER_NO_PAY, 9);
}

#[test]
fun test_three_card_hand_evaluator_hierarchy() {
    let sf = vector[40, 44, 48]; // Q-K-A suited
    let trips = vector[48, 49, 50]; // AAA
    let straight_high = vector[40, 45, 50]; // Q-K-A offsuit
    let wheel = vector[0, 5, 50]; // A-2-3 offsuit
    let flush = vector[0, 16, 48]; // 2-6-A suited
    let pair = vector[48, 49, 0]; // AA 2
    let high = vector[48, 45, 0]; // A K 2 offsuit

    assert!(evaluate_three_card_hand(&sf) > evaluate_three_card_hand(&trips), 10);
    assert!(evaluate_three_card_hand(&trips) > evaluate_three_card_hand(&straight_high), 11);
    assert!(evaluate_three_card_hand(&straight_high) > evaluate_three_card_hand(&wheel), 12);
    assert!(evaluate_three_card_hand(&wheel) > evaluate_three_card_hand(&flush), 13);
    assert!(evaluate_three_card_hand(&flush) > evaluate_three_card_hand(&pair), 14);
    assert!(evaluate_three_card_hand(&pair) > evaluate_three_card_hand(&high), 15);
}

#[test]
fun test_payout_and_reserve_bounds() {
    assert!(compute_gross_payout(1_000_000, VIDEO_POKER_MAX_RETURN_HUNDREDTHS) == 3_130_000, 20);
    assert!(compute_gross_payout(1_000_000, THREE_CARD_MAX_RETURN_HUNDREDTHS) == 1_900_000, 21);
    assert!(compute_fee(1_000_000) == 25_000, 22);
}
