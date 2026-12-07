module jason_casino::shared_games;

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
#[test_only]
use sui::test_scenario;

const REVENUE_RECIPIENT: address = @0xd2cebe8666352e1ddb3dc7f271340432c983fc81017b3d6f7873dd66881433a4;
const FEE_BPS: u64 = 250;
const BASIS_POINTS: u64 = 10_000;
const MIN_STAKE: u64 = 1_000_000;
const MAX_STAKE: u64 = 10_000_000_000;
const RACE_WINDOW_MS: u64 = 120_000;
const TURN_WINDOW_MS: u64 = 90_000;
const LOBBY_WINDOW_MS: u64 = 300_000;
const MAX_RACE_ENTRIES: u64 = 64;

const RACE_OPEN: u8 = 0;
const RACE_CLOSED: u8 = 1;
const RACE_SETTLED: u8 = 2;
const RACE_REFUNDED: u8 = 3;
const TTT_LOBBY: u8 = 0;
const TTT_ACTIVE: u8 = 1;
const TTT_SETTLED: u8 = 2;
const TTT_CANCELLED: u8 = 3;

const E_INVALID_STAKE: u64 = 0;
const E_INVALID_PHASE: u64 = 1;
const E_INVALID_RUNNER: u64 = 2;
const E_DEADLINE: u64 = 3;
const E_DUPLICATE_ENTRY: u64 = 4;
const E_TOO_MANY_ENTRIES: u64 = 5;
const E_NOT_PLAYER: u64 = 6;
const E_NOT_YOUR_TURN: u64 = 7;
const E_INVALID_CELL: u64 = 8;
const E_STALE_ACTION: u64 = 9;
const E_NOT_READY: u64 = 10;
const E_NOT_HOST: u64 = 11;

/// Payouts remain in an owned claim until its player makes a separate transfer.
public struct SharedGamePayout<phantom T> has key {
    id: UID,
    player: address,
    amount: Balance<T>,
}

/// A public four-runner pari-mutuel pool. Each wallet can enter once, and
/// players receive shares of the actual pool rather than a house-set odds rate.
public struct HorseRacePool<phantom T> has key {
    id: UID,
    host: address,
    phase: u8,
    winning_runner: u8,
    closes_at_ms: u64,
    entries: vector<RaceEntry>,
    total: Balance<T>,
}

public struct RaceEntry has copy, drop, store {
    player: address,
    runner: u8,
    stake: u64,
}

/// A two-player, public-information tic-tac-toe table with escrow, stale-action
/// protection, a turn deadline, and claim-based settlement.
public struct TicTacToeTable<phantom T> has key {
    id: UID,
    host: address,
    guest: address,
    host_stake: u64,
    phase: u8,
    result: u8,
    board: vector<u8>,
    turn: u8,
    action_seq: u64,
    lobby_deadline_ms: u64,
    turn_deadline_ms: u64,
    pot: Balance<T>,
}

public struct HorseRacePoolCreatedEvent has copy, drop {
    pool_id: object::ID,
    host: address,
    closes_at_ms: u64,
}

public struct HorseRaceEntryEvent has copy, drop {
    pool_id: object::ID,
    player: address,
    runner: u8,
    stake: u64,
    entry_count: u64,
}

public struct HorseRaceSettledEvent has copy, drop {
    pool_id: object::ID,
    winning_runner: u8,
    total_stake: u64,
    winning_stake: u64,
    fee: u64,
}

public struct HorseRacePoolClosedEvent has copy, drop {
    pool_id: object::ID,
    host: address,
    entry_count: u64,
    total_stake: u64,
}

public struct HorseRacePoolRefundedEvent has copy, drop {
    pool_id: object::ID,
    entry_count: u64,
    total_refunded: u64,
}

public struct TicTacToeCreatedEvent has copy, drop {
    table_id: object::ID,
    host: address,
    stake: u64,
    lobby_deadline_ms: u64,
}

public struct TicTacToeJoinedEvent has copy, drop {
    table_id: object::ID,
    guest: address,
    stake: u64,
    action_seq: u64,
    turn_deadline_ms: u64,
}

public struct TicTacToeMoveEvent has copy, drop {
    table_id: object::ID,
    player: address,
    cell: u8,
    mark: u8,
    action_seq: u64,
    next_turn: u8,
    turn_deadline_ms: u64,
}

public struct TicTacToeSettledEvent has copy, drop {
    table_id: object::ID,
    host: address,
    guest: address,
    winner: u8,
    fee: u64,
    round_total: u64,
}

public struct TicTacToeTimedOutEvent has copy, drop {
    table_id: object::ID,
    expired_player: address,
    winner: u8,
    action_seq: u64,
}

public struct TicTacToeLobbyRefundedEvent has copy, drop {
    table_id: object::ID,
    host: address,
    amount: u64,
}

public struct SharedPayoutCreatedEvent has copy, drop {
    payout_id: object::ID,
    player: address,
    amount: u64,
}

/// Create a two-minute horse-race pool. Entries are accepted until the
/// deadline; after that, anyone can settle or refund it.
entry fun create_sui_horse_race_pool(clock: &Clock, ctx: &mut TxContext) {
    create_horse_race_pool<SUI>(clock, ctx);
}

entry fun create_jason_horse_race_pool(clock: &Clock, ctx: &mut TxContext) {
    create_horse_race_pool<SUIPUMP>(clock, ctx);
}

entry fun enter_sui_horse_race_pool(
    pool: &mut HorseRacePool<SUI>,
    runner: u8,
    stake: Coin<SUI>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    enter_horse_race_pool<SUI>(pool, runner, stake, clock, ctx);
}

entry fun enter_jason_horse_race_pool(
    pool: &mut HorseRacePool<SUIPUMP>,
    runner: u8,
    stake: Coin<SUIPUMP>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    enter_horse_race_pool<SUIPUMP>(pool, runner, stake, clock, ctx);
}

