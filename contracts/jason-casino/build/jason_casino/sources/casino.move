module jason_casino::casino;

use sui::balance::{Self, Balance};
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

const E_GAME_NOT_SUPPORTED: u64 = 0;
const E_INVALID_STAKE: u64 = 1;
const E_PAUSED: u64 = 2;
const E_INVALID_TARGET: u64 = 3;
const E_INSUFFICIENT_VAULT: u64 = 4;
const E_INVALID_LIMITS: u64 = 5;
const E_HOUSE_NOT_PAUSED: u64 = 6;
const E_INVALID_REVENUE_CONFIG: u64 = 7;

const MIN_ALLOWED_BET: u64 = 1_000_000;
const MAX_ALLOWED_BET: u64 = 100_000_000_000;
const MAX_ALLOWED_PAYOUT_BPS: u64 = 2_500;
const REVENUE_FEE_BPS: u64 = 250;
const BASIS_POINTS: u64 = 10_000;
const JASON_DECIMALS: u8 = 6;
const JASON_MIN_BET: u64 = 1_000_000;
const JASON_MAX_BET: u64 = 10_000_000_000;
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
        max_payout_bps: 1_960,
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
    assert!(game <= GAME_DICE, E_GAME_NOT_SUPPORTED);
    if (game == GAME_DICE) {
        assert!(target >= 5 && target <= 95, E_INVALID_TARGET);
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
    assert!(game <= GAME_DICE, E_GAME_NOT_SUPPORTED);
    if (game == GAME_DICE) {
        assert!(target >= 5 && target <= 95, E_INVALID_TARGET);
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

/// Reserve the maximum payout for this wager before accepting its stake.
/// The incoming stake is intentionally excluded from the reserve check: a
/// wager must be backed by pre-existing house liquidity, not by itself.
fun worst_case_payout_bps(
    game: u8,
    target: u8,
    above: bool,
    max_payout_bps: u64,
): u64 {
    let game_payout_bps = if (game == GAME_JACKPOT || game == GAME_WHEEL) {
        500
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
        let matched = first == second && second == third;
        let pair = first == second || second == third || first == third;
        let sequence = (first + 1) % 10 == second && (second + 1) % 10 == third;
        let payout = if (matched && first == 7) {
            500
        } else if (matched) {
            200
        } else if (pair) {
            50
        } else if (sequence) {
            33
        } else {
            0
        };
        ((first as u64) * 100 + (second as u64) * 10 + (third as u64), payout > 0, payout)
    } else if (game == GAME_WHEEL) {
        let slot = random::generate_u8_in_range(generator, 0, 11);
        let payout = if (slot == 0 || slot == 8) {
            150
        } else if (slot == 2) {
            175
        } else if (slot == 4) {
            200
        } else if (slot == 6) {
            300
        } else if (slot == 10) {
            500
        } else {
            0
        };
        (slot as u64, payout > 0, payout)
    } else {
        let roll = random::generate_u8_in_range(generator, 1, 100);
        let chance = if (above) { 100 - target } else { target };
        let payout = 9_800 / (chance as u64);
        let won = if (above) { roll > target } else { roll <= target };
        (roll as u64, won, payout)
    }
}

#[test]
fun test_wheel_payouts() {
    assert!(wheel_payout_for_test(10) == 500, 0);
    assert!(wheel_payout_for_test(11) == 0, 1);
}

#[test]
fun test_dice_probability_bound() {
    assert!(dice_payout_for_test(50, false) == 196, 2);
    assert!(dice_payout_for_test(50, true) == 196, 3);
    assert!(dice_payout_for_test(5, false) == 1_960, 4);
    assert!(dice_payout_for_test(5, true) == 103, 5);
    assert!(dice_payout_for_test(95, false) == 103, 6);
    assert!(dice_payout_for_test(95, true) == 1_960, 7);
}

#[test]
fun test_jackpot_payouts() {
    assert!(jackpot_payout_for_test(7, 7, 7) == 500, 8);
    assert!(jackpot_payout_for_test(4, 4, 4) == 200, 9);
    assert!(jackpot_payout_for_test(4, 4, 9) == 50, 10);
    assert!(jackpot_payout_for_test(1, 2, 3) == 33, 11);
    assert!(jackpot_payout_for_test(1, 2, 4) == 0, 12);
}

#[test]
fun test_revenue_fee_rounding() {
    assert!(revenue_fee_for_test(1_000_000) == 25_000, 13);
    assert!(revenue_fee_for_test(1_234_567) == 30_864, 14);
}

#[test]
fun test_worst_case_liquidity_math() {
    assert!(worst_case_payout_bps(GAME_JACKPOT, 0, false, 1_960) == 500, 15);
    assert!(worst_case_payout_bps(GAME_WHEEL, 0, false, 1_960) == 500, 16);
    assert!(worst_case_payout_bps(GAME_DICE, 50, false, 1_960) == 196, 17);
    assert!(worst_case_payout_bps(GAME_DICE, 5, false, 1_960) == 1_960, 18);
    assert!(worst_case_payout_bps(GAME_DICE, 95, true, 1_960) == 1_960, 19);
}

fun wheel_payout_for_test(slot: u8): u64 {
    if (slot == 0 || slot == 8) {
        150
    } else if (slot == 2) {
        175
    } else if (slot == 4) {
        200
    } else if (slot == 6) {
        300
    } else if (slot == 10) {
        500
    } else {
        0
    }
}

fun dice_payout_for_test(target: u8, above: bool): u64 {
    let chance = if (above) { 100 - target } else { target };
    9_800 / (chance as u64)
}

fun jackpot_payout_for_test(first: u8, second: u8, third: u8): u64 {
    let matched = first == second && second == third;
    let pair = first == second || second == third || first == third;
    let sequence = (first + 1) % 10 == second && (second + 1) % 10 == third;
    if (matched && first == 7) {
        500
    } else if (matched) {
        200
    } else if (pair) {
        50
    } else if (sequence) {
        33
    } else {
        0
    }
}

fun revenue_fee_for_test(amount: u64): u64 {
    amount * REVENUE_FEE_BPS / BASIS_POINTS
}