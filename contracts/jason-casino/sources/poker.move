module jason_casino::poker;

use sui::clock::{Self, Clock};
use sui::coin::{Self, Coin};
use sui::event;
use sui::object::{Self, UID};
use sui::random::{Self, Random, RandomGenerator};
use sui::sui::SUI;
use sui::transfer;
use sui::tx_context::{Self, TxContext};
use suipump::suipump::SUIPUMP;

const ASSET_SUI: u8 = 0;
const ASSET_JASON: u8 = 1;
const PHASE_LOBBY: u8 = 0;
const PHASE_ACTIVE: u8 = 1;
const PHASE_COMPLETE: u8 = 2;
const PHASE_CANCELLED: u8 = 3;
const STREET_PREFLOP: u8 = 0;
const STREET_FLOP: u8 = 1;
const STREET_TURN: u8 = 2;
const STREET_RIVER: u8 = 3;
const SEAT_ACTIVE: u8 = 0;
const SEAT_FOLDED: u8 = 1;
const SEAT_ALL_IN: u8 = 2;
const SEAT_SETTLED: u8 = 3;
const ACTION_CHECK: u8 = 0;
const ACTION_CALL: u8 = 1;
const ACTION_RAISE: u8 = 2;
const ACTION_FOLD: u8 = 3;
const MAX_SEATS: u64 = 6;
const NO_TURN: u8 = 255;
const TURN_MS: u64 = 60_000;
const LOBBY_MS: u64 = 300_000;
const FEE_BPS: u64 = 250;
const BASIS_POINTS: u64 = 10_000;
const MIN_SUI_BUY_IN: u64 = 10_000_000;
const MAX_SUI_BUY_IN: u64 = 100_000_000_000;
const MIN_JASON_BUY_IN: u64 = 10_000_000;
const MAX_JASON_BUY_IN: u64 = 10_000_000_000;
const REVENUE_RECIPIENT: address = @0xd2cebe8666352e1ddb3dc7f271340432c983fc81017b3d6f7873dd66881433a4;

const E_NOT_LOBBY: u64 = 0;
const E_NOT_ACTIVE: u64 = 1;
const E_NOT_HOST: u64 = 2;
const E_INVALID_STAKE: u64 = 3;
const E_INVALID_SEAT: u64 = 4;
const E_NOT_READY: u64 = 5;
const E_NOT_TURN: u64 = 6;
const E_STALE_SEQUENCE: u64 = 7;
const E_DEADLINE: u64 = 8;
const E_ILLEGAL_ACTION: u64 = 9;
const E_INVALID_RAISE: u64 = 10;
const E_NOT_ENOUGH_PLAYERS: u64 = 11;
const E_INVALID_ASSET: u64 = 12;

/// A shared, non-custodial Texas Hold'em table. Every buy-in and payout stays
/// in the object or is transferred by Move; the browser never owns the pot or
/// supplies cards, winners, or payout amounts.
public struct PokerTable<phantom T> has key {
    id: UID,
    asset: u8,
    host: address,
    phase: u8,
    round: u64,
    action_seq: u64,
    street: u8,
    button_seat: u8,
    turn_seat: u8,
    turn_deadline_ms: u64,
    lobby_deadline_ms: u64,
    current_bet: u64,
    min_raise: u64,
    small_blind: u64,
    pot: Coin<T>,
    deck: vector<u8>,
    community_cards: vector<u8>,
    seats: vector<PokerSeat<T>>,
}

public struct PokerSeat<phantom T> has store {
    occupied: bool,
    ready: bool,
    player: address,
    stack: Coin<T>,
    buy_in: u64,
    committed: u64,
    street_committed: u64,
    hole_cards: vector<u8>,
    status: u8,
    payout: u64,
    fee: u64,
    action_seq: u64,
}

public struct PokerTableCreatedEvent has copy, drop {
    table_id: object::ID,
    asset: u8,
    host: address,
}

public struct PokerTableJoinedEvent has copy, drop {
    table_id: object::ID,
    asset: u8,
    round: u64,
    seat: u8,
    player: address,
    buy_in: u64,
}

public struct PokerTableStartedEvent has copy, drop {
    table_id: object::ID,
    asset: u8,
    round: u64,
    seat_count: u8,
    button_seat: u8,
    small_blind: u64,
    big_blind: u64,
}

public struct PokerActionEvent has copy, drop {
    table_id: object::ID,
    asset: u8,
    round: u64,
    action_seq: u64,
    seat: u8,
    player: address,
    action: u8,
    amount: u64,
    street: u8,
    turn_seat: u8,
    turn_deadline_ms: u64,
}