/// The host can close a sufficiently funded pool early. Otherwise the pool
/// closes automatically when its entry window expires.
entry fun close_sui_horse_race_pool(pool: &mut HorseRacePool<SUI>, ctx: &mut TxContext) {
    close_horse_race_pool<SUI>(pool, ctx);
}

entry fun close_jason_horse_race_pool(pool: &mut HorseRacePool<SUIPUMP>, ctx: &mut TxContext) {
    close_horse_race_pool<SUIPUMP>(pool, ctx);
}

/// Any participant or relayer may finalize a closed pool. The contract selects
/// one runner with protocol randomness and distributes only the pool balance.
entry fun settle_sui_horse_race_pool(
    pool: &mut HorseRacePool<SUI>,
    randomness: &Random,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    settle_horse_race_pool<SUI>(pool, randomness, clock, ctx);
}

entry fun settle_jason_horse_race_pool(
    pool: &mut HorseRacePool<SUIPUMP>,
    randomness: &Random,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    settle_horse_race_pool<SUIPUMP>(pool, randomness, clock, ctx);
}

/// If fewer than two wallets entered, refund the pool after its close time.
entry fun refund_sui_horse_race_pool(
    pool: &mut HorseRacePool<SUI>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    refund_horse_race_pool<SUI>(pool, clock, ctx);
}

entry fun refund_jason_horse_race_pool(
    pool: &mut HorseRacePool<SUIPUMP>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    refund_horse_race_pool<SUIPUMP>(pool, clock, ctx);
}

entry fun create_sui_tic_tac_toe(
    stake: Coin<SUI>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    create_tic_tac_toe<SUI>(stake, clock, ctx);
}

entry fun create_jason_tic_tac_toe(
    stake: Coin<SUIPUMP>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    create_tic_tac_toe<SUIPUMP>(stake, clock, ctx);
}

entry fun join_sui_tic_tac_toe(
    table: &mut TicTacToeTable<SUI>,
    stake: Coin<SUI>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    join_tic_tac_toe<SUI>(table, stake, clock, ctx);
}

entry fun join_jason_tic_tac_toe(
    table: &mut TicTacToeTable<SUIPUMP>,
    stake: Coin<SUIPUMP>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    join_tic_tac_toe<SUIPUMP>(table, stake, clock, ctx);
}

entry fun play_sui_tic_tac_toe(
    table: &mut TicTacToeTable<SUI>,
    cell: u8,
    expected_action_seq: u64,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    play_tic_tac_toe<SUI>(table, cell, expected_action_seq, clock, ctx);
}

entry fun play_jason_tic_tac_toe(
    table: &mut TicTacToeTable<SUIPUMP>,
    cell: u8,
    expected_action_seq: u64,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    play_tic_tac_toe<SUIPUMP>(table, cell, expected_action_seq, clock, ctx);
}

/// Anyone can settle a missed turn after its deadline; the inactive player
/// receives the pot less the fixed protocol fee.
entry fun timeout_sui_tic_tac_toe(
    table: &mut TicTacToeTable<SUI>,
    expected_action_seq: u64,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    timeout_tic_tac_toe<SUI>(table, expected_action_seq, clock, ctx);
}

entry fun timeout_jason_tic_tac_toe(
    table: &mut TicTacToeTable<SUIPUMP>,
    expected_action_seq: u64,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    timeout_tic_tac_toe<SUIPUMP>(table, expected_action_seq, clock, ctx);
}

/// Refund a one-player lobby after its deadline. The caller cannot cancel an
/// active match after seeing either player's moves.
entry fun refund_expired_sui_tic_tac_toe(
    table: &mut TicTacToeTable<SUI>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    refund_expired_tic_tac_toe<SUI>(table, clock, ctx);
}

entry fun refund_expired_jason_tic_tac_toe(
    table: &mut TicTacToeTable<SUIPUMP>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    refund_expired_tic_tac_toe<SUIPUMP>(table, clock, ctx);
}

entry fun claim_shared_game_payout<T>(
    payout: SharedGamePayout<T>,
    ctx: &mut TxContext,
) {
    let SharedGamePayout { id, player, amount } = payout;
    assert!(player == tx_context::sender(ctx), E_NOT_PLAYER);
    object::delete(id);
    transfer::public_transfer(coin::from_balance(amount, ctx), player);
}

fun create_horse_race_pool<T>(clock: &Clock, ctx: &mut TxContext) {
    let host = tx_context::sender(ctx);
    let closes_at_ms = clock::timestamp_ms(clock) + RACE_WINDOW_MS;
    let pool = HorseRacePool<T> {
        id: object::new(ctx),
        host,
        phase: RACE_OPEN,
        winning_runner: 255,
        closes_at_ms,
        entries: vector::empty<RaceEntry>(),
        total: balance::zero<T>(),
    };
    let pool_id = object::uid_to_inner(&pool.id);
    event::emit(HorseRacePoolCreatedEvent { pool_id, host, closes_at_ms });
    transfer::share_object(pool);
}

fun enter_horse_race_pool<T>(
    pool: &mut HorseRacePool<T>,
    runner: u8,
    stake: Coin<T>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let now_ms = clock::timestamp_ms(clock);
    let amount = coin::value(&stake);
    let player = tx_context::sender(ctx);
    assert!(pool.phase == RACE_OPEN, E_INVALID_PHASE);
    assert!(now_ms < pool.closes_at_ms, E_DEADLINE);
    assert!(runner < 4, E_INVALID_RUNNER);
    assert!(amount >= MIN_STAKE && amount <= MAX_STAKE, E_INVALID_STAKE);
    assert!(vector::length(&pool.entries) < MAX_RACE_ENTRIES, E_TOO_MANY_ENTRIES);
    let mut index = 0;
    while (index < vector::length(&pool.entries)) {
        assert!(vector::borrow(&pool.entries, index).player != player, E_DUPLICATE_ENTRY);
        index = index + 1;
    };
    balance::join(&mut pool.total, coin::into_balance(stake));
    vector::push_back(&mut pool.entries, RaceEntry { player, runner, stake: amount });
    event::emit(HorseRaceEntryEvent {
        pool_id: object::uid_to_inner(&pool.id),
        player,
        runner,
        stake: amount,
        entry_count: vector::length(&pool.entries),
    });
}

