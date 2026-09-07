import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  ArrowDown,
  BarChart3,
  CalendarDays,
  Check,
  CircleAlert,
  ChevronRight,
  Clock3,
  Filter,
  Gauge,
  Info,
  RefreshCw,
  Sparkles,
  Shield,
  SlidersHorizontal,
  WalletCards,
} from 'lucide-react';
import jasonBettingArt from '@assets/jason-betting-art-clean.png';
import { ConnectModal } from '@mysten/dapp-kit-react/ui';
import { useCurrentNetwork, useDAppKit, useWalletConnection } from '@mysten/dapp-kit-react';
import { Transaction } from '@mysten/sui/transactions';
import type { SuiClientTypes } from '@mysten/sui/client';
import { getUpcomingEspnFixtures, supportedSports } from '@/lib/espn';
import { jasonSportsConfig } from '@/lib/jason-sports-config';
import type { EspnFixture } from '@/types/jason-betting';

const refreshMs = 45_000;
const mainnet = 'mainnet';
const suiCoinType = '0x2::sui::SUI';
const sportsGasBudgetMist = 100_000_000n;
const sportsWindowMs = 7 * 24 * 60 * 60 * 1000;
const offerExpiryBufferMs = 60 * 1000;
const minimumFixtureLeadMs = 2 * 60 * 1000;

function formatFixtureDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(value));
}

function formatFixtureTime(value: string) {
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(new Date(value));
}

function shortenAddress(address: string) {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

function sportCardClass(sport: string) {
  return `betting-card-${sport.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`;
}

function parseTokenAmount(value: string, decimals: number): bigint | null {
  const normalized = value.trim();
  if (!new RegExp(`^\\d+(?:\\.\\d{0,${decimals}})?$`).test(normalized)) return null;
  const [whole, fraction = ''] = normalized.split('.');
  try {
    return BigInt(whole) * 10n ** BigInt(decimals) + BigInt(fraction.padEnd(decimals, '0') || 0);
  } catch {
    return null;
  }
}

function formatTokenAmount(amount: bigint, decimals: number, displayDecimals = 4) {
  const unit = 10n ** BigInt(decimals);
  const whole = amount / unit;
  const fraction = (amount % unit).toString().padStart(decimals, '0').slice(0, displayDecimals).padEnd(displayDecimals, '0');
  return `${whole.toString()}.${fraction}`;
}

function parseOddsBasisPoints(value: string): bigint | null {
  const normalized = value.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ''] = normalized.split('.');
  const oddsBps = BigInt(whole) * 10_000n + BigInt(fraction.padEnd(2, '0')) * 100n;
  return oddsBps >= 10_000n && oddsBps <= 100_000n ? oddsBps : null;
}

function textVector(value: string) {
  return Array.from(new TextEncoder().encode(value.slice(0, 255)));
}

function assertBuiltStakeAmount(transaction: Transaction, expected: bigint) {
  const data = transaction.getData() as unknown as {
    inputs?: Array<{ Pure?: { bytes?: string } }>;
    commands?: Array<{ SplitCoins?: { amounts?: Array<{ Input?: number }> } }>;
  };
  const splitCommand = data.commands?.find((command) => command.SplitCoins?.amounts?.length);
  const amountInputIndex = splitCommand?.SplitCoins?.amounts?.[0]?.Input;
  const encodedAmount = amountInputIndex === undefined ? undefined : data.inputs?.[amountInputIndex]?.Pure?.bytes;
  if (!encodedAmount) throw new Error('The wallet transaction did not contain a verifiable maker stake. No offer was sent.');
  const bytes = Uint8Array.from(atob(encodedAmount), (character) => character.charCodeAt(0));
  if (bytes.length !== 8) throw new Error('The wallet transaction maker stake was malformed. No offer was sent.');
  const actual = bytes.reduce((value, byte, index) => value + (BigInt(byte) << BigInt(index * 8)), 0n);
  if (actual !== expected) {
    throw new Error(`The wallet transaction amount changed from ${expected.toString()} to ${actual.toString()} base units. No offer was sent.`);
  }
}

function eventJson(event: unknown) {
  if (!event || typeof event !== 'object') return null;
  const value = event as {
    json?: unknown;
    parsedJson?: unknown;
    eventJson?: unknown;
    parsed?: unknown;
  };
  const json = value.json ?? value.parsedJson ?? value.eventJson ?? value.parsed;
  return json && typeof json === 'object' ? json as Record<string, unknown> : null;
}