public struct PokerSettlementEvent has copy, drop {
    table_id: object::ID,
    asset: u8,
    round: u64,
    seat: u8,
    player: address,
    hand_score: u64,
    payout: u64,
    fee: u64,
    folded: bool,
}

public struct PokerTableCancelledEvent has copy, drop {
    table_id: object::ID,
    asset: u8,
    host: address,
    round: u64,
}

public entry fun create_sui_poker_table(
    stake: Coin<SUI>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let amount = coin::value(&stake);
    assert!(amount >= MIN_SUI_BUY_IN && amount <= MAX_SUI_BUY_IN, E_INVALID_STAKE);
    create_table<SUI>(stake, amount, ASSET_SUI, clock, ctx);
}

public entry fun create_jason_poker_table(
    stake: Coin<SUIPUMP>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let amount = coin::value(&stake);
    assert!(amount >= MIN_JASON_BUY_IN && amount <= MAX_JASON_BUY_IN, E_INVALID_STAKE);
    create_table<SUIPUMP>(stake, amount, ASSET_JASON, clock, ctx);
}

public entry fun join_sui_poker_table(
    table: &mut PokerTable<SUI>,
    stake: Coin<SUI>,
    ctx: &mut TxContext,
) {
    join_table<SUI>(table, stake, ASSET_SUI, ctx);
}

public entry fun join_jason_poker_table(
    table: &mut PokerTable<SUIPUMP>,
    stake: Coin<SUIPUMP>,
    ctx: &mut TxContext,
) {
    join_table<SUIPUMP>(table, stake, ASSET_JASON, ctx);
}

public entry fun set_sui_poker_ready(table: &mut PokerTable<SUI>, ready: bool, ctx: &mut TxContext) {
    set_ready<SUI>(table, ready, ctx);
}

public entry fun set_jason_poker_ready(table: &mut PokerTable<SUIPUMP>, ready: bool, ctx: &mut TxContext) {
    set_ready<SUIPUMP>(table, ready, ctx);
}

public entry fun start_sui_poker_table(
    table: &mut PokerTable<SUI>,
    randomness: &Random,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    start_table<SUI>(table, randomness, clock, ctx);
}

public entry fun start_jason_poker_table(
    table: &mut PokerTable<SUIPUMP>,
    randomness: &Random,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    start_table<SUIPUMP>(table, randomness, clock, ctx);
}

public entry fun check_sui_poker(
    table: &mut PokerTable<SUI>,
    clock: &Clock,
    expected_action_seq: u64,
    ctx: &mut TxContext,
) {
    act<SUI>(table, ACTION_CHECK, 0, expected_action_seq, clock, ctx);
}

public entry fun call_sui_poker(
    table: &mut PokerTable<SUI>,
    clock: &Clock,
    expected_action_seq: u64,
    ctx: &mut TxContext,
) {
    act<SUI>(table, ACTION_CALL, 0, expected_action_seq, clock, ctx);
}

public entry fun raise_sui_poker(
    table: &mut PokerTable<SUI>,
    clock: &Clock,
    amount: u64,
    expected_action_seq: u64,
    ctx: &mut TxContext,
) {
    act<SUI>(table, ACTION_RAISE, amount, expected_action_seq, clock, ctx);
}

public entry fun fold_sui_poker(
    table: &mut PokerTable<SUI>,
    clock: &Clock,
    expected_action_seq: u64,
    ctx: &mut TxContext,
) {
    act<SUI>(table, ACTION_FOLD, 0, expected_action_seq, clock, ctx);
}

public entry fun timeout_sui_poker(
    table: &mut PokerTable<SUI>,
    clock: &Clock,
    expected_action_seq: u64,
    ctx: &mut TxContext,
) {
    timeout<SUI>(table, clock, expected_action_seq, ctx);
}

public entry fun check_jason_poker(
    table: &mut PokerTable<SUIPUMP>,
    clock: &Clock,
    expected_action_seq: u64,
    ctx: &mut TxContext,
) {
    act<SUIPUMP>(table, ACTION_CHECK, 0, expected_action_seq, clock, ctx);
}

public entry fun call_jason_poker(
    table: &mut PokerTable<SUIPUMP>,
    clock: &Clock,
    expected_action_seq: u64,
    ctx: &mut TxContext,
) {
    act<SUIPUMP>(table, ACTION_CALL, 0, expected_action_seq, clock, ctx);
}

