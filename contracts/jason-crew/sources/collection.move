module jason_crew::collection {
    use std::string::{Self, String};
    use std::u64;
    use sui::balance::{Self, Balance};
    use sui::coin::{Self, Coin};
    use sui::event;
    use sui::object::{Self, ID, UID};
    use sui::sui::SUI;
    use sui::transfer;
    use sui::tx_context::{Self, TxContext};

    const MAX_SUPPLY: u64 = 1000;
    const MIN_STAT: u8 = 30;
    const MAX_STAT: u8 = 70;
    const TOTAL_STATS: u8 = 150;

    const E_MINT_PAUSED: u64 = 0;
    const E_SOLD_OUT: u64 = 1;
    const E_PRICE_NOT_SET: u64 = 2;
    const E_INSUFFICIENT_PAYMENT: u64 = 3;
    const E_MINT_MUST_BE_PAUSED: u64 = 4;
    const E_INVALID_URI: u64 = 5;

    /// Shared configuration and proceeds for the single 1,000-piece collection.
    public struct Collection has key {
        id: UID,
        minted_count: u64,
        max_supply: u64,
        price_mist: u64,
        mint_enabled: bool,
        image_base_uri: String,
        proceeds: Balance<SUI>,
    }

    /// The publishing wallet receives this capability and controls mint setup.
    public struct AdminCap has key, store {
        id: UID,
    }

    /// Immutable, transferable player character with on-chain RPG attributes.
    public struct CrewNFT has key, store {
        id: UID,
        name: String,
        description: String,
        image_url: String,
        serial: u64,
        character: String,
        archetype: String,
        rarity: String,
        finish: String,
        power: u8,
        speed: u8,
        stamina: u8,
        level: u8,
    }

    public struct CollectionCreatedEvent has copy, drop {
        collection_id: ID,
        max_supply: u64,
    }

    public struct CrewMintedEvent has copy, drop {
        nft_id: ID,
        serial: u64,
        recipient: address,
        power: u8,
        speed: u8,
        stamina: u8,
    }

    public struct MintConfigChangedEvent has copy, drop {
        collection_id: ID,
        price_mist: u64,
        mint_enabled: bool,
    }

    fun init(ctx: &mut TxContext) {
        transfer::transfer(
            AdminCap { id: object::new(ctx) },
            tx_context::sender(ctx),
        );

        let collection = Collection {
            id: object::new(ctx),
            minted_count: 0,
            max_supply: MAX_SUPPLY,
            price_mist: 0,
            mint_enabled: false,
            image_base_uri: string::utf8(b""),
            proceeds: balance::zero<SUI>(),
        };
        event::emit(CollectionCreatedEvent {
            collection_id: object::uid_to_inner(&collection.id),
            max_supply: MAX_SUPPLY,
        });
        transfer::share_object(collection);
    }

    /// Configure price and the public, immutable image directory while paused.
    /// `image_base_uri` must point to a pinned directory and end in a slash.
    public entry fun configure_mint(
        _cap: &AdminCap,
        collection: &mut Collection,
        price_mist: u64,
        image_base_uri: String,
    ) {
        assert!(!collection.mint_enabled, E_MINT_MUST_BE_PAUSED);
        assert!(price_mist > 0, E_PRICE_NOT_SET);
        assert!(string::length(&image_base_uri) > 8, E_INVALID_URI);

        collection.price_mist = price_mist;
        collection.image_base_uri = image_base_uri;
        event::emit(MintConfigChangedEvent {
            collection_id: object::uid_to_inner(&collection.id),
            price_mist,
            mint_enabled: false,
        });
    }

    /// Explicitly activate or pause public minting after reviewing the config.
    public entry fun set_mint_enabled(
        _cap: &AdminCap,
        collection: &mut Collection,
        enabled: bool,
    ) {
        if (enabled) {
            assert!(collection.price_mist > 0, E_PRICE_NOT_SET);
            assert!(string::length(&collection.image_base_uri) > 8, E_INVALID_URI);
        };
        collection.mint_enabled = enabled;
        event::emit(MintConfigChangedEvent {
            collection_id: object::uid_to_inner(&collection.id),
            price_mist: collection.price_mist,
            mint_enabled: enabled,
        });
    }

    /// Mint the next canonical serial. Character, tier, finish, and stats are
    /// derived in Move so a caller cannot substitute stronger game attributes.
    public entry fun mint(
        collection: &mut Collection,
        payment: Coin<SUI>,
        ctx: &mut TxContext,
    ) {
        assert!(collection.mint_enabled, E_MINT_PAUSED);
        assert!(collection.price_mist > 0, E_PRICE_NOT_SET);
        assert!(collection.minted_count < collection.max_supply, E_SOLD_OUT);

        let mut payment_balance = coin::into_balance(payment);
        assert!(
            balance::value(&payment_balance) >= collection.price_mist,
            E_INSUFFICIENT_PAYMENT,
        );
        let mint_proceeds = balance::split(
            &mut payment_balance,
            collection.price_mist,
        );
        balance::join(&mut collection.proceeds, mint_proceeds);
        let change = balance::value(&payment_balance);
        if (change > 0) {
            transfer::public_transfer(
                coin::from_balance(payment_balance, ctx),
                tx_context::sender(ctx),
            );
        } else {
            balance::destroy_zero(payment_balance);
        };

        let serial = collection.minted_count + 1;
        let (character, archetype) = character_for_serial(serial);
        let rarity = rarity_for_serial(serial);
        let finish = finish_for_serial(serial);
        let power = power_for_serial(serial);
        let speed = speed_for_serial(serial, power);
        let stamina = TOTAL_STATS - power - speed;

        let mut name = string::utf8(b"JASON'S CREW #");
        string::append(&mut name, padded_serial(serial));
        let description = string::utf8(
            b"An on-chain JASON'S CREW RPG character with 150 balanced stat points.",
        );
        let mut image_url = string::utf8(
            vector::copy(string::bytes(&collection.image_base_uri)),
        );
        string::append(&mut image_url, padded_serial(serial));
        string::append(&mut image_url, string::utf8(b".jpg"));

        let nft = CrewNFT {
            id: object::new(ctx),
            name,
            description,
            image_url,
            serial,
            character,
            archetype,
            rarity,
            finish,
            power,
            speed,
            stamina,
            level: 1,
        };
        let nft_id = object::uid_to_inner(&nft.id);
        let recipient = tx_context::sender(ctx);
        collection.minted_count = serial;
        event::emit(CrewMintedEvent {
            nft_id,
            serial,
            recipient,
            power,
            speed,
            stamina,
        });
        transfer::public_transfer(nft, recipient);
    }

    /// Proceeds can only leave after mint is paused and return to the cap holder.
    public entry fun withdraw_proceeds(
        _cap: &AdminCap,
        collection: &mut Collection,
        amount: u64,
        ctx: &mut TxContext,
    ) {
        assert!(!collection.mint_enabled, E_MINT_MUST_BE_PAUSED);
        assert!(amount > 0 && amount <= balance::value(&collection.proceeds), E_INSUFFICIENT_PAYMENT);
        let payout = balance::split(&mut collection.proceeds, amount);
        transfer::public_transfer(coin::from_balance(payout, ctx), tx_context::sender(ctx));
    }

    fun padded_serial(serial: u64): String {
        let mut result = string::utf8(b"");
        if (serial < 10) {
            string::append(&mut result, string::utf8(b"000"));
        } else if (serial < 100) {
            string::append(&mut result, string::utf8(b"00"));
        } else if (serial < 1000) {
            string::append(&mut result, string::utf8(b"0"));
        };
        string::append(&mut result, u64::to_string(serial));
        result
    }

    fun power_for_serial(serial: u64): u8 {
        (30 + ((serial * 37 + 11) % 41)) as u8
    }

    fun speed_for_serial(serial: u64, power: u8): u8 {
        let power_u64 = power as u64;
        let speed_min = if (power < 50) { 80 - power_u64 } else { 30 };
        let speed_max = if (power > 50) { 120 - power_u64 } else { 70 };
        (speed_min + ((serial * 19 + 7) % (speed_max - speed_min + 1))) as u8
    }

    fun character_for_serial(serial: u64): (String, String) {
        match_character((serial - 1) % 10)
    }

    fun match_character(index: u64): (String, String) {
        if (index == 0) {
            (string::utf8(b"Blue Shift"), string::utf8(b"Street Racer"))
        } else if (index == 1) {
            (string::utf8(b"Afterglow"), string::utf8(b"Night Runner"))
        } else if (index == 2) {
            (string::utf8(b"Void Runner"), string::utf8(b"Recon Driver"))
        } else if (index == 3) {
            (string::utf8(b"Neon Oracle"), string::utf8(b"Signal Seer"))
        } else if (index == 4) {
            (string::utf8(b"Chrome Ghost"), string::utf8(b"Infiltrator"))
        } else if (index == 5) {
            (string::utf8(b"Plasma Born"), string::utf8(b"Heavy Hitter"))
        } else if (index == 6) {
            (string::utf8(b"Starlet 9"), string::utf8(b"Crew Icon"))
        } else if (index == 7) {
            (string::utf8(b"Night Circuit"), string::utf8(b"Courier"))
        } else if (index == 8) {
            (string::utf8(b"Redline"), string::utf8(b"High Roller"))
        } else {
            (string::utf8(b"Lunar Jason"), string::utf8(b"Moon Driver"))
        }
    }

    fun rarity_for_serial(serial: u64): String {
        let slot = (serial * 73) % MAX_SUPPLY;
        if (slot == 0) {
            string::utf8(b"Mythic")
        } else if (slot <= 9) {
            string::utf8(b"Legendary")
        } else if (slot <= 39) {
            string::utf8(b"Epic")
        } else if (slot <= 139) {
            string::utf8(b"Rare")
        } else if (slot <= 389) {
            string::utf8(b"Uncommon")
        } else {
            string::utf8(b"Common")
        }
    }

    fun finish_for_serial(serial: u64): String {
        let index = (serial * 31 + 7) % 8;
        if (index == 0) {
            string::utf8(b"Neon Circuit")
        } else if (index == 1) {
            string::utf8(b"Iridescent")
        } else if (index == 2) {
            string::utf8(b"Afterburn")
        } else if (index == 3) {
            string::utf8(b"Chrome Pulse")
        } else if (index == 4) {
            string::utf8(b"Night Signal")
        } else if (index == 5) {
            string::utf8(b"Prismatic")
        } else if (index == 6) {
            string::utf8(b"Shadow Run")
        } else {
            string::utf8(b"Plasma Glow")
        }
    }

    #[test]
    fun all_serials_have_balanced_stats() {
        let serial = 1;
        while (serial <= MAX_SUPPLY) {
            let power = power_for_serial(serial);
            let speed = speed_for_serial(serial, power);
            let stamina = TOTAL_STATS - power - speed;
            assert!(power >= MIN_STAT && power <= MAX_STAT, 100);
            assert!(speed >= MIN_STAT && speed <= MAX_STAT, 101);
            assert!(stamina >= MIN_STAT && stamina <= MAX_STAT, 102);
            assert!(power + speed + stamina == TOTAL_STATS, 103);
            serial = serial + 1;
        };
    }

    #[test]
    fun rarity_counts_match_the_drop_manifest() {
        let mythic = 0;
        let legendary = 0;
        let epic = 0;
        let rare = 0;
        let uncommon = 0;
        let common = 0;
        let serial = 1;
        while (serial <= MAX_SUPPLY) {
            let slot = (serial * 73) % MAX_SUPPLY;
            if (slot == 0) {
                mythic = mythic + 1;
            } else if (slot <= 9) {
                legendary = legendary + 1;
            } else if (slot <= 39) {
                epic = epic + 1;
            } else if (slot <= 139) {
                rare = rare + 1;
            } else if (slot <= 389) {
                uncommon = uncommon + 1;
            } else {
                common = common + 1;
            };
            serial = serial + 1;
        };
        assert!(mythic == 1, 104);
        assert!(legendary == 9, 105);
        assert!(epic == 30, 106);
        assert!(rare == 100, 107);
        assert!(uncommon == 250, 108);
        assert!(common == 610, 109);
    }
}
