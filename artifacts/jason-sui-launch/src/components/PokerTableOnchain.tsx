import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, RefreshCw, ShieldCheck, Zap } from 'lucide-react';
import { useDAppKit } from '@mysten/dapp-kit-react';
import { Transaction } from '@mysten/sui/transactions';

type PokerAsset = 'sui' | 'jason';

type PokerSeat = {
  occupied: boolean;
  ready: boolean;
  player: string;
  stack: bigint;
  buyIn: bigint;
  committed: bigint;
  streetCommitted: bigint;
  holeCards: number[];
  status: number;
  payout: bigint;
  fee: bigint;
  actionSeq: bigint;
};

type PokerTable = {
  id: string;
  objectVersion: bigint;
  asset: number;
  host: string;
  phase: number;
  round: bigint;
  actionSeq: bigint;
  street: number;
  buttonSeat: number;
  turnSeat: number;
  turnDeadlineMs: bigint;
  lobbyDeadlineMs: bigint;
  currentBet: bigint;
  minRaise: bigint;
  smallBlind: bigint;
  pot: bigint;
  communityCards: number[];
  seats: PokerSeat[];
};

type PokerTableOnchainProps = {
  packageId: string;
  network: 'testnet' | 'devnet' | 'mainnet';
  accountAddress: string | null;
  currentNetwork: string | null;
  asset: PokerAsset;
  jasonCoinType: string;
  stake: string;
  onStakeChange: (value: string) => void;
  assetDecimals: number;
  gasBudget: bigint;
  isSubmitting: boolean;
  onBusyChange: (busy: boolean) => void;
  onNotice: (notice: string) => void;
};

type ListedCoin = { objectId: string; balance: string };

const SUI_COIN_TYPE = '0x2::sui::SUI';
const CLOCK_ID = '0x6';
const RANDOM_ID = '0x8';
const MAX_SEATS = 6;

function scalar(value: unknown): unknown {
  if (value && typeof value === 'object' && 'value' in value) {
    return (value as { value: unknown }).value;
  }
  return value;
}

function amount(value: unknown, field: string): bigint {
  const raw = scalar(value);
  try {
    const parsed = BigInt(String(raw));
    if (parsed < 0n) throw new Error();
    return parsed;
  } catch {
    throw new Error(`Poker table field ${field} is malformed.`);
  }
}

function cards(value: unknown): number[] {
  if (!Array.isArray(value)) throw new Error('Poker card data is malformed.');
  return value.map((card) => {
    const parsed = Number(scalar(card));
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 51) throw new Error('Poker card data is malformed.');
    return parsed;
  });
}