public entry fun raise_jason_poker(
    table: &mut PokerTable<SUIPUMP>,
    clock: &Clock,
    amount: u64,
    expected_action_seq: u64,
    ctx: &mut TxContext,
) {
    act<SUIPUMP>(table, ACTION_RAISE, amount, expected_action_seq, clock, ctx);
}

public entry fun fold_jason_poker(
    table: &mut PokerTable<SUIPUMP>,
    clock: &Clock,
    expected_action_seq: u64,
    ctx: &mut TxContext,
) {
    act<SUIPUMP>(table, ACTION_FOLD, 0, expected_action_seq, clock, ctx);
}

public entry fun timeout_jason_poker(
    table: &mut PokerTable<SUIPUMP>,
    clock: &Clock,
    expected_action_seq: u64,
    ctx: &mut TxContext,
) {
    timeout<SUIPUMP>(table, clock, expected_action_seq, ctx);
}

public entry fun cancel_sui_poker_table(table: &mut PokerTable<SUI>, ctx: &mut TxContext) {
    cancel_table<SUI>(table, ctx);
}

public entry fun cancel_jason_poker_table(table: &mut PokerTable<SUIPUMP>, ctx: &mut TxContext) {
    cancel_table<SUIPUMP>(table, ctx);
}

fun create_table<T>(
    stake: Coin<T>,
    amount: u64,
    asset: u8,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let host = tx_context::sender(ctx);
    let seat = PokerSeat<T> {
        occupied: true,
        ready: false,
        player: host,
        stack: stake,
        buy_in: amount,
        committed: 0,
        street_committed: 0,
        hole_cards: vector::empty<u8>(),
        status: SEAT_ACTIVE,
        payout: 0,
        fee: 0,
        action_seq: 0,
    };
    let table = PokerTable<T> {
        id: object::new(ctx),
        asset,
        host,
        phase: PHASE_LOBBY,
        round: 0,
        action_seq: 0,
        street: STREET_PREFLOP,
        button_seat: 0,
        turn_seat: NO_TURN,
        turn_deadline_ms: 0,
        lobby_deadline_ms: clock::timestamp_ms(clock) + LOBBY_MS,
        current_bet: 0,
        min_raise: 0,
        small_blind: 0,
        pot: coin::zero<T>(ctx),
        deck: vector::empty<u8>(),
        community_cards: vector::empty<u8>(),
        seats: vector[seat],
    };
    let table_id = object::uid_to_inner(&table.id);
    event::emit(PokerTableCreatedEvent { table_id, asset, host });
    transfer::share_object(table);
}

fun join_table<T>(
    table: &mut PokerTable<T>,
    stake: Coin<T>,
    asset: u8,
    ctx: &mut TxContext,
) {
    assert!(table.phase == PHASE_LOBBY, E_NOT_LOBBY);
    assert!(table.asset == asset, E_INVALID_ASSET);
    let amount = coin::value(&stake);
    if (asset == ASSET_SUI) {
        assert!(amount >= MIN_SUI_BUY_IN && amount <= MAX_SUI_BUY_IN, E_INVALID_STAKE);
    } else {
        assert!(amount >= MIN_JASON_BUY_IN && amount <= MAX_JASON_BUY_IN, E_INVALID_STAKE);
    };
    let player = tx_context::sender(ctx);
    let seat_index = vector::length(&table.seats);
    assert!(seat_index < MAX_SEATS, E_INVALID_SEAT);
    let mut index = 0u64;
    while (index < seat_index) {
        let existing = vector::borrow(&table.seats, index);
        assert!(existing.player != player, E_INVALID_SEAT);
        index = index + 1;
    };
    vector::push_back(&mut table.seats, PokerSeat<T> {
        occupied: true,
        ready: false,
        player,
        stack: stake,
        buy_in: amount,
        committed: 0,
        street_committed: 0,
        hole_cards: vector::empty<u8>(),
        status: SEAT_ACTIVE,
        payout: 0,
        fee: 0,
        action_seq: 0,
    });
    event::emit(PokerTableJoinedEvent {
        table_id: object::uid_to_inner(&table.id),
        asset,
        round: table.round,
        seat: seat_index as u8,
        player,
        buy_in: amount,
    });
}

fun set_ready<T>(table: &mut PokerTable<T>, ready: bool, ctx: &mut TxContext) {
    assert!(table.phase == PHASE_LOBBY, E_NOT_LOBBY);
    let sender = tx_context::sender(ctx);
    let mut index = 0u64;
    while (index < vector::length(&table.seats)) {
        let seat = vector::borrow_mut(&mut table.seats, index);
        if (seat.player == sender) {
            seat.ready = ready;
            return
        };
        index = index + 1;
    };
    abort E_INVALID_SEAT
}

