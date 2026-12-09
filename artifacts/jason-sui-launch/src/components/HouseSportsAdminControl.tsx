import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, ShieldCheck, SlidersHorizontal, WalletCards } from 'lucide-react';
import { useCurrentNetwork, useDAppKit, useWalletConnection } from '@mysten/dapp-kit-react';
import { Transaction } from '@mysten/sui/transactions';
import { jasonSportsConfig } from '@/lib/jason-sports-config';
import { getWalletReadClient } from '@/lib/dapp-kit';
import type { HouseSportsBoard, SportsMarketType } from '@/types/jason-betting';

const ADMIN_GAS_BUDGET = 100_000_000;
const SUI_COIN_TYPE = '0x2::sui::SUI';
const encoder = new TextEncoder();

function textBytes(value: string) {
  return Array.from(encoder.encode(value.trim()));
}

function formatBaseUnits(raw: string, decimals: number) {
  try {
    const value = BigInt(raw);
    const scale = 10n ** BigInt(decimals);
    const whole = value / scale;
    const frac = (value % scale).toString().padStart(decimals, '0').slice(0, 4).replace(/0+$/, '');
    return frac ? `${whole.toLocaleString('en-US')}.${frac}` : whole.toLocaleString('en-US');
  } catch {
    return '0';
  }
}

function formatLimitInput(raw: string, decimals: number) {
  try {
    const value = BigInt(raw);
    const whole = value / 10n ** BigInt(decimals);
    const fraction = (value % 10n ** BigInt(decimals))
      .toString()
      .padStart(decimals, '0')
      .replace(/0+$/, '');
    return fraction ? `${whole.toString()}.${fraction}` : whole.toString();
  } catch {
    return '';
  }
}