fun close_horse_race_pool<T>(pool: &mut HorseRacePool<T>, ctx: &mut TxContext) {
    assert!(pool.phase == RACE_OPEN, E_INVALID_PHASE);
    assert!(tx_context::sender(ctx) == pool.host, E_NOT_HOST);
    assert!(vector::length(&pool.entries) >= 2, E_NOT_READY);
    pool.phase = RACE_CLOSED;
    event::emit(HorseRacePoolClosedEvent {
        pool_id: object::uid_to_inner(&pool.id),
        host: pool.host,
        entry_count: vector::length(&pool.entries),
        total_stake: balance::value(&pool.total),
    });
}

fun settle_horse_race_pool<T>(
    pool: &mut HorseRacePool<T>,
    randomness: &Random,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    assert!(pool.phase == RACE_OPEN || pool.phase == RACE_CLOSED, E_INVALID_PHASE);
    assert!(pool.phase == RACE_CLOSED || clock::timestamp_ms(clock) >= pool.closes_at_ms, E_DEADLINE);
    assert!(vector::length(&pool.entries) >= 2, E_NOT_READY);
    let mut generator = random::new_generator(randomness, ctx);
    let winning_runner = random::generate_u8_in_range(&mut generator, 0, 3);
    let total_stake = balance::value(&pool.total);
    let mut winning_stake = 0;
    let mut winner_count = 0;
    let mut index = 0;
    while (index < vector::length(&pool.entries)) {
        let entry = vector::borrow(&pool.entries, index);
        if (entry.runner == winning_runner) {
            winning_stake = winning_stake + entry.stake;
            winner_count = winner_count + 1;
        };
        index = index + 1;
    };

    let mut fee = 0;
    if (winning_stake > 0) {
        fee = total_stake * FEE_BPS / BASIS_POINTS;
        assert!(fee > 0, E_INVALID_STAKE);
        let fee_coin = coin::from_balance(balance::split(&mut pool.total, fee), ctx);
        transfer::public_transfer(fee_coin, REVENUE_RECIPIENT);
        let distributable = total_stake - fee;
        let mut paid = 0;
        let mut remainder = distributable;
        index = 0;
        while (index < vector::length(&pool.entries)) {
            let entry = vector::borrow(&pool.entries, index);
            if (entry.runner == winning_runner) {
                let amount = if (paid + 1 == winner_count) {
                    remainder
                } else {
                    race_share(distributable, winning_stake, entry.stake)
                };
                remainder = remainder - amount;
                paid = paid + 1;
                create_payout<T>(entry.player, balance::split(&mut pool.total, amount), ctx);
            };
            index = index + 1;
        };
    } else {
        // If nobody backed the selected runner, refund every stake so no
        // participant loses solely because their lane had no pool coverage.
        index = 0;
        while (index < vector::length(&pool.entries)) {
            let entry = vector::borrow(&pool.entries, index);
            create_payout<T>(entry.player, balance::split(&mut pool.total, entry.stake), ctx);
            index = index + 1;
        };
    };
    pool.winning_runner = winning_runner;
    pool.phase = RACE_SETTLED;
    event::emit(HorseRaceSettledEvent {
        pool_id: object::uid_to_inner(&pool.id),
        winning_runner,
        total_stake,
        winning_stake,
        fee,
    });
}

fun refund_horse_race_pool<T>(pool: &mut HorseRacePool<T>, clock: &Clock, ctx: &mut TxContext) {
    assert!(pool.phase == RACE_OPEN, E_INVALID_PHASE);
    assert!(clock::timestamp_ms(clock) >= pool.closes_at_ms, E_DEADLINE);
    assert!(vector::length(&pool.entries) < 2, E_NOT_READY);
    let total_refunded = balance::value(&pool.total);
    let entry_count = vector::length(&pool.entries);
    let mut index = 0;
    while (index < vector::length(&pool.entries)) {
        let entry = vector::borrow(&pool.entries, index);
        create_payout<T>(entry.player, balance::split(&mut pool.total, entry.stake), ctx);
        index = index + 1;
    };
    pool.phase = RACE_REFUNDED;
    event::emit(HorseRacePoolRefundedEvent {
        pool_id: object::uid_to_inner(&pool.id),
        entry_count,
        total_refunded,
    });
}

fun create_tic_tac_toe<T>(stake: Coin<T>, clock: &Clock, ctx: &mut TxContext) {
    let amount = coin::value(&stake);
    assert!(amount >= MIN_STAKE && amount <= MAX_STAKE, E_INVALID_STAKE);
    let host = tx_context::sender(ctx);
    let now_ms = clock::timestamp_ms(clock);
    let table = TicTacToeTable<T> {
        id: object::new(ctx),
        host,
        guest: @0x0,
        host_stake: amount,
        phase: TTT_LOBBY,
        result: 255,
        board: vector[0u8, 0, 0, 0, 0, 0, 0, 0, 0],
        turn: 0,
        action_seq: 0,
        lobby_deadline_ms: now_ms + LOBBY_WINDOW_MS,
        turn_deadline_ms: 0,
        pot: coin::into_balance(stake),
    };
    let table_id = object::uid_to_inner(&table.id);
    event::emit(TicTacToeCreatedEvent {
        table_id,
        host,
        stake: amount,
        lobby_deadline_ms: table.lobby_deadline_ms,
    });
    transfer::share_object(table);
}