fun start_table<T>(
    table: &mut PokerTable<T>,
    randomness: &Random,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let sender = tx_context::sender(ctx);
    assert!(table.phase == PHASE_LOBBY, E_NOT_LOBBY);
    assert!(sender == table.host, E_NOT_HOST);
    let seat_count = vector::length(&table.seats);
    assert!(seat_count >= 2, E_NOT_ENOUGH_PLAYERS);
    let mut index = 0u64;
    while (index < seat_count) {
        let seat = vector::borrow(&table.seats, index);
        assert!(seat.ready, E_NOT_READY);
        index = index + 1;
    };
    let smallest_buy_in = {
        let seat = vector::borrow(&table.seats, 0);
        seat.buy_in
    };
    let mut i = 1u64;
    while (i < seat_count) {
        let seat = vector::borrow(&table.seats, i);
        assert!(seat.buy_in == smallest_buy_in, E_INVALID_STAKE);
        i = i + 1;
    };
    let small_blind = if (smallest_buy_in / 100 > 0) { smallest_buy_in / 100 } else { 1 };
    let big_blind = small_blind * 2;
    assert!(smallest_buy_in > big_blind, E_INVALID_STAKE);
    table.small_blind = small_blind;
    table.min_raise = big_blind;
    table.current_bet = big_blind;
    table.button_seat = (table.button_seat + 1) % (seat_count as u8);
    table.round = table.round + 1;
    table.action_seq = table.action_seq + 1;
    table.street = STREET_PREFLOP;
    table.community_cards = vector::empty<u8>();
    table.deck = shuffled_deck(randomness, ctx);
    deal_hole_cards(table);
    let small_index = next_occupied(table, table.button_seat);
    let big_index = next_occupied(table, small_index);
    commit_amount<T>(table, small_index as u64, small_blind, ctx);
    commit_amount<T>(table, big_index as u64, big_blind, ctx);
    table.phase = PHASE_ACTIVE;
    table.turn_seat = next_actionable(table, big_index);
    table.turn_deadline_ms = clock::timestamp_ms(clock) + TURN_MS;
    event::emit(PokerTableStartedEvent {
        table_id: object::uid_to_inner(&table.id),
        asset: table.asset,
        round: table.round,
        seat_count: seat_count as u8,
        button_seat: table.button_seat,
        small_blind,
        big_blind,
    });
}

fun act<T>(
    table: &mut PokerTable<T>,
    action: u8,
    amount: u64,
    expected_action_seq: u64,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let now_ms = clock::timestamp_ms(clock);
    let sender = tx_context::sender(ctx);
    assert!(table.phase == PHASE_ACTIVE, E_NOT_ACTIVE);
    assert!(table.action_seq == expected_action_seq, E_STALE_SEQUENCE);
    assert!(now_ms < table.turn_deadline_ms, E_DEADLINE);
    let index = table.turn_seat as u64;
    assert!(index < vector::length(&table.seats), E_INVALID_SEAT);
    {
        let seat = vector::borrow(&table.seats, index);
        assert!(seat.occupied && seat.player == sender && seat.status == SEAT_ACTIVE, E_NOT_TURN);
    };
    let current_street = {
        let seat = vector::borrow(&table.seats, index);
        seat.street_committed
    };
    let stack = {
        let seat = vector::borrow(&table.seats, index);
        coin::value(&seat.stack)
    };
    let mut committed_amount = 0u64;
    if (action == ACTION_FOLD) {
        let seat = vector::borrow_mut(&mut table.seats, index);
        seat.status = SEAT_FOLDED;
    } else if (action == ACTION_CHECK) {
        assert!(current_street == table.current_bet, E_ILLEGAL_ACTION);
    } else if (action == ACTION_CALL) {
        assert!(table.current_bet >= current_street, E_ILLEGAL_ACTION);
        let required = table.current_bet - current_street;
        assert!(required > 0, E_ILLEGAL_ACTION);
        committed_amount = if (stack < required) { stack } else { required };
        commit_amount<T>(table, index, committed_amount, ctx);
        if (stack <= required) {
            let seat = vector::borrow_mut(&mut table.seats, index);
            seat.status = SEAT_ALL_IN;
        };
    } else if (action == ACTION_RAISE) {
        assert!(amount >= table.current_bet + table.min_raise, E_INVALID_RAISE);
        assert!(amount > current_street && amount - current_street <= stack, E_INVALID_RAISE);
        committed_amount = amount - current_street;
        commit_amount<T>(table, index, committed_amount, ctx);
        table.min_raise = amount - table.current_bet;
        table.current_bet = amount;
        if (coin::value(&vector::borrow(&table.seats, index).stack) == 0) {
            let seat = vector::borrow_mut(&mut table.seats, index);
            seat.status = SEAT_ALL_IN;
        };
    } else {
        abort E_ILLEGAL_ACTION
    };
    table.action_seq = table.action_seq + 1;
    {
        let seat = vector::borrow_mut(&mut table.seats, index);
        seat.action_seq = table.action_seq;
    };
    let player = vector::borrow(&table.seats, index).player;
    let next = finish_action<T>(table, now_ms, clock, ctx);
    event::emit(PokerActionEvent {
        table_id: object::uid_to_inner(&table.id),
        asset: table.asset,
        round: table.round,
        action_seq: table.action_seq,
        seat: index as u8,
        player,
        action,
        amount: committed_amount,
        street: table.street,
        turn_seat: next,
        turn_deadline_ms: table.turn_deadline_ms,
    });
}

