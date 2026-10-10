/// Draft-only payout helpers for the two casino backlog poker games.
/// No wager entrypoints call this module; keep wagering disabled until the
/// schedules pass an independent RTP review and the session flows are tested.
module jason_casino::poker_draft;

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

/// Payout units are hundredths of stake: 125 means a gross return of 1.25x.
public fun video_poker_gross_return_bps(hand: u8): u64 {
    if (hand == VIDEO_POKER_JACKS_OR_BETTER) {
        125
    } else if (hand == VIDEO_POKER_TWO_PAIR) {
        200
    } else if (hand == VIDEO_POKER_THREE_OF_A_KIND) {
        263
    } else if (hand == VIDEO_POKER_STRAIGHT || hand == VIDEO_POKER_FLUSH) {
        281
    } else if (hand == VIDEO_POKER_FULL_HOUSE) {
        300
    } else if (
        hand == VIDEO_POKER_FOUR_OF_A_KIND
        || hand == VIDEO_POKER_STRAIGHT_FLUSH
        || hand == VIDEO_POKER_ROYAL_FLUSH
    ) {
        313
    } else {
        0
    }
}

/// Draft Three-Card return: 1.90x on a win; ties, losses, and folds return 0.
public fun three_card_gross_return_bps(result: u8): u64 {
    if (result == THREE_CARD_WIN) { 190 } else { 0 }
}

#[test]
fun test_video_poker_draft_table_and_cap() {
    assert!(video_poker_gross_return_bps(VIDEO_POKER_NO_PAY) == 0, 0);
    assert!(video_poker_gross_return_bps(VIDEO_POKER_JACKS_OR_BETTER) == 125, 1);
    assert!(video_poker_gross_return_bps(VIDEO_POKER_TWO_PAIR) == 200, 2);
    assert!(video_poker_gross_return_bps(VIDEO_POKER_THREE_OF_A_KIND) == 263, 3);
    assert!(video_poker_gross_return_bps(VIDEO_POKER_STRAIGHT) == 281, 4);
    assert!(video_poker_gross_return_bps(VIDEO_POKER_FLUSH) == 281, 5);
    assert!(video_poker_gross_return_bps(VIDEO_POKER_FULL_HOUSE) == 300, 6);
    assert!(video_poker_gross_return_bps(VIDEO_POKER_FOUR_OF_A_KIND) == 313, 7);
    assert!(video_poker_gross_return_bps(VIDEO_POKER_STRAIGHT_FLUSH) == 313, 8);
    assert!(video_poker_gross_return_bps(VIDEO_POKER_ROYAL_FLUSH) == 313, 9);
    assert!(video_poker_gross_return_bps(255) == 0, 10);
    assert!(video_poker_gross_return_bps(VIDEO_POKER_ROYAL_FLUSH) <= 500, 11);
}

#[test]
fun test_three_card_draft_results() {
    assert!(three_card_gross_return_bps(THREE_CARD_WIN) == 190, 12);
    assert!(three_card_gross_return_bps(THREE_CARD_LOSS) == 0, 13);
    assert!(three_card_gross_return_bps(THREE_CARD_TIE) == 0, 14);
    assert!(three_card_gross_return_bps(THREE_CARD_FOLD) == 0, 15);
    assert!(three_card_gross_return_bps(255) == 0, 16);
}