fun join_tic_tac_toe<T>(
    table: &mut TicTacToeTable<T>,
    stake: Coin<T>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let player = tx_context::sender(ctx);
    let now_ms = clock::timestamp_ms(clock);
    let amount = coin::value(&stake);
    assert!(table.phase == TTT_LOBBY, E_INVALID_PHASE);
    assert!(now_ms < table.lobby_deadline_ms, E_DEADLINE);
    assert!(player != table.host && player != @0x0, E_NOT_PLAYER);
    assert!(amount == table.host_stake, E_INVALID_STAKE);
    balance::join(&mut table.pot, coin::into_balance(stake));
    table.guest = player;
    table.phase = TTT_ACTIVE;
    table.action_seq = table.action_seq + 1;
    table.turn_deadline_ms = now_ms + TURN_WINDOW_MS;
    event::emit(TicTacToeJoinedEvent {
        table_id: object::uid_to_inner(&table.id),
        guest: player,
        stake: amount,
        action_seq: table.action_seq,
        turn_deadline_ms: table.turn_deadline_ms,
    });
}

fun play_tic_tac_toe<T>(
    table: &mut TicTacToeTable<T>,
    cell: u8,
    expected_action_seq: u64,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let now_ms = clock::timestamp_ms(clock);
    assert!(table.phase == TTT_ACTIVE, E_INVALID_PHASE);
    assert!(now_ms < table.turn_deadline_ms, E_DEADLINE);
    assert!(table.action_seq == expected_action_seq, E_STALE_ACTION);
    assert!(cell < 9, E_INVALID_CELL);
    let player = if (table.turn == 0) { table.host } else { table.guest };
    assert!(tx_context::sender(ctx) == player, E_NOT_YOUR_TURN);
    assert!(*vector::borrow(&table.board, cell as u64) == 0, E_INVALID_CELL);
    let mark = table.turn + 1;
    *vector::borrow_mut(&mut table.board, cell as u64) = mark;
    table.action_seq = table.action_seq + 1;
    let winner = tic_tac_toe_winner(&table.board);
    let is_draw = winner == 0 && board_is_full(&table.board);
    if (winner == 0 && !is_draw) {
        table.turn = 1 - table.turn;
        table.turn_deadline_ms = now_ms + TURN_WINDOW_MS;
    } else {
        table.turn_deadline_ms = 0;
    };
    event::emit(TicTacToeMoveEvent {
        table_id: object::uid_to_inner(&table.id),
        player,
        cell,
        mark,
        action_seq: table.action_seq,
        next_turn: table.turn,
        turn_deadline_ms: table.turn_deadline_ms,
    });
    if (winner != 0) {
        // Board marks are X=1 / O=2; settlement results are host=0 / guest=1.
        settle_tic_tac_toe<T>(table, winner - 1, ctx);
    } else if (is_draw) {
        settle_tic_tac_toe<T>(table, 2, ctx);
    };
}

fun timeout_tic_tac_toe<T>(
    table: &mut TicTacToeTable<T>,
    expected_action_seq: u64,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    assert!(table.phase == TTT_ACTIVE, E_INVALID_PHASE);
    assert!(clock::timestamp_ms(clock) >= table.turn_deadline_ms, E_DEADLINE);
    assert!(table.action_seq == expected_action_seq, E_STALE_ACTION);
    let expired_player = if (table.turn == 0) { table.host } else { table.guest };
    let winner = 1 - table.turn;
    table.action_seq = table.action_seq + 1;
    event::emit(TicTacToeTimedOutEvent {
        table_id: object::uid_to_inner(&table.id),
        expired_player,
        winner,
        action_seq: table.action_seq,
    });
    settle_tic_tac_toe<T>(table, winner, ctx);
}

fun refund_expired_tic_tac_toe<T>(
    table: &mut TicTacToeTable<T>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    assert!(table.phase == TTT_LOBBY, E_INVALID_PHASE);
    assert!(clock::timestamp_ms(clock) >= table.lobby_deadline_ms, E_DEADLINE);
    let amount = balance::value(&table.pot);
    create_payout<T>(table.host, balance::split(&mut table.pot, amount), ctx);
    table.phase = TTT_CANCELLED;
    table.result = 3;
    event::emit(TicTacToeLobbyRefundedEvent {
        table_id: object::uid_to_inner(&table.id),
        host: table.host,
        amount,
    });
}

/// winner is 0 for host, 1 for guest, or 2 for a draw.
fun settle_tic_tac_toe<T>(table: &mut TicTacToeTable<T>, winner: u8, ctx: &mut TxContext) {
    let total = balance::value(&table.pot);
    let fee = total * FEE_BPS / BASIS_POINTS;
    assert!(fee > 0, E_INVALID_STAKE);
    let fee_coin = coin::from_balance(balance::split(&mut table.pot, fee), ctx);
    transfer::public_transfer(fee_coin, REVENUE_RECIPIENT);
    if (winner == 0) {
        let amount = balance::value(&table.pot);
        create_payout<T>(table.host, balance::split(&mut table.pot, amount), ctx);
    } else if (winner == 1) {
        let amount = balance::value(&table.pot);
        create_payout<T>(table.guest, balance::split(&mut table.pot, amount), ctx);
    } else {
        let remaining = balance::value(&table.pot);
        let guest_share = remaining / 2;
        let host_share = remaining - guest_share;
        create_payout<T>(table.host, balance::split(&mut table.pot, host_share), ctx);
        create_payout<T>(table.guest, balance::split(&mut table.pot, guest_share), ctx);
    };
    table.result = winner;
    table.phase = TTT_SETTLED;
    event::emit(TicTacToeSettledEvent {
        table_id: object::uid_to_inner(&table.id),
        host: table.host,
        guest: table.guest,
        winner,
        fee,
        round_total: total,
    });
}