fun timeout<T>(
    table: &mut PokerTable<T>,
    clock: &Clock,
    expected_action_seq: u64,
    ctx: &mut TxContext,
) {
    let now_ms = clock::timestamp_ms(clock);
    assert!(table.phase == PHASE_ACTIVE, E_NOT_ACTIVE);
    assert!(now_ms >= table.turn_deadline_ms, E_DEADLINE);
    assert!(table.action_seq == expected_action_seq, E_STALE_SEQUENCE);
    let index = table.turn_seat as u64;
    let player = vector::borrow(&table.seats, index).player;
    {
        let seat = vector::borrow_mut(&mut table.seats, index);
        assert!(seat.status == SEAT_ACTIVE, E_NOT_TURN);
        seat.status = SEAT_FOLDED;
    };
    table.action_seq = table.action_seq + 1;
    let next = finish_action<T>(table, now_ms, clock, ctx);
    event::emit(PokerActionEvent {
        table_id: object::uid_to_inner(&table.id),
        asset: table.asset,
        round: table.round,
        action_seq: table.action_seq,
        seat: index as u8,
        player,
        action: ACTION_FOLD,
        amount: 0,
        street: table.street,
        turn_seat: next,
        turn_deadline_ms: table.turn_deadline_ms,
    });
}

fun finish_action<T>(
    table: &mut PokerTable<T>,
    now_ms: u64,
    clock: &Clock,
    ctx: &mut TxContext,
): u8 {
    let active = active_count(table);
    if (active == 1) {
        settle_table<T>(table, ctx);
        return NO_TURN
    };
    if (street_complete(table)) {
        if (table.street == STREET_RIVER || all_in_count(table) == active) {
            settle_table<T>(table, ctx);
            return NO_TURN
        };
        advance_street(table);
    };
    let next = next_actionable(table, table.turn_seat);
    table.turn_seat = next;
    table.turn_deadline_ms = now_ms + TURN_MS;
    next
}

/// The poker table never uses a browser-supplied result. This helper is kept
/// separate so every settlement path shares the same scoring and payout code.
fun settle_table<T>(table: &mut PokerTable<T>, ctx: &mut TxContext) {
    let mut winner_score = 0u64;
    let mut winner_count = 0u64;
    let mut index = 0u64;
    while (index < vector::length(&table.seats)) {
        let seat = vector::borrow(&table.seats, index);
        if (seat.occupied && seat.status != SEAT_FOLDED) {
            let score = poker_score(&seat.hole_cards, &table.community_cards);
            if (score > winner_score) {
                winner_score = score;
                winner_count = 1;
            } else if (score == winner_score) {
                winner_count = winner_count + 1;
            };
        };
        index = index + 1;
    };
    if (winner_count == 0) {
        // This path only exists for a malformed empty table. All real tables
        // have at least one non-folded seat and therefore a winner.
        winner_count = 1;
    };
    let pot_value = coin::value(&table.pot);
    let fee = pot_value * FEE_BPS / BASIS_POINTS;
    let distributable = pot_value - fee;
    let share = distributable / winner_count;
    let remainder = distributable - share * winner_count;
    let mut paid_winners = 0u64;
    index = 0;
    while (index < vector::length(&table.seats)) {
        let (occupied, player, folded, score) = {
            let seat = vector::borrow(&table.seats, index);
            (seat.occupied, seat.player, seat.status == SEAT_FOLDED, if (seat.status == SEAT_FOLDED) { 0 } else { poker_score(&seat.hole_cards, &table.community_cards) })
        };
        if (occupied) {
            let payout = if (!folded && score == winner_score) {
                let extra = if (paid_winners == 0) { remainder } else { 0 };
                let value = share + extra;
                paid_winners = paid_winners + 1;
                let winnings = coin::split(&mut table.pot, value, ctx);
                transfer::public_transfer(winnings, player);
                value
            } else {
                0
            };
            let stack_value = {
                let seat = vector::borrow_mut(&mut table.seats, index);
                seat.status = SEAT_SETTLED;
                seat.payout = payout;
                seat.fee = if (index == 0) { fee } else { 0 };
                coin::value(&seat.stack)
            };
            if (stack_value > 0) {
                let seat = vector::borrow_mut(&mut table.seats, index);
                transfer::public_transfer(coin::split(&mut seat.stack, stack_value, ctx), player);
            };
            event::emit(PokerSettlementEvent {
                table_id: object::uid_to_inner(&table.id),
                asset: table.asset,
                round: table.round,
                seat: index as u8,
                player,
                hand_score: score,
                payout,
                fee: if (index == 0) { fee } else { 0 },
                folded,
            });
        };
        index = index + 1;
    };
    if (fee > 0) {
        transfer::public_transfer(coin::split(&mut table.pot, fee, ctx), REVENUE_RECIPIENT);
    };
    table.phase = PHASE_COMPLETE;
    table.turn_seat = NO_TURN;
    table.turn_deadline_ms = 0;
    table.current_bet = 0;
    table.min_raise = 0;
}