function parseEventBigInt(value: unknown) {
  if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'bigint') return null;
  try {
    const parsed = BigInt(value);
    return parsed >= 0n ? parsed : null;
  } catch {
    return null;
  }
}

type SportsCoin = {
  objectId: string;
  balance: string;
};

async function listAllSportsCoins(
  client: { listCoins: (options: SuiClientTypes.ListCoinsOptions) => Promise<SuiClientTypes.ListCoinsResponse> },
  owner: string,
  coinType: string,
) {
  const coins: SportsCoin[] = [];
  let cursor: string | null = null;
  do {
    const page = await client.listCoins({ owner, coinType, limit: 50, cursor });
    coins.push(...page.objects.map((coin) => ({ objectId: coin.objectId, balance: coin.balance })));
    cursor = page.hasNextPage ? page.cursor : null;
    if (page.hasNextPage && !cursor) throw new Error('The wallet returned an incomplete coin page. No offer was built.');
  } while (cursor);
  return coins;
}

function TeamLogo({ src }: { src?: string }) {
  const [failed, setFailed] = useState(false);

  return (
    <span className={`betting-team-badge ${!src || failed ? 'betting-team-badge-empty' : ''}`} aria-hidden="true">
      {src && !failed ? <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} /> : <Shield size={14} strokeWidth={1.8} />}
    </span>
  );
}

function FixtureCard({ fixture, onSelect, selected }: { fixture: EspnFixture; onSelect: (fixture: EspnFixture) => void; selected: boolean }) {
  return (
    <article className={`betting-fixture-card ${sportCardClass(fixture.sport)} ${selected ? 'is-selected' : ''}`}>
      <div className="betting-card-glow" aria-hidden="true" />
      <div className="betting-card-topline flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="betting-sport-chip"><span className="betting-sport-mark">{fixture.sportLabel.slice(0, 3).toUpperCase()}</span>{fixture.sportLabel}</span>
          <span className="mono truncate text-[9px] text-[#73878b]">{fixture.leagueLabel}</span>
        </div>
        <span className="betting-live-pill"><span className="status-dot mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-[#ddff3f]" /> UPCOMING</span>
      </div>
      <div className="betting-fixture-teams betting-matchup mt-6">
        <span className="betting-fixture-date mono text-[9px] text-[#67c7ff]">{formatFixtureDate(fixture.startTime)} / {formatFixtureTime(fixture.startTime)}</span>
        <div className="betting-team-row">
          <TeamLogo src={fixture.awayLogo} />
          <h3 className="betting-fixture-team display mt-3 text-3xl leading-[.95] text-[#f7f8ff] sm:text-4xl">{fixture.away}</h3>
        </div>
        <div className="betting-match-divider my-2 flex items-center gap-3 text-[#73878b]"><span className="h-px w-8 bg-white/15" /><span className="mono text-[9px]">AT</span><span className="h-px flex-1 bg-white/15" /></div>
        <div className="betting-team-row">
          <TeamLogo src={fixture.homeLogo} />
          <h3 className="betting-fixture-team display text-3xl leading-[.95] text-[#f7f8ff] sm:text-4xl">{fixture.home}</h3>
        </div>
      </div>
      <div className="betting-card-meta mt-6 grid grid-cols-2 gap-3 border-y border-white/10 py-4">
        <div><span className="mono text-[8px] text-[#73878b]">VENUE</span><p className="mt-1 truncate text-xs text-[#d8daeb]">{fixture.venue || 'Venue TBA'}</p></div>
        <div><span className="mono text-[8px] text-[#73878b]">MARKET</span><p className="mt-1 text-xs text-[#ddff3f]">JASON P2P</p></div>
      </div>
      <button type="button" onClick={() => onSelect(fixture)} className="betting-card-action lime-button mt-5 flex w-full items-center justify-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.14em]" data-testid={`button-open-fixture-${fixture.id}`}>
        {selected ? 'In betslip' : 'Build P2P line'} <ArrowUpRight size={14} />
      </button>
    </article>
  );
}

type BetSelection = 'home' | 'away' | 'draw';

type BetslipProps = {
  fixture: EspnFixture | null;
  selection: BetSelection;
  setSelection: (selection: BetSelection) => void;
  odds: string;
  setOdds: (odds: string) => void;
  stake: string;
  setStake: (stake: string) => void;
  currency: 'SUI' | 'JASON';
  setCurrency: (currency: 'SUI' | 'JASON') => void;
  account?: { address: string } | null;
  notice: string;
  onStage: () => void;
  enabled: boolean;
  isSubmitting: boolean;
};