fun create_payout<T>(player: address, amount: Balance<T>, ctx: &mut TxContext) {
    let payout = SharedGamePayout<T> {
        id: object::new(ctx),
        player,
        amount,
    };
    let payout_id = object::uid_to_inner(&payout.id);
    let payout_amount = balance::value(&payout.amount);
    event::emit(SharedPayoutCreatedEvent { payout_id, player, amount: payout_amount });
    transfer::transfer(payout, player);
}

fun tic_tac_toe_winner(board: &vector<u8>): u8 {
    let mut index = 0;
    while (index < 3) {
        let row = index * 3;
        let row_mark = *vector::borrow(board, row);
        if (row_mark != 0
            && row_mark == *vector::borrow(board, row + 1)
            && row_mark == *vector::borrow(board, row + 2)) {
            return row_mark
        };
        let column_mark = *vector::borrow(board, index);
        if (column_mark != 0
            && column_mark == *vector::borrow(board, index + 3)
            && column_mark == *vector::borrow(board, index + 6)) {
            return column_mark
        };
        index = index + 1;
    };
    let center = *vector::borrow(board, 4);
    if (center != 0
        && center == *vector::borrow(board, 0)
        && center == *vector::borrow(board, 8)) {
        return center
    };
    if (center != 0
        && center == *vector::borrow(board, 2)
        && center == *vector::borrow(board, 6)) {
        return center
    };
    0
}

fun board_is_full(board: &vector<u8>): bool {
    let mut index = 0;
    while (index < vector::length(board)) {
        if (*vector::borrow(board, index) == 0) {
            return false
        };
        index = index + 1;
    };
    true
}

fun race_share(net: u64, winning_stake: u64, player_stake: u64): u64 {
    ((net as u128) * (player_stake as u128) / (winning_stake as u128)) as u64
}

#[test]
fun test_horse_race_pool_accounting_and_refund() {
    let player_one = @0xA11CE;
    let player_two = @0xB0B;
    let mut scenario = test_scenario::begin(@0x0);
    let ctx = scenario.ctx();
    let clock = clock::create_for_testing(ctx);
    clock::share_for_testing(clock);
    random::create_for_testing(ctx);
    let pool = HorseRacePool<SUI> {
        id: object::new(ctx),
        host: player_one,
        phase: RACE_OPEN,
        winning_runner: 255,
        closes_at_ms: 120_000,
        entries: vector::empty<RaceEntry>(),
        total: balance::zero<SUI>(),
    };
    transfer::share_object(pool);

    scenario.next_tx(player_one);
    let mut pool = scenario.take_shared<HorseRacePool<SUI>>();
    let clock = scenario.take_shared<Clock>();
    let first = coin::mint_for_testing<SUI>(1_000_000, scenario.ctx());
    enter_horse_race_pool<SUI>(&mut pool, 0, first, &clock, scenario.ctx());
    test_scenario::return_shared(pool);
    test_scenario::return_shared(clock);

    scenario.next_tx(player_two);
    let mut pool = scenario.take_shared<HorseRacePool<SUI>>();
    let clock = scenario.take_shared<Clock>();
    let second = coin::mint_for_testing<SUI>(1_000_000, scenario.ctx());
    enter_horse_race_pool<SUI>(&mut pool, 0, second, &clock, scenario.ctx());
    assert!(vector::length(&pool.entries) == 2, 120);
    assert!(balance::value(&pool.total) == 2_000_000, 121);
    test_scenario::return_shared(pool);
    test_scenario::return_shared(clock);

    scenario.next_tx(player_one);
    let mut pool = scenario.take_shared<HorseRacePool<SUI>>();
    close_horse_race_pool<SUI>(&mut pool, scenario.ctx());
    assert!(pool.phase == RACE_CLOSED, 122);
    test_scenario::return_shared(pool);

    scenario.next_tx(@0xCA11);
    let mut pool = scenario.take_shared<HorseRacePool<SUI>>();
    let clock = scenario.take_shared<Clock>();
    let randomness = scenario.take_shared<Random>();
    settle_horse_race_pool<SUI>(&mut pool, &randomness, &clock, scenario.ctx());
    assert!(pool.phase == RACE_SETTLED, 123);
    assert!(balance::value(&pool.total) == 0, 124);
    test_scenario::return_shared(pool);
    test_scenario::return_shared(clock);
    test_scenario::return_shared(randomness);

    scenario.next_tx(player_one);
    let first_payout = scenario.take_from_sender<SharedGamePayout<SUI>>();
    let first_amount = balance::value(&first_payout.amount);
    claim_shared_game_payout(first_payout, scenario.ctx());
    scenario.next_tx(player_two);
    let second_payout = scenario.take_from_sender<SharedGamePayout<SUI>>();
    let second_amount = balance::value(&second_payout.amount);
    claim_shared_game_payout(second_payout, scenario.ctx());
    let returned = first_amount + second_amount;
    assert!(returned == 1_950_000 || returned == 2_000_000, 125);

    // A one-entry pool cannot be settled and returns the entire escrow after
    // its deadline; no revenue fee is taken from a cancelled pool.
    let mut refund_total = balance::zero<SUI>();
    balance::join(&mut refund_total, coin::into_balance(coin::mint_for_testing<SUI>(1_000_000, scenario.ctx())));
    let refund_pool = HorseRacePool<SUI> {
        id: object::new(scenario.ctx()),
        host: player_one,
        phase: RACE_OPEN,
        winning_runner: 255,
        closes_at_ms: 0,
        entries: vector[RaceEntry { player: player_one, runner: 2, stake: 1_000_000 }],
        total: refund_total,
    };
    transfer::share_object(refund_pool);
    scenario.next_tx(@0xCA11);
    let mut refund_pool = scenario.take_shared<HorseRacePool<SUI>>();
    let clock = scenario.take_shared<Clock>();
    refund_horse_race_pool<SUI>(&mut refund_pool, &clock, scenario.ctx());
    assert!(refund_pool.phase == RACE_REFUNDED, 126);
    assert!(balance::value(&refund_pool.total) == 0, 127);
    test_scenario::return_shared(refund_pool);
    test_scenario::return_shared(clock);
    scenario.next_tx(player_one);
    let refund = scenario.take_from_sender<SharedGamePayout<SUI>>();
    assert!(balance::value(&refund.amount) == 1_000_000, 128);
    claim_shared_game_payout(refund, scenario.ctx());
    scenario.end();
}

