module jason_slots_isolated::slots;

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

// Payout units are hundredths of the stake (18 = 0.18x).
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
const MIN_SUI_BET: u64 = 1_000_000;
const MAX_SUI_BET: u64 = 100_000_000;
const MIN_JASON_BET: u64 = 1_000_000;
const MAX_JASON_BET: u64 = 2_500_000_000;
const REVENUE_RECIPIENT: address = @0xd2cebe8666352e1ddb3dc7f271340432c983fc81017b3d6f7873dd66881433a4;

const E_INVALID_STAKE: u64 = 0;
const E_PAUSED: u64 = 1;
const E_INSUFFICIENT_VAULT: u64 = 2;
const E_HOUSE_NOT_PAUSED: u64 = 3;
const E_INVALID_LIMITS: u64 = 4;
const E_INVALID_GAME: u64 = 5;
const E_INVALID_PLAYER: u64 = 6;
const E_REVEAL_EXPIRED: u64 = 7;
const E_ZERO_ADDRESS: u64 = 8;
const E_INVALID_HOUSE: u64 = 9;

/// The new slot package has its own operator capability and two independent
/// typed houses. No existing casino object or vault is mutated by this package.
public struct AdminCap has key, store {
    id: UID,
}

/// A typed, shared reserve. locked_reserve tracks obligations created by
/// committed spins so a paused house cannot be withdrawn below pending claims.
public struct SlotHouse<phantom T> has key {
    id: UID,
    vault: Balance<T>,
    min_bet: u64,
    max_bet: u64,
    paused: bool,
    round: u64,
    locked_reserve: u64,
}

/// Stake is irrevocably escrowed before the separate random reveal.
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

/// The winning reserve remains in an owned object until a separate claim call.
public struct SlotPayout<phantom T> has key {
    id: UID,
    player: address,
    amount: u64,
    payout: Balance<T>,
}

public struct SlotHouseCreatedEvent has copy, drop {
    house_id: object::ID,
    asset: u8,
    min_bet: u64,
    max_bet: u64,
}

public struct SlotHouseFundedEvent has copy, drop {
    house_id: object::ID,
    asset: u8,
    amount: u64,
}

public struct SlotHousePauseEvent has copy, drop {
    house_id: object::ID,
    paused: bool,
}

public struct SlotHouseLimitsEvent has copy, drop {
    house_id: object::ID,
    min_bet: u64,
    max_bet: u64,
}

