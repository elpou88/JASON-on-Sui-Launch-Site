import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, LockKeyhole, RefreshCw, ShieldCheck, Ticket } from 'lucide-react';
import { useCurrentNetwork, useDAppKit, useWalletConnection } from '@mysten/dapp-kit-react';
import { Transaction } from '@mysten/sui/transactions';
import {
  buildCasinoTarget,
  expectedStructType,
  paidBingoPendingReleaseChecks,
  parseHouseObject,
  parseRevenueConfig,
  type CasinoConfig,
  type ValidatedHouse,
} from '@/lib/casino-config';
import {
  readCasinoHouseReservationState,
} from '@/lib/casino-house-reserve-reader';
import {
  jasonBingoAffordableCards,
  jasonBingoPayoutPerWinningCardMist,
  jasonBingoRequiredReserveMist,
  JASON_BINGO_CARD_PRICE_MIST,
  JASON_BINGO_DRAW_COUNT,
  JASON_BINGO_MAX_CARDS,
  JASON_BINGO_NUMBERS_PER_CARD,
  JASON_BINGO_PENDING_PHASE,
  JASON_BINGO_POOL_SIZE,
  JASON_BINGO_SETTLED_PHASE,
  JASON_BINGO_WIN_HITS,
  type JasonBingoRoundView,
  parseJasonBingoRound,
} from '@/lib/jason-bingo';
import { getWalletReadClient } from '@/lib/dapp-kit';
import { normalizeSuiAddress, readFungibleBalance } from '@/lib/sui-coin-discovery';

type JasonPaidBingoRoomProps = {
  config: CasinoConfig;
  wageringPaused: boolean;
  onPractice: () => void;
};

type JasonBingoHouseState = {
  house: ValidatedHouse;
  lockedReserveMist: bigint;
  pendingRoundIds: string[];
  paidBingoEnabled: boolean;
};

type SuiEventRecord = {
  eventType?: string;
  json?: Record<string, unknown> | null;
  parsedJson?: Record<string, unknown> | null;
};

type FinalizedTransactionResult = {
  Transaction?: {
    digest?: string;
    status?: { success?: boolean; error?: unknown };
    events?: SuiEventRecord[];
  };
  FailedTransaction?: {
    status?: { error?: unknown };
  };
};

function localStorageKey(network: string, packageId: string, address: string) {
  return `jason-casino-paid-bingo:${network}:${packageId.toLowerCase()}:${address.toLowerCase()}`;
}

function formatJason(amount: bigint, precision = 3) {
  const unit = 1_000_000n;
  const whole = amount / unit;
  const fraction = (amount % unit).toString().padStart(6, '0').slice(0, precision).replace(/0+$/, '');
  return fraction ? `${whole.toLocaleString()}.${fraction}` : whole.toLocaleString();
}

function formatSui(amount: bigint, precision = 3) {
  const unit = 1_000_000_000n;
  const whole = amount / unit;
  const fraction = (amount % unit).toString().padStart(9, '0').slice(0, precision).replace(/0+$/, '');
  return fraction ? `${whole.toLocaleString()}.${fraction}` : whole.toLocaleString();
}

function shortObjectId(value: string) {
  return value.length > 18 ? `${value.slice(0, 9)}…${value.slice(-6)}` : value;
}

function sameAddress(left: string, right: string) {
  try {
    return normalizeSuiAddress(left) === normalizeSuiAddress(right);
  } catch {
    return false;
  }
}

function eventObjectId(value: unknown) {
  if (typeof value === 'string' && /^0x[0-9a-f]{1,64}$/i.test(value)) return value;
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (typeof record.bytes === 'string' && /^0x[0-9a-f]{1,64}$/i.test(record.bytes)) return record.bytes;
    if (typeof record.value === 'string' && /^0x[0-9a-f]{1,64}$/i.test(record.value)) return record.value;
  }
  return null;
}