#[test]
fun test_tic_tac_toe_turn_order_win_draw_timeout_and_lobby_refund() {
    let host = @0xA11CE;
    let guest = @0xB0B;
    let mut scenario = test_scenario::begin(@0x0);
    let ctx = scenario.ctx();
    let clock = clock::create_for_testing(ctx);
    clock::share_for_testing(clock);

    let mut active_pot = balance::zero<SUI>();
    balance::join(&mut active_pot, coin::into_balance(coin::mint_for_testing<SUI>(2_000_000, ctx)));
    let active_table = TicTacToeTable<SUI> {
        id: object::new(ctx),
        host,
        guest,
        host_stake: 1_000_000,
        phase: TTT_ACTIVE,
        result: 255,
        board: vector[0u8, 0, 0, 0, 0, 0, 0, 0, 0],
        turn: 0,
        action_seq: 0,
        lobby_deadline_ms: 300_000,
        turn_deadline_ms: 90_000,
        pot: active_pot,
    };
    transfer::share_object(active_table);
    scenario.next_tx(host);
    let mut table = scenario.take_shared<TicTacToeTable<SUI>>();
    let clock = scenario.take_shared<Clock>();
    play_tic_tac_toe<SUI>(&mut table, 4, 0, &clock, scenario.ctx());
    assert!(table.turn == 1 && table.action_seq == 1, 129);
    assert!(table.turn_deadline_ms == TURN_WINDOW_MS, 130);
    test_scenario::return_shared(table);
    test_scenario::return_shared(clock);

    // A host win settles only the shared pot less the fixed fee.
    let mut winning_pot = balance::zero<SUI>();
    balance::join(&mut winning_pot, coin::into_balance(coin::mint_for_testing<SUI>(2_000_000, scenario.ctx())));
    let winning_table = TicTacToeTable<SUI> {
        id: object::new(scenario.ctx()),
        host,
        guest,
        host_stake: 1_000_000,
        phase: TTT_ACTIVE,
        result: 255,
        board: vector[1u8, 1, 0, 2, 2, 0, 0, 0, 0],
        turn: 0,
        action_seq: 4,
        lobby_deadline_ms: 300_000,
        turn_deadline_ms: 90_000,
        pot: winning_pot,
    };
    transfer::share_object(winning_table);
    scenario.next_tx(host);
    let mut table = scenario.take_shared<TicTacToeTable<SUI>>();
    let clock = scenario.take_shared<Clock>();
    play_tic_tac_toe<SUI>(&mut table, 2, 4, &clock, scenario.ctx());
    assert!(table.phase == TTT_SETTLED && table.result == 0 && balance::value(&table.pot) == 0, 131);
    test_scenario::return_shared(table);
    test_scenario::return_shared(clock);
    scenario.next_tx(host);
    let winner_payout = scenario.take_from_sender<SharedGamePayout<SUI>>();
    assert!(balance::value(&winner_payout.amount) == 1_950_000, 132);
    claim_shared_game_payout(winner_payout, scenario.ctx());

    // A completed draw splits the post-fee pot between both players.
    let mut draw_pot = balance::zero<SUI>();
    balance::join(&mut draw_pot, coin::into_balance(coin::mint_for_testing<SUI>(2_000_001, scenario.ctx())));
    let draw_table = TicTacToeTable<SUI> {
        id: object::new(scenario.ctx()),
        host,
        guest,
        host_stake: 1_000_001,
        phase: TTT_ACTIVE,
        result: 255,
        board: vector[1u8, 2, 1, 1, 2, 2, 2, 1, 0],
        turn: 0,
        action_seq: 8,
        lobby_deadline_ms: 300_000,
        turn_deadline_ms: 90_000,
        pot: draw_pot,
    };
    transfer::share_object(draw_table);
    scenario.next_tx(host);
    let mut table = scenario.take_shared<TicTacToeTable<SUI>>();
    let clock = scenario.take_shared<Clock>();
    play_tic_tac_toe<SUI>(&mut table, 8, 8, &clock, scenario.ctx());
    assert!(table.phase == TTT_SETTLED && balance::value(&table.pot) == 0, 133);
    test_scenario::return_shared(table);
    test_scenario::return_shared(clock);
    scenario.next_tx(host);
    let host_draw = scenario.take_from_sender<SharedGamePayout<SUI>>();
    assert!(balance::value(&host_draw.amount) == 975_001, 134);
    claim_shared_game_payout(host_draw, scenario.ctx());
    scenario.next_tx(guest);
    let guest_draw = scenario.take_from_sender<SharedGamePayout<SUI>>();
    assert!(balance::value(&guest_draw.amount) == 975_000, 135);
    claim_shared_game_payout(guest_draw, scenario.ctx());

    // Timeouts are permissionless, but stale actions and premature timeouts
    // remain protected by the on-chain sequence/deadline checks.
    let mut timeout_pot = balance::zero<SUI>();
    balance::join(&mut timeout_pot, coin::into_balance(coin::mint_for_testing<SUI>(2_000_000, scenario.ctx())));
    let timeout_table = TicTacToeTable<SUI> {
        id: object::new(scenario.ctx()),
        host,
        guest,
        host_stake: 1_000_000,
        phase: TTT_ACTIVE,
        result: 255,
        board: vector[0u8, 0, 0, 0, 0, 0, 0, 0, 0],
        turn: 0,
        action_seq: 3,
        lobby_deadline_ms: 300_000,
        turn_deadline_ms: 0,
        pot: timeout_pot,
    };
    transfer::share_object(timeout_table);
    scenario.next_tx(@0xCA11);
    let mut table = scenario.take_shared<TicTacToeTable<SUI>>();
    let clock = scenario.take_shared<Clock>();
    timeout_tic_tac_toe<SUI>(&mut table, 3, &clock, scenario.ctx());
    assert!(table.phase == TTT_SETTLED && balance::value(&table.pot) == 0, 136);
    test_scenario::return_shared(table);
    test_scenario::return_shared(clock);
    scenario.next_tx(guest);
    let timeout_payout = scenario.take_from_sender<SharedGamePayout<SUI>>();
    assert!(balance::value(&timeout_payout.amount) == 1_950_000, 137);
    claim_shared_game_payout(timeout_payout, scenario.ctx());

    let mut lobby_pot = balance::zero<SUI>();
    balance::join(&mut lobby_pot, coin::into_balance(coin::mint_for_testing<SUI>(1_000_000, scenario.ctx())));
    let lobby = TicTacToeTable<SUI> {
        id: object::new(scenario.ctx()),
        host,
        guest: @0x0,
        host_stake: 1_000_000,
        phase: TTT_LOBBY,
        result: 255,
        board: vector[0u8, 0, 0, 0, 0, 0, 0, 0, 0],
        turn: 0,
        action_seq: 0,
        lobby_deadline_ms: 0,
        turn_deadline_ms: 0,
        pot: lobby_pot,
    };
    transfer::share_object(lobby);
    scenario.next_tx(@0xCA11);
    let mut table = scenario.take_shared<TicTacToeTable<SUI>>();
    let clock = scenario.take_shared<Clock>();
    refund_expired_tic_tac_toe<SUI>(&mut table, &clock, scenario.ctx());
    assert!(table.phase == TTT_CANCELLED && balance::value(&table.pot) == 0, 138);
    test_scenario::return_shared(table);
    test_scenario::return_shared(clock);
    scenario.next_tx(host);
    let lobby_refund = scenario.take_from_sender<SharedGamePayout<SUI>>();
    assert!(balance::value(&lobby_refund.amount) == 1_000_000, 139);
    claim_shared_game_payout(lobby_refund, scenario.ctx());
    scenario.end();
}

