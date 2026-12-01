module jason_casino::slots;

use std::vector;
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
use jason_casino::casino::{Self, House, JasonHouse};

const GAME_AFTERBURN: u8 = 0;
const GAME_TIDAL_VAULT: u8 = 1;
const GAME_SUNFORGE: u8 = 2;
const GAME_CHRONODRIFT: u8 = 3;
const GAME_JADEFIRE: u8 = 4;
const SYMBOL_WILD: u8 = 6;
const SYMBOL_SCATTER: u8 = 7;
const PAYLINE_COUNT: u8 = 10;
const BASE_SPIN_COUNT: u8 = 15;
const MAX_BONUS_SPINS: u8 = 10;
const PAY_THREE: u64 = 18;
const PAY_FOUR: u64 = 60;
const PAY_FIVE: u64 = 300;
const BONUS_STAKE_AFTERBURN_SUNFORGE_PERCENT: u64 = 11;
const BONUS_STAKE_CHRONODRIFT_PERCENT: u64 = 20;
const BONUS_STAKE_JADEFIRE_PERCENT: u64 = 9;
const MAX_PAYOUT_X100: u64 = 2_500;
const FEE_BPS: u64 = 250;
const BASIS_POINTS: u64 = 10_000;
const REVEAL_WINDOW_MS: u64 = 300_000;
const E_INVALID_STAKE: u64 = 0;
const E_INVALID_GAME: u64 = 1;
const E_INVALID_PLAYER: u64 = 2;
const E_REVEAL_EXPIRED: u64 = 3;
const E_INVALID_HOUSE: u64 = 4;

/// A stake committed against the existing casino House. The random result is
/// generated only in a later reveal transaction and cannot be previewed first.
public struct SlotCommitment<phantom T> has key {
    id: UID,
    house_id: object::ID,
    player: address,
    stake: Balance<T>,
    wager: u64,
    game: u8,
    reserve: u64,
    reveal_deadline_ms: u64,
}

/// A win stays in an owned object until a separate claim transaction.
public struct SlotPayout<phantom T> has key {
    id: UID,
    player: address,
    amount: u64,
    payout: Balance<T>,
}

public struct SlotRoundCommittedEvent has copy, drop {
    commitment_id: object::ID,
    house_id: object::ID,
    player: address,
    game: u8,
    stake: u64,
    reserve: u64,
    reveal_deadline_ms: u64,
}

public struct SlotRoundEvent has copy, drop {
    player: address,
    game: u8,
    stake: u64,
    base_payout: u64,
    bonus_payout: u64,
    payout: u64,
    fee: u64,
    won: bool,
    round: u64,
    reels: vector<u8>,
    winning_lines: vector<u8>,
    bonus_kind: u8,
    bonus_grids: vector<vector<u8>>,
    bonus_lines: vector<vector<u8>>,
    bonus_payouts: vector<u64>,
    bonus_multipliers: vector<u8>,
    expanded_reels: vector<u8>,
    bonus_prize_codes: vector<u8>,
}

public struct SlotPayoutCreatedEvent has copy, drop {
    payout_id: object::ID,
    player: address,
    amount: u64,
    round: u64,
}

public struct SlotRoundExpiredEvent has copy, drop {
    commitment_id: object::ID,
    player: address,
    game: u8,
    stake: u64,
    round: u64,
}

public struct SlotResolution<phantom T> {
    id: UID,
    player: address,
    wager: u64,
    game: u8,
    reserve: u64,
    stake: Balance<T>,
    base_payout: u64,
    bonus_payout: u64,
    payout: u64,
    fee: u64,
    reels: vector<u8>,
    winning_lines: vector<u8>,
    bonus_kind: u8,
    bonus_grids: vector<vector<u8>>,
    bonus_lines: vector<vector<u8>>,
    bonus_payouts: vector<u64>,
    bonus_multipliers: vector<u8>,
    expanded_reels: vector<u8>,
    bonus_prize_codes: vector<u8>,
}

public struct ExpiredSlot<phantom T> {
    id: UID,
    commitment_id: object::ID,
    player: address,
    game: u8,
    wager: u64,
    reserve: u64,
    fee: u64,
    stake: Balance<T>,
}