export function HouseSportsAdminControl() {
  const dAppKit = useDAppKit();
  const connection = useWalletConnection();
  const network = useCurrentNetwork();
  const account = connection.account;

  const [board, setBoard] = useState<HouseSportsBoard | null>(null);
  const [loading, setLoading] = useState(true);
  const [adminCapId, setAdminCapId] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [limitInputs, setLimitInputs] = useState({
    SUI: { maxBet: '', maxLiability: '' },
    JASON: { maxBet: '', maxLiability: '' },
  });

  // New/update HouseMarketLine form fields
  const [eventId, setEventId] = useState('');
  const [homeTeam, setHomeTeam] = useState('');
  const [awayTeam, setAwayTeam] = useState('');
  const [leagueName, setLeagueName] = useState('');
  const [sportName, setSportName] = useState('soccer');
  const [marketType, setMarketType] = useState<SportsMarketType>('match_winner');
  const [selection, setSelection] = useState('0');
  const [oddsDecimal, setOddsDecimal] = useState('1.85');
  const [matchStartIso, setMatchStartIso] = useState('');

  const refreshBoard = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}api/sports/house-board`, { cache: 'no-store' });
      const payload = await response.json() as Partial<HouseSportsBoard>;
      setBoard({
        configured: payload.configured === true,
        bookId: payload.bookId || null,
        bookPaused: payload.bookPaused !== false,
        lines: Array.isArray(payload.lines) ? payload.lines : [],
        banks: payload.banks || { SUI: null, JASON: null },
      });
    } catch {
      setBoard(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const checkAdminCap = useCallback(async () => {
    if (!account?.address || !jasonSportsConfig.packageId || !jasonSportsConfig.houseAdminVerified) {
      setAdminCapId('');
      return;
    }
    try {
      const client = getWalletReadClient('mainnet');
      const expectedType = `${jasonSportsConfig.packageId}::sports::AdminCap`;
      const owned = await client.listOwnedObjects({
        owner: account.address,
        type: expectedType,
      });
      setAdminCapId(owned.objects[0]?.objectId || '');
    } catch {
      setAdminCapId('');
    }
  }, [account?.address]);

  useEffect(() => {
    void refreshBoard();
  }, [refreshBoard]);

  useEffect(() => {
    if (!board) return;
    setLimitInputs({
      SUI: {
        maxBet: board.banks.SUI ? formatLimitInput(board.banks.SUI.maxBet, 9) : '',
        maxLiability: board.banks.SUI ? formatLimitInput(board.banks.SUI.maxLiability, 9) : '',
      },
      JASON: {
        maxBet: board.banks.JASON ? formatLimitInput(board.banks.JASON.maxBet, 6) : '',
        maxLiability: board.banks.JASON ? formatLimitInput(board.banks.JASON.maxLiability, 6) : '',
      },
    });
  }, [board]);

  useEffect(() => {
    void checkAdminCap();
  }, [checkAdminCap]);

  const signAdminTx = async (buildFn: (tx: Transaction, capId: string) => void, successLabel: string) => {
    if (!jasonSportsConfig.houseAdminVerified) {
      setStatusMessage('Sportsbook House controls are locked until a package with the AdminCap ABI passes controlled testnet verification.');
      return;
    }
    if (!account) {
      setStatusMessage('Connect the operator Sui wallet first.');
      return;
    }
    if (network !== 'mainnet') {
      setStatusMessage('Switch the connected wallet to Sui Mainnet.');
      return;
    }
    if (!adminCapId) {
      setStatusMessage('Connected wallet does not own the verified sportsbook AdminCap. Action blocked.');
      return;
    }
    if (!jasonSportsConfig.houseMarketBookId) {
      setStatusMessage('HouseMarketBook object ID is not configured yet.');
      return;
    }
    setSubmitting(true);
    setStatusMessage('Building and simulating the exact sportsbook admin transaction…');
    try {
      const tx = new Transaction();
      tx.setSender(account.address);
      tx.setGasBudget(ADMIN_GAS_BUDGET);
      buildFn(tx, adminCapId);
      const client = dAppKit.getClient('mainnet');
      const resolvedBytes = await tx.build({ client });
      const simulation = await client.simulateTransaction({
        transaction: resolvedBytes,
        include: { effects: true },
      });
      if ('FailedTransaction' in simulation) {
        throw new Error(simulation.FailedTransaction?.status.error?.message || 'The exact sportsbook admin action failed mainnet simulation.');
      }
      if (!('Transaction' in simulation) || !simulation.Transaction) {
        throw new Error('Mainnet simulation returned no transaction result. No wallet approval was requested.');
      }
      const simulationEffects = simulation.Transaction.effects as unknown as {
        status?: { success?: boolean; error?: string };
      };
      if (!simulationEffects.status?.success) {
        throw new Error(simulationEffects.status?.error || 'The sportsbook admin action did not pass mainnet simulation.');
      }
      const transactionJson = await Transaction.from(resolvedBytes).toJSON();
      setStatusMessage('Simulation passed. Waiting for the operator wallet to approve the exact admin action…');
      const result = await dAppKit.signAndExecuteTransaction({ transaction: transactionJson });
      if ('FailedTransaction' in result) {
        throw new Error(result.FailedTransaction?.status.error?.message || 'Transaction failed.');
      }
      setStatusMessage(`${successLabel} Digest: ${result.Transaction.digest.slice(0, 10)}…`);
      await refreshBoard();
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : 'Admin transaction failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleBookPause = () => {
    if (!board?.bookId) return;
    const nextPaused = !board.bookPaused;
    void signAdminTx((tx, capId) => {
      tx.moveCall({
        target: `${jasonSportsConfig.packageId}::sports::set_house_market_book_paused`,
        arguments: [tx.object(capId), tx.object(board.bookId!), tx.pure.bool(nextPaused)],
      });
    }, nextPaused ? 'HouseMarketBook paused.' : 'HouseMarketBook unpaused.');
  };

  const handleToggleBankPause = (asset: 'SUI' | 'JASON') => {
    const bank = board?.banks[asset];
    if (!bank) return;
    const nextPaused = !bank.paused;
    const coinType = asset === 'SUI' ? SUI_COIN_TYPE : jasonSportsConfig.jasonCoinType;
    void signAdminTx((tx, capId) => {
      tx.moveCall({
        target: `${jasonSportsConfig.packageId}::sports::set_house_bank_paused`,
        typeArguments: [coinType],
        arguments: [tx.object(capId), tx.object(bank.bankId), tx.pure.bool(nextPaused)],
      });
    }, `${asset} HouseBank ${nextPaused ? 'paused' : 'unpaused'}.`);
  };

  const handleUpsertLine = (event: React.FormEvent) => {
    event.preventDefault();
    if (!board?.bookId) {
      setStatusMessage('HouseMarketBook is not configured on-chain yet.');
      return;
    }
    const oddsBps = Math.round(Number(oddsDecimal) * 10_000);
    const matchStartMs = Date.parse(matchStartIso);
    if (!eventId.trim() || !homeTeam.trim() || !awayTeam.trim() || !Number.isFinite(matchStartMs)) {
      setStatusMessage('Fill in Event ID, Home Team, Away Team, and a valid ISO kickoff time.');
      return;
    }
    if (!Number.isFinite(oddsBps) || oddsBps < 10_100 || oddsBps > 100_000) {
      setStatusMessage('Odds must be between 1.01 and 10.00.');
      return;
    }
    const expiresAtMs = matchStartMs - 15 * 60 * 1000;
    const eventName = `${awayTeam.trim()} at ${homeTeam.trim()}`;
    void signAdminTx((tx, capId) => {
      tx.moveCall({
        target: `${jasonSportsConfig.packageId}::sports::set_house_market_line`,
        arguments: [
          tx.object(capId),
          tx.object(board.bookId!),
          tx.pure.vector('u8', textBytes(eventId)),
          tx.pure.vector('u8', textBytes(eventName)),
          tx.pure.vector('u8', textBytes(homeTeam)),
          tx.pure.vector('u8', textBytes(awayTeam)),
          tx.pure.vector('u8', textBytes(leagueName || 'Featured')),
          tx.pure.vector('u8', textBytes(sportName)),
          tx.pure.vector('u8', textBytes(marketType)),
          tx.pure.u8(Number(selection)),
          tx.pure.u64(BigInt(oddsBps)),
          tx.pure.u64(BigInt(matchStartMs)),
          tx.pure.u64(BigInt(expiresAtMs)),
          tx.pure.bool(true),
        ],
      });
    }, 'House market line submitted.');
  };

  return (
    <section className="panel mt-8 p-6" aria-label="House Sportsbook Admin Controls">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <span className="mono text-[10px] uppercase tracking-[.16em] text-[#67c7ff]">SPORTSBOOK OPERATOR DESK</span>
          <h2 className="display mt-1 text-2xl text-[#f7f8ff]">HOUSE BOOK &amp; BANKROLL LIMITS</h2>
        </div>
        <div className="flex items-center gap-2">
          <span className="mono text-[10px] text-[#9eadaf]">
            {jasonSportsConfig.houseAdminVerified
              ? adminCapId ? `AdminCap ${adminCapId.slice(0, 8)}…` : 'AdminCap not detected'
              : 'House ABI not verified'}
          </span>
          <button
            type="button"
            onClick={() => void refreshBoard()}
            disabled={loading}
            className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[10px] font-bold uppercase tracking-[.12em]"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-3">
        <div className="border border-white/10 bg-black/30 p-4">
          <span className="mono text-[10px] text-[#73878b]">HOUSE MARKET BOOK</span>
          <strong className="mt-2 block text-lg text-[#f7f8ff]">
            {board?.configured ? (board.bookPaused ? 'PAUSED' : 'ACTIVE') : 'NOT CONFIGURED'}
          </strong>
          <p className="mt-1 text-xs text-[#9eadaf]">
            {board?.configured ? `${board.lines.length} active lines listed` : 'Set VITE_JASON_SPORTS_HOUSE_MARKET_BOOK_ID after v2 publish.'}
          </p>
          {board?.configured && (
            <button
              type="button"
              onClick={handleToggleBookPause}
              disabled={!adminCapId || submitting}
              className="outline-button mt-3 px-3 py-2 text-[10px] font-bold uppercase tracking-[.12em]"
            >
              {board.bookPaused ? 'Unpause Book' : 'Pause Book'}
            </button>
          )}
        </div>

        {(['SUI', 'JASON'] as const).map((asset) => {
          const bank = board?.banks[asset];
          const decimals = asset === 'SUI' ? 9 : 6;
          return (
            <div key={asset} className="border border-white/10 bg-black/30 p-4">
              <span className="mono text-[10px] text-[#73878b]">{asset} HOUSE BANK</span>
              <strong className="mt-2 block text-lg text-[#f7f8ff]">
                {bank ? `${formatBaseUnits(bank.availableLiquidity, decimals)} ${asset}` : 'NOT CONFIGURED'}
              </strong>
              <p className="mt-1 text-xs text-[#9eadaf]">
                {bank
                  ? `Locked: ${formatBaseUnits(bank.lockedLiability, decimals)} · Max Bet: ${formatBaseUnits(bank.maxBet, decimals)} · Max Liability: ${formatBaseUnits(bank.maxLiability, decimals)} · ${bank.paused ? 'PAUSED' : 'LIVE'}`
                  : `Configure ${asset} HouseBank ID to manage limits.`}
              </p>
              {bank && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <label className="text-[10px] text-[#9eadaf]">
                    Max bet ({asset})
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label={`${asset} max bet`}
                      value={limitInputs[asset].maxBet}
                      disabled
                      className="mt-1 w-full border border-white/10 bg-black/40 px-2 py-2 text-xs text-white disabled:opacity-70"
                    />
                  </label>
                  <label className="text-[10px] text-[#9eadaf]">
                    Max liability ({asset})
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label={`${asset} max liability`}
                      value={limitInputs[asset].maxLiability}
                      disabled
                      className="mt-1 w-full border border-white/10 bg-black/40 px-2 py-2 text-xs text-white disabled:opacity-70"
                    />
                  </label>
                  <p className="col-span-2 text-[10px] leading-relaxed text-[#ffdf5d]">
                    Limit changes are locked because the published package has no verified AdminCap limit entrypoint.
                  </p>
                  <button
                    type="button"
                    disabled
                    className="outline-button col-span-2 cursor-not-allowed px-3 py-2 text-[10px] font-bold uppercase tracking-[.12em] opacity-60"
                  >
                    Limit updates unavailable
                  </button>
                </div>
              )}
              {bank && (
                <button
                  type="button"
                  onClick={() => handleToggleBankPause(asset)}
                  disabled={!adminCapId || submitting}
                  className="outline-button mt-3 px-3 py-2 text-[10px] font-bold uppercase tracking-[.12em]"
                >
                  {bank.paused ? `Unpause ${asset} Bank` : `Pause ${asset} Bank`}
                </button>
              )}
            </div>
          );
        })}
      </div>

      <form onSubmit={handleUpsertLine} className="mt-6 border-t border-white/10 pt-5">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#f7f8ff]">
          <SlidersHorizontal size={14} className="text-[#ddff3f]" />
          List / Update Operator House Line (requires AdminCap)
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input value={eventId} onChange={(e) => setEventId(e.target.value)} placeholder="ESPN Event ID" className="border border-white/15 bg-black/40 px-3 py-2 text-xs text-white" />
          <input value={homeTeam} onChange={(e) => setHomeTeam(e.target.value)} placeholder="Home Team" className="border border-white/15 bg-black/40 px-3 py-2 text-xs text-white" />
          <input value={awayTeam} onChange={(e) => setAwayTeam(e.target.value)} placeholder="Away Team" className="border border-white/15 bg-black/40 px-3 py-2 text-xs text-white" />
          <input value={leagueName} onChange={(e) => setLeagueName(e.target.value)} placeholder="League (e.g. LaLiga)" className="border border-white/15 bg-black/40 px-3 py-2 text-xs text-white" />
          <select value={sportName} onChange={(e) => setSportName(e.target.value)} className="border border-white/15 bg-black/40 px-3 py-2 text-xs text-white">
            <option value="soccer">Soccer</option>
            <option value="basketball">Basketball</option>
            <option value="football">American Football</option>
            <option value="hockey">Hockey</option>
            <option value="baseball">Baseball</option>
          </select>
          <select value={marketType} onChange={(e) => setMarketType(e.target.value as SportsMarketType)} className="border border-white/15 bg-black/40 px-3 py-2 text-xs text-white">
            <option value="match_winner">Match Winner</option>
            <option value="total_goals_1_5">Soccer Over/Under 1.5 Goals</option>
          </select>
          <select value={selection} onChange={(e) => setSelection(e.target.value)} className="border border-white/15 bg-black/40 px-3 py-2 text-xs text-white">
            {marketType === 'total_goals_1_5' ? (
              <>
                <option value="1">Over 1.5 Goals (1)</option>
                <option value="0">Under 1.5 Goals (0)</option>
              </>
            ) : (
              <>
                <option value="0">Home (0)</option>
                <option value="1">Away (1)</option>
                <option value="2">Draw (2)</option>
              </>
            )}
          </select>
          <input value={oddsDecimal} onChange={(e) => setOddsDecimal(e.target.value)} type="number" step="0.01" min="1.01" max="10" placeholder="Odds (e.g. 1.85)" className="border border-white/15 bg-black/40 px-3 py-2 text-xs text-white" />
          <input value={matchStartIso} onChange={(e) => setMatchStartIso(e.target.value)} placeholder="Kickoff ISO (2026-12-10T20:00:00Z)" className="border border-white/15 bg-black/40 px-3 py-2 text-xs text-white sm:col-span-2" />
          <button
            type="submit"
            disabled={!adminCapId || !board?.configured || submitting}
            className="lime-button inline-flex items-center justify-center gap-2 px-4 py-2 text-[10px] font-bold uppercase tracking-[.12em] sm:col-span-2"
          >
            <WalletCards size={14} /> {adminCapId ? 'Sign & List House Line' : 'AdminCap Required'}
          </button>
        </div>
      </form>

      {statusMessage && (
        <p className="mt-4 flex items-center gap-2 text-xs text-[#ffdf5d]" role="status">
          <ShieldCheck size={14} className="shrink-0" /> {statusMessage}
        </p>
      )}
    </section>
  );
}