fun cancel_table<T>(table: &mut PokerTable<T>, ctx: &mut TxContext) {
    let sender = tx_context::sender(ctx);
    assert!(table.phase == PHASE_LOBBY, E_NOT_LOBBY);
    assert!(sender == table.host, E_NOT_HOST);
    let mut index = 0u64;
    while (index < vector::length(&table.seats)) {
        let seat = vector::borrow_mut(&mut table.seats, index);
        if (seat.occupied) {
            let player = seat.player;
            let stack_value = coin::value(&seat.stack);
            if (stack_value > 0) {
                transfer::public_transfer(coin::split(&mut seat.stack, stack_value, ctx), player);
            };
        };
        index = index + 1;
    };
    table.phase = PHASE_CANCELLED;
    event::emit(PokerTableCancelledEvent {
        table_id: object::uid_to_inner(&table.id),
        asset: table.asset,
        host: sender,
        round: table.round,
    });
}

fun shuffled_deck(randomness: &Random, ctx: &mut TxContext): vector<u8> {
    let mut deck = vector::empty<u8>();
    let mut card = 0u8;
    while (card < 52) {
        vector::push_back(&mut deck, card);
        card = card + 1;
    };
    let mut generator = random::new_generator(randomness, ctx);
    let mut index = 51u8;
    while (index > 0) {
        let swap_index = random::generate_u8_in_range(&mut generator, 0, index);
        let left = *vector::borrow(&deck, index as u64);
        let right = *vector::borrow(&deck, swap_index as u64);
        *vector::borrow_mut(&mut deck, index as u64) = right;
        *vector::borrow_mut(&mut deck, swap_index as u64) = left;
        index = index - 1;
    };
    deck
}

fun deal_hole_cards<T>(table: &mut PokerTable<T>) {
    let mut pass = 0u64;
    while (pass < 2) {
        let mut index = 0u64;
        while (index < vector::length(&table.seats)) {
            let card = vector::pop_back(&mut table.deck);
            let seat = vector::borrow_mut(&mut table.seats, index);
            vector::push_back(&mut seat.hole_cards, card);
            index = index + 1;
        };
        pass = pass + 1;
    };
}

fun commit_amount<T>(table: &mut PokerTable<T>, index: u64, amount: u64, ctx: &mut TxContext) {
    if (amount > 0) {
        let moved = {
            let seat = vector::borrow_mut(&mut table.seats, index);
            let moved = coin::split(&mut seat.stack, amount, ctx);
            seat.committed = seat.committed + amount;
            seat.street_committed = seat.street_committed + amount;
            moved
        };
        coin::join(&mut table.pot, moved);
    };
}

fun street_complete<T>(table: &PokerTable<T>): bool {
    let mut index = 0u64;
    while (index < vector::length(&table.seats)) {
        let seat = vector::borrow(&table.seats, index);
        if (seat.occupied && seat.status == SEAT_ACTIVE && seat.street_committed != table.current_bet) {
            return false
        };
        index = index + 1;
    };
    true
}

