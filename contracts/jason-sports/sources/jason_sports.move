module jason_sports::sports;

use sui::bcs;
use sui::balance::{Self, Balance};
use sui::clock::{Self, Clock};
use sui::coin::{Self, Coin};
use sui::ed25519;
use sui::event;
use sui::hash;
use sui::object::{Self, ID, UID};
use sui::transfer;
use sui::tx_context::{Self, TxContext};
use std::vector;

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
const REVENUE_FEE_BPS: u64 = 250;
const BASIS_POINTS: u64 = 10_000;
const ORACLE_PUBLIC_KEY_LENGTH: u64 = 32;
const ORACLE_SIGNATURE_LENGTH: u64 = 64;
const MIN_ACCUMULATOR_LEGS: u64 = 2;
const MAX_ACCUMULATOR_LEGS: u64 = 10;
const MAX_HOUSE_MARKET_LINES: u64 = 500;
const MAX_HOUSE_ACCUMULATOR_ODDS_BPS: u64 = 1_000_000;
const ACCUMULATOR_VOID_GRACE_MS: u64 = 86400000;
const VOID_CANCELLED: u8 = 0;
const VOID_ABANDONED: u8 = 1;
const VOID_POSTPONED_TIMEOUT: u8 = 2;
const HOUSE_BET_OPEN: u8 = 0;
const HOUSE_BET_SETTLED: u8 = 1;
const HOUSE_BET_VOIDED: u8 = 2;
const REVENUE_RECIPIENT: address = @0xd2cebe8666352e1ddb3dc7f271340432c983fc81017b3d6f7873dd66881433a4;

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
const E_INVALID_ORACLE_SIGNATURE: u64 = 12;
const E_INVALID_ORACLE_KEY: u64 = 13;
const E_INVALID_REVENUE_CONFIG: u64 = 14;
const E_INVALID_ACCUMULATOR_LEGS: u64 = 15;
const E_DUPLICATE_ACCUMULATOR_EVENT: u64 = 16;
const E_INVALID_ACCUMULATOR_VOID: u64 = 17;
const E_INVALID_MARKET: u64 = 18;
const E_HOUSE_PAUSED: u64 = 19;
const E_HOUSE_LIABILITY: u64 = 20;
const E_INVALID_HOUSE_BET: u64 = 21;
const E_INVALID_DEADLINE: u64 = 22;

/// This capability configures the oracle key. Keep it in multisig or
/// timelocked custody; it must never reach the browser.
public struct SettlementCap has key {
    id: UID,
}

/// The public key used to authenticate signed sports results. The key is
/// configured on-chain by the publisher-controlled SettlementCap.
public struct OracleConfig has key {
    id: UID,
    public_key: vector<u8>,
}

/// The settlement fee is fixed in package bytecode and discoverable on-chain.
/// It is deducted from the matched pot before either side is paid.
public struct RevenueConfig has key {
    id: UID,
    recipient: address,
    fee_bps: u64,
}