#[test]
fun test_jason_tic_tac_toe_join_escrows_both_stakes() {
    let host = @0xA11CE;
    let guest = @0xB0B;
    let mut scenario = test_scenario::begin(host);
    let clock = clock::create_for_testing(scenario.ctx());
    let host_stake = coin::mint_for_testing<SUIPUMP>(1_000_000, scenario.ctx());
    create_tic_tac_toe<SUIPUMP>(host_stake, &clock, scenario.ctx());
    clock::share_for_testing(clock);
    scenario.next_tx(guest);
    // The host table is discovered through the creation event and then joined
    // by a separate wallet using the exact same JASON amount.
    let mut table = scenario.take_shared<TicTacToeTable<SUIPUMP>>();
    let clock = scenario.take_shared<Clock>();
    let guest_stake = coin::mint_for_testing<SUIPUMP>(1_000_000, scenario.ctx());
    join_tic_tac_toe<SUIPUMP>(&mut table, guest_stake, &clock, scenario.ctx());
    assert!(table.phase == TTT_ACTIVE, 141);
    assert!(table.guest == guest && table.action_seq == 1, 142);
    assert!(balance::value(&table.pot) == 2_000_000, 143);
    test_scenario::return_shared(table);
    test_scenario::return_shared(clock);
    scenario.end();
}

#[test]
fun test_jason_horse_race_entry_and_expired_refund() {
    let player = @0xA11CE;
    let mut scenario = test_scenario::begin(player);
    let clock = clock::create_for_testing(scenario.ctx());
    create_horse_race_pool<SUIPUMP>(&clock, scenario.ctx());
    clock::share_for_testing(clock);

    scenario.next_tx(player);
    let mut pool = scenario.take_shared<HorseRacePool<SUIPUMP>>();
    let mut clock = scenario.take_shared<Clock>();
    let stake = coin::mint_for_testing<SUIPUMP>(1_000_000, scenario.ctx());
    enter_horse_race_pool<SUIPUMP>(&mut pool, 3, stake, &clock, scenario.ctx());
    assert!(balance::value(&pool.total) == 1_000_000, 144);
    clock::increment_for_testing(&mut clock, RACE_WINDOW_MS);
    refund_horse_race_pool<SUIPUMP>(&mut pool, &clock, scenario.ctx());
    assert!(pool.phase == RACE_REFUNDED && balance::value(&pool.total) == 0, 145);
    test_scenario::return_shared(pool);
    test_scenario::return_shared(clock);

    scenario.next_tx(player);
    let refund = scenario.take_from_sender<SharedGamePayout<SUIPUMP>>();
    assert!(balance::value(&refund.amount) == 1_000_000, 146);
    claim_shared_game_payout(refund, scenario.ctx());
    scenario.end();
}

#[test]
fun test_tic_tac_toe_winner_and_draw() {
    assert!(tic_tac_toe_winner(&vector[1u8, 1, 1, 0, 2, 0, 2, 0, 0]) == 1, 0);
    assert!(tic_tac_toe_winner(&vector[2u8, 1, 1, 2, 2, 0, 2, 0, 0]) == 2, 1);
    assert!(tic_tac_toe_winner(&vector[1u8, 2, 1, 1, 2, 2, 2, 1, 1]) == 0, 2);
    assert!(board_is_full(&vector[1u8, 2, 1, 1, 2, 2, 2, 1, 1]), 3);
    assert!(!board_is_full(&vector[1u8, 0, 1, 0, 2, 0, 2, 0, 0]), 4);
}