fun advance_street<T>(table: &mut PokerTable<T>) {
    let next_street = table.street + 1;
    table.street = next_street;
    table.current_bet = 0;
    table.min_raise = 0;
    if (next_street == STREET_FLOP) {
        vector::push_back(&mut table.community_cards, vector::pop_back(&mut table.deck));
        vector::push_back(&mut table.community_cards, vector::pop_back(&mut table.deck));
        vector::push_back(&mut table.community_cards, vector::pop_back(&mut table.deck));
    } else if (next_street == STREET_TURN || next_street == STREET_RIVER) {
        vector::push_back(&mut table.community_cards, vector::pop_back(&mut table.deck));
    };
    let mut index = 0u64;
    while (index < vector::length(&table.seats)) {
        let seat = vector::borrow_mut(&mut table.seats, index);
        seat.street_committed = 0;
        index = index + 1;
    };
}

fun active_count<T>(table: &PokerTable<T>): u64 {
    let mut count = 0u64;
    let mut index = 0u64;
    while (index < vector::length(&table.seats)) {
        if (vector::borrow(&table.seats, index).status != SEAT_FOLDED) {
            count = count + 1;
        };
        index = index + 1;
    };
    count
}

fun all_in_count<T>(table: &PokerTable<T>): u64 {
    let mut count = 0u64;
    let mut index = 0u64;
    while (index < vector::length(&table.seats)) {
        let seat = vector::borrow(&table.seats, index);
        if (seat.status == SEAT_ALL_IN) {
            count = count + 1;
        };
        index = index + 1;
    };
    count
}

fun next_occupied<T>(table: &PokerTable<T>, from: u8): u8 {
    let count = vector::length(&table.seats) as u8;
    let mut offset = 1u8;
    while (offset <= count) {
        let index = (((from as u64) + (offset as u64)) % (count as u64));
        if (vector::borrow(&table.seats, index).occupied) return index as u8;
        offset = offset + 1;
    };
    NO_TURN
}

fun next_actionable<T>(table: &PokerTable<T>, from: u8): u8 {
    let count = vector::length(&table.seats) as u8;
    let mut offset = 1u8;
    while (offset <= count) {
        let index = (((from as u64) + (offset as u64)) % (count as u64));
        let seat = vector::borrow(&table.seats, index);
        if (seat.occupied && seat.status == SEAT_ACTIVE) return index as u8;
        offset = offset + 1;
    };
    NO_TURN
}

fun poker_score(hole: &vector<u8>, board: &vector<u8>): u64 {
    let mut cards = vector::empty<u8>();
    let mut index = 0u64;
    while (index < vector::length(hole)) {
        vector::push_back(&mut cards, *vector::borrow(hole, index));
        index = index + 1;
    };
    index = 0;
    while (index < vector::length(board)) {
        vector::push_back(&mut cards, *vector::borrow(board, index));
        index = index + 1;
    };
    if (vector::length(&cards) < 5) return high_card_score(&cards);
    let mut best = 0u64;
    let count = vector::length(&cards);
    let mut a = 0u64;
    while (a + 4 < count) {
        let mut b = a + 1;
        while (b + 3 < count) {
            let mut c = b + 1;
            while (c + 2 < count) {
                let mut d = c + 1;
                while (d + 1 < count) {
                    let mut e = d + 1;
                    while (e < count) {
                        let score = five_card_score(&cards, a, b, c, d, e);
                        if (score > best) best = score;
                        e = e + 1;
                    };
                    d = d + 1;
                };
                c = c + 1;
            };
            b = b + 1;
        };
        a = a + 1;
    };
    best
}

fun high_card_score(cards: &vector<u8>): u64 {
    let mut score = 0u64;
    let mut index = 0u64;
    while (index < vector::length(cards)) {
        let rank = (*vector::borrow(cards, index) % 13 + 2) as u64;
        score = score * 15 + rank;
        index = index + 1;
    };
    score
}