function Betslip({ fixture, selection, setSelection, odds, setOdds, stake, setStake, currency, setCurrency, account, notice, onStage, enabled, isSubmitting }: BetslipProps) {
  const decimalOdds = Number(odds);
  const makerStake = Number(stake);
  const validOdds = Number.isFinite(decimalOdds) && decimalOdds >= 1.01 && decimalOdds <= 10;
  const validStake = Number.isFinite(makerStake) && makerStake > 0;
  const takerStake = validOdds && validStake ? makerStake * (decimalOdds - 1) : 0;
  const matchedPot = validOdds && validStake ? makerStake + takerStake : 0;
  const projectedPayout = matchedPot * 0.975;
  const impliedProbability = validOdds ? (100 / decimalOdds).toFixed(1) : '—';
  const oddsError = odds && !validOdds;

  return (
    <aside className={`betting-betslip ${fixture ? 'has-selection' : 'is-empty'}`} aria-label="P2P betslip">
      <div className="betting-betslip-scanline" aria-hidden="true" />
      <div className="betting-betslip-header">
        <div>
          <div className="betting-slip-eyebrow"><span className="status-dot mr-2 inline-block h-1.5 w-1.5 rounded-full bg-[#ddff3f]" /> P2P CREATOR MODE</div>
          <h3 className="display mt-2 text-3xl text-[#f7f8ff]">BETSLIP<span className="text-[#ff2dbd]">.</span></h3>
        </div>
        <div className="betting-betslip-counter"><BarChart3 size={13} /> {fixture ? '01' : '00'} <span>LINE</span></div>
      </div>

      {!fixture ? (
        <div className="betting-betslip-empty">
          <div className="betting-betslip-empty-icon"><SlidersHorizontal size={22} /></div>
          <strong>Build your own line</strong>
          <p>Pick a fixture from the board. You choose the side, stake, and odds another wallet can accept.</p>
          <div className="betting-slip-hint"><ChevronRight size={13} /> Select any matchup to start</div>
        </div>
      ) : (
        <>
          <div className="betting-slip-matchup">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="mono text-[8px] text-[#67c7ff]">{fixture.leagueLabel} / {formatFixtureDate(fixture.startTime)}</span>
                <p className="mt-2 text-sm font-semibold leading-snug text-[#f7f8ff]">{fixture.away} <span className="text-[#73878b]">at</span> {fixture.home}</p>
              </div>
              <span className="betting-slip-live-tag">PRE</span>
            </div>
            <div className="mt-3 flex items-center gap-2 text-[10px] text-[#9eadaf]"><Clock3 size={12} className="text-[#67c7ff]" /> {formatFixtureTime(fixture.startTime)}</div>
          </div>

          <div className="betting-slip-block">
            <div className="betting-slip-label-row"><span>01 / YOUR PICK</span><span className="text-[#ddff3f]">WINNER</span></div>
            <div className="betting-pick-grid mt-2">
              {[
                ['away', fixture.away],
                ['draw', 'Draw'],
                ['home', fixture.home],
              ].map(([value, label]) => (
                <button key={value} type="button" onClick={() => setSelection(value as BetSelection)} className={`betting-pick betting-pick-compact ${selection === value ? 'is-selected' : ''}`}>
                  <span className="truncate">{label}</span>
                  {selection === value ? <Check size={14} /> : <span className="betting-pick-dot" />}
                </button>
              ))}
            </div>
          </div>

          <div className="betting-slip-block">
            <div className="betting-slip-label-row">
              <span>02 / YOUR ODDS</span>
              <span className="betting-custom-tag"><Gauge size={11} /> CUSTOM</span>
            </div>
            <div className="betting-odds-input-wrap mt-2">
              <input value={odds} onChange={(event) => setOdds(event.target.value)} type="number" min="1.01" max="10" step="0.01" inputMode="decimal" aria-label="Your custom decimal odds" className="betting-odds-input" />
              <span className="betting-odds-suffix">DECIMAL</span>
            </div>
            <p className={`betting-input-note mt-2 ${oddsError ? 'is-error' : ''}`}>
              {oddsError ? 'Use a decimal price between 1.01 and 10.00.' : `You set the price. Implied probability: ${impliedProbability}%`}
            </p>
            <div className="betting-quick-odds mt-3">
              {['1.50', '1.80', '2.00', '2.50'].map((quickOdds) => <button key={quickOdds} type="button" onClick={() => setOdds(quickOdds)} className={odds === quickOdds ? 'is-active' : ''}>{quickOdds}x</button>)}
            </div>
          </div>

          <div className="betting-slip-block">
            <div className="betting-slip-label-row"><span>03 / YOUR STAKE</span><span className="text-[#9eadaf]">MAKER</span></div>
            <div className="betting-stake-row mt-2">
              <input value={stake} onChange={(event) => setStake(event.target.value)} type="number" min="0.001" step="0.001" inputMode="decimal" aria-label="Your maker stake" className="betting-stake-input" />
              <div className="betting-currency-toggle">{(['SUI', 'JASON'] as const).map((asset) => <button key={asset} type="button" onClick={() => setCurrency(asset)} className={currency === asset ? 'is-selected' : ''}>{asset}</button>)}</div>
            </div>
          </div>

          <div className="betting-slip-math">
            <div><span>Taker stake required</span><strong>{takerStake.toFixed(3)} {currency}</strong></div>
            <div><span>Matched pot</span><strong>{matchedPot.toFixed(3)} {currency}</strong></div>
            <div className="is-highlight"><span>Projected payout after 2.5%</span><strong>{projectedPayout.toFixed(3)} {currency}</strong></div>
          </div>

          <div className="betting-slip-disclaimer"><Info size={13} /><span>No house line. Your custom odds become the terms another wallet accepts on-chain.</span></div>
           <button type="button" onClick={onStage} disabled={!validOdds || !validStake || isSubmitting} className="lime-button betting-slip-submit mt-4 flex w-full items-center justify-center gap-2 px-4 py-4 text-[10px] font-bold uppercase tracking-[.14em]">
             {isSubmitting ? 'Waiting for confirmation' : account ? 'Publish this P2P offer' : 'Connect wallet to continue'} <WalletCards size={15} />
          </button>
          {!enabled && <p className="betting-slip-readonly mt-3"><Shield size={12} /> Live signing is safety-locked until the JASON sports rail is verified.</p>}
          {notice && <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-[#ffdf5d]" role="status"><CircleAlert size={14} className="mt-0.5 shrink-0" />{notice}</p>}
        </>
      )}
    </aside>
  );
}

export default function JasonBetting() {
  const dAppKit = useDAppKit();
  const connection = useWalletConnection();
  const network = useCurrentNetwork();
  const account = connection.account;
  const [fixtures, setFixtures] = useState<EspnFixture[]>([]);
  const [activeSport, setActiveSport] = useState('All sports');
  const [selectedFixture, setSelectedFixture] = useState<EspnFixture | null>(null);
  const [selection, setSelection] = useState<BetSelection>('home');
  const [stake, setStake] = useState('0.10');
  const [odds, setOdds] = useState('1.80');
  const [currency, setCurrency] = useState<'SUI' | 'JASON'>('SUI');
  const [walletPickerOpen, setWalletPickerOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [feedNote, setFeedNote] = useState('');
  const [notice, setNotice] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const requestRef = useRef<AbortController | null>(null);
  const walletModalRef = useRef<HTMLElement | null>(null);
  const submittingRef = useRef(false);

  const loadFixtures = async (background = false) => {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    if (background) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const result = await getUpcomingEspnFixtures(controller.signal);
      setFixtures(result.fixtures);
      setFeedNote(result.failedFeeds ? `${result.failedFeeds} of ${result.feedCount} ESPN league feeds were unavailable. Showing every successful live feed.` : 'All connected ESPN league feeds are responding.');
    } catch (loadError) {
      if ((loadError as Error).name !== 'AbortError') setError('Could not connect to ESPN. Check your connection and retry the fixture feed.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void loadFixtures();
    const interval = window.setInterval(() => void loadFixtures(true), refreshMs);
    return () => {
      window.clearInterval(interval);
      requestRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (account) setWalletPickerOpen(false);
  }, [account]);

  useEffect(() => {
    const modal = walletModalRef.current;
    if (!modal) return;
    const handleClosed = () => setWalletPickerOpen(false);
    modal.addEventListener('closed', handleClosed);
    return () => modal.removeEventListener('closed', handleClosed);
  }, []);

  const sports = useMemo(() => ['All sports', ...supportedSports], []);
  const visibleFixtures = useMemo(() => activeSport === 'All sports' ? fixtures : fixtures.filter((fixture) => fixture.sportLabel === activeSport), [activeSport, fixtures]);
  const isMainnet = network === mainnet;

  const selectFixture = (fixture: EspnFixture) => {
    setSelectedFixture(fixture);
    setSelection('home');
    setNotice('');
  };

  const stageOffer = async () => {
    if (!account) {
      setWalletPickerOpen(true);
      setNotice('Connect a Sui wallet before staging a JASON P2P offer.');
      return;
    }
    if (!isMainnet) {
      setNotice('JASON sports settlement is mainnet-only. Switch the connected wallet to Sui Mainnet.');
      return;
    }
    if (!jasonSportsConfig.enabled) {
      setNotice(jasonSportsConfig.error || 'The JASON sports settlement contract is not ready. No wallet transaction was created.');
      return;
    }
    if (!selectedFixture) {
      setNotice('Choose a fixture before publishing an offer.');
      return;
    }
    if (submittingRef.current) return;

    const oddsBps = parseOddsBasisPoints(odds);
    const assetDecimals = currency === 'SUI' ? 9 : 6;
    const makerStake = parseTokenAmount(stake, assetDecimals);
    if (oddsBps === null) {
      setNotice('Use decimal odds between 1.01 and 10.00 with at most two decimal places.');
      return;
    }
    if (makerStake === null || makerStake <= 0n) {
      setNotice(`Enter a positive ${currency} maker stake with at most ${assetDecimals} decimal places.`);
      return;
    }

    const nowMs = Date.now();
    const matchStartMs = Date.parse(selectedFixture.startTime);
    if (!Number.isFinite(matchStartMs) || matchStartMs <= nowMs + minimumFixtureLeadMs) {
      setNotice('This fixture starts too soon or has an invalid start time. Refresh the ESPN board and choose a future fixture.');
      return;
    }
    if (matchStartMs > nowMs + sportsWindowMs) {
      setNotice('This fixture is outside the live seven-day offer window. Refresh the ESPN board before trying again.');
      return;
    }
    const expiresAtMs = Math.min(matchStartMs - offerExpiryBufferMs, nowMs + 24 * 60 * 60 * 1000);
    if (expiresAtMs <= nowMs || expiresAtMs > matchStartMs) {
      setNotice('This fixture cannot receive a safe offer deadline. Refresh the fixture board and try again.');
      return;
    }

    const oddsDelta = oddsBps - 10_000n;
    const takerNumerator = makerStake * oddsDelta;
    if (takerNumerator % 10_000n !== 0n) {
      setNotice(`This stake and odds pair does not produce a whole ${currency} base-unit taker amount. Adjust the stake or odds slightly.`);
      return;
    }
    const takerStake = takerNumerator / 10_000n;
    if (takerStake <= 0n) {
      setNotice('The calculated taker stake must be positive. Increase the maker stake or odds.');
      return;
    }

    const prediction = selection === 'home' ? 0 : selection === 'away' ? 1 : 2;
    const client = dAppKit.getClient(mainnet);
    submittingRef.current = true;
    setIsSubmitting(true);
    setNotice(`Preparing wallet approval for exactly ${formatTokenAmount(makerStake, assetDecimals, 6)} ${currency}.`);

    try {
      const freshSuiBalance = BigInt((await client.getBalance({ owner: account.address, coinType: suiCoinType })).balance.balance);
      if (freshSuiBalance < sportsGasBudgetMist) {
        throw new Error(`Keep at least ${formatTokenAmount(sportsGasBudgetMist, 9, 3)} SUI in the wallet for sports offer gas.`);
      }
      if (currency === 'SUI' && freshSuiBalance < makerStake + sportsGasBudgetMist) {
        throw new Error(`This SUI offer leaves less than ${formatTokenAmount(sportsGasBudgetMist, 9, 3)} SUI for gas. Choose a smaller maker stake.`);
      }

      const tx = new Transaction();
      tx.setGasBudget(sportsGasBudgetMist);
      let makerCoin;

      if (currency === 'SUI') {
        [makerCoin] = tx.splitCoins(tx.gas, [makerStake]);
      } else {
        const coins = await listAllSportsCoins(client, account.address, jasonSportsConfig.jasonCoinType);
        const sortedCoins = [...coins].sort((left, right) => {
          const difference = BigInt(right.balance) - BigInt(left.balance);
          return difference > 0n ? 1 : difference < 0n ? -1 : 0;
        });
        const selectedCoins: SportsCoin[] = [];
        let selectedBalance = 0n;
        for (const coin of sortedCoins) {
          selectedCoins.push(coin);
          selectedBalance += BigInt(coin.balance);
          if (selectedBalance >= makerStake) break;
        }
        if (selectedBalance < makerStake) {
          throw new Error(`The connected wallet has ${formatTokenAmount(selectedBalance, 6, 6)} JASON, below the exact ${formatTokenAmount(makerStake, 6, 6)} JASON maker stake.`);
        }
        if (!selectedCoins.length) throw new Error('No JASON coins were found in the connected wallet.');
        const primary = tx.object(selectedCoins[0].objectId);
        const sources = selectedCoins.slice(1).map((coin) => tx.object(coin.objectId));
        if (sources.length) tx.mergeCoins(primary, sources);
        [makerCoin] = tx.splitCoins(primary, [makerStake]);
      }
      tx.setSender(account.address);
      assertBuiltStakeAmount(tx, makerStake);

      tx.moveCall({
        // Jason's own sports package uses the same safe generic Coin<T> PTB
        // pattern as the reference transaction, but remains the live target.
        target: `${jasonSportsConfig.packageId}::sports::create_offer`,
        typeArguments: [currency === 'SUI' ? suiCoinType : jasonSportsConfig.jasonCoinType],
        arguments: [
          tx.pure.vector('u8', textVector(selectedFixture.id)),
           tx.pure.vector('u8', textVector(selectedFixture.name)),
           tx.pure.vector('u8', textVector(selectedFixture.home)),
           tx.pure.vector('u8', textVector(selectedFixture.away)),
           tx.pure.vector('u8', textVector(selectedFixture.leagueLabel)),
           tx.pure.vector('u8', textVector(selectedFixture.sportLabel)),
           tx.pure.vector('u8', textVector('match_winner')),
           tx.pure.u8(prediction),
           tx.pure.u64(oddsBps),
           tx.pure.u64(BigInt(matchStartMs)),
           tx.pure.u64(BigInt(expiresAtMs)),
           tx.pure.u64(takerStake),
           makerCoin,
          tx.object('0x6'),
        ],
      });

      // Build against the same live mainnet client used for balance checks
      // before handing the PTB to the wallet. `toJSON({ client })` preserves
      // unresolved object inputs in SDK v2; some wallet extensions then try to
      // infer Coin<T>/Clock types themselves and reject them as "invalid
      // datatype". Building to BCS resolves every object reference first.
      const resolvedTransaction = Transaction.from(await tx.build({ client }));
      // Pass a string so dApp Kit does not serialize this transaction a second
      // time with its own client. The BCS round-trip above has already
      // resolved every owned/shared object reference, including Coin<JASON>.
      const resolvedTransactionJson = await resolvedTransaction.toJSON();
      const result = await dAppKit.signAndExecuteTransaction({ transaction: resolvedTransactionJson });
      if ('FailedTransaction' in result) {
        throw new Error(result.FailedTransaction?.status.error?.message || 'Sui rejected the sports offer transaction.');
      }
      const digest = result.Transaction.digest;
      const confirmationResult = await client.waitForTransaction({
        digest,
        include: { events: true },
      });
      if (!('Transaction' in confirmationResult) || !confirmationResult.Transaction) {
        throw new Error(`Transaction ${digest} did not return a final status.`);
      }
      const confirmedEvents = confirmationResult.Transaction.events || [];
      const createdEvent = confirmedEvents.find((event) => event.eventType.endsWith('::OfferCreatedEvent'));
      const createdData = createdEvent ? eventJson(createdEvent) : null;
      if (!createdData) throw new Error(`Transaction ${digest} confirmed without Jason's OfferCreatedEvent.`);
      const createdMakerStake = parseEventBigInt(createdData.maker_stake);
      const createdTakerStake = parseEventBigInt(createdData.taker_stake);
      const createdOddsBps = parseEventBigInt(createdData.odds_bps);
      if (createdData.offer_id === undefined || createdData.offer_id === null || createdMakerStake !== makerStake || createdTakerStake !== takerStake || createdOddsBps !== oddsBps) {
        throw new Error(`Transaction ${digest} returned an OfferCreatedEvent that does not match the requested terms.`);
      }
      setNotice(`Offer confirmed on-chain. Digest ${digest.slice(0, 10)}…${digest.slice(-6)} · creator stake ${formatTokenAmount(makerStake, assetDecimals, 6)} ${currency}.`);
    } catch (submitError) {
      setNotice(submitError instanceof Error ? submitError.message : 'The sports offer transaction did not complete.');
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const changeWallet = async () => {
    try {
      await dAppKit.disconnectWallet();
    } catch (error) {
      console.warn('Wallet disconnect was not acknowledged by the wallet extension.', error);
    } finally {
      setWalletPickerOpen(true);
      setNotice('Select the wallet and account you want this betting desk to use.');
    }
  };

  return (
    <main className="betting-page min-h-screen bg-[#050817] text-[#f7f8ff]">
      <section className="betting-art-frame" aria-label="JASON sports betting desk">
        <img className="betting-artwork" src={jasonBettingArt} alt="" aria-hidden="true" />
        <button type="button" onClick={() => account ? void changeWallet() : setWalletPickerOpen(true)} className="betting-art-wallet-hotspot inline-flex items-center justify-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.1em]" data-testid="button-betting-connect" aria-label={account ? `Change wallet ${shortenAddress(account.address)}` : 'Connect wallet'}>
          <WalletCards size={14} />
          <span>{account ? shortenAddress(account.address) : 'Connect wallet'}</span>
        </button>
        <ConnectModal ref={(element) => { walletModalRef.current = element; }} open={walletPickerOpen && !account} />
        <div className="betting-art-panel">
          <div className="betting-panel-intro">
            <div className="flex flex-wrap items-center gap-2"><span className="betting-kicker"><span className="status-dot mr-2 inline-block h-1.5 w-1.5 rounded-full bg-[#ddff3f]" /> ESPN fixtures</span><span className="mono text-[9px] text-[#73878b]">JASON / P2P SPORTS BOARD</span></div>
          </div>

      <section id="fixtures" className="betting-panel-section scroll-mt-24 pb-8">
        <div className="betting-section-head">
           <div><span className="mono text-[9px] text-[#ff2dbd]">01 / LIVE FIXTURES</span><h2 className="display mt-3 text-5xl text-[#f7f8ff] sm:text-7xl">THE BOARD</h2><p className="betting-section-subtitle mt-3">Find a matchup, name your price, let the other side come to you.</p></div>
          <div className="flex items-center gap-3"><span className="hidden mono text-[9px] text-[#73878b] sm:inline">{fixtures.length} upcoming / 7 day window</span><button type="button" onClick={() => void loadFixtures(true)} className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]" disabled={refreshing}><RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} /> Refresh</button></div>
        </div>
        <div className="betting-filter-row mt-8"><Filter size={15} className="text-[#73878b]" />{sports.map((sport) => <button key={sport} type="button" onClick={() => setActiveSport(sport)} className={`betting-filter ${activeSport === sport ? 'is-active' : ''}`}>{sport}</button>)}</div>
        <div className="betting-board-layout mt-8">
          <div className="betting-board-feed">
            {feedNote && <p className="flex items-center gap-2 text-[11px] text-[#73878b]"><Check size={13} className="text-[#ddff3f]" /> {feedNote}</p>}
            {error && <div className="betting-state betting-state-error mt-5"><CircleAlert size={20} className="text-[#ff6955]" /><div><strong>Fixture feed offline</strong><p>{error}</p></div><button type="button" onClick={() => void loadFixtures()} className="outline-button ml-auto px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]">Retry</button></div>}
            {loading && <div className="grid gap-4 pt-5 md:grid-cols-2 xl:grid-cols-3">{[1, 2, 3].map((item) => <div key={item} className="betting-skeleton" />)}</div>}
            {!loading && !error && visibleFixtures.length === 0 && <div className="betting-state mt-5"><CalendarDays size={22} className="text-[#67c7ff]" /><div><strong>No upcoming {activeSport === 'All sports' ? '' : activeSport.toLowerCase()} fixtures in the feed.</strong><p>Try another sport or refresh the live ESPN schedule window.</p></div></div>}
            {!loading && visibleFixtures.length > 0 && <div className="betting-fixtures-grid grid gap-4 pt-5 md:grid-cols-2 xl:grid-cols-3">{visibleFixtures.map((fixture) => <FixtureCard key={fixture.id} fixture={fixture} onSelect={selectFixture} selected={selectedFixture?.id === fixture.id} />)}</div>}
          </div>
           <Betslip fixture={selectedFixture} selection={selection} setSelection={setSelection} odds={odds} setOdds={setOdds} stake={stake} setStake={setStake} currency={currency} setCurrency={setCurrency} account={account} notice={notice} onStage={() => void stageOffer()} enabled={jasonSportsConfig.enabled} isSubmitting={isSubmitting} />
        </div>
      </section>

       <div className="betting-board-divider" role="separator"><span className="betting-board-divider-line" /><span className="betting-board-divider-label"><ArrowDown size={13} /> Scroll down for community offers</span><span className="betting-board-divider-line" /></div>

       <section id="offers" className="betting-offers-section betting-panel-section scroll-mt-24 pb-8">
         <div className="betting-section-head">
           <div><span className="mono text-[9px] text-[#ff2dbd]">02 / OPEN COMMUNITY OFFERS</span><h2 className="display mt-3 text-5xl text-[#f7f8ff]">TAKE A SIDE.<br /><span className="text-[#ddff3f]">SET THE TERMS.</span></h2></div>
           <span className="mono text-[9px] text-[#73878b]">P2P / WALLET TO WALLET</span>
         </div>
         <div className="betting-offers-layout mt-8">
           <div className="betting-offer-empty">
             <div className="betting-offer-empty-mark"><WalletCards size={24} className="text-[#67c7ff]" /></div>
             <div><span className="mono text-[9px] text-[#67c7ff]">OPEN OFFERS</span><h3 className="display mt-3 text-3xl text-[#f7f8ff]">{jasonSportsConfig.enabled ? 'No open offers yet.' : 'Offers are not live yet.'}</h3><p className="mt-3 max-w-xl text-sm leading-relaxed text-[#9eadaf]">{jasonSportsConfig.enabled ? 'When another JASON user creates a fixture offer, it will appear here for you to review and accept.' : 'The fixture feed is live, but the JASON sports settlement contract still needs to be published and configured before users can create or accept funded offers.'}</p></div>
             <button type="button" disabled={!jasonSportsConfig.enabled || visibleFixtures.length === 0} onClick={() => setSelectedFixture(visibleFixtures[0] ?? null)} className="outline-button mt-6 inline-flex items-center justify-center gap-2 px-4 py-3 text-[10px] font-bold uppercase tracking-[.14em]">{jasonSportsConfig.enabled ? 'Create an offer' : 'Create offer unavailable'} <ArrowUpRight size={14} /></button>
           </div>
           <div className="betting-offer-steps">
             <span className="mono text-[9px] text-[#ddff3f]">HOW P2P ACCEPTANCE WORKS</span>
             <ol className="mt-5">
               <li><strong>01</strong><span>Choose a fixture and set your pick, odds, stake, and asset.</span></li>
               <li><strong>02</strong><span>Publish a wallet-signed offer for another JASON user to review.</span></li>
               <li><strong>03</strong><span>The other user accepts the exact terms in their wallet.</span></li>
             </ol>
           </div>
         </div>
       </section>

      <section className="betting-market-strip border-y border-white/10">
        <div className="betting-panel-section grid gap-8 py-8 lg:grid-cols-[1fr_auto] lg:items-center">
           <div><span className="mono text-[9px] text-[#67c7ff]">03 / JASON P2P MARKETS</span><h2 className="display mt-3 text-5xl text-[#f7f8ff]">YOUR CALL.<br /><span className="text-[#ff2dbd]">YOUR TERMS.</span></h2><p className="mt-5 max-w-xl text-sm leading-relaxed text-[#9eadaf]">This desk is connected to the real fixture feed, but no sports offer is invented here. The separate JASON sports contract supports native SUI and JASON escrow; the wallet flow stays safely read-only until its published mainnet package is configured.</p></div>
          <div className="betting-market-status"><Sparkles size={24} className="text-[#ddff3f]" /><div><span className="mono text-[9px] text-[#ddff3f]">MARKET STATUS</span><strong className="mt-2 block text-2xl text-[#f7f8ff]">{jasonSportsConfig.enabled ? 'Mainnet rail configured' : 'Contract publish required'}</strong><span className="mt-2 block text-xs leading-relaxed text-[#9eadaf]">{jasonSportsConfig.enabled ? 'JASON sports package detected / verify ABI before signing' : '0 live sports offers / no funds at risk'}</span></div></div>
        </div>
      </section>
        </div>
      </section>

    </main>
  );
}