function parseTable(id: string, objectVersion: bigint, json: Record<string, unknown> | null | undefined): PokerTable {
  if (!json || typeof json !== 'object' || typeof json.host !== 'string') {
    throw new Error('The shared Poker table content is unavailable.');
  }
  const phase = Number(scalar(json.phase));
  const street = Number(scalar(json.street));
  const turnSeat = Number(scalar(json.turn_seat));
  if (!Number.isInteger(phase) || ![0, 1, 2, 3].includes(phase)) throw new Error('Poker table phase is malformed.');
  if (!Number.isInteger(street) || ![0, 1, 2, 3].includes(street)) throw new Error('Poker table street is malformed.');
  if (!Number.isInteger(turnSeat) || turnSeat < 0 || turnSeat > 255) throw new Error('Poker table turn is malformed.');
  if (!Array.isArray(json.seats) || json.seats.length < 1 || json.seats.length > MAX_SEATS) {
    throw new Error('Poker table seats are malformed.');
  }
  const seats = json.seats.map((rawSeat) => {
    if (!rawSeat || typeof rawSeat !== 'object') throw new Error('Poker seat is malformed.');
    const seat = rawSeat as Record<string, unknown>;
    const status = Number(scalar(seat.status));
    if (typeof seat.player !== 'string' || typeof seat.occupied !== 'boolean' || typeof seat.ready !== 'boolean') {
      throw new Error('Poker seat is malformed.');
    }
    if (!Number.isInteger(status) || ![0, 1, 2, 3].includes(status)) throw new Error('Poker seat status is malformed.');
    return {
      occupied: seat.occupied,
      ready: seat.ready,
      player: seat.player,
      stack: amount(seat.stack, 'stack'),
      buyIn: amount(seat.buy_in, 'buy_in'),
      committed: amount(seat.committed, 'committed'),
      streetCommitted: amount(seat.street_committed, 'street_committed'),
      holeCards: cards(seat.hole_cards),
      status,
      payout: amount(seat.payout, 'payout'),
      fee: amount(seat.fee, 'fee'),
      actionSeq: amount(seat.action_seq, 'seat_action_seq'),
    };
  });
  return {
    id,
    objectVersion,
    asset: Number(scalar(json.asset)),
    host: json.host,
    phase,
    round: amount(json.round, 'round'),
    actionSeq: amount(json.action_seq, 'action_seq'),
    street,
    buttonSeat: Number(scalar(json.button_seat)),
    turnSeat,
    turnDeadlineMs: amount(json.turn_deadline_ms, 'turn_deadline_ms'),
    lobbyDeadlineMs: amount(json.lobby_deadline_ms, 'lobby_deadline_ms'),
    currentBet: amount(json.current_bet, 'current_bet'),
    minRaise: amount(json.min_raise, 'min_raise'),
    smallBlind: amount(json.small_blind, 'small_blind'),
    pot: amount(json.pot, 'pot'),
    communityCards: cards(json.community_cards),
    seats,
  };
}

function sameAddress(left: string | undefined, right: string | null) {
  if (!left || !right) return false;
  return left.toLowerCase().replace(/^0x/, '').padStart(64, '0')
    === right.toLowerCase().replace(/^0x/, '').padStart(64, '0');
}

function formatAmount(value: bigint, decimals: number, places = 2) {
  const unit = 10n ** BigInt(decimals);
  const whole = value / unit;
  const fraction = (value % unit).toString().padStart(decimals, '0').slice(0, places).padEnd(places, '0');
  return `${whole}.${fraction}`;
}

function cardLabel(card: number) {
  const ranks = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  const suits = ['♣', '♦', '♥', '♠'];
  return `${ranks[card % 13]}${suits[Math.floor(card / 13)]}`;
}