/// A shared, one-match P2P offer. The type parameter is the escrow currency:
/// jason_sports::sports::Offer<0x2::sui::SUI> is native SUI and an Offer with
/// the SUIPUMP type is JASON. The object cannot accept a different currency.
public struct Offer<phantom T> has key {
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

/// One immutable selection inside a P2P accumulator offer.
public struct AccumulatorLeg has copy, drop, store {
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
}

/// A shared multi-match P2P offer. Its independent type preserves the
/// published one-match Offer<T> layout and entrypoints during upgrades.
public struct AccumulatorOffer<phantom T> has key {
    id: UID,
    creator: address,
    legs: vector<AccumulatorLeg>,
    combined_odds_bps: u64,
    taker_stake_required: u64,
    expires_at_ms: u64,
    maker_stake: Balance<T>,
    taker_stake: Balance<T>,
    taker: address,
    status: u8,
}

/// Operator-managed market prices are published to a shared book. A wager
/// snapshots its selected line and odds, so later line changes cannot alter
/// an existing ticket.
public struct HouseMarketLine has copy, drop, store {
    event_id: vector<u8>,
    event_name: vector<u8>,
    home_team: vector<u8>,
    away_team: vector<u8>,
    league_name: vector<u8>,
    sport_name: vector<u8>,
    market_type: vector<u8>,
    selection: u8,
    odds_bps: u64,
    match_start_ms: u64,
    expires_at_ms: u64,
    active: bool,
}

public struct HouseMarketBook has key {
    id: UID,
    lines: vector<HouseMarketLine>,
    paused: bool,
}

/// Separate SUI and JASON bankrolls. Only operator capabilities can fund,
/// pause, or configure the book; bettors cannot choose the House's price.
public struct HouseBank<phantom T> has key {
    id: UID,
    vault: Balance<T>,
    locked_liability: u64,
    max_bet: u64,
    max_liability: u64,
    paused: bool,
}

/// A shared, settleable ticket. Odds and every leg are copied from the
/// operator's HouseMarketBook at placement and are immutable thereafter.
public struct HouseBet<phantom T> has key {
    id: UID,
    bank_id: ID,
    player: address,
    legs: vector<AccumulatorLeg>,
    combined_odds_bps: u64,
    stake: Balance<T>,
    stake_amount: u64,
    locked_liability: u64,
    status: u8,
}

public struct HouseMarketBookCreatedEvent has copy, drop {
    book_id: ID,
    operator: address,
}

public struct HouseMarketLineUpdatedEvent has copy, drop {
    book_id: ID,
    line_index: u64,
    event_id: vector<u8>,
    market_type: vector<u8>,
    selection: u8,
    odds_bps: u64,
    active: bool,
}

public struct HouseBankCreatedEvent has copy, drop {
    bank_id: ID,
    max_bet: u64,
    max_liability: u64,
}

public struct HouseBankFundedEvent has copy, drop {
    bank_id: ID,
    amount: u64,
    vault_balance: u64,
}

public struct HouseBetPlacedEvent has copy, drop {
    bet_id: ID,
    bank_id: ID,
    player: address,
    leg_count: u64,
    stake: u64,
    combined_odds_bps: u64,
    locked_liability: u64,
}

public struct HouseBetSettledEvent has copy, drop {
    bet_id: ID,
    player: address,
    won: bool,
    outcomes: vector<u8>,
    gross_profit: u64,
    fee: u64,
    payout: u64,
}

public struct HouseBetVoidedEvent has copy, drop {
    bet_id: ID,
    player: address,
    void_leg_index: u64,
    void_reason: u8,
    refund: u64,
}

public struct HouseBankWithdrawalEvent has copy, drop {
    bank_id: ID,
    amount: u64,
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
    fee: u64,
}

public struct OracleKeyChangeEvent has copy, drop {
    old_key: vector<u8>,
    new_key: vector<u8>,
}

public struct RevenueEvent has copy, drop {
    offer_id: ID,
    recipient: address,
    fee_bps: u64,
    fee: u64,
}

public struct OfferCancelledEvent has copy, drop {
    offer_id: ID,
    creator: address,
}

public struct OfferExpiredEvent has copy, drop {
    offer_id: ID,
    caller: address,
}

public struct AccumulatorOfferCreatedEvent has copy, drop {
    offer_id: ID,
    creator: address,
    leg_count: u64,
    combined_odds_bps: u64,
    first_match_start_ms: u64,
    expires_at_ms: u64,
    maker_stake: u64,
    taker_stake: u64,
}

public struct AccumulatorOfferAcceptedEvent has copy, drop {
    offer_id: ID,
    taker: address,
    taker_stake: u64,
}

public struct AccumulatorOfferSettledEvent has copy, drop {
    offer_id: ID,
    winner: address,
    outcomes: vector<u8>,
    payout: u64,
    fee: u64,
}

public struct AccumulatorOfferRefundedEvent has copy, drop {
    offer_id: ID,
    void_leg_index: u64,
    void_reason: u8,
    maker_refund: u64,
    taker_refund: u64,
}

public struct AccumulatorOfferCancelledEvent has copy, drop {
    offer_id: ID,
    creator: address,
}

public struct AccumulatorOfferExpiredEvent has copy, drop {
    offer_id: ID,
    caller: address,
}

fun init(ctx: &mut TxContext) {
    transfer::transfer(SettlementCap {
        id: object::new(ctx),
    }, tx_context::sender(ctx));
    transfer::share_object(OracleConfig {
        id: object::new(ctx),
        public_key: vector[],
    });
    transfer::share_object(RevenueConfig {
        id: object::new(ctx),
        recipient: REVENUE_RECIPIENT,
        fee_bps: REVENUE_FEE_BPS,
    });
}

/// Configure the Ed25519 key that may publish results. The key must be
/// exactly 32 bytes and remains publicly discoverable in OracleConfig.
public entry fun set_oracle_public_key(
    oracle: &mut OracleConfig,
    public_key: vector<u8>,
    _: &SettlementCap,
) {
    assert!(public_key.length() == ORACLE_PUBLIC_KEY_LENGTH, E_INVALID_ORACLE_KEY);
    let old_key = oracle.public_key;
    oracle.public_key = public_key;
    event::emit(OracleKeyChangeEvent {
        old_key,
        new_key: oracle.public_key,
    });
}

fun valid_market_selection(market_type: &vector<u8>, sport_name: &vector<u8>, selection: u8): bool {
    if (*market_type == b"match_winner") {
        selection <= PICK_DRAW
    } else if (*market_type == b"total_goals_1_5") {
        *sport_name == b"soccer" && selection <= 1
    } else {
        false
    }
}

fun valid_market_outcome(market_type: &vector<u8>, outcome: u8): bool {
    if (*market_type == b"match_winner") {
        outcome <= PICK_DRAW
    } else if (*market_type == b"total_goals_1_5") {
        outcome <= 1
    } else {
        false
    }
}

fun market_leg(
    event_id: vector<u8>,
    event_name: vector<u8>,
    home_team: vector<u8>,
    away_team: vector<u8>,
    league_name: vector<u8>,
    sport_name: vector<u8>,
    market_type: vector<u8>,
    selection: u8,
    odds_bps: u64,
    match_start_ms: u64,
): AccumulatorLeg {
    AccumulatorLeg {
        event_id,
        event_name,
        home_team,
        away_team,
        league_name,
        sport_name,
        market_type,
        prediction: selection,
        odds_bps,
        match_start_ms,
    }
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
    assert!(valid_market_selection(&market_type, &sport_name, prediction), E_INVALID_PICK);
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

/// Settle the matched offer using a signed sports result. The oracle signs
/// Blake2b-256("JASON_SPORTS_SETTLEMENT_V1" || offer_id || outcome ||
/// match_start_ms), and consuming the offer prevents replay.
public entry fun settle_offer<T>(
    offer: Offer<T>,
    outcome: u8,
    signature: vector<u8>,
    oracle: &OracleConfig,
    revenue: &RevenueConfig,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let now_ms = clock::timestamp_ms(clock);
    assert!(offer.status == STATUS_FILLED, E_NOT_FILLED);
    assert!(valid_market_outcome(&offer.market_type, outcome), E_INVALID_OUTCOME);
    assert!(now_ms >= offer.match_start_ms, E_MATCH_STARTED);
    assert!(
        revenue.recipient == REVENUE_RECIPIENT && revenue.fee_bps == REVENUE_FEE_BPS,
        E_INVALID_REVENUE_CONFIG,
    );
    assert!(
        oracle.public_key.length() == ORACLE_PUBLIC_KEY_LENGTH
            && signature.length() == ORACLE_SIGNATURE_LENGTH,
        E_INVALID_ORACLE_SIGNATURE,
    );

    let signed_offer_id = object::uid_to_inner(&offer.id);
    let mut message = b"JASON_SPORTS_SETTLEMENT_V1";
    message.append(object::id_to_bytes(&signed_offer_id));
    message.push_back(outcome);
    message.append(bcs::to_bytes(&offer.match_start_ms));
    let digest = hash::blake2b256(&message);
    assert!(
        ed25519::ed25519_verify(&signature, &oracle.public_key, &digest),
        E_INVALID_ORACLE_SIGNATURE,
    );

    let Offer {
        id,
        creator,
        prediction,
        mut maker_stake,
        taker_stake,
        taker,
        ..
    } = offer;
    let offer_id = object::uid_to_inner(&id);
    balance::join(&mut maker_stake, taker_stake);
    let total = balance::value(&maker_stake);
    let fee = total * revenue.fee_bps / BASIS_POINTS;
    assert!(fee > 0 && fee < total, E_INVALID_STAKE);
    let fee_balance = balance::split(&mut maker_stake, fee);
    transfer::public_transfer(coin::from_balance(fee_balance, ctx), revenue.recipient);
    let winner = if (prediction == outcome) { creator } else { taker };

    transfer::public_transfer(coin::from_balance(maker_stake, ctx), winner);
    object::delete(id);
    event::emit(OfferSettledEvent {
        offer_id,
        winner,
        outcome,
        payout: total - fee,
        fee,
    });
    event::emit(RevenueEvent {
        offer_id,
        recipient: revenue.recipient,
        fee_bps: revenue.fee_bps,
        fee,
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
    let Offer { id, creator, maker_stake, taker_stake, .. } = offer;
    let offer_id = object::uid_to_inner(&id);
    balance::destroy_zero(taker_stake);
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
    let Offer { id, creator, maker_stake, taker_stake, .. } = offer;
    let offer_id = object::uid_to_inner(&id);
    balance::destroy_zero(taker_stake);
    transfer::public_transfer(coin::from_balance(maker_stake, ctx), creator);
    object::delete(id);
    event::emit(OfferExpiredEvent {
        offer_id,
        caller,
    });
}

fun calculate_accumulator_odds(legs: &vector<AccumulatorLeg>): (u64, u64) {
    let leg_count = vector::length(legs);
    assert!(
        leg_count >= MIN_ACCUMULATOR_LEGS && leg_count <= MAX_ACCUMULATOR_LEGS,
        E_INVALID_ACCUMULATOR_LEGS,
    );

    let mut combined_odds_bps = BASIS_POINTS;
    let mut first_match_start_ms = vector::borrow(legs, 0).match_start_ms;
    let mut index = 0;
    while (index < leg_count) {
        let leg = vector::borrow(legs, index);
        assert!(
            vector::length(&leg.event_id) > 0
                && valid_market_selection(&leg.market_type, &leg.sport_name, leg.prediction)
                && leg.odds_bps >= MIN_ODDS_BPS
                && leg.odds_bps <= MAX_ODDS_BPS,
            E_INVALID_ACCUMULATOR_LEGS,
        );
        if (leg.match_start_ms < first_match_start_ms) {
            first_match_start_ms = leg.match_start_ms;
        };

        let mut previous = 0;
        while (previous < index) {
            assert!(
                vector::borrow(legs, previous).event_id != leg.event_id,
                E_DUPLICATE_ACCUMULATOR_EVENT,
            );
            previous = previous + 1;
        };

        let product = (combined_odds_bps as u128) * (leg.odds_bps as u128);
        combined_odds_bps = (product / (BASIS_POINTS as u128)) as u64;
        index = index + 1;
    };
    (combined_odds_bps, first_match_start_ms)
}

fun accumulator_taker_stake(maker_stake: u64, combined_odds_bps: u64): u64 {
    assert!(combined_odds_bps > BASIS_POINTS, E_INVALID_STAKE);
    let numerator =
        (maker_stake as u128) * ((combined_odds_bps - BASIS_POINTS) as u128);
    assert!(
        numerator % (BASIS_POINTS as u128) == 0,
        E_INVALID_STAKE,
    );
    let required = numerator / (BASIS_POINTS as u128);
    assert!(required > 0 && required <= 0xffffffffffffffffu128, E_INVALID_STAKE);
    required as u64
}

/// Create a single escrow offer that wins only when every leg is correct.
/// Combined odds and the exact taker stake are computed on-chain.
public entry fun create_accumulator_offer<T>(
    legs: vector<AccumulatorLeg>,
    expires_at_ms: u64,
    maker_stake: Coin<T>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let now_ms = clock::timestamp_ms(clock);
    let (combined_odds_bps, first_match_start_ms) = calculate_accumulator_odds(&legs);
    assert!(first_match_start_ms > now_ms, E_MATCH_STARTED);
    assert!(
        expires_at_ms > now_ms && expires_at_ms <= first_match_start_ms,
        E_INVALID_DEADLINE,
    );

    let maker_amount = coin::value(&maker_stake);
    assert!(maker_amount > 0, E_INVALID_STAKE);
    let taker_stake_required = accumulator_taker_stake(maker_amount, combined_odds_bps);
    let creator = tx_context::sender(ctx);
    let offer_id = object::new(ctx);
    let id = object::uid_to_inner(&offer_id);
    let leg_count = vector::length(&legs);
    let offer = AccumulatorOffer<T> {
        id: offer_id,
        creator,
        legs,
        combined_odds_bps,
        taker_stake_required,
        expires_at_ms,
        maker_stake: coin::into_balance(maker_stake),
        taker_stake: balance::zero(),
        taker: @0x0,
        status: STATUS_OPEN,
    };

    event::emit(AccumulatorOfferCreatedEvent {
        offer_id: id,
        creator,
        leg_count,
        combined_odds_bps,
        first_match_start_ms,
        expires_at_ms,
        maker_stake: maker_amount,
        taker_stake: taker_stake_required,
    });
    transfer::share_object(offer);
}

/// Fill an accumulator with the exact taker stake computed at creation.
public entry fun accept_accumulator_offer<T>(
    offer: &mut AccumulatorOffer<T>,
    taker_stake: Coin<T>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let now_ms = clock::timestamp_ms(clock);
    let ( _, first_match_start_ms) = calculate_accumulator_odds(&offer.legs);
    assert!(offer.status == STATUS_OPEN, E_NOT_OPEN);
    assert!(now_ms < offer.expires_at_ms, E_EXPIRED);
    assert!(now_ms < first_match_start_ms, E_MATCH_STARTED);
    let taker = tx_context::sender(ctx);
    assert!(taker != offer.creator, E_SELF_ACCEPT);
    assert!(coin::value(&taker_stake) == offer.taker_stake_required, E_WRONG_TAKER_STAKE);

    let amount = coin::value(&taker_stake);
    balance::join(&mut offer.taker_stake, coin::into_balance(taker_stake));
    offer.taker = taker;
    offer.status = STATUS_FILLED;
    event::emit(AccumulatorOfferAcceptedEvent {
        offer_id: object::uid_to_inner(&offer.id),
        taker,
        taker_stake: amount,
    });
}

/// Settle after every fixture has a final score. The maker wins only if all
/// of their selections are correct; otherwise the taker wins the matched pot.
public entry fun settle_accumulator_offer<T>(
    offer: AccumulatorOffer<T>,
    outcomes: vector<u8>,
    signature: vector<u8>,
    oracle: &OracleConfig,
    revenue: &RevenueConfig,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let now_ms = clock::timestamp_ms(clock);
    let leg_count = vector::length(&offer.legs);
    assert!(offer.status == STATUS_FILLED, E_NOT_FILLED);
    assert!(vector::length(&outcomes) == leg_count, E_INVALID_OUTCOME);
    assert!(
        revenue.recipient == REVENUE_RECIPIENT && revenue.fee_bps == REVENUE_FEE_BPS,
        E_INVALID_REVENUE_CONFIG,
    );
    assert!(
        oracle.public_key.length() == ORACLE_PUBLIC_KEY_LENGTH
            && signature.length() == ORACLE_SIGNATURE_LENGTH,
        E_INVALID_ORACLE_SIGNATURE,
    );

    let mut all_correct = true;
    let mut index = 0;
    while (index < leg_count) {
        let outcome = *vector::borrow(&outcomes, index);
        let leg = vector::borrow(&offer.legs, index);
        assert!(now_ms >= leg.match_start_ms, E_MATCH_STARTED);
        assert!(valid_market_outcome(&leg.market_type, outcome), E_INVALID_OUTCOME);
        if (outcome != leg.prediction) {
            all_correct = false;
        };
        index = index + 1;
    };

    let signed_offer_id = object::uid_to_inner(&offer.id);
    let mut message = b"JASON_SPORTS_ACCUMULATOR_SETTLEMENT_V1";
    message.append(object::id_to_bytes(&signed_offer_id));
    message.append(bcs::to_bytes(&outcomes));
    let digest = hash::blake2b256(&message);
    assert!(
        ed25519::ed25519_verify(&signature, &oracle.public_key, &digest),
        E_INVALID_ORACLE_SIGNATURE,
    );

    let AccumulatorOffer {
        id,
        creator,
        taker,
        mut maker_stake,
        taker_stake,
        ..
    } = offer;
    let offer_id = object::uid_to_inner(&id);
    balance::join(&mut maker_stake, taker_stake);
    let total = balance::value(&maker_stake);
    let fee = (
        (total as u128) * (revenue.fee_bps as u128) / (BASIS_POINTS as u128)
    ) as u64;
    assert!(fee < total, E_INVALID_STAKE);
    if (fee > 0) {
        let fee_balance = balance::split(&mut maker_stake, fee);
        transfer::public_transfer(coin::from_balance(fee_balance, ctx), revenue.recipient);
    };
    let winner = if (all_correct) { creator } else { taker };
    transfer::public_transfer(coin::from_balance(maker_stake, ctx), winner);
    object::delete(id);
    event::emit(AccumulatorOfferSettledEvent {
        offer_id,
        winner,
        outcomes,
        payout: total - fee,
        fee,
    });
    event::emit(RevenueEvent {
        offer_id,
        recipient: revenue.recipient,
        fee_bps: revenue.fee_bps,
        fee,
    });
}

/// Refund both original stakes when any leg is officially void. A postponed
/// leg may be refunded only after 24 hours from its scheduled kickoff; the
/// trusted oracle must sign the exact leg and reason.
public entry fun void_accumulator_offer<T>(
    offer: AccumulatorOffer<T>,
    void_leg_index: u64,
    void_reason: u8,
    signature: vector<u8>,
    oracle: &OracleConfig,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let now_ms = clock::timestamp_ms(clock);
    assert!(offer.status == STATUS_FILLED, E_NOT_FILLED);
    assert!(
        void_reason == VOID_CANCELLED
            || void_reason == VOID_ABANDONED
            || void_reason == VOID_POSTPONED_TIMEOUT,
        E_INVALID_ACCUMULATOR_VOID,
    );
    assert!(void_leg_index < vector::length(&offer.legs), E_INVALID_ACCUMULATOR_VOID);
    assert!(
        oracle.public_key.length() == ORACLE_PUBLIC_KEY_LENGTH
            && signature.length() == ORACLE_SIGNATURE_LENGTH,
        E_INVALID_ORACLE_SIGNATURE,
    );
    let leg = vector::borrow(&offer.legs, void_leg_index);
    if (void_reason == VOID_POSTPONED_TIMEOUT) {
        assert!(
            now_ms >= leg.match_start_ms
                && now_ms - leg.match_start_ms >= ACCUMULATOR_VOID_GRACE_MS,
            E_INVALID_ACCUMULATOR_VOID,
        );
    };

    let signed_offer_id = object::uid_to_inner(&offer.id);
    let mut message = b"JASON_SPORTS_ACCUMULATOR_VOID_V1";
    message.append(object::id_to_bytes(&signed_offer_id));
    message.append(bcs::to_bytes(&void_leg_index));
    message.push_back(void_reason);
    message.append(bcs::to_bytes(&leg.match_start_ms));
    message.append(leg.event_id);
    let digest = hash::blake2b256(&message);
    assert!(
        ed25519::ed25519_verify(&signature, &oracle.public_key, &digest),
        E_INVALID_ORACLE_SIGNATURE,
    );

    let AccumulatorOffer {
        id,
        creator,
        taker,
        maker_stake,
        taker_stake,
        ..
    } = offer;
    let offer_id = object::uid_to_inner(&id);
    let maker_refund = balance::value(&maker_stake);
    let taker_refund = balance::value(&taker_stake);
    transfer::public_transfer(coin::from_balance(maker_stake, ctx), creator);
    transfer::public_transfer(coin::from_balance(taker_stake, ctx), taker);
    object::delete(id);
    event::emit(AccumulatorOfferRefundedEvent {
        offer_id,
        void_leg_index,
        void_reason,
        maker_refund,
        taker_refund,
    });
}

/// The maker may cancel an unfilled accumulator and recover their stake.
public entry fun cancel_accumulator_offer<T>(
    offer: AccumulatorOffer<T>,
    ctx: &mut TxContext,
) {
    let caller = tx_context::sender(ctx);
    assert!(offer.status == STATUS_OPEN, E_NOT_OPEN);
    assert!(caller == offer.creator, E_NOT_CREATOR);
    let AccumulatorOffer {
        id,
        creator,
        maker_stake,
        taker_stake,
        ..
    } = offer;
    let offer_id = object::uid_to_inner(&id);
    balance::destroy_zero(taker_stake);
    transfer::public_transfer(coin::from_balance(maker_stake, ctx), creator);
    object::delete(id);
    event::emit(AccumulatorOfferCancelledEvent {
        offer_id,
        creator,
    });
}

/// Anyone can expire an unfilled accumulator after its deadline.
public entry fun expire_accumulator_offer<T>(
    offer: AccumulatorOffer<T>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let now_ms = clock::timestamp_ms(clock);
    assert!(offer.status == STATUS_OPEN, E_NOT_OPEN);
    assert!(now_ms >= offer.expires_at_ms, E_EXPIRED);
    let caller = tx_context::sender(ctx);
    let AccumulatorOffer {
        id,
        creator,
        maker_stake,
        taker_stake,
        ..
    } = offer;
    let offer_id = object::uid_to_inner(&id);
    balance::destroy_zero(taker_stake);
    transfer::public_transfer(coin::from_balance(maker_stake, ctx), creator);
    object::delete(id);
    event::emit(AccumulatorOfferExpiredEvent {
        offer_id,
        caller,
    });
}

fun house_legs(
    book: &HouseMarketBook,
    line_indices: &vector<u64>,
    now_ms: u64,
): (vector<AccumulatorLeg>, u64, u64) {
    let leg_count = vector::length(line_indices);
    assert!(leg_count > 0 && leg_count <= MAX_ACCUMULATOR_LEGS, E_INVALID_HOUSE_BET);
    let mut legs: vector<AccumulatorLeg> = vector[];
    let mut combined_odds_bps = BASIS_POINTS;
    let mut first_match_start_ms = 0;
    let mut index = 0;
    while (index < leg_count) {
        let line_index = *vector::borrow(line_indices, index);
        assert!(line_index < vector::length(&book.lines), E_INVALID_HOUSE_BET);
        let line = vector::borrow(&book.lines, line_index);
        assert!(
            line.active
                && line.expires_at_ms > now_ms
                && line.match_start_ms > now_ms
                && line.expires_at_ms <= line.match_start_ms
                && valid_market_selection(&line.market_type, &line.sport_name, line.selection)
                && line.odds_bps >= MIN_ODDS_BPS
                && line.odds_bps <= MAX_ODDS_BPS,
            E_INVALID_HOUSE_BET,
        );
        if (index == 0 || line.match_start_ms < first_match_start_ms) {
            first_match_start_ms = line.match_start_ms;
        };
        let mut previous = 0;
        while (previous < vector::length(&legs)) {
            assert!(
                vector::borrow(&legs, previous).event_id != line.event_id,
                E_DUPLICATE_ACCUMULATOR_EVENT,
            );
            previous = previous + 1;
        };
        let product = (combined_odds_bps as u128) * (line.odds_bps as u128);
        combined_odds_bps = (product / (BASIS_POINTS as u128)) as u64;
        assert!(combined_odds_bps <= MAX_HOUSE_ACCUMULATOR_ODDS_BPS, E_INVALID_HOUSE_BET);
        vector::push_back(&mut legs, market_leg(
            line.event_id,
            line.event_name,
            line.home_team,
            line.away_team,
            line.league_name,
            line.sport_name,
            line.market_type,
            line.selection,
            line.odds_bps,
            line.match_start_ms,
        ));
        index = index + 1;
    };
    (legs, combined_odds_bps, first_match_start_ms)
}

fun house_bet_liability(stake: u64, combined_odds_bps: u64): u64 {
    let profit = ((stake as u128) * ((combined_odds_bps - BASIS_POINTS) as u128))
        / (BASIS_POINTS as u128);
    assert!(profit > 0 && profit <= 0xffffffffffffffffu128, E_INVALID_HOUSE_BET);
    profit as u64
}

fun place_house_bet_internal<T>(
    bank: &mut HouseBank<T>,
    book: &HouseMarketBook,
    line_indices: vector<u64>,
    stake: Coin<T>,
    clock: &Clock,
    ctx: &mut TxContext,
    required_legs: u64,
) {
    let now_ms = clock::timestamp_ms(clock);
    assert!(!book.paused && !bank.paused, E_HOUSE_PAUSED);
    assert!(vector::length(&line_indices) == required_legs, E_INVALID_HOUSE_BET);
    let (legs, combined_odds_bps, _) = house_legs(book, &line_indices, now_ms);
    let stake_amount = coin::value(&stake);
    assert!(stake_amount > 0 && stake_amount <= bank.max_bet, E_INVALID_STAKE);
    let liability = house_bet_liability(stake_amount, combined_odds_bps);
    assert!(
        (stake_amount as u128) + (liability as u128) <= 0xffffffffffffffffu128,
        E_INVALID_HOUSE_BET,
    );
    let next_locked = (bank.locked_liability as u128) + (liability as u128);
    assert!(
        next_locked <= (bank.max_liability as u128)
            && next_locked <= (balance::value(&bank.vault) as u128),
        E_HOUSE_LIABILITY,
    );
    bank.locked_liability = next_locked as u64;
    let player = tx_context::sender(ctx);
    let bet = HouseBet<T> {
        id: object::new(ctx),
        bank_id: object::uid_to_inner(&bank.id),
        player,
        legs,
        combined_odds_bps,
        stake: coin::into_balance(stake),
        stake_amount,
        locked_liability: liability,
        status: HOUSE_BET_OPEN,
    };
    let bet_id = object::uid_to_inner(&bet.id);
    event::emit(HouseBetPlacedEvent {
        bet_id,
        bank_id: bet.bank_id,
        player,
        leg_count: required_legs,
        stake: stake_amount,
        combined_odds_bps,
        locked_liability: liability,
    });
    transfer::share_object(bet);
}

/// Create the shared operator-priced sportsbook market board.
public entry fun create_house_market_book(
    _: &SettlementCap,
    ctx: &mut TxContext,
) {
    let book = HouseMarketBook {
        id: object::new(ctx),
        lines: vector[],
        paused: true,
    };
    let book_id = object::uid_to_inner(&book.id);
    event::emit(HouseMarketBookCreatedEvent {
        book_id,
        operator: tx_context::sender(ctx),
    });
    transfer::share_object(book);
}

/// Add or replace one operator-priced selection. Players never provide odds.
public entry fun set_house_market_line(
    book: &mut HouseMarketBook,
    event_id: vector<u8>,
    event_name: vector<u8>,
    home_team: vector<u8>,
    away_team: vector<u8>,
    league_name: vector<u8>,
    sport_name: vector<u8>,
    market_type: vector<u8>,
    selection: u8,
    odds_bps: u64,
    match_start_ms: u64,
    expires_at_ms: u64,
    active: bool,
    _: &SettlementCap,
    clock: &Clock,
) {
    let now_ms = clock::timestamp_ms(clock);
    assert!(event_id.length() > 0 && event_name.length() > 0, E_INVALID_MARKET);
    assert!(match_start_ms > now_ms && expires_at_ms > now_ms && expires_at_ms <= match_start_ms, E_INVALID_TIMES);
    assert!(valid_market_selection(&market_type, &sport_name, selection), E_INVALID_MARKET);
    assert!(odds_bps >= MIN_ODDS_BPS && odds_bps <= MAX_ODDS_BPS, E_INVALID_ODDS);
    let mut index = 0;
    let line_count = vector::length(&book.lines);
    let mut found = false;
    while (index < line_count) {
        let current = vector::borrow_mut(&mut book.lines, index);
        if (current.event_id == event_id
            && current.market_type == market_type
            && current.selection == selection) {
            current.event_name = event_name;
            current.home_team = home_team;
            current.away_team = away_team;
            current.league_name = league_name;
            current.sport_name = sport_name;
            current.odds_bps = odds_bps;
            current.match_start_ms = match_start_ms;
            current.expires_at_ms = expires_at_ms;
            current.active = active;
            found = true;
            break;
        };
        index = index + 1;
    };
    if (!found) {
        assert!(line_count < MAX_HOUSE_MARKET_LINES, E_INVALID_MARKET);
        vector::push_back(&mut book.lines, HouseMarketLine {
            event_id,
            event_name,
            home_team,
            away_team,
            league_name,
            sport_name,
            market_type,
            selection,
            odds_bps,
            match_start_ms,
            expires_at_ms,
            active,
        });
    };
    event::emit(HouseMarketLineUpdatedEvent {
        book_id: object::uid_to_inner(&book.id),
        line_index: if (found) { index } else { line_count },
        event_id,
        market_type,
        selection,
        odds_bps,
        active,
    });
}

public entry fun set_house_market_book_paused(
    book: &mut HouseMarketBook,
    paused: bool,
    _: &SettlementCap,
) {
    book.paused = paused;
}

/// Create an independent SUI or JASON bankroll with an explicit exposure cap.
public entry fun create_house_bank<T>(
    max_bet: u64,
    max_liability: u64,
    _: &SettlementCap,
    ctx: &mut TxContext,
) {
    assert!(max_bet > 0 && max_liability >= max_bet, E_INVALID_HOUSE_BET);
    let bank = HouseBank<T> {
        id: object::new(ctx),
        vault: balance::zero<T>(),
        locked_liability: 0,
        max_bet,
        max_liability,
        paused: true,
    };
    let bank_id = object::uid_to_inner(&bank.id);
    event::emit(HouseBankCreatedEvent {
        bank_id,
        max_bet,
        max_liability,
    });
    transfer::share_object(bank);
}

public entry fun fund_house_bank<T>(
    bank: &mut HouseBank<T>,
    funds: Coin<T>,
    _: &SettlementCap,
) {
    let amount = coin::value(&funds);
    assert!(amount > 0, E_INVALID_STAKE);
    balance::join(&mut bank.vault, coin::into_balance(funds));
    event::emit(HouseBankFundedEvent {
        bank_id: object::uid_to_inner(&bank.id),
        amount,
        vault_balance: balance::value(&bank.vault),
    });
}

public entry fun set_house_bank_paused<T>(
    bank: &mut HouseBank<T>,
    paused: bool,
    _: &SettlementCap,
) {
    bank.paused = paused;
}

/// Withdraw only unencumbered bankroll funds, and only while bets are paused.
public entry fun withdraw_house_bank<T>(
    bank: &mut HouseBank<T>,
    amount: u64,
    _: &SettlementCap,
    ctx: &mut TxContext,
) {
    assert!(bank.paused && amount > 0, E_HOUSE_PAUSED);
    let available = (balance::value(&bank.vault) as u128)
        - (bank.locked_liability as u128);
    assert!((amount as u128) <= available, E_HOUSE_LIABILITY);
    let withdrawn = balance::split(&mut bank.vault, amount);
    transfer::public_transfer(coin::from_balance(withdrawn, ctx), tx_context::sender(ctx));
    event::emit(HouseBankWithdrawalEvent {
        bank_id: object::uid_to_inner(&bank.id),
        amount,
    });
}

/// Place a single House-backed selection by index into the operator's book.
public entry fun place_house_bet<T>(
    bank: &mut HouseBank<T>,
    book: &HouseMarketBook,
    line_index: u64,
    stake: Coin<T>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    place_house_bet_internal(bank, book, vector[line_index], stake, clock, ctx, 1);
}

/// Place a 2–10 selection House accumulator. Combined odds are capped at 100x.
public entry fun place_house_accumulator<T>(
    bank: &mut HouseBank<T>,
    book: &HouseMarketBook,
    line_indices: vector<u64>,
    stake: Coin<T>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let leg_count = vector::length(&line_indices);
    assert!(leg_count >= MIN_ACCUMULATOR_LEGS && leg_count <= MAX_ACCUMULATOR_LEGS, E_INVALID_ACCUMULATOR_LEGS);
    place_house_bet_internal(bank, book, line_indices, stake, clock, ctx, leg_count);
}

/// Anyone may settle a House bet after signed final results are available.
public entry fun settle_house_bet<T>(
    bet: HouseBet<T>,
    outcomes: vector<u8>,
    signature: vector<u8>,
    bank: &mut HouseBank<T>,
    oracle: &OracleConfig,
    revenue: &RevenueConfig,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let now_ms = clock::timestamp_ms(clock);
    let leg_count = vector::length(&bet.legs);
    assert!(bet.status == HOUSE_BET_OPEN, E_INVALID_HOUSE_BET);
    assert!(vector::length(&outcomes) == leg_count, E_INVALID_OUTCOME);
    assert!(object::uid_to_inner(&bank.id) == bet.bank_id, E_INVALID_HOUSE_BET);
    assert!(
        revenue.recipient == REVENUE_RECIPIENT && revenue.fee_bps == REVENUE_FEE_BPS,
        E_INVALID_REVENUE_CONFIG,
    );
    assert!(
        oracle.public_key.length() == ORACLE_PUBLIC_KEY_LENGTH
            && signature.length() == ORACLE_SIGNATURE_LENGTH,
        E_INVALID_ORACLE_SIGNATURE,
    );
    let mut won = true;
    let mut index = 0;
    while (index < leg_count) {
        let leg = vector::borrow(&bet.legs, index);
        let outcome = *vector::borrow(&outcomes, index);
        assert!(now_ms >= leg.match_start_ms, E_MATCH_STARTED);
        assert!(valid_market_outcome(&leg.market_type, outcome), E_INVALID_OUTCOME);
        if (outcome != leg.prediction) won = false;
        index = index + 1;
    };
    let bet_id = object::uid_to_inner(&bet.id);
    let mut message = b"JASON_SPORTS_HOUSE_BET_SETTLEMENT_V1";
    message.append(object::id_to_bytes(&bet_id));
    message.append(bcs::to_bytes(&outcomes));
    let digest = hash::blake2b256(&message);
    assert!(
        ed25519::ed25519_verify(&signature, &oracle.public_key, &digest),
        E_INVALID_ORACLE_SIGNATURE,
    );
    assert!(bank.locked_liability >= bet.locked_liability, E_HOUSE_LIABILITY);
    bank.locked_liability = bank.locked_liability - bet.locked_liability;
    let HouseBet {
        id,
        player,
        stake,
        stake_amount,
        locked_liability,
        ..
    } = bet;
    let mut gross_profit = 0;
    let mut fee = 0;
    let mut payout = 0;
    if (won) {
        gross_profit = locked_liability;
        fee = ((gross_profit as u128) * (revenue.fee_bps as u128)
            / (BASIS_POINTS as u128)) as u64;
        payout = stake_amount + gross_profit - fee;
        if (fee > 0) {
            let fee_balance = balance::split(&mut bank.vault, fee);
            transfer::public_transfer(coin::from_balance(fee_balance, ctx), revenue.recipient);
        };
        let profit_balance = balance::split(&mut bank.vault, gross_profit - fee);
        transfer::public_transfer(coin::from_balance(profit_balance, ctx), player);
        transfer::public_transfer(coin::from_balance(stake, ctx), player);
    } else {
        balance::join(&mut bank.vault, stake);
    };
    object::delete(id);
    event::emit(HouseBetSettledEvent {
        bet_id,
        player,
        won,
        outcomes,
        gross_profit,
        fee,
        payout,
    });
}

/// Refund a House bet when an official result is void or a postponement times out.
public entry fun void_house_bet<T>(
    bet: HouseBet<T>,
    void_leg_index: u64,
    void_reason: u8,
    signature: vector<u8>,
    bank: &mut HouseBank<T>,
    oracle: &OracleConfig,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let now_ms = clock::timestamp_ms(clock);
    assert!(bet.status == HOUSE_BET_OPEN, E_INVALID_HOUSE_BET);
    assert!(
        void_reason == VOID_CANCELLED
            || void_reason == VOID_ABANDONED
            || void_reason == VOID_POSTPONED_TIMEOUT,
        E_INVALID_ACCUMULATOR_VOID,
    );
    assert!(void_leg_index < vector::length(&bet.legs), E_INVALID_ACCUMULATOR_VOID);
    assert!(object::uid_to_inner(&bank.id) == bet.bank_id, E_INVALID_HOUSE_BET);
    let leg = vector::borrow(&bet.legs, void_leg_index);
    if (void_reason == VOID_POSTPONED_TIMEOUT) {
        assert!(
            now_ms >= leg.match_start_ms
                && now_ms - leg.match_start_ms >= ACCUMULATOR_VOID_GRACE_MS,
            E_INVALID_ACCUMULATOR_VOID,
        );
    };
    assert!(
        oracle.public_key.length() == ORACLE_PUBLIC_KEY_LENGTH
            && signature.length() == ORACLE_SIGNATURE_LENGTH,
        E_INVALID_ORACLE_SIGNATURE,
    );
    let bet_id = object::uid_to_inner(&bet.id);
    let mut message = b"JASON_SPORTS_HOUSE_BET_VOID_V1";
    message.append(object::id_to_bytes(&bet_id));
    message.append(bcs::to_bytes(&void_leg_index));
    message.push_back(void_reason);
    message.append(bcs::to_bytes(&leg.match_start_ms));
    message.append(leg.event_id);
    let digest = hash::blake2b256(&message);
    assert!(
        ed25519::ed25519_verify(&signature, &oracle.public_key, &digest),
        E_INVALID_ORACLE_SIGNATURE,
    );
    assert!(bank.locked_liability >= bet.locked_liability, E_HOUSE_LIABILITY);
    bank.locked_liability = bank.locked_liability - bet.locked_liability;
    let HouseBet {
        id,
        player,
        stake,
        stake_amount,
        ..
    } = bet;
    transfer::public_transfer(coin::from_balance(stake, ctx), player);
    object::delete(id);
    event::emit(HouseBetVoidedEvent {
        bet_id,
        player,
        void_leg_index,
        void_reason,
        refund: stake_amount,
    });
}

/// The bettor may cancel before the earliest scheduled kickoff.
public entry fun cancel_house_bet<T>(
    bet: HouseBet<T>,
    bank: &mut HouseBank<T>,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let now_ms = clock::timestamp_ms(clock);
    assert!(bet.status == HOUSE_BET_OPEN, E_INVALID_HOUSE_BET);
    assert!(tx_context::sender(ctx) == bet.player, E_NOT_CREATOR);
    assert!(object::uid_to_inner(&bank.id) == bet.bank_id, E_INVALID_HOUSE_BET);
    let (_, first_match_start_ms, _) = house_legs_from_snapshot(&bet.legs);
    assert!(now_ms < first_match_start_ms, E_MATCH_STARTED);
    assert!(bank.locked_liability >= bet.locked_liability, E_HOUSE_LIABILITY);
    bank.locked_liability = bank.locked_liability - bet.locked_liability;
    let HouseBet { id, player, stake, stake_amount, .. } = bet;
    let bet_id = object::uid_to_inner(&id);
    transfer::public_transfer(coin::from_balance(stake, ctx), player);
    object::delete(id);
    event::emit(HouseBetVoidedEvent {
        bet_id,
        player,
        void_leg_index: 0,
        void_reason: VOID_CANCELLED,
        refund: stake_amount,
    });
}

fun house_legs_from_snapshot(legs: &vector<AccumulatorLeg>): (u64, u64, u64) {
    let mut combined_odds_bps = BASIS_POINTS;
    let mut first_match_start_ms = 0;
    let mut index = 0;
    while (index < vector::length(legs)) {
        let leg = vector::borrow(legs, index);
        if (index == 0 || leg.match_start_ms < first_match_start_ms) {
            first_match_start_ms = leg.match_start_ms;
        };
        let product = (combined_odds_bps as u128) * (leg.odds_bps as u128);
        combined_odds_bps = (product / (BASIS_POINTS as u128)) as u64;
        index = index + 1;
    };
    (combined_odds_bps, first_match_start_ms, vector::length(legs))
}

#[test_only]
fun test_accumulator_leg(event_id: vector<u8>, odds_bps: u64, match_start_ms: u64): AccumulatorLeg {
    AccumulatorLeg {
        event_id,
        event_name: b"Fixture",
        home_team: b"Home",
        away_team: b"Away",
        league_name: b"League",
        sport_name: b"sport",
        market_type: b"match_winner",
        prediction: PICK_HOME,
        odds_bps,
        match_start_ms,
    }
}

#[test]
fun accumulator_odds_multiply_without_float_rounding() {
    let legs = vector[
        test_accumulator_leg(b"event-1", 20000, 1000),
        test_accumulator_leg(b"event-2", 15000, 2000),
    ];
    let (combined, first_start) = calculate_accumulator_odds(&legs);
    assert!(combined == 30000, E_INVALID_STAKE);
    assert!(first_start == 1000, E_INVALID_STAKE);
    assert!(accumulator_taker_stake(1000000, combined) == 2000000, E_INVALID_STAKE);
}

#[test, expected_failure(abort_code = E_DUPLICATE_ACCUMULATOR_EVENT)]
fun accumulator_rejects_duplicate_fixtures() {
    let legs = vector[
        test_accumulator_leg(b"event-1", 20000, 1000),
        test_accumulator_leg(b"event-1", 15000, 2000),
    ];
    calculate_accumulator_odds(&legs);
}

#[test]
fun house_liability_uses_integer_profit_and_floor_rounding() {
    assert!(house_bet_liability(1000000, 15000) == 500000, E_INVALID_HOUSE_BET);
    assert!(house_bet_liability(1000001, 12500) == 250000, E_INVALID_HOUSE_BET);
}

#[test, expected_failure(abort_code = E_INVALID_HOUSE_BET)]
fun house_liability_rejects_zero_profit_odds() {
    house_bet_liability(1000000, BASIS_POINTS);
}

#[test, expected_failure(abort_code = E_INVALID_HOUSE_BET)]
fun house_liability_rejects_overflowing_profit() {
    house_bet_liability(0xffffffffffffffff, 20001);
}