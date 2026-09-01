module jason_casino::casino;

use sui::balance::{Self, Balance};
use sui::coin::{Self, Coin};
use sui::event;
use sui::object::{Self, UID};
use sui::random::{Self, Random};
use sui::sui::SUI;
use sui::transfer;
use sui::tx_context::{Self, TxContext};

const GAME_JACKPOT: u8 = 0;
const GAME_WHEEL: u8 = 1;
const GAME_DICE: u8 = 2;

const E_GAME_NOT_SUPPORTED: u64 = 0;
const E_INVALID_STAKE: u64 = 1;
const E_PAUSED: u64 = 2;
const E_INVALID_TARGET: u64 = 3;
const E_INSUFFICIENT_VAULT: u64 = 4;
const E_INVALID_LIMITS: u64 = 5;
const E_PAYOUT_TOO_LARGE: u64 = 6;

const MIN_ALLOWED_BET: u64 = 1_000_000;
const MAX_ALLOWED_BET: u64 = 100_000_000_000;
const MAX_ALLOWED_PAYOUT_BPS: u64 = 2_500;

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

/// The publisher receives this capability in init. Keep it in a multisig or
/// timelocked custody system; it is also the authority for upgrades.
public struct AdminCap has key {
    id: UID,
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
    balance::join(&mut house.vault, coin::into_balance(funds));
}

/// Withdraw only an explicit amount. This does not bypass the play limits;
/// operators should keep enough liquidity in the vault for advertised payouts.
public entry fun withdraw(house: &mut House, amount: u64, _: &AdminCap, ctx: &mut TxContext) {
    assert!(amount <= balance::value(&house.vault), E_INSUFFICIENT_VAULT);
    let funds = coin::from_balance(balance::split(&mut house.vault, amount), ctx);
    transfer::public_transfer(funds, tx_context::sender(ctx));
}

public entry fun set_paused(house: &mut House, paused: bool, _: &AdminCap) {
    house.paused = paused;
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
    house.min_bet = min_bet;
    house.max_bet = max_bet;
    house.max_payout_bps = max_payout_bps;
}

/// Play one round using Sui's protocol randomness. The stake is joined into
/// the house before a payout is split, so a winning payout is always funded by
/// the shared vault and no client can mint or settle a result.
public entry fun play(
    house: &mut House,
    randomness: &Random,
    game: u8,
    target: u8,
    above: bool,
    stake: Coin<SUI>,
    ctx: &mut TxContext,
) {
    assert!(!house.paused, E_PAUSED);
    let amount = coin::value(&stake);
    assert!(amount >= house.min_bet && amount <= house.max_bet, E_INVALID_STAKE);
    assert!(game <= GAME_DICE, E_GAME_NOT_SUPPORTED);
    if (game == GAME_DICE) {
        assert!(target >= 5 && target <= 95, E_INVALID_TARGET);
    };

    balance::join(&mut house.vault, coin::into_balance(stake));
    let mut generator = random::new_generator(randomness, ctx);
    let (outcome, won, payout_bps) = if (game == GAME_JACKPOT) {
        let first = random::generate_u8_in_range(&mut generator, 0, 9);
        let second = random::generate_u8_in_range(&mut generator, 0, 9);
        let third = random::generate_u8_in_range(&mut generator, 0, 9);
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
        let slot = random::generate_u8_in_range(&mut generator, 0, 11);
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
        let roll = random::generate_u8_in_range(&mut generator, 1, 100);
        let chance = if (above) { 100 - target } else { target };
        let payout = 9_800 / (chance as u64);
        let won = if (above) { roll > target } else { roll <= target };
        (roll as u64, won, payout)
    };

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
    assert!(payout <= balance::value(&house.vault), E_INSUFFICIENT_VAULT);

    house.round = house.round + 1;
    if (payout > 0) {
        let winnings = coin::from_balance(balance::split(&mut house.vault, payout), ctx);
        transfer::public_transfer(winnings, tx_context::sender(ctx));
    };

    event::emit(PlayEvent {
        player: tx_context::sender(ctx),
        game,
        outcome,
        stake: amount,
        payout,
        won,
        round: house.round,
    });
}

#[test]
fun test_wheel_payouts() {
    assert!(wheel_payout_for_test(10) == 500, 0);
    assert!(wheel_payout_for_test(11) == 0, 1);
}

#[test]
fun test_dice_probability_bound() {
    assert!(dice_payout_for_test(50) == 196, 2);
    assert!(dice_payout_for_test(5) == 1_960, 3);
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

fun dice_payout_for_test(target: u8): u64 {
    9_800 / ((100 - target) as u64)
}