fun five_card_score(cards: &vector<u8>, a: u64, b: u64, c: u64, d: u64, e: u64): u64 {
    let indexes = vector[a, b, c, d, e];
    let mut ranks = vector::empty<u8>();
    let mut suits = vector::empty<u8>();
    let mut index = 0u64;
    while (index < 5) {
        let card = *vector::borrow(cards, *vector::borrow(&indexes, index));
        vector::push_back(&mut ranks, card % 13 + 2);
        vector::push_back(&mut suits, card / 13);
        index = index + 1;
    };
    sort_desc(&mut ranks);
    let flush = *vector::borrow(&suits, 0) == *vector::borrow(&suits, 1)
        && *vector::borrow(&suits, 1) == *vector::borrow(&suits, 2)
        && *vector::borrow(&suits, 2) == *vector::borrow(&suits, 3)
        && *vector::borrow(&suits, 3) == *vector::borrow(&suits, 4);
    let mut counts = vector::empty<u8>();
    let mut rank = 0u8;
    while (rank < 15) {
        vector::push_back(&mut counts, 0);
        rank = rank + 1;
    };
    index = 0;
    while (index < 5) {
        let value = *vector::borrow(&ranks, index) as u64;
        *vector::borrow_mut(&mut counts, value) = *vector::borrow(&counts, value) + 1;
        index = index + 1;
    };
    let mut four = 0u8;
    let mut three = 0u8;
    let mut pair_high = 0u8;
    let mut pair_low = 0u8;
    rank = 14;
    while (rank >= 2) {
        let count = *vector::borrow(&counts, rank as u64);
        if (count == 4) four = rank;
        if (count == 3) three = rank;
        if (count == 2) {
            if (pair_high == 0) pair_high = rank else pair_low = rank;
        };
        if (rank == 2) break;
        rank = rank - 1;
    };
    let mut straight_high = 0u8;
    if (*vector::borrow(&counts, 14) > 0
        && *vector::borrow(&counts, 5) > 0
        && *vector::borrow(&counts, 4) > 0
        && *vector::borrow(&counts, 3) > 0
        && *vector::borrow(&counts, 2) > 0) {
        straight_high = 5;
    } else {
        let mut high = 14u8;
        while (high >= 6) {
            if (*vector::borrow(&counts, high as u64) > 0
                && *vector::borrow(&counts, (high - 1) as u64) > 0
                && *vector::borrow(&counts, (high - 2) as u64) > 0
                && *vector::borrow(&counts, (high - 3) as u64) > 0
                && *vector::borrow(&counts, (high - 4) as u64) > 0) {
                straight_high = high;
                break
            };
            high = high - 1;
        };
    };
    if (flush && straight_high > 0) return 8_000_000_000_000 + (straight_high as u64);
    if (four > 0) return 7_000_000_000_000 + (four as u64) * 100 + low_kicker(&ranks, four);
    if (three > 0 && (pair_high > 0 || pair_low > 0)) return 6_000_000_000_000 + (three as u64) * 100 + (if (pair_high == three) { pair_low } else { pair_high } as u64);
    if (flush) return 5_000_000_000_000 + kicker_score(&ranks);
    if (straight_high > 0) return 4_000_000_000_000 + (straight_high as u64);
    if (three > 0) return 3_000_000_000_000 + (three as u64) * 10_000 + kicker_score_excluding(&ranks, three);
    if (pair_high > 0 && pair_low > 0) return 2_000_000_000_000 + (pair_high as u64) * 100 + (pair_low as u64) * 10 + low_kicker(&ranks, pair_high);
    if (pair_high > 0) return 1_000_000_000_000 + (pair_high as u64) * 100_000 + kicker_score_excluding(&ranks, pair_high);
    kicker_score(&ranks)
}

fun sort_desc(values: &mut vector<u8>) {
    let mut i = 0u64;
    while (i < vector::length(values)) {
        let mut j = i + 1;
        while (j < vector::length(values)) {
            if (*vector::borrow(values, j) > *vector::borrow(values, i)) {
                let left = *vector::borrow(values, i);
                let right = *vector::borrow(values, j);
                *vector::borrow_mut(values, i) = right;
                *vector::borrow_mut(values, j) = left;
            };
            j = j + 1;
        };
        i = i + 1;
    };
}

fun low_kicker(ranks: &vector<u8>, excluded: u8): u64 {
    let mut i = 0u64;
    while (i < vector::length(ranks)) {
        let rank = *vector::borrow(ranks, i);
        if (rank != excluded) return rank as u64;
        i = i + 1;
    };
    0
}

fun kicker_score(ranks: &vector<u8>): u64 {
    let mut score = 0u64;
    let mut i = 0u64;
    while (i < vector::length(ranks)) {
        score = score * 15 + (*vector::borrow(ranks, i) as u64);
        i = i + 1;
    };
    score
}

fun kicker_score_excluding(ranks: &vector<u8>, excluded: u8): u64 {
    let mut score = 0u64;
    let mut i = 0u64;
    while (i < vector::length(ranks)) {
        let rank = *vector::borrow(ranks, i);
        if (rank != excluded) score = score * 15 + (rank as u64);
        i = i + 1;
    };
    score
}