fun create_commitment<T>(
    house_id: object::ID,
    game: u8,
    stake: Coin<T>,
    reserve: u64,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    assert!(game <= GAME_JADEFIRE, E_INVALID_GAME);
    let amount = coin::value(&stake);
    assert!(amount > 0, E_INVALID_STAKE);
    let player = tx_context::sender(ctx);
    let commitment = SlotCommitment<T> {
        id: object::new(ctx),
        house_id,
        player,
        stake: coin::into_balance(stake),
        wager: amount,
        game,
        reserve,
        reveal_deadline_ms: clock::timestamp_ms(clock) + REVEAL_WINDOW_MS,
    };
    let commitment_id = object::uid_to_inner(&commitment.id);
    event::emit(SlotRoundCommittedEvent {
        commitment_id,
        house_id,
        player,
        game,
        stake: amount,
        reserve,
        reveal_deadline_ms: commitment.reveal_deadline_ms,
    });
    transfer::transfer(commitment, player);
}

entry fun commit_sui_slot_spin(
    house: &mut House,
    game: u8,
    stake: Coin<SUI>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let amount = coin::value(&stake);
    let fee = amount * FEE_BPS / BASIS_POINTS;
    let reserve = amount * MAX_PAYOUT_X100 / 100 + fee;
    let house_id = casino::reserve_sui_slot(house, amount, reserve);
    create_commitment(house_id, game, stake, reserve, clock, ctx);
}

entry fun commit_jason_slot_spin(
    house: &mut JasonHouse,
    game: u8,
    stake: Coin<SUIPUMP>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let amount = coin::value(&stake);
    let fee = amount * FEE_BPS / BASIS_POINTS;
    let reserve = amount * MAX_PAYOUT_X100 / 100 + fee;
    let house_id = casino::reserve_jason_slot(house, amount, reserve);
    create_commitment(house_id, game, stake, reserve, clock, ctx);
}

fun resolve_commitment<T>(
    commitment: SlotCommitment<T>,
    randomness: &Random,
    ctx: &mut TxContext,
): SlotResolution<T> {
    let SlotCommitment {
        id,
        house_id: _,
        player,
        stake,
        wager,
        game,
        reserve,
        reveal_deadline_ms: _,
    } = commitment;
    let mut generator = random::new_generator(randomness, ctx);
    let reels = draw_grid(&mut generator);
    let (base_raw, winning_lines) = grid_payout(&reels, wager, 100, 255);
    let payout_cap = wager * MAX_PAYOUT_X100 / 100;
    let base_payout = min_u64(base_raw, payout_cap);
    let (bonus_kind, bonus_grids, bonus_lines, bonus_payouts, bonus_multipliers, expanded_reels, bonus_prize_codes) =
        resolve_bonus(&mut generator, game, &reels, wager, payout_cap - base_payout);
    let mut bonus_payout = 0;
    let mut bonus_index = 0;
    while (bonus_index < vector::length(&bonus_payouts)) {
        bonus_payout = bonus_payout + *vector::borrow(&bonus_payouts, bonus_index);
        bonus_index = bonus_index + 1;
    };
    let payout = base_payout + bonus_payout;
    let fee = wager * FEE_BPS / BASIS_POINTS;
    SlotResolution {
        id,
        player,
        wager,
        game,
        reserve,
        stake,
        base_payout,
        bonus_payout,
        payout,
        fee,
        reels,
        winning_lines,
        bonus_kind,
        bonus_grids,
        bonus_lines,
        bonus_payouts,
        bonus_multipliers,
        expanded_reels,
        bonus_prize_codes,
    }
}

entry fun reveal_sui_slot_spin(
    commitment: SlotCommitment<SUI>,
    house: &mut House,
    randomness: &Random,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    assert!(commitment.player == tx_context::sender(ctx), E_INVALID_PLAYER);
    assert!(clock::timestamp_ms(clock) <= commitment.reveal_deadline_ms, E_REVEAL_EXPIRED);
    casino::assert_sui_slot_house(house, commitment.house_id);
    let resolved = resolve_commitment(commitment, randomness, ctx);
    settle_sui_reveal(house, resolved, ctx);
}

entry fun reveal_jason_slot_spin(
    commitment: SlotCommitment<SUIPUMP>,
    house: &mut JasonHouse,
    randomness: &Random,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    assert!(commitment.player == tx_context::sender(ctx), E_INVALID_PLAYER);
    assert!(clock::timestamp_ms(clock) <= commitment.reveal_deadline_ms, E_REVEAL_EXPIRED);
    casino::assert_jason_slot_house(house, commitment.house_id);
    let resolved = resolve_commitment(commitment, randomness, ctx);
    settle_jason_reveal(house, resolved, ctx);
}