function purchaseRoundId(events: SuiEventRecord[] | undefined) {
  const event = events?.find((candidate) => candidate.eventType?.endsWith('::JasonBingoCardsPurchasedEvent'));
  return event ? eventObjectId(event.json?.round_id ?? event.parsedJson?.round_id) : null;
}

export function JasonPaidBingoRoom({ config, wageringPaused, onPractice }: JasonPaidBingoRoomProps) {
  const dAppKit = useDAppKit();
  const connection = useWalletConnection();
  const connectedNetwork = useCurrentNetwork();
  const address = connection.account?.address || '';
  const [houseState, setHouseState] = useState<JasonBingoHouseState | null>(null);
  const [walletJasonMist, setWalletJasonMist] = useState<bigint | null>(null);
  const [walletGasMist, setWalletGasMist] = useState<bigint | null>(null);
  const [round, setRound] = useState<JasonBingoRoundView | null>(null);
  const [roundId, setRoundId] = useState<string | null>(null);
  const [cardCountInput, setCardCountInput] = useState('1');
  const [cardPage, setCardPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const refreshLock = useRef(false);
  const network = config.network;

  const pendingReleaseChecks = useMemo(() => paidBingoPendingReleaseChecks(config), [config]);
  const reserveAffordableCards = houseState
    ? jasonBingoAffordableCards(
      houseState.house.vaultMist,
      houseState.lockedReserveMist,
      houseState.house.minBet,
      houseState.house.maxBet,
    )
    : 0;
  const walletAffordableCards = walletJasonMist === null
    ? 0
    : Number(walletJasonMist / JASON_BINGO_CARD_PRICE_MIST > BigInt(JASON_BINGO_MAX_CARDS)
      ? BigInt(JASON_BINGO_MAX_CARDS)
      : walletJasonMist / JASON_BINGO_CARD_PRICE_MIST);
  const affordableCards = Math.min(reserveAffordableCards, walletAffordableCards, JASON_BINGO_MAX_CARDS);
  const cardCount = /^\d+$/.test(cardCountInput) ? Number(cardCountInput) : 0;
  const requestedCost = cardCount > 0 && cardCount <= JASON_BINGO_MAX_CARDS
    ? BigInt(cardCount) * JASON_BINGO_CARD_PRICE_MIST
    : 0n;
  const requestedReserve = cardCount > 0 && cardCount <= JASON_BINGO_MAX_CARDS
    ? jasonBingoRequiredReserveMist(cardCount)
    : 0n;
  const validCount = Number.isInteger(cardCount) && cardCount >= 1 && cardCount <= affordableCards;
  const hasUnsettledRound = round?.phase === JASON_BINGO_PENDING_PHASE;
  const hasUnclaimedPayout = round?.phase === JASON_BINGO_SETTLED_PHASE
    && round.payoutMist > 0n
    && !round.payoutClaimed;
  const networkMatches = Boolean(network && connectedNetwork === network);
  const isHouseOpen = Boolean(houseState && !houseState.house.paused);
  const releaseReady = config.paidBingoEnabled && pendingReleaseChecks.length === 0;
  const contractReady = Boolean(houseState?.paidBingoEnabled);
  const gasReady = walletGasMist !== null && walletGasMist >= 100_000_000n;
  const canBuy = Boolean(
    address
    && networkMatches
    && releaseReady
    && contractReady
    && isHouseOpen
    && !wageringPaused
    && gasReady
    && validCount
    && !hasUnsettledRound
    && !hasUnclaimedPayout
    && !submitting,
  );
  const totalWins = round?.winningCards.reduce((total, won) => total + won, 0) ?? 0;
  const currentCardNumbers = round?.cards.slice(
    cardPage * JASON_BINGO_NUMBERS_PER_CARD,
    (cardPage + 1) * JASON_BINGO_NUMBERS_PER_CARD,
  ) ?? [];
  const drawnNumbers = new Set(round?.draws ?? []);

  const loadRoundObject = useCallback(async (client: ReturnType<typeof getWalletReadClient>, id: string) => {
    if (!config.network) return null;
    const response = await client.getObject({ objectId: id, include: { json: true } });
    const object = response.object;
    if (!object || !expectedStructType(config, 'JasonBingoRound')(object.type)) {
      throw new Error('The Bingo round is not from the configured Casino package lineage.');
    }
    return parseJasonBingoRound(id, object.json);
  }, [config]);

  const refresh = useCallback(async () => {
    if (refreshLock.current || !config.network || !config.jasonHouseId || !config.revenueConfigId) return;
    refreshLock.current = true;
    setLoading(true);
    setError('');
    try {
      const client = getWalletReadClient(config.network);
      const [houseResponse, revenueResponse, reservationState] = await Promise.all([
        client.getObject({ objectId: config.jasonHouseId, include: { json: true } }),
        client.getObject({ objectId: config.revenueConfigId, include: { json: true } }),
        readCasinoHouseReservationState(config.jasonHouseId, config.network, config.originalPackageId),
      ]);
      const houseObject = houseResponse.object;
      const revenueObject = revenueResponse.object;
      if (!houseObject || !expectedStructType(config, 'JasonHouse')(houseObject.type)) {
        throw new Error('The configured object is not the JASON House from the selected package lineage.');
      }
      if (!revenueObject || !expectedStructType(config, 'RevenueConfig')(revenueObject.type)) {
        throw new Error('The configured fee object is not the RevenueConfig from the selected package lineage.');
      }
      const house = parseHouseObject(houseObject.json);
      parseRevenueConfig(revenueObject.json);
      setHouseState({
        house,
        lockedReserveMist: reservationState.lockedReserveMist,
        pendingRoundIds: reservationState.pendingBingoRoundIds,
        paidBingoEnabled: reservationState.paidBingoEnabled,
      });

      if (address) {
        const [jasonBalance, gasBalance] = await Promise.all([
          readFungibleBalance(client, normalizeSuiAddress(address), config.jasonCoinType),
          client.getBalance({ owner: normalizeSuiAddress(address), coinType: '0x2::sui::SUI' }),
        ]);
        setWalletJasonMist(jasonBalance);
        setWalletGasMist(BigInt(gasBalance.balance.balance));
      } else {
        setWalletJasonMist(null);
        setWalletGasMist(null);
        setRound(null);
        setRoundId(null);
      }

      let selectedRoundId = roundId;
      if (!selectedRoundId && address && network) {
        const stored = window.localStorage.getItem(localStorageKey(network, config.packageId, address));
        if (stored && /^0x[0-9a-f]{1,64}$/i.test(stored)) selectedRoundId = stored;
      }
      if (selectedRoundId) {
        try {
          const storedRound = await loadRoundObject(client, selectedRoundId);
          if (storedRound && address && sameAddress(storedRound.player, address)) {
            setRound(storedRound);
            setRoundId(storedRound.id);
          } else {
            selectedRoundId = null;
          }
        } catch {
          selectedRoundId = null;
        }
      }

      if (address && !selectedRoundId) {
        const candidates = [...reservationState.pendingBingoRoundIds].reverse().slice(0, 100);
        for (const pendingId of candidates) {
          const candidate = await loadRoundObject(client, pendingId);
          if (candidate && sameAddress(candidate.player, address)) {
            setRound(candidate);
            setRoundId(candidate.id);
            window.localStorage.setItem(localStorageKey(network!, config.packageId, address), candidate.id);
            break;
          }
        }
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The JASON Bingo state could not be verified.');
    } finally {
      setLoading(false);
      refreshLock.current = false;
    }
  }, [address, config, loadRoundObject, network, roundId]);

  useEffect(() => {
    setRound(null);
    setRoundId(null);
    if (address && network) {
      const stored = window.localStorage.getItem(localStorageKey(network, config.packageId, address));
      if (stored && /^0x[0-9a-f]{1,64}$/i.test(stored)) setRoundId(stored);
    }
  }, [address, config.packageId, network]);

  useEffect(() => {
    setCardPage(0);
  }, [round?.id]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 7_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const signTransaction = useCallback(async (transaction: Transaction) => {
    if (!address || !network) throw new Error('Connect a wallet on the configured Casino network first.');
    const client = getWalletReadClient(network);
    transaction.setSender(address);
    transaction.setGasBudget(100_000_000);
    const resolved = Transaction.from(await transaction.build({ client }));
    const signed = await dAppKit.signAndExecuteTransaction({ transaction: await resolved.toJSON() });
    if ('FailedTransaction' in signed) {
      const message = signed.FailedTransaction?.status?.error;
      throw new Error(typeof message === 'string' ? message : 'The wallet transaction was rejected.');
    }
    const digest = signed.Transaction.digest;
    if (!digest) throw new Error('The wallet did not return a transaction digest.');
    const finalized = await client.waitForTransaction({
      digest,
      include: { effects: true, events: true },
    }) as FinalizedTransactionResult;
    if ('FailedTransaction' in finalized && finalized.FailedTransaction) {
      throw new Error('The transaction did not finalize successfully. Refresh the round before retrying.');
    }
    if (!('Transaction' in finalized) || !finalized.Transaction?.status?.success) {
      throw new Error('The transaction did not finalize successfully. Refresh the round before retrying.');
    }
    return { digest, events: finalized.Transaction.events };
  }, [address, dAppKit, network]);

  const buyCards = async () => {
    if (!canBuy || !network || !address) {
      setNotice('Purchases remain locked until the exact release checks pass and the JASON House has enough free reserve.');
      return;
    }
    setSubmitting(true);
    setError('');
    setNotice('Preparing a fixed-cost purchase. No card numbers or draws are included in this wallet approval.');
    try {
      const transaction = new Transaction();
      transaction.moveCall({
        target: buildCasinoTarget(config, 'casino', 'buy_jason_bingo_cards'),
        arguments: [
          transaction.object(config.jasonHouseId),
          transaction.object(config.revenueConfigId),
          transaction.pure.u64(cardCount),
          transaction.coin({ balance: requestedCost, type: config.jasonCoinType }),
        ],
      });
      const { digest, events } = await signTransaction(transaction);
      const createdRoundId = purchaseRoundId(events);
      if (createdRoundId) {
        setRoundId(createdRoundId);
        window.localStorage.setItem(localStorageKey(network, config.packageId, address), createdRoundId);
      }
      setNotice(`Purchase confirmed in ${digest.slice(0, 10)}… The independent keeper will publish the cards and draw.`);
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The Bingo card purchase failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const claimPayout = async () => {
    if (!round || !address || !network || !hasUnclaimedPayout || !sameAddress(round.player, address)) return;
    setSubmitting(true);
    setError('');
    setNotice('Approving a separate claim for the already verified Bingo payout.');
    try {
      const transaction = new Transaction();
      transaction.moveCall({
        target: buildCasinoTarget(config, 'casino', 'claim_jason_bingo_payout'),
        arguments: [transaction.object(round.id)],
      });
      const { digest } = await signTransaction(transaction);
      setNotice(`Payout claim confirmed in ${digest.slice(0, 10)}…`);
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The Bingo payout claim failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const purchaseBlockReasons = [
    !address ? 'Connect a wallet.' : '',
    !networkMatches ? `Switch the wallet to ${network || 'the configured network'}.` : '',
    !releaseReady ? `Release checks pending: ${pendingReleaseChecks.join(', ') || 'explicit approval'}.` : '',
    !contractReady ? 'The JASON House has not enabled paid Bingo on-chain.' : '',
    !isHouseOpen ? 'The JASON House is paused or unavailable.' : '',
    wageringPaused ? 'Casino browser wagering is paused.' : '',
    walletJasonMist !== null && walletAffordableCards === 0 ? 'Your wallet cannot cover one 100 JASON card.' : '',
    reserveAffordableCards === 0 ? 'The House has no reserve for one complete card round.' : '',
    !gasReady ? 'The wallet needs at least 0.1 SUI for transaction gas.' : '',
    hasUnsettledRound ? 'Wait for the independent keeper to settle your existing round.' : '',
    hasUnclaimedPayout ? 'Claim the verified payout before buying another round.' : '',
  ].filter(Boolean);

  const formatCardNumber = (number: number) => String(number).padStart(3, '0');

  return (
    <section className="paid-bingo-room" aria-labelledby="paid-bingo-title" data-testid="paid-jason-bingo-room">
      <header className="paid-bingo-hero">
        <div className="paid-bingo-hero-copy">
          <span className="paid-bingo-kicker">JASON HOUSE / CARD ROUND 01</span>
          <h2 id="paid-bingo-title">Bingo, built<br /><em>for the full card.</em></h2>
          <p>Buy 100-number cards before the independent keeper draws. Twenty unique calls reveal only after your purchase is final.</p>
        </div>
        <div className="paid-bingo-rule-stack" aria-label="Bingo rules">
          <span><b>100</b> unique numbers / card</span>
          <span><b>20</b> calls from 1–200</span>
          <span><b>10</b> hits to win</span>
          <span><b>1.60×</b> gross per winner</span>
        </div>
      </header>

      <div className="paid-bingo-release" role="status" data-testid="paid-bingo-release-status">
        <div className="paid-bingo-release-icon"><ShieldCheck size={18} /></div>
        <div>
          <strong>{releaseReady && contractReady ? 'CONTRACT RELEASE CHECKS PASSED' : 'PAID BINGO LOCKED'}</strong>
          <p>
            {releaseReady && contractReady
              ? 'The on-chain House flag and all configured release pins are verified. The global Casino wagering pause still applies.'
              : `Cards can be bought only after the package, ABI, House, independent keeper, wallet preview, and on-chain release flag pass. ${pendingReleaseChecks.length ? `Waiting on ${pendingReleaseChecks.join(', ')}.` : ''}`}
          </p>
        </div>
        <span className={`paid-bingo-lock-pill ${releaseReady && contractReady && !wageringPaused ? 'is-ready' : ''}`}>
          {releaseReady && contractReady && !wageringPaused ? 'RELEASED' : 'LOCKED'}
        </span>
      </div>

      <div className="paid-bingo-layout">
        <section className="paid-bingo-buy-panel" aria-labelledby="paid-bingo-buy-title">
          <div className="paid-bingo-panel-heading">
            <span className="paid-bingo-step">01 / BUY</span>
            <h3 id="paid-bingo-buy-title">Choose your cards</h3>
          </div>
          <label className="paid-bingo-count-field">
            <span>NUMBER OF CARDS <small>MAX {JASON_BINGO_MAX_CARDS}</small></span>
            <input
              type="number"
              min="1"
              max={JASON_BINGO_MAX_CARDS}
              step="1"
              value={cardCountInput}
              disabled={submitting || hasUnsettledRound || hasUnclaimedPayout}
              onChange={(event) => setCardCountInput(event.target.value)}
              aria-describedby="paid-bingo-cost"
            />
          </label>
          <div className="paid-bingo-cost-readout" id="paid-bingo-cost">
            <span><Ticket size={14} /> JASON TOTAL</span>
            <strong>{formatJason(requestedCost, 2)} <small>JASON</small></strong>
            <p>{formatJason(JASON_BINGO_CARD_PRICE_MIST, 0)} JASON per card · 6 decimals</p>
          </div>
          <div className="paid-bingo-capacity-grid">
            <div><small>HOUSE CAN BACK</small><strong>{loading ? '…' : reserveAffordableCards}</strong><span>cards</span></div>
            <div><small>YOUR WALLET</small><strong>{walletJasonMist === null ? '—' : walletAffordableCards}</strong><span>cards</span></div>
            <div><small>RESERVE REQUIRED</small><strong>{formatJason(requestedReserve, 1)}</strong><span>JASON</span></div>
          </div>
          {!validCount && cardCountInput && (cardCount < 1 || cardCount > JASON_BINGO_MAX_CARDS || cardCount > reserveAffordableCards || walletJasonMist !== null) && (
            <p className="paid-bingo-inline-error" role="alert">
              {cardCount > JASON_BINGO_MAX_CARDS
                ? `A round is limited to ${JASON_BINGO_MAX_CARDS} cards.`
                : cardCount > reserveAffordableCards
                  ? 'That order exceeds the House reserve available for Bingo.'
                  : walletJasonMist !== null && cardCount > walletAffordableCards
                    ? 'Your JASON balance does not cover that order.'
                    : 'Enter a whole number of cards from 1 to 100.'}
            </p>
          )}
          <button type="button" className="paid-bingo-buy-button" disabled={!canBuy} onClick={() => void buyCards()}>
            {submitting ? 'WAITING FOR WALLET' : <><LockKeyhole size={15} /> BUY {validCount ? cardCount : 'CARDS'} / {formatJason(requestedCost, 2)} JASON</>}
          </button>
          {purchaseBlockReasons.length > 0 && <p className="paid-bingo-block-reason">{purchaseBlockReasons[0]}</p>}
          <button type="button" className="paid-bingo-practice-button" onClick={onPractice}>
            Open no-wallet practice <ArrowLeft size={13} />
          </button>
          <p className="paid-bingo-gas-note">
            {walletGasMist === null
              ? 'Connect a wallet to check JASON and SUI gas balances.'
              : `SUI gas: ${formatSui(walletGasMist, 3)} SUI. ${walletGasMist < 100_000_000n ? 'Add at least 0.1 SUI before signing.' : 'Gas balance checked.'}`}
          </p>
        </section>

        <section className="paid-bingo-round-panel" aria-labelledby="paid-bingo-round-title">
          <div className="paid-bingo-panel-heading">
            <span className="paid-bingo-step">02 / SETTLE</span>
            <h3 id="paid-bingo-round-title">Your round</h3>
            <button type="button" onClick={() => void refresh()} disabled={loading || submitting} aria-label="Refresh Bingo round">
              <RefreshCw size={14} className={loading ? 'is-spinning' : ''} />
            </button>
          </div>
          {!round && (
            <div className="paid-bingo-empty-round">
              <div className="paid-bingo-empty-mark"><Ticket size={25} /></div>
              <strong>{address ? 'No card order found' : 'Connect your wallet'}</strong>
              <p>{address ? 'A confirmed order will appear here. The keeper, not the buyer, publishes the random cards and draw.' : 'Connect a wallet from the Casino header to see balances and recover this device’s Bingo round.'}</p>
            </div>
          )}
          {round?.phase === JASON_BINGO_PENDING_PHASE && (
            <div className="paid-bingo-pending-round" role="status" aria-live="polite">
              <div className="paid-bingo-pending-animation" aria-hidden="true"><i /><i /><i /><i /></div>
              <span className="paid-bingo-step">PURCHASE FINAL / RESULT HIDDEN</span>
              <strong>{round.cardCount} {round.cardCount === 1 ? 'card' : 'cards'} are locked in</strong>
              <p>The independent keeper will generate and publish your random card numbers and 20 calls with Sui randomness after purchase confirmation. The buyer cannot choose a draw or reroll a result.</p>
              <small>ROUND OBJECT / {shortObjectId(round.id)}</small>
            </div>
          )}
          {round?.phase === JASON_BINGO_SETTLED_PHASE && (
            <div className="paid-bingo-settled-round" data-testid="paid-bingo-verified-round">
              <div className="paid-bingo-result-banner">
                <span><Check size={14} /> MOVE RESULT VERIFIED</span>
                <strong>{totalWins ? `${totalWins} WINNING ${totalWins === 1 ? 'CARD' : 'CARDS'}` : 'NO WINNING CARDS'}</strong>
                <small>HOUSE ROUND {round.houseRound.toString()} · {round.cardCount} CARD{round.cardCount === 1 ? '' : 'S'}</small>
              </div>
              <div className="paid-bingo-draws" aria-label="Twenty confirmed drawn numbers">
                {round.draws.map((number, index) => <span key={`${number}-${index}`} className="is-drawn">{number}</span>)}
              </div>
              <div className="paid-bingo-card-nav">
                <strong>CARD {cardPage + 1} / {round.cardCount}</strong>
                <div>
                  <button type="button" aria-label="Previous Bingo card" disabled={cardPage <= 0} onClick={() => setCardPage((page) => Math.max(0, page - 1))}>←</button>
                  <button type="button" aria-label="Next Bingo card" disabled={cardPage >= round.cardCount - 1} onClick={() => setCardPage((page) => Math.min(round.cardCount - 1, page + 1))}>→</button>
                </div>
              </div>
              <div className="paid-bingo-card" aria-label={`Bingo card ${cardPage + 1}`}>
                {currentCardNumbers.map((number, index) => {
                  const hit = drawnNumbers.has(number);
                  return <span key={`${number}-${index}`} className={hit ? 'is-hit' : ''} aria-label={`${number}${hit ? ', drawn' : ''}`}>
                    {formatCardNumber(number)}
                  </span>;
                })}
              </div>
              <div className="paid-bingo-card-result">
                <span>{round.hits[cardPage]} / {JASON_BINGO_WIN_HITS} HITS TO WIN</span>
                <strong>{round.winningCards[cardPage] ? 'WINNER' : 'NO WIN'}</strong>
              </div>
              <div className="paid-bingo-settlement-metrics">
                <span><small>GROSS PAYOUT</small><b>{formatJason(round.payoutMist, 2)} JASON</b></span>
                <span><small>2.5% FEE</small><b>{formatJason(round.feeMist, 3)} JASON</b></span>
                <span><small>ROUND STAKE</small><b>{formatJason(round.stakeMist, 2)} JASON</b></span>
              </div>
              {hasUnclaimedPayout && (
                <button type="button" className="paid-bingo-claim-button" disabled={submitting || !networkMatches || !address || !sameAddress(round.player, address)} onClick={() => void claimPayout()}>
                  {submitting ? 'WAITING FOR WALLET' : `CLAIM ${formatJason(round.payoutMist, 2)} JASON`}
                </button>
              )}
              {round.payoutClaimed && <p className="paid-bingo-claimed"><Check size={13} /> Payout claimed to your wallet.</p>}
            </div>
          )}
          {round && <p className="paid-bingo-round-id">ROUND OBJECT / {shortObjectId(round.id)}</p>}
          {error && <p className="paid-bingo-error" role="alert">{error}</p>}
          {notice && <p className="paid-bingo-notice" role="status">{notice}</p>}
        </section>
      </div>

      <footer className="paid-bingo-proof-note">
        <ShieldCheck size={15} />
        <span>The 100-number cards, 20-number draw, hit counts, payout, and reserve are read back from the shared Move round before this screen shows a result.</span>
        <small>{JASON_BINGO_DRAW_COUNT} CALLS · {JASON_BINGO_POOL_SIZE} POOL · {formatJason(jasonBingoPayoutPerWinningCardMist(), 2)} JASON / WIN</small>
      </footer>
    </section>
  );
}
