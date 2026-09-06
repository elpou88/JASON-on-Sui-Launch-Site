module jason_sports::sports;

use sui::balance::{Self, Balance};
use sui::clock::{Self, Clock};
use sui::coin::{Self, Coin};
use sui::event;
use sui::object::{Self, ID, UID};
use sui::transfer;
use sui::tx_context::{Self, TxContext};

const STATUS_OPEN: u8 = 0;
const STATUS_FILLED: u8 = 1;
const STATUS_SETTLED: u8 = 2;
const STATUS_CANCELLED: u8 = 3;
const STATUS_EXPIRED: u8 = 4;

const PICK_HOME: u8 = 0;
const PICK_AWAY: u8 = 1;
const PICK_DRAW: u8 = 2;
const MAX_ODDS_BPS: u64 = 100_000;
const MIN_ODDS_BPS: u64 = 10_000;

const E_INVALID_STAKE: u64 = 0;
const E_INVALID_TIMES: u64 = 1;
const E_INVALID_ODDS: u64 = 2;
const E_INVALID_PICK: u64 = 3;
const E_NOT_OPEN: u64 = 4;
const E_EXPIRED: u64 = 5;
const E_MATCH_STARTED: u64 = 6;
const E_SELF_ACCEPT: u64 = 7;
const E_WRONG_TAKER_STAKE: u64 = 8;
const E_NOT_CREATOR: u64 = 9;
const E_NOT_FILLED: u64 = 10;
const E_INVALID_OUTCOME: u64 = 11;

/// The oracle/settlement authority is created once by the package publisher.
/// Keep it in multisig or timelocked custody; it must never reach the browser.
public struct SettlementCap has key {
    id: UID,
}

/// A shared, one-match P2P offer. The type parameter is the escrow currency:
/// jason_sports::sports::Offer<0x2::sui::SUI> is native SUI and an Offer with
/// the SUIPUMP type is JASON. The object cannot accept a different currency.
public struct Offer<T> has key {
    id: UID,
    creator: address,
    event_id: vector<u8>,
    event_name: vector<u8>,
    home_team: vector<u8>,
    away_team: vector<u8>,
    league_name: vector<u8>,
    sport_name: vector<u8>,
    market_type: vector<u8>,
    prediction: u8,
    odds_bps: u64,
    taker_stake_required: u64,
    match_start_ms: u64,
    expires_at_ms: u64,
    maker_stake: Balance<T>,
    taker_stake: Balance<T>,
    taker: address,
    status: u8,
}

public struct OfferCreatedEvent has copy, drop {
    offer_id: ID,
    creator: address,
    match_start_ms: u64,
    expires_at_ms: u64,
    maker_stake: u64,
    taker_stake: u64,
    odds_bps: u64,
}

public struct OfferAcceptedEvent has copy, drop {
    offer_id: ID,
    taker: address,
    taker_stake: u64,
}

public struct OfferSettledEvent has copy, drop {
    offer_id: ID,
    winner: address,
    outcome: u8,
    payout: u64,
}

public struct OfferCancelledEvent has copy, drop {
    offer_id: ID,
    creator: address,
}

public struct OfferExpiredEvent has copy, drop {
    offer_id: ID,
    caller: address,
}

fun init(ctx: &mut TxContext) {
    transfer::public_transfer(SettlementCap {
        id: object::new(ctx),
    }, tx_context::sender(ctx));
}

/// Create a JASON or SUI offer. The currency is selected by the Coin<T>
/// supplied by the creator, not by a browser string or an admin parameter.
public entry fun create_offer<T>(
    event_id: vector<u8>,
    event_name: vector<u8>,
    home_team: vector<u8>,
    away_team: vector<u8>,
    league_name: vector<u8>,
    sport_name: vector<u8>,
    market_type: vector<u8>,
    prediction: u8,
    odds_bps: u64,
    match_start_ms: u64,
    expires_at_ms: u64,
    taker_stake: u64,
    maker_stake: Coin<T>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let now_ms = clock::timestamp_ms(clock);
    let maker_amount = coin::value(&maker_stake);
    assert!(maker_amount > 0 && taker_stake > 0, E_INVALID_STAKE);
    assert!(match_start_ms > now_ms && expires_at_ms > now_ms && expires_at_ms <= match_start_ms, E_INVALID_TIMES);
    assert!(prediction <= PICK_DRAW, E_INVALID_PICK);
    assert!(odds_bps >= MIN_ODDS_BPS && odds_bps <= MAX_ODDS_BPS, E_INVALID_ODDS);

    let creator = tx_context::sender(ctx);
    let offer = Offer<T> {
        id: object::new(ctx),
        creator,
        event_id,
        event_name,
        home_team,
        away_team,
        league_name,
        sport_name,
        market_type,
        prediction,
        odds_bps,
        taker_stake_required: taker_stake,
        match_start_ms,
        expires_at_ms,
        maker_stake: coin::into_balance(maker_stake),
        taker_stake: balance::zero<T>(),
        taker: @0x0,
        status: STATUS_OPEN,
    };
    let offer_id = object::uid_to_inner(&offer.id);
    event::emit(OfferCreatedEvent {
        offer_id,
        creator,
        match_start_ms,
        expires_at_ms,
        maker_stake: maker_amount,
        taker_stake,
        odds_bps,
    });
    transfer::share_object(offer);
}