fun settle_sui_reveal(
    house: &mut House,
    resolved: SlotResolution<SUI>,
    ctx: &mut TxContext,
) {
    let SlotResolution {
        id,
        player,
        wager,
        game,
        reserve,
        stake,
        base_payout,
        bonus_payout,
        payout,
        fee,
        reels,
        winning_lines,
        bonus_kind,
        bonus_grids,
        bonus_lines,
        bonus_payouts,
        bonus_multipliers,
        expanded_reels,
        bonus_prize_codes,
    } = resolved;
    let (payout_balance, round) = casino::settle_sui_slot(house, stake, reserve, payout, fee, ctx);
    if (payout > 0) {
        let payout_uid = object::new(ctx);
        let payout_id = object::uid_to_inner(&payout_uid);
        transfer::transfer(SlotPayout<SUI> {
            id: payout_uid,
            player,
            amount: payout,
            payout: payout_balance,
        }, player);
        event::emit(SlotPayoutCreatedEvent { payout_id, player, amount: payout, round });
    } else {
        balance::destroy_zero(payout_balance);
    };
    object::delete(id);
    event::emit(SlotRoundEvent {
        player,
        game,
        stake: wager,
        base_payout,
        bonus_payout,
        payout,
        fee,
        won: payout > 0,
        round,
        reels,
        winning_lines,
        bonus_kind,
        bonus_grids,
        bonus_lines,
        bonus_payouts,
        bonus_multipliers,
        expanded_reels,
        bonus_prize_codes,
    });
}

fun settle_jason_reveal(
    house: &mut JasonHouse,
    resolved: SlotResolution<SUIPUMP>,
    ctx: &mut TxContext,
) {
    let SlotResolution {
        id,
        player,
        wager,
        game,
        reserve,
        stake,
        base_payout,
        bonus_payout,
        payout,
        fee,
        reels,
        winning_lines,
        bonus_kind,
        bonus_grids,
        bonus_lines,
        bonus_payouts,
        bonus_multipliers,
        expanded_reels,
        bonus_prize_codes,
    } = resolved;
    let (payout_balance, round) = casino::settle_jason_slot(house, stake, reserve, payout, fee, ctx);
    if (payout > 0) {
        let payout_uid = object::new(ctx);
        let payout_id = object::uid_to_inner(&payout_uid);
        transfer::transfer(SlotPayout<SUIPUMP> {
            id: payout_uid,
            player,
            amount: payout,
            payout: payout_balance,
        }, player);
        event::emit(SlotPayoutCreatedEvent { payout_id, player, amount: payout, round });
    } else {
        balance::destroy_zero(payout_balance);
    };
    object::delete(id);
    event::emit(SlotRoundEvent {
        player,
        game,
        stake: wager,
        base_payout,
        bonus_payout,
        payout,
        fee,
        won: payout > 0,
        round,
        reels,
        winning_lines,
        bonus_kind,
        bonus_grids,
        bonus_lines,
        bonus_payouts,
        bonus_multipliers,
        expanded_reels,
        bonus_prize_codes,
    });
}

fun take_expired<T>(commitment: SlotCommitment<T>): ExpiredSlot<T> {
    let SlotCommitment {
        id,
        house_id: _,
        player,
        stake,
        wager,
        game,
        reserve,
        reveal_deadline_ms: _,
    } = commitment;
    let commitment_id = object::uid_to_inner(&id);
    ExpiredSlot {
        id,
        commitment_id,
        player,
        game,
        wager,
        reserve,
        fee: wager * FEE_BPS / BASIS_POINTS,
        stake,
    }
}

entry fun expire_sui_slot_spin(
    commitment: SlotCommitment<SUI>,
    house: &mut House,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    assert!(clock::timestamp_ms(clock) > commitment.reveal_deadline_ms, E_REVEAL_EXPIRED);
    casino::assert_sui_slot_house(house, commitment.house_id);
    let expired = take_expired(commitment);
    let ExpiredSlot {
        id,
        commitment_id,
        player,
        game,
        wager,
        reserve,
        fee,
        stake,
    } = expired;
    let round = casino::expire_sui_slot(house, stake, reserve, fee, ctx);
    event::emit(SlotRoundExpiredEvent {
        commitment_id,
        player,
        game,
        stake: wager,
        round,
    });
    object::delete(id);
}

entry fun expire_jason_slot_spin(
    commitment: SlotCommitment<SUIPUMP>,
    house: &mut JasonHouse,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    assert!(clock::timestamp_ms(clock) > commitment.reveal_deadline_ms, E_REVEAL_EXPIRED);
    casino::assert_jason_slot_house(house, commitment.house_id);
    let expired = take_expired(commitment);
    let ExpiredSlot {
        id,
        commitment_id,
        player,
        game,
        wager,
        reserve,
        fee,
        stake,
    } = expired;
    let round = casino::expire_jason_slot(house, stake, reserve, fee, ctx);
    event::emit(SlotRoundExpiredEvent {
        commitment_id,
        player,
        game,
        stake: wager,
        round,
    });
    object::delete(id);
}