function shortAddress(address: string) {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function PokerTableOnchain({
  packageId,
  network,
  accountAddress,
  currentNetwork,
  asset,
  jasonCoinType,
  stake,
  onStakeChange,
  assetDecimals,
  gasBudget,
  isSubmitting,
  onBusyChange,
  onNotice,
}: PokerTableOnchainProps) {
  const dAppKit = useDAppKit();
  const [tableId, setTableId] = useState('');
  const [table, setTable] = useState<PokerTable | null>(null);
  const [tableError, setTableError] = useState<string | null>(null);
  const [tableLoading, setTableLoading] = useState(false);
  const [raiseAmount, setRaiseAmount] = useState('');
  const [copied, setCopied] = useState(false);
  const busyRef = useRef(false);
  const coinType = asset === 'jason' ? jasonCoinType : SUI_COIN_TYPE;
  const assetLabel = asset === 'jason' ? 'JASON' : 'SUI';
  const tableTypeSuffix = `::poker::PokerTable<${coinType}>`;
  const mySeatIndex = table?.seats.findIndex((seat) => seat.occupied && sameAddress(seat.player, accountAddress)) ?? -1;
  const mySeat = mySeatIndex >= 0 ? table?.seats[mySeatIndex] : undefined;
  const canAct = Boolean(
    accountAddress
      && table?.phase === 1
      && table.turnSeat === mySeatIndex
      && mySeat?.status === 0,
  );
  const stakeBaseUnits = useMemo(() => {
    const normalized = stake.trim();
    if (!/^\d+(?:\.\d{0,9})?$/.test(normalized)) return null;
    const [whole, fraction = ''] = normalized.split('.');
    try {
      return BigInt(whole) * 10n ** BigInt(assetDecimals) + BigInt(fraction.padEnd(assetDecimals, '0') || 0);
    } catch {
      return null;
    }
  }, [assetDecimals, stake]);

  const refresh = async (requestedId = tableId) => {
    const id = requestedId.trim();
    if (!id) {
      setTable(null);
      setTableError(null);
      return;
    }
    setTableLoading(true);
    try {
      const response = await dAppKit.getClient(network).getObject({ objectId: id, include: { json: true } });
      const object = response.object as { type?: string; version?: unknown; json?: Record<string, unknown> | null };
      if (!object.type?.endsWith(tableTypeSuffix)) {
        throw new Error(`The table type is not the configured ${assetLabel} Poker table.`);
      }
      const version = amount(object.version, 'object_version');
      setTable(parseTable(id, version, object.json));
      setTableError(null);
    } catch (error) {
      setTable(null);
      setTableError(error instanceof Error ? error.message : 'The Poker table could not be read.');
    } finally {
      setTableLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
    if (!tableId || isSubmitting) return;
    const interval = window.setInterval(() => void refresh(), table?.phase === 1 ? 1_500 : 4_000);
    return () => window.clearInterval(interval);
  }, [network, packageId, tableId, table?.phase, isSubmitting, asset, jasonCoinType]);

  const listCoins = async () => {
    const client = dAppKit.getClient(network);
    const coins: ListedCoin[] = [];
    let cursor: string | null = null;
    do {
      const page = await client.listCoins({ owner: accountAddress || '', coinType, limit: 50, cursor });
      coins.push(...page.objects.map((coin) => ({ objectId: coin.objectId, balance: coin.balance })));
      cursor = page.hasNextPage ? page.cursor : null;
      if (page.hasNextPage && !cursor) throw new Error(`The wallet returned an incomplete ${assetLabel} coin page.`);
    } while (cursor);
    return coins;
  };

  const buildStake = async (tx: Transaction, requested: bigint) => {
    if (asset === 'sui') {
      const [coin] = tx.splitCoins(tx.gas, [requested]);
      return coin;
    }
    const coins = (await listCoins()).sort((left, right) => BigInt(right.balance) > BigInt(left.balance) ? 1 : -1);
    const selected: ListedCoin[] = [];
    let total = 0n;
    for (const coin of coins) {
      selected.push(coin);
      total += BigInt(coin.balance);
      if (total >= requested) break;
    }
    if (total < requested) throw new Error(`The connected wallet has less than the requested ${assetLabel} buy-in.`);
    const primary = tx.object(selected[0].objectId);
    const sources = selected.slice(1).map((coin) => tx.object(coin.objectId));
    if (sources.length) tx.mergeCoins(primary, sources);
    const [stakeCoin] = tx.splitCoins(primary, [requested]);
    return stakeCoin;
  };

  const execute = async (
    action: 'create' | 'join' | 'ready' | 'start' | 'check' | 'call' | 'raise' | 'fold' | 'timeout' | 'cancel',
    value?: bigint | boolean,
  ) => {
    if (!accountAddress) {
      onNotice('Connect a Sui wallet before opening or joining an on-chain Poker table.');
      return;
    }
    if (currentNetwork !== network) {
      dAppKit.switchNetwork(network);
      onNotice(`Your wallet is on ${currentNetwork || 'another network'}. Switch it to ${network}, then submit again.`);
      return;
    }
    if (busyRef.current) return;
    if (action !== 'create' && !tableId.trim()) {
      onNotice('Enter a shared Poker table ID before signing this action.');
      return;
    }
    if ((action === 'create' || action === 'join') && (!stakeBaseUnits || stakeBaseUnits <= 0n)) {
      onNotice(`Enter a valid ${assetLabel} Poker buy-in.`);
      return;
    }
    busyRef.current = true;
    onBusyChange(true);
    try {
      const tx = new Transaction();
      tx.setSender(accountAddress);
      tx.setGasBudget(gasBudget);
      let functionName = '';
      let args: Parameters<Transaction['moveCall']>[0]['arguments'] = [];
      if (action === 'create' || action === 'join') {
        const stakeCoin = await buildStake(tx, stakeBaseUnits as bigint);
        functionName = action === 'create'
          ? `create_${asset}_poker_table`
          : `join_${asset}_poker_table`;
        args = action === 'create'
          ? [stakeCoin, tx.object(CLOCK_ID)]
          : [tx.object(tableId.trim()), stakeCoin];
      } else {
        const tableArg = tx.object(tableId.trim());
        const suffix = asset === 'jason' ? 'jason' : 'sui';
        functionName = action === 'ready'
          ? `set_${suffix}_poker_ready`
          : action === 'start'
            ? `start_${suffix}_poker_table`
            : action === 'timeout'
              ? `timeout_${suffix}_poker`
              : action === 'cancel'
                ? `cancel_${suffix}_poker_table`
                : `${action}_${suffix}_poker`;
        if (action === 'ready') args = [tableArg, tx.pure.bool(value === true)];
        else if (action === 'start') args = [tableArg, tx.object(RANDOM_ID), tx.object(CLOCK_ID)];
        else if (action === 'timeout' || action === 'check' || action === 'call' || action === 'fold') {
          args = [tableArg, tx.object(CLOCK_ID), tx.pure.u64(table?.actionSeq || 0n)];
        } else if (action === 'raise') {
          args = [tableArg, tx.object(CLOCK_ID), tx.pure.u64(value as bigint), tx.pure.u64(table?.actionSeq || 0n)];
        } else args = [tableArg];
      }
      tx.moveCall({ target: `${packageId}::poker::${functionName}`, arguments: args });
      const result = await dAppKit.signAndExecuteTransaction({ transaction: tx });
      if ('FailedTransaction' in result) throw new Error(result.FailedTransaction?.status.error?.message || 'The Poker transaction was rejected.');
      const digest = result.Transaction.digest;
      const confirmed = await dAppKit.getClient(network).waitForTransaction({ digest, include: { events: true } });
      if (!('Transaction' in confirmed) || !confirmed.Transaction) throw new Error(`Transaction ${digest} did not return a final status.`);
      if (action === 'create') {
        const event = confirmed.Transaction.events?.find((entry) => entry.eventType.endsWith('::PokerTableCreatedEvent'));
        const data = event?.json as Record<string, unknown> | undefined;
        const createdId = typeof data?.table_id === 'string' ? data.table_id : '';
        if (!createdId) throw new Error(`Transaction ${digest} did not return a Poker table ID.`);
        setTableId(createdId);
        await refresh(createdId);
        onNotice(`Poker table opened on-chain. Share table ID ${createdId} with the other players.`);
      } else {
        setTableId((current) => current.trim());
        await refresh();
        onNotice(`Poker ${action} confirmed on-chain. Transaction ${digest.slice(0, 10)}…`);
      }
    } catch (error) {
      onNotice(error instanceof Error ? error.message : 'The Poker transaction failed.');
    } finally {
      busyRef.current = false;
      onBusyChange(false);
    }
  };

  const copyId = async () => {
    if (!tableId) return;
    await navigator.clipboard?.writeText(tableId);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1_500);
  };

  const deadlinePassed = Boolean(table && table.phase === 1 && BigInt(Date.now()) >= table.turnDeadlineMs);
  const phaseLabel = !table ? 'TABLE ID REQUIRED' : table.phase === 0 ? 'LOBBY' : table.phase === 1 ? 'ROUND LIVE' : table.phase === 2 ? 'ROUND COMPLETE' : 'CANCELLED';
  const streetLabel = ['PREFLOP', 'FLOP', 'TURN', 'RIVER'][table?.street || 0];

  return (
    <section className="casino-special-console casino-blackjack-console" aria-label="On-chain Poker table">
      <div className="casino-blackjack-table-shell">
        <div className="casino-blackjack-table-header">
          <span className="mono text-[9px] text-[#ff2dbd]">LIVE / SHARED {assetLabel} POKER TABLE</span>
          <span className="mono text-[9px] text-[#ffdf5d]">{phaseLabel}</span>
        </div>
        <div className="casino-blackjack-live-strip">
          <div className="casino-blackjack-live-status"><span className="mono">TABLE</span><strong>{phaseLabel}</strong><small>ROUND {table?.round.toString() || '—'} / ACTION SEQ {table?.actionSeq.toString() || '—'}</small></div>
          <div className="casino-blackjack-countdown"><span className="mono">STREET</span><strong>{table ? streetLabel : '—'}</strong><small>{table?.phase === 1 ? (canAct ? 'YOUR TURN' : `SEAT ${(table.turnSeat + 1)}`) : 'ON-CHAIN TABLE'}</small></div>
        </div>
        <div className="p-4">
          <div className="flex flex-wrap gap-2">
            <input value={tableId} onChange={(event) => setTableId(event.target.value)} placeholder="Paste a shared Poker table ID" disabled={isSubmitting} className="min-w-[240px] flex-1 border border-white/15 bg-[#050817] px-3 py-3 font-mono text-xs text-[#f7f8ff] outline-none focus:border-[#67c7ff]" />
            <button type="button" className="outline-button px-3 py-3 text-[9px] font-bold uppercase tracking-[.12em]" disabled={isSubmitting || tableLoading} onClick={() => void refresh()}><RefreshCw size={13} /> Load</button>
            {tableId && <button type="button" className="outline-button px-3 py-3 text-[9px] font-bold uppercase tracking-[.12em]" disabled={isSubmitting} onClick={() => void copyId()}>{copied ? <Check size={13} /> : <Copy size={13} />} {copied ? 'Copied' : 'Copy ID'}</button>}
          </div>
          {tableError && <p className="mt-3 text-[10px] text-[#ff806b]">{tableError}</p>}
          {!table && <div className="mt-4 flex flex-wrap items-end gap-3">
            <label className="min-w-[180px] flex-1"><span className="mono block text-[8px] text-[#73878b]">BUY-IN / {assetLabel}</span><input type="number" min={asset === 'jason' ? '10' : '0.01'} step={asset === 'jason' ? '0.000001' : '0.001'} value={stake} onChange={(event) => onStakeChange(event.target.value)} disabled={isSubmitting} className="mt-2 w-full border border-white/15 bg-[#050817] px-3 py-3 text-xs text-[#f7f8ff]" /></label>
            <button type="button" className="lime-button px-4 py-3 text-[9px] font-bold uppercase tracking-[.12em]" disabled={isSubmitting} onClick={() => void execute('create')}><Zap size={13} /> Open table</button>
          </div>}
          {table && <div className="mt-4 grid gap-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="border border-white/10 bg-white/[.02] p-3"><span className="mono text-[8px] text-[#73878b]">COMMUNITY / {streetLabel}</span><strong className="mt-2 block text-lg text-[#f7f8ff]">{table.communityCards.length ? table.communityCards.map(cardLabel).join('  ') : '—'}</strong></div>
              <div className="border border-white/10 bg-white/[.02] p-3"><span className="mono text-[8px] text-[#73878b]">POT / {assetLabel}</span><strong className="mt-2 block text-lg text-[#ddff3f]">{formatAmount(table.pot, assetDecimals)}</strong><small className="mono text-[8px] text-[#73878b]">BET {formatAmount(table.currentBet, assetDecimals)} / MIN RAISE {formatAmount(table.minRaise, assetDecimals)}</small></div>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {table.seats.map((seat, index) => {
                const isMe = sameAddress(seat.player, accountAddress);
                return <div key={`${seat.player}-${index}`} className={`border p-3 ${table.turnSeat === index && table.phase === 1 ? 'border-[#ddff3f]' : 'border-white/10'} ${isMe ? 'bg-[#ddff3f]/[.06]' : 'bg-white/[.02]'}`}>
                  <div className="flex justify-between gap-2 text-[9px]"><span className="mono">SEAT {index + 1} {isMe ? '/ YOU' : ''}</span><span>{seat.status === 0 ? 'ACTIVE' : seat.status === 1 ? 'FOLDED' : seat.status === 2 ? 'ALL IN' : 'SETTLED'}</span></div>
                  <strong className="mt-2 block text-xs text-[#f7f8ff]">{shortAddress(seat.player)}</strong>
                  <small className="mono text-[8px] text-[#73878b]">{formatAmount(seat.stack, assetDecimals)} {assetLabel} / {seat.ready ? 'READY' : 'NOT READY'}</small>
                  {table.phase === 1 && seat.holeCards.length > 0 && isMe && <div className="mt-2 text-sm text-[#ffdf5d]">{seat.holeCards.map(cardLabel).join('  ')}</div>}
                </div>;
              })}
            </div>
            {table.phase === 0 && <div className="flex flex-wrap gap-2">
              {!mySeat && <><input type="number" min={asset === 'jason' ? '10' : '0.01'} step={asset === 'jason' ? '0.000001' : '0.001'} value={stake} onChange={(event) => onStakeChange(event.target.value)} disabled={isSubmitting} className="border border-white/15 bg-[#050817] px-3 py-3 text-xs text-[#f7f8ff]" /><button type="button" className="lime-button px-3 py-3 text-[9px] font-bold uppercase tracking-[.12em]" disabled={isSubmitting} onClick={() => void execute('join')}>Join with {stake} {assetLabel}</button></>}
              {mySeat && <button type="button" className="lime-button px-3 py-3 text-[9px] font-bold uppercase tracking-[.12em]" disabled={isSubmitting} onClick={() => void execute('ready', !mySeat.ready)}>{mySeat.ready ? 'Seat ready' : 'Ready seat'}</button>}
              {sameAddress(table.host, accountAddress) && table.seats.length >= 2 && table.seats.every((seat) => seat.ready) && <button type="button" className="lime-button px-3 py-3 text-[9px] font-bold uppercase tracking-[.12em]" disabled={isSubmitting} onClick={() => void execute('start')}>Start round</button>}
              {sameAddress(table.host, accountAddress) && <button type="button" className="outline-button px-3 py-3 text-[9px] font-bold uppercase tracking-[.12em]" disabled={isSubmitting} onClick={() => void execute('cancel')}>Cancel lobby</button>}
            </div>}
            {table.phase === 1 && <div className="flex flex-wrap items-end gap-2">
              {canAct && <><button type="button" className="lime-button px-3 py-3 text-[9px] font-bold uppercase tracking-[.12em]" disabled={isSubmitting} onClick={() => void execute('check')}>Check</button><button type="button" className="lime-button px-3 py-3 text-[9px] font-bold uppercase tracking-[.12em]" disabled={isSubmitting} onClick={() => void execute('call')}>Call</button><label><span className="mono block text-[8px] text-[#73878b]">RAISE TO</span><input type="number" value={raiseAmount} onChange={(event) => setRaiseAmount(event.target.value)} className="mt-2 w-28 border border-white/15 bg-[#050817] px-2 py-3 text-xs text-[#f7f8ff]" /></label><button type="button" className="outline-button px-3 py-3 text-[9px] font-bold uppercase tracking-[.12em]" disabled={isSubmitting || !raiseAmount} onClick={() => void execute('raise', BigInt(raiseAmount || 0))}>Raise</button><button type="button" className="outline-button px-3 py-3 text-[9px] font-bold uppercase tracking-[.12em]" disabled={isSubmitting} onClick={() => void execute('fold')}>Fold</button></>}
              {deadlinePassed && <button type="button" className="outline-button px-3 py-3 text-[9px] font-bold uppercase tracking-[.12em]" disabled={isSubmitting} onClick={() => void execute('timeout')}>Claim timeout</button>}
            </div>}
            <p className="mono flex items-center gap-2 text-[8px] text-[#73878b]"><ShieldCheck size={13} className="text-[#ddff3f]" /> Cards, turns, pot, fee, and payout are read from the confirmed shared Move object.</p>
          </div>}
        </div>
      </div>
    </section>
  );
}