#[test]
fun test_pari_mutuel_shares_do_not_overpay() {
    let net = 9_500u64;
    let winning_stake = 50u64;
    let first = race_share(net, winning_stake, 20);
    let second = race_share(net, winning_stake, 30);
    assert!(first == 3_800, 5);
    assert!(second == 5_700, 6);
    assert!(first + second == net, 7);
    assert!(race_share(640_000_000_000, 640_000_000_000, 10_000_000_000) == 10_000_000_000, 140);
}

#[test]
#[expected_failure(abort_code = E_NOT_HOST)]
fun test_only_horse_race_host_can_close_pool() {
    let mut scenario = test_scenario::begin(@0x0);
    let ctx = scenario.ctx();
    let pool = HorseRacePool<SUI> {
        id: object::new(ctx),
        host: @0xA11CE,
        phase: RACE_OPEN,
        winning_runner: 255,
        closes_at_ms: 120_000,
        entries: vector[
            RaceEntry { player: @0xA11CE, runner: 0, stake: 1_000_000 },
            RaceEntry { player: @0xB0B, runner: 1, stake: 1_000_000 },
        ],
        total: balance::zero<SUI>(),
    };
    transfer::share_object(pool);
    scenario.next_tx(@0xCA11);
    let mut pool = scenario.take_shared<HorseRacePool<SUI>>();
    close_horse_race_pool<SUI>(&mut pool, scenario.ctx());
    test_scenario::return_shared(pool);
    scenario.end();
}

#[test]
#[expected_failure(abort_code = E_DEADLINE)]
fun test_horse_race_cannot_settle_before_close() {
    let mut scenario = test_scenario::begin(@0x0);
    let ctx = scenario.ctx();
    let pool = HorseRacePool<SUI> {
        id: object::new(ctx),
        host: @0xA11CE,
        phase: RACE_OPEN,
        winning_runner: 255,
        closes_at_ms: 120_000,
        entries: vector[
            RaceEntry { player: @0xA11CE, runner: 0, stake: 1_000_000 },
            RaceEntry { player: @0xB0B, runner: 1, stake: 1_000_000 },
        ],
        total: balance::zero<SUI>(),
    };
    transfer::share_object(pool);
    random::create_for_testing(ctx);
    let clock = clock::create_for_testing(ctx);
    clock::share_for_testing(clock);
    scenario.next_tx(@0xCA11);
    let mut pool = scenario.take_shared<HorseRacePool<SUI>>();
    let random = scenario.take_shared<Random>();
    let clock = scenario.take_shared<Clock>();
    settle_horse_race_pool<SUI>(&mut pool, &random, &clock, scenario.ctx());
    test_scenario::return_shared(pool);
    test_scenario::return_shared(random);
    test_scenario::return_shared(clock);
    scenario.end();
}

#[test]
#[expected_failure(abort_code = E_STALE_ACTION)]
fun test_tic_tac_toe_rejects_stale_action_sequence() {
    let host = @0xA11CE;
    let guest = @0xB0B;
    let mut scenario = test_scenario::begin(host);
    let ctx = scenario.ctx();
    let mut pot = balance::zero<SUI>();
    balance::join(&mut pot, coin::into_balance(coin::mint_for_testing<SUI>(2_000_000, ctx)));
    let table = TicTacToeTable<SUI> {
        id: object::new(ctx),
        host,
        guest,
        host_stake: 1_000_000,
        phase: TTT_ACTIVE,
        result: 255,
        board: vector[0u8, 0, 0, 0, 0, 0, 0, 0, 0],
        turn: 0,
        action_seq: 4,
        lobby_deadline_ms: 300_000,
        turn_deadline_ms: 90_000,
        pot,
    };
    transfer::share_object(table);
    let clock = clock::create_for_testing(ctx);
    clock::share_for_testing(clock);
    scenario.next_tx(host);
    let mut table = scenario.take_shared<TicTacToeTable<SUI>>();
    let clock = scenario.take_shared<Clock>();
    play_tic_tac_toe<SUI>(&mut table, 0, 3, &clock, scenario.ctx());
    test_scenario::return_shared(table);
    test_scenario::return_shared(clock);
    scenario.end();
}

#[test]
#[expected_failure(abort_code = E_NOT_YOUR_TURN)]
fun test_tic_tac_toe_rejects_wrong_player_turn() {
    let host = @0xA11CE;
    let guest = @0xB0B;
    let mut scenario = test_scenario::begin(@0x0);
    let ctx = scenario.ctx();
    let mut pot = balance::zero<SUI>();
    balance::join(&mut pot, coin::into_balance(coin::mint_for_testing<SUI>(2_000_000, ctx)));
    let table = TicTacToeTable<SUI> {
        id: object::new(ctx),
        host,
        guest,
        host_stake: 1_000_000,
        phase: TTT_ACTIVE,
        result: 255,
        board: vector[0u8, 0, 0, 0, 0, 0, 0, 0, 0],
        turn: 0,
        action_seq: 0,
        lobby_deadline_ms: 300_000,
        turn_deadline_ms: 90_000,
        pot,
    };
    transfer::share_object(table);
    let clock = clock::create_for_testing(ctx);
    clock::share_for_testing(clock);
    scenario.next_tx(guest);
    let mut table = scenario.take_shared<TicTacToeTable<SUI>>();
    let clock = scenario.take_shared<Clock>();
    play_tic_tac_toe<SUI>(&mut table, 0, 0, &clock, scenario.ctx());
    test_scenario::return_shared(table);
    test_scenario::return_shared(clock);
    scenario.end();
}