entry fun claim_slot_payout<T>(payout: SlotPayout<T>, ctx: &mut TxContext) {
    let SlotPayout {
        id,
        player,
        amount: _,
        payout,
    } = payout;
    assert!(player == tx_context::sender(ctx), E_INVALID_PLAYER);
    object::delete(id);
    transfer::public_transfer(coin::from_balance(payout, ctx), player);
}

fun draw_symbol(generator: &mut RandomGenerator): u8 {
    let roll = random::generate_u8_in_range(generator, 0, 100);
    if (roll < 60) {
        roll / 12
    } else if (roll < 72) {
        5
    } else if (roll < 90) {
        SYMBOL_WILD
    } else {
        SYMBOL_SCATTER
    }
}

fun draw_grid(generator: &mut RandomGenerator): vector<u8> {
    let mut grid = vector::empty<u8>();
    let mut index = 0;
    while (index < BASE_SPIN_COUNT) {
        vector::push_back(&mut grid, draw_symbol(generator));
        index = index + 1;
    };
    grid
}

fun line_row(line: u8, reel: u8): u8 {
    if (line == 0) {
        1
    } else if (line == 1) {
        0
    } else if (line == 2) {
        2
    } else if (line == 3) {
        if (reel == 2) { 1 } else { 0 }
    } else if (line == 4) {
        if (reel == 2) { 1 } else { 2 }
    } else if (line == 5) {
        if (reel == 0 || reel == 4) { 0 } else { 1 }
    } else if (line == 6) {
        if (reel == 0 || reel == 4) { 2 } else { 1 }
    } else if (line == 7) {
        if (reel == 1 || reel == 2 || reel == 3) { 0 } else { 1 }
    } else if (line == 8) {
        if (reel == 1 || reel == 2 || reel == 3) { 2 } else { 1 }
    } else if (line == 9) {
        if (reel == 1 || reel == 3) { 1 } else { 0 }
    } else {
        1
    }
}

fun line_payout(grid: &vector<u8>, stake: u64, multiplier_x100: u64, line: u8): u64 {
    let mut target = SYMBOL_WILD;
    let mut reel = 0;
    while (reel < 5 && target == SYMBOL_WILD) {
        let row = line_row(line, reel);
        let symbol = *vector::borrow(grid, (reel * 3 + row) as u64);
        if (symbol != SYMBOL_WILD) {
            target = symbol;
        };
        reel = reel + 1;
    };
    if (target == SYMBOL_SCATTER) {
        return 0
    };

    let mut count = 0;
    let mut column = 0;
    while (column < 5) {
        let row = line_row(line, column);
        let symbol = *vector::borrow(grid, (column * 3 + row) as u64);
        if (symbol == SYMBOL_SCATTER || (symbol != SYMBOL_WILD && symbol != target)) {
            column = 5;
        } else {
            count = count + 1;
            column = column + 1;
        };
    };
    let line_multiplier = if (count >= 5) {
        PAY_FIVE
    } else if (count == 4) {
        PAY_FOUR
    } else if (count == 3) {
        PAY_THREE
    } else {
        0
    };
    if (line_multiplier == 0) {
        0
    } else {
        stake * line_multiplier * multiplier_x100 / 10_000
    }
}

fun grid_payout(
    grid: &vector<u8>,
    stake: u64,
    multiplier_x100: u64,
    expanded_reel: u8,
): (u64, vector<u8>) {
    let mut total = 0;
    let mut wins = vector::empty<u8>();
    let mut line = 0;
    while (line < PAYLINE_COUNT) {
        let mut working_grid = *grid;
        if (expanded_reel < 5) {
            let mut row = 0;
            while (row < 3) {
                *vector::borrow_mut(&mut working_grid, (expanded_reel * 3 + row) as u64) = SYMBOL_WILD;
                row = row + 1;
            };
        };
        let line_amount = line_payout(&working_grid, stake, multiplier_x100, line);
        if (line_amount > 0) {
            vector::push_back(&mut wins, line);
            total = total + line_amount;
        };
        line = line + 1;
    };
    (total, wins)
}

fun scatter_count(grid: &vector<u8>): u8 {
    let mut count = 0;
    let mut index = 0;
    while (index < vector::length(grid)) {
        if (*vector::borrow(grid, index) == SYMBOL_SCATTER) {
            count = count + 1;
        };
        index = index + 1;
    };
    count
}