/// Fill an offer with the exact taker stake requested by its creator.
public entry fun accept_offer<T>(
    offer: &mut Offer<T>,
    taker_stake: Coin<T>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let now_ms = clock::timestamp_ms(clock);
    let taker = tx_context::sender(ctx);
    assert!(offer.status == STATUS_OPEN, E_NOT_OPEN);
    assert!(now_ms < offer.expires_at_ms, E_EXPIRED);
    assert!(now_ms < offer.match_start_ms, E_MATCH_STARTED);
    assert!(taker != offer.creator, E_SELF_ACCEPT);
    assert!(coin::value(&taker_stake) == offer.taker_stake_required, E_WRONG_TAKER_STAKE);

    let amount = coin::value(&taker_stake);
    balance::join(&mut offer.taker_stake, coin::into_balance(taker_stake));
    offer.taker = taker;
    offer.status = STATUS_FILLED;
    event::emit(OfferAcceptedEvent {
        offer_id: object::uid_to_inner(&offer.id),
        taker,
        taker_stake: amount,
    });
}

/// Settle the matched offer using the published sports result. Only the
/// publisher-controlled SettlementCap can authorize a payout.
public entry fun settle_offer<T>(
    offer: Offer<T>,
    outcome: u8,
    _: &SettlementCap,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let now_ms = clock::timestamp_ms(clock);
    assert!(offer.status == STATUS_FILLED, E_NOT_FILLED);
    assert!(outcome <= PICK_DRAW, E_INVALID_OUTCOME);
    assert!(now_ms >= offer.match_start_ms, E_MATCH_STARTED);

    let Offer {
        id,
        creator,
        prediction,
        maker_stake,
        taker_stake,
        taker,
        ..
    } = offer;
    let offer_id = object::uid_to_inner(&id);
    let maker_amount = balance::value(&maker_stake);
    let taker_amount = balance::value(&taker_stake);
    let total = maker_amount + taker_amount;
    let winner = if (prediction == outcome) { creator } else { taker };

    if (winner == creator) {
        transfer::public_transfer(coin::from_balance(maker_stake, ctx), creator);
        transfer::public_transfer(coin::from_balance(taker_stake, ctx), creator);
    } else {
        transfer::public_transfer(coin::from_balance(maker_stake, ctx), taker);
        transfer::public_transfer(coin::from_balance(taker_stake, ctx), taker);
    };
    object::delete(id);
    event::emit(OfferSettledEvent {
        offer_id,
        winner,
        outcome,
        payout: total,
    });
}

/// The maker may cancel an open offer before it is accepted.
public entry fun cancel_offer<T>(
    offer: Offer<T>,
    ctx: &mut TxContext,
) {
    let caller = tx_context::sender(ctx);
    assert!(offer.status == STATUS_OPEN, E_NOT_OPEN);
    assert!(caller == offer.creator, E_NOT_CREATOR);
    let Offer { id, creator, maker_stake, .. } = offer;
    let offer_id = object::uid_to_inner(&id);
    transfer::public_transfer(coin::from_balance(maker_stake, ctx), creator);
    object::delete(id);
    event::emit(OfferCancelledEvent {
        offer_id,
        creator,
    });
}

/// Anyone can expire an unfilled offer after its deadline and return the
/// maker's escrow. Matched offers remain available for oracle settlement.
public entry fun expire_offer<T>(
    offer: Offer<T>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let now_ms = clock::timestamp_ms(clock);
    assert!(offer.status == STATUS_OPEN, E_NOT_OPEN);
    assert!(now_ms >= offer.expires_at_ms, E_EXPIRED);
    let caller = tx_context::sender(ctx);
    let Offer { id, creator, maker_stake, .. } = offer;
    let offer_id = object::uid_to_inner(&id);
    transfer::public_transfer(coin::from_balance(maker_stake, ctx), creator);
    object::delete(id);
    event::emit(OfferExpiredEvent {
        offer_id,
        caller,
    });
}