public struct SlotHouseWithdrawalEvent has copy, drop {
    house_id: object::ID,
    recipient: address,
    amount: u64,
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

/// The complete, auditable base round and bonus sequence. Grids are flattened
/// reel-major (three rows per reel). Bonus vectors have matching indices.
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

fun init(ctx: &mut TxContext) {
    transfer::transfer(AdminCap { id: object::new(ctx) }, tx_context::sender(ctx));
}

/// Create the new SUI house while it is safely paused.
public entry fun create_sui_house(_cap: &AdminCap, ctx: &mut TxContext) {
    let house = SlotHouse<SUI> {
        id: object::new(ctx),
        vault: balance::zero<SUI>(),
        min_bet: MIN_SUI_BET,
        max_bet: MAX_SUI_BET,
        paused: true,
        round: 0,
        locked_reserve: 0,
    };
    let house_id = object::uid_to_inner(&house.id);
    event::emit(SlotHouseCreatedEvent {
        house_id,
        asset: 0,
        min_bet: MIN_SUI_BET,
        max_bet: MAX_SUI_BET,
    });
    transfer::share_object(house);
}

/// Create the separate JASON house while it is safely paused.
public entry fun create_jason_house(_cap: &AdminCap, ctx: &mut TxContext) {
    let house = SlotHouse<SUIPUMP> {
        id: object::new(ctx),
        vault: balance::zero<SUIPUMP>(),
        min_bet: MIN_JASON_BET,
        max_bet: MAX_JASON_BET,
        paused: true,
        round: 0,
        locked_reserve: 0,
    };
    let house_id = object::uid_to_inner(&house.id);
    event::emit(SlotHouseCreatedEvent {
        house_id,
        asset: 1,
        min_bet: MIN_JASON_BET,
        max_bet: MAX_JASON_BET,
    });
    transfer::share_object(house);
}

public entry fun deposit_sui(
    house: &mut SlotHouse<SUI>,
    _cap: &AdminCap,
    funds: Coin<SUI>,
) {
    let amount = coin::value(&funds);
    balance::join(&mut house.vault, coin::into_balance(funds));
    event::emit(SlotHouseFundedEvent {
        house_id: object::uid_to_inner(&house.id),
        asset: 0,
        amount,
    });
}

public entry fun deposit_jason(
    house: &mut SlotHouse<SUIPUMP>,
    _cap: &AdminCap,
    funds: Coin<SUIPUMP>,
) {
    let amount = coin::value(&funds);
    balance::join(&mut house.vault, coin::into_balance(funds));
    event::emit(SlotHouseFundedEvent {
        house_id: object::uid_to_inner(&house.id),
        asset: 1,
        amount,
    });
}

public entry fun set_paused<T>(
    house: &mut SlotHouse<T>,
    _cap: &AdminCap,
    paused: bool,
) {
    if (!paused) {
        assert!(
            balance::value(&house.vault)
                >= required_activation_reserve(house.max_bet, house.locked_reserve),
            E_INSUFFICIENT_VAULT,
        );
    };
    house.paused = paused;
    event::emit(SlotHousePauseEvent {
        house_id: object::uid_to_inner(&house.id),
        paused,
    });
}

fun required_activation_reserve(max_bet: u64, locked_reserve: u64): u64 {
    locked_reserve
        + max_bet * MAX_PAYOUT_X100 / 100
        + max_bet * FEE_BPS / BASIS_POINTS
}

public entry fun set_sui_limits(
    house: &mut SlotHouse<SUI>,
    _cap: &AdminCap,
    min_bet: u64,
    max_bet: u64,
) {
    assert!(min_bet > 0 && max_bet >= min_bet, E_INVALID_LIMITS);
    assert!(max_bet <= MAX_SUI_BET, E_INVALID_LIMITS);
    house.min_bet = min_bet;
    house.max_bet = max_bet;
    event::emit(SlotHouseLimitsEvent {
        house_id: object::uid_to_inner(&house.id),
        min_bet,
        max_bet,
    });
}

public entry fun set_jason_limits(
    house: &mut SlotHouse<SUIPUMP>,
    _cap: &AdminCap,
    min_bet: u64,
    max_bet: u64,
) {
    assert!(min_bet > 0 && max_bet >= min_bet, E_INVALID_LIMITS);
    assert!(max_bet <= MAX_JASON_BET, E_INVALID_LIMITS);
    house.min_bet = min_bet;
    house.max_bet = max_bet;
    event::emit(SlotHouseLimitsEvent {
        house_id: object::uid_to_inner(&house.id),
        min_bet,
        max_bet,
    });
}

public entry fun withdraw<T>(
    house: &mut SlotHouse<T>,
    _cap: &AdminCap,
    amount: u64,
    recipient: address,
    ctx: &mut TxContext,
) {
    assert!(house.paused, E_HOUSE_NOT_PAUSED);
    assert!(recipient != @0x0, E_ZERO_ADDRESS);
    assert!(
        amount <= balance::value(&house.vault)
            && balance::value(&house.vault) - amount >= house.locked_reserve,
        E_INSUFFICIENT_VAULT,
    );
    let funds = balance::split(&mut house.vault, amount);
    transfer::public_transfer(coin::from_balance(funds, ctx), recipient);
    event::emit(SlotHouseWithdrawalEvent {
        house_id: object::uid_to_inner(&house.id),
        recipient,
        amount,
    });
}

/// Lock a wager and its worst-case payout reserve before any randomness is
/// consumed. The reserve uses the immutable 25x payout ceiling plus the fee.
public entry fun commit_slot_spin<T>(
    house: &mut SlotHouse<T>,
    game: u8,
    stake: Coin<T>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    assert!(!house.paused, E_PAUSED);
    assert!(game <= GAME_JADEFIRE, E_INVALID_GAME);
    let amount = coin::value(&stake);
    assert!(amount >= house.min_bet && amount <= house.max_bet, E_INVALID_STAKE);
    let fee = amount * FEE_BPS / BASIS_POINTS;
    assert!(fee > 0, E_INVALID_STAKE);
    let reserve = amount * MAX_PAYOUT_X100 / 100 + fee;
    assert!(
        balance::value(&house.vault) >= house.locked_reserve + reserve,
        E_INSUFFICIENT_VAULT,
    );
    house.locked_reserve = house.locked_reserve + reserve;

    let player = tx_context::sender(ctx);
    let house_id = object::uid_to_inner(&house.id);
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

/// Preserve the published reveal ABI, but never let a public Move call expose
/// a result that a wrapper could selectively abort and retry.
public entry fun reveal_slot_spin<T>(
    _commitment: SlotCommitment<T>,
    _house: &mut SlotHouse<T>,
    _randomness: &Random,
    _clock: &Clock,
    _ctx: &mut TxContext,
) {
    abort E_PAUSED
}

/// Resolve reels only as a transaction entrypoint, not from a composable
/// wrapper. The reserve remains locked until this consumes the commitment.
entry fun reveal_slot_spin_safe<T>(
    commitment: SlotCommitment<T>,
    house: &mut SlotHouse<T>,
    randomness: &Random,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    assert!(commitment.player == tx_context::sender(ctx), E_INVALID_PLAYER);
    assert!(clock::timestamp_ms(clock) <= commitment.reveal_deadline_ms, E_REVEAL_EXPIRED);

    let SlotCommitment {
        id,
        house_id,
        player,
        stake,
        wager,
        game,
        reserve,
        reveal_deadline_ms: _,
    } = commitment;
    assert!(house_id == object::uid_to_inner(&house.id), E_INVALID_HOUSE);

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

    assert!(reserve <= house.locked_reserve, E_INSUFFICIENT_VAULT);
    house.locked_reserve = house.locked_reserve - reserve;
    balance::join(&mut house.vault, stake);
    let vault_value = balance::value(&house.vault);
    assert!(payout <= reserve && fee <= reserve - payout, E_INSUFFICIENT_VAULT);
    assert!(payout <= vault_value && fee <= vault_value - payout, E_INSUFFICIENT_VAULT);

    house.round = house.round + 1;
    if (payout > 0) {
        let payout_uid = object::new(ctx);
        let payout_id = object::uid_to_inner(&payout_uid);
        let payout_balance = balance::split(&mut house.vault, payout);
        transfer::transfer(SlotPayout {
            id: payout_uid,
            player,
            amount: payout,
            payout: payout_balance,
        }, player);
        event::emit(SlotPayoutCreatedEvent {
            payout_id,
            player,
            amount: payout,
            round: house.round,
        });
    };

    let fee_coin = coin::from_balance(balance::split(&mut house.vault, fee), ctx);
    transfer::public_transfer(fee_coin, REVENUE_RECIPIENT);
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
        round: house.round,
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

/// Anyone can expire an unrevealed commitment after five minutes. Its stake is
/// settled as a loss and its unused reserve is released without a player veto.
public entry fun expire_slot_spin<T>(
    commitment: SlotCommitment<T>,
    house: &mut SlotHouse<T>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    assert!(clock::timestamp_ms(clock) > commitment.reveal_deadline_ms, E_REVEAL_EXPIRED);
    let SlotCommitment {
        id,
        house_id,
        player,
        stake,
        wager,
        game,
        reserve,
        reveal_deadline_ms: _,
    } = commitment;
    assert!(house_id == object::uid_to_inner(&house.id), E_INVALID_HOUSE);
    let commitment_id = object::uid_to_inner(&id);
    assert!(reserve <= house.locked_reserve, E_INSUFFICIENT_VAULT);
    house.locked_reserve = house.locked_reserve - reserve;
    balance::join(&mut house.vault, stake);
    let fee = wager * FEE_BPS / BASIS_POINTS;
    assert!(fee <= balance::value(&house.vault), E_INSUFFICIENT_VAULT);
    let fee_coin = coin::from_balance(balance::split(&mut house.vault, fee), ctx);
    transfer::public_transfer(fee_coin, REVENUE_RECIPIENT);
    house.round = house.round + 1;
    object::delete(id);
    event::emit(SlotRoundExpiredEvent {
        commitment_id,
        player,
        game,
        stake: wager,
        round: house.round,
    });
}

public entry fun claim_slot_payout<T>(
    payout: SlotPayout<T>,
    ctx: &mut TxContext,
) {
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
        let rounds = if (game == GAME_AFTERBURN) {
            4
        } else if (game == GAME_SUNFORGE) {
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
            let mut bonus_grid = draw_grid(generator);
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

            if (should_retrigger_jadefire(game, round, &bonus_grid)) {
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

#[test]
fun paylines_cover_all_rows_and_have_ten_lines() {
    assert!(PAYLINE_COUNT == 10, 100);
    assert!(line_row(0, 0) == 1 && line_row(0, 4) == 1, 101);
    assert!(line_row(1, 0) == 0 && line_row(2, 4) == 2, 102);
    assert!(line_row(3, 2) == 1 && line_row(4, 2) == 1, 103);
}

#[test]
fun payout_schedule_and_hard_cap_are_explicit() {
    assert!(PAY_THREE == 18 && PAY_FOUR == 60 && PAY_FIVE == 300, 104);
    assert!(
        BONUS_STAKE_AFTERBURN_SUNFORGE_PERCENT == 11
            && BONUS_STAKE_CHRONODRIFT_PERCENT == 20
            && BONUS_STAKE_JADEFIRE_PERCENT == 9,
        141,
    );
    assert!(MAX_PAYOUT_X100 == 2_500, 105);
    assert!(FEE_BPS == 250, 106);
}

#[test]
fun tidal_pick_schedule_is_bounded_by_stake() {
    assert!(
        tidal_reward_x100(0) == 0
            && tidal_reward_x100(1) == 0
            && tidal_reward_x100(2) == 20
            && tidal_reward_x100(3) == 20
            && tidal_reward_x100(4) == 30
            && tidal_reward_x100(5) == 30
            && tidal_reward_x100(6) == 50
            && tidal_reward_x100(7) == 80,
        107,
    );
    assert!(tidal_reward_x100(7) < 100, 108);
    assert!(tidal_reward_x100(7) <= MAX_PAYOUT_X100, 142);
}

#[test_only]
fun assert_free_spin_bonus(
    game: u8,
    wager: u64,
    grids: &vector<vector<u8>>,
    lines: &vector<vector<u8>>,
    payouts: &vector<u64>,
    multipliers: &vector<u8>,
    expanded_reels: &vector<u8>,
    prize_codes: &vector<u8>,
    expected_steps: u64,
    payout_cap: u64,
) {
    assert!(vector::length(grids) == expected_steps, 109);
    assert!(
        vector::length(lines) == expected_steps
            && vector::length(payouts) == expected_steps
            && vector::length(multipliers) == expected_steps
            && vector::length(expanded_reels) == expected_steps
            && vector::length(prize_codes) == expected_steps,
        110,
    );
    let mut index = 0;
    let mut total = 0;
    while (index < expected_steps) {
        assert!(vector::length(vector::borrow(grids, index)) == BASE_SPIN_COUNT as u64, 111);
        let expected_multiplier = if (game == GAME_CHRONODRIFT) { (index + 1) as u8 } else { 1 };
        assert!(*vector::borrow(multipliers, index) == expected_multiplier, 112);
        let expanded = *vector::borrow(expanded_reels, index);
        if (game == GAME_CHRONODRIFT) {
            assert!(expanded == 255, 113);
        } else {
            assert!(expanded < 5, 114);
        };
        assert!(*vector::borrow(prize_codes, index) == 255, 115);
        let virtual_stake_percent = if (game == GAME_CHRONODRIFT) {
            BONUS_STAKE_CHRONODRIFT_PERCENT
        } else if (game == GAME_JADEFIRE) {
            BONUS_STAKE_JADEFIRE_PERCENT
        } else {
            BONUS_STAKE_AFTERBURN_SUNFORGE_PERCENT
        };
        let virtual_stake = wager * virtual_stake_percent / 100;
        let (raw_payout, expected_lines) = grid_payout(
            vector::borrow(grids, index),
            virtual_stake,
            (expected_multiplier as u64) * 100,
            expanded,
        );
        let actual_lines = vector::borrow(lines, index);
        assert!(vector::length(actual_lines) == vector::length(&expected_lines), 132);
        let mut line_index = 0;
        while (line_index < vector::length(&expected_lines)) {
            assert!(
                *vector::borrow(actual_lines, line_index) == *vector::borrow(&expected_lines, line_index),
                133,
            );
            line_index = line_index + 1;
        };
        assert!(
            *vector::borrow(payouts, index) == min_u64(raw_payout, payout_cap - total),
            134,
        );
        total = total + *vector::borrow(payouts, index);
        index = index + 1;
    };
    assert!(total <= payout_cap, 116);
}

#[test]
fun all_five_games_have_their_bonus_path() {
    let reels = vector[
        0u8, SYMBOL_SCATTER, 1,
        0, SYMBOL_SCATTER, 1,
        0, SYMBOL_SCATTER, 1,
        2, 3, 4,
        2, 3, 4,
    ];
    let wager = 1_000_000;
    let payout_cap = wager * MAX_PAYOUT_X100 / 100;

    let mut afterburn_rng = random::new_generator_for_testing();
    let (afterburn_kind, afterburn_grids, afterburn_lines, afterburn_payouts, afterburn_multipliers, afterburn_expanded, afterburn_codes) =
        resolve_bonus(&mut afterburn_rng, GAME_AFTERBURN, &reels, wager, payout_cap);
    assert!(afterburn_kind == GAME_AFTERBURN + 1, 117);
    assert_free_spin_bonus(
        GAME_AFTERBURN, wager,
        &afterburn_grids, &afterburn_lines, &afterburn_payouts, &afterburn_multipliers,
        &afterburn_expanded, &afterburn_codes, 4, payout_cap,
    );

    let mut tidal_rng = random::new_generator_for_testing();
    let (tidal_kind, tidal_grids, tidal_lines, tidal_payouts, tidal_multipliers, tidal_expanded, tidal_codes) =
        resolve_bonus(&mut tidal_rng, GAME_TIDAL_VAULT, &reels, wager, payout_cap);
    assert!(tidal_kind == GAME_TIDAL_VAULT + 1, 118);
    assert!(
        vector::length(&tidal_grids) == 3
            && vector::length(&tidal_lines) == 3
            && vector::length(&tidal_payouts) == 3
            && vector::length(&tidal_multipliers) == 3
            && vector::length(&tidal_expanded) == 3
            && vector::length(&tidal_codes) == 3,
        119,
    );
    let mut pick = 0;
    let mut tidal_total = 0;
    while (pick < 3) {
        assert!(vector::length(vector::borrow(&tidal_grids, pick)) == 0, 120);
        assert!(vector::length(vector::borrow(&tidal_lines, pick)) == 0, 121);
        assert!(*vector::borrow(&tidal_multipliers, pick) == 0, 122);
        assert!(*vector::borrow(&tidal_expanded, pick) == 255, 123);
        let code = *vector::borrow(&tidal_codes, pick);
        assert!(code < 8, 124);
        let reward_x100 = tidal_reward_x100(code);
        assert!(*vector::borrow(&tidal_payouts, pick) == wager * reward_x100 / 100, 135);
        tidal_total = tidal_total + *vector::borrow(&tidal_payouts, pick);
        pick = pick + 1;
    };
    assert!(tidal_total <= payout_cap, 125);

    let mut sunforge_rng = random::new_generator_for_testing();
    let (sunforge_kind, sunforge_grids, sunforge_lines, sunforge_payouts, sunforge_multipliers, sunforge_expanded, sunforge_codes) =
        resolve_bonus(&mut sunforge_rng, GAME_SUNFORGE, &reels, wager, payout_cap);
    assert!(sunforge_kind == GAME_SUNFORGE + 1, 126);
    assert_free_spin_bonus(
        GAME_SUNFORGE, wager,
        &sunforge_grids, &sunforge_lines, &sunforge_payouts, &sunforge_multipliers,
        &sunforge_expanded, &sunforge_codes, 4, payout_cap,
    );

    let mut chronodrift_rng = random::new_generator_for_testing();
    let (chronodrift_kind, chronodrift_grids, chronodrift_lines, chronodrift_payouts, chronodrift_multipliers, chronodrift_expanded, chronodrift_codes) =
        resolve_bonus(&mut chronodrift_rng, GAME_CHRONODRIFT, &reels, wager, payout_cap);
    assert!(chronodrift_kind == GAME_CHRONODRIFT + 1, 127);
    assert_free_spin_bonus(
        GAME_CHRONODRIFT, wager,
        &chronodrift_grids, &chronodrift_lines, &chronodrift_payouts, &chronodrift_multipliers,
        &chronodrift_expanded, &chronodrift_codes, 3, payout_cap,
    );

    let mut jadefire_rng = random::new_generator_for_testing();
    let (jadefire_kind, jadefire_grids, jadefire_lines, jadefire_payouts, jadefire_multipliers, jadefire_expanded, jadefire_codes) =
        resolve_bonus(&mut jadefire_rng, GAME_JADEFIRE, &reels, wager, payout_cap);
    assert!(jadefire_kind == GAME_JADEFIRE + 1, 128);
    assert!(
        vector::length(&jadefire_grids) >= 4 && vector::length(&jadefire_grids) <= MAX_BONUS_SPINS as u64,
        129,
    );
    assert_free_spin_bonus(
        GAME_JADEFIRE, wager,
        &jadefire_grids, &jadefire_lines, &jadefire_payouts, &jadefire_multipliers,
        &jadefire_expanded, &jadefire_codes, vector::length(&jadefire_grids), payout_cap,
    );
}

#[test]
fun jadefire_retrigger_window_is_limited_to_six_steps() {
    let reels = vector[
        0u8, SYMBOL_SCATTER, 1,
        0, SYMBOL_SCATTER, 1,
        0, SYMBOL_SCATTER, 1,
        2, 3, 4,
        2, 3, 4,
    ];
    assert!(should_retrigger_jadefire(GAME_JADEFIRE, 0, &reels), 136);
    assert!(should_retrigger_jadefire(GAME_JADEFIRE, 5, &reels), 137);
    assert!(!should_retrigger_jadefire(GAME_JADEFIRE, 6, &reels), 138);
    assert!(!should_retrigger_jadefire(GAME_AFTERBURN, 0, &reels), 139);
    assert!(min_u8(9 + 1, MAX_BONUS_SPINS) == MAX_BONUS_SPINS, 140);
}

#[test]
fun fewer_than_three_scatters_do_not_start_a_bonus() {
    let reels = vector[
        0u8, SYMBOL_SCATTER, 1,
        0, SYMBOL_SCATTER, 1,
        0, 2, 1,
        2, 3, 4,
        2, 3, 4,
    ];
    let mut generator = random::new_generator_for_testing();
    let (bonus_kind, grids, lines, payouts, multipliers, expanded_reels, prize_codes) =
        resolve_bonus(&mut generator, GAME_JADEFIRE, &reels, 1_000_000, 25_000_000);
    assert!(bonus_kind == 0, 130);
    assert!(
        vector::length(&grids) == 0
            && vector::length(&lines) == 0
            && vector::length(&payouts) == 0
            && vector::length(&multipliers) == 0
            && vector::length(&expanded_reels) == 0
            && vector::length(&prize_codes) == 0,
        131,
    );
}

#[test]
#[expected_failure(abort_code = E_INSUFFICIENT_VAULT)]
fun unpause_rejects_empty_sui_house() {
    let mut ctx = tx_context::dummy();
    let mut house = SlotHouse<SUI> {
        id: object::new(&mut ctx),
        vault: balance::zero<SUI>(),
        min_bet: MIN_SUI_BET,
        max_bet: MAX_SUI_BET,
        paused: true,
        round: 0,
        locked_reserve: 0,
    };
    let cap = AdminCap { id: object::new(&mut ctx) };
    set_paused(&mut house, &cap, false);
    transfer::share_object(house);
    transfer::public_transfer(cap, @0xA11CE);
}

#[test]
#[expected_failure(abort_code = E_INSUFFICIENT_VAULT)]
fun unpause_rejects_empty_jason_house() {
    let mut ctx = tx_context::dummy();
    let mut house = SlotHouse<SUIPUMP> {
        id: object::new(&mut ctx),
        vault: balance::zero<SUIPUMP>(),
        min_bet: MIN_JASON_BET,
        max_bet: MAX_JASON_BET,
        paused: true,
        round: 0,
        locked_reserve: 0,
    };
    let cap = AdminCap { id: object::new(&mut ctx) };
    set_paused(&mut house, &cap, false);
    transfer::share_object(house);
    transfer::public_transfer(cap, @0xA11CE);
}

#[test]
#[expected_failure(abort_code = E_INSUFFICIENT_VAULT)]
fun unpause_rejects_underreserved_sui_house() {
    let mut ctx = tx_context::dummy();
    let locked = 1_000_000;
    let funds = coin::mint_for_testing<SUI>(
        required_activation_reserve(MAX_SUI_BET, locked) - 1,
        &mut ctx,
    );
    let mut house = SlotHouse<SUI> {
        id: object::new(&mut ctx),
        vault: coin::into_balance(funds),
        min_bet: MIN_SUI_BET,
        max_bet: MAX_SUI_BET,
        paused: true,
        round: 0,
        locked_reserve: locked,
    };
    let cap = AdminCap { id: object::new(&mut ctx) };
    set_paused(&mut house, &cap, false);
    transfer::share_object(house);
    transfer::public_transfer(cap, @0xA11CE);
}

#[test]
#[expected_failure(abort_code = E_INSUFFICIENT_VAULT)]
fun unpause_rejects_underreserved_jason_house() {
    let mut ctx = tx_context::dummy();
    let locked = 1_000_000;
    let funds = coin::mint_for_testing<SUIPUMP>(
        required_activation_reserve(MAX_JASON_BET, locked) - 1,
        &mut ctx,
    );
    let mut house = SlotHouse<SUIPUMP> {
        id: object::new(&mut ctx),
        vault: coin::into_balance(funds),
        min_bet: MIN_JASON_BET,
        max_bet: MAX_JASON_BET,
        paused: true,
        round: 0,
        locked_reserve: locked,
    };
    let cap = AdminCap { id: object::new(&mut ctx) };
    set_paused(&mut house, &cap, false);
    transfer::share_object(house);
    transfer::public_transfer(cap, @0xA11CE);
}

#[test]
fun unpause_allows_fully_reserved_sui_house() {
    let mut ctx = tx_context::dummy();
    let locked = 1_000_000;
    let funds = coin::mint_for_testing<SUI>(
        required_activation_reserve(MAX_SUI_BET, locked),
        &mut ctx,
    );
    let mut house = SlotHouse<SUI> {
        id: object::new(&mut ctx),
        vault: coin::into_balance(funds),
        min_bet: MIN_SUI_BET,
        max_bet: MAX_SUI_BET,
        paused: true,
        round: 0,
        locked_reserve: locked,
    };
    let cap = AdminCap { id: object::new(&mut ctx) };
    set_paused(&mut house, &cap, false);
    assert!(!house.paused, E_PAUSED);
    transfer::share_object(house);
    transfer::public_transfer(cap, @0xA11CE);
}

#[test]
fun unpause_allows_fully_reserved_jason_house() {
    let mut ctx = tx_context::dummy();
    let locked = 1_000_000;
    let funds = coin::mint_for_testing<SUIPUMP>(
        required_activation_reserve(MAX_JASON_BET, locked),
        &mut ctx,
    );
    let mut house = SlotHouse<SUIPUMP> {
        id: object::new(&mut ctx),
        vault: coin::into_balance(funds),
        min_bet: MIN_JASON_BET,
        max_bet: MAX_JASON_BET,
        paused: true,
        round: 0,
        locked_reserve: locked,
    };
    let cap = AdminCap { id: object::new(&mut ctx) };
    set_paused(&mut house, &cap, false);
    assert!(!house.paused, E_PAUSED);
    transfer::share_object(house);
    transfer::public_transfer(cap, @0xA11CE);
}