fun should_retrigger_jadefire(game: u8, round: u8, bonus_grid: &vector<u8>): bool {
    game == GAME_JADEFIRE && round < 6 && scatter_count(bonus_grid) >= 3
}

fun resolve_bonus(
    generator: &mut RandomGenerator,
    game: u8,
    reels: &vector<u8>,
    wager: u64,
    remaining_cap: u64,
): (
    u8,
    vector<vector<u8>>,
    vector<vector<u8>>,
    vector<u64>,
    vector<u8>,
    vector<u8>,
    vector<u8>,
) {
    let triggered = scatter_count(reels) >= 3;
    let bonus_kind = game + 1;
    let mut grids = vector::empty<vector<u8>>();
    let mut lines = vector::empty<vector<u8>>();
    let mut payouts = vector::empty<u64>();
    let mut multipliers = vector::empty<u8>();
    let mut expanded_reels = vector::empty<u8>();
    let mut prize_codes = vector::empty<u8>();
    if (!triggered) {
        return (0, grids, lines, payouts, multipliers, expanded_reels, prize_codes)
    };
    if (game == GAME_TIDAL_VAULT) {
        let mut pick = 0;
        let mut paid = 0;
        while (pick < 3) {
            let code = random::generate_u8_in_range(generator, 0, 7);
            let reward_x100 = tidal_reward_x100(code);
            let raw = wager * reward_x100 / 100;
            let prize = min_u64(raw, remaining_cap - paid);
            paid = paid + prize;
            vector::push_back(&mut grids, vector::empty<u8>());
            vector::push_back(&mut lines, vector::empty<u8>());
            vector::push_back(&mut payouts, prize);
            vector::push_back(&mut multipliers, 0);
            vector::push_back(&mut expanded_reels, 255);
            vector::push_back(&mut prize_codes, code);
            pick = pick + 1;
        };
    } else {
        let rounds = if (game == GAME_AFTERBURN || game == GAME_SUNFORGE) {
            4
        } else if (game == GAME_CHRONODRIFT) {
            3
        } else {
            4
        };
        let mut round = 0;
        let mut paid = 0;
        let mut current_rounds = rounds;
        while (round < current_rounds && round < MAX_BONUS_SPINS) {
            let bonus_grid = draw_grid(generator);
            let expanded = if (game == GAME_AFTERBURN || game == GAME_SUNFORGE || game == GAME_JADEFIRE) {
                random::generate_u8_in_range(generator, 0, 4)
            } else {
                255
            };
            let multiplier = if (game == GAME_CHRONODRIFT) {
                (round + 1) as u8
            } else {
                1
            };
            let virtual_stake_percent = if (game == GAME_CHRONODRIFT) {
                BONUS_STAKE_CHRONODRIFT_PERCENT
            } else if (game == GAME_JADEFIRE) {
                BONUS_STAKE_JADEFIRE_PERCENT
            } else {
                BONUS_STAKE_AFTERBURN_SUNFORGE_PERCENT
            };
            let virtual_stake = wager * virtual_stake_percent / 100;
            let multiplier_x100 = (multiplier as u64) * 100;
            let (raw, won_lines) = grid_payout(&bonus_grid, virtual_stake, multiplier_x100, expanded);
            let prize = min_u64(raw, remaining_cap - paid);
            paid = paid + prize;
            vector::push_back(&mut grids, bonus_grid);
            vector::push_back(&mut lines, won_lines);
            vector::push_back(&mut payouts, prize);
            vector::push_back(&mut multipliers, multiplier);
            vector::push_back(&mut expanded_reels, expanded);
            vector::push_back(&mut prize_codes, 255);
            if (should_retrigger_jadefire(game, round, vector::borrow(&grids, vector::length(&grids) - 1))) {
                current_rounds = min_u8(current_rounds + 1, MAX_BONUS_SPINS);
            };
            round = round + 1;
        };
    };
    (bonus_kind, grids, lines, payouts, multipliers, expanded_reels, prize_codes)
}

fun tidal_reward_x100(code: u8): u64 {
    if (code < 2) {
        0
    } else if (code < 4) {
        20
    } else if (code < 6) {
        30
    } else if (code == 6) {
        50
    } else {
        80
    }
}

fun min_u64(left: u64, right: u64): u64 {
    if (left < right) { left } else { right }
}

fun min_u8(left: u8, right: u8): u8 {
    if (left < right) { left } else { right }
}

