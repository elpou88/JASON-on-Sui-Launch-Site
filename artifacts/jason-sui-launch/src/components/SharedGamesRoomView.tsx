import { useState } from 'react';
import './shared-games-room-view.css';

export type SharedGamesAsset = 'sui' | 'jason';

export type HorsePool = {
  id: string;
  host: string;
  phase: number;
  winningRunner: number;
  closesAtMs: bigint;
  total: bigint;
  entries: { player: string; runner: number; stake: bigint }[];
};

export type TicTable = {
  id: string;
  host: string;
  guest: string;
  hostStake: bigint;
  phase: number;
  result: number;
  board: number[];
  turn: number;
  actionSeq: bigint;
  lobbyDeadlineMs: bigint;
  turnDeadlineMs: bigint;
};

export type Payout = {
  id: string;
  amount: bigint;
  asset: SharedGamesAsset;
};

export type SharedGamesRoomViewProps = {
  asset: SharedGamesAsset;
  network: string | null;
  packageId: string;
  connectedAddress: string | null;
  enabled: boolean;
  sourceOnlyReason: string;
  pools: HorsePool[];
  tables: TicTable[];
  payouts: Payout[];
  selectedPoolId: string | null;
  selectedTableId: string | null;
  initialRoom: 'horse' | 'tic';
  copiedTableInviteId: string | null;
  poolsHaveOlder: boolean;
  tablesHaveOlder: boolean;
  loadingOlder: boolean;
  stake: string;
  selectedRunner: number;
  loading: boolean;
  error: string | null;
  busy: boolean;
  statusMessage: string | null;
  previewLines: string[];
  nowMs: number;
  onAssetChange: (asset: SharedGamesAsset) => void;
  onStakeChange: (stake: string) => void;
  onRunnerChange: (runner: number) => void;
  onSelectPool: (id: string) => void;
  onSelectTable: (id: string) => void;
  onClosePool: (id: string) => void;
  onCreatePool: () => void;
  onEnterPool: (id: string) => void;
  onSettlePool: (id: string) => void;
  onRefundPool: (id: string) => void;
  onCreateTable: () => void;
  onJoinTable: (id: string) => void;
  onPlayMove: (id: string, cell: number) => void;
  onTimeout: (id: string) => void;
  onRefundTable: (id: string) => void;
  onClaimPayout: (id: string) => void;
  onRefresh: () => void;
  onCopyTableInvite: (id: string) => void;
  onLoadOlder: (room: 'horse' | 'tic') => void;
};

type GameRoom = 'horse' | 'tic';

const ASSET_DECIMALS: Record<SharedGamesAsset, number> = { sui: 9, jason: 6 };

function formatAmount(amount: bigint, asset: SharedGamesAsset) {
  const decimals = ASSET_DECIMALS[asset];
  const scale = 10n ** BigInt(decimals);
  const whole = amount / scale;
  const fraction = (amount % scale).toString().padStart(decimals, '0').replace(/0+$/, '');
  return `${whole.toLocaleString()}${fraction ? `.${fraction}` : ''} ${asset.toUpperCase()}`;
}

function shortId(value: string) {
  if (value.length < 18) return value;
  return `${value.slice(0, 9)}…${value.slice(-6)}`;
}

function deadlineLabel(deadline: bigint, nowMs: number) {
  const remaining = Number(deadline) - nowMs;
  if (!Number.isFinite(remaining)) return 'Deadline unavailable';
  if (remaining <= 0) return 'Deadline passed';
  const totalSeconds = Math.ceil(remaining / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return minutes ? `${minutes}m ${seconds}s remaining` : `${seconds}s remaining`;
}

function addressLabel(address: string) {
  if (!address) return 'Not set';
  return address.length > 18 ? `${address.slice(0, 8)}…${address.slice(-6)}` : address;
}

function normalizedAddress(address: string) {
  const value = address.trim().toLowerCase();
  if (!/^0x[0-9a-f]+$/i.test(value)) return value;
  return `0x${value.slice(2).padStart(64, '0')}`;
}

function horsePhaseLabel(phase: number) {
  return ({ 0: 'OPEN', 1: 'CLOSED', 2: 'SETTLED', 3: 'REFUNDED' } as Record<number, string>)[phase] ?? `UNKNOWN (${phase})`;
}

function ticPhaseLabel(phase: number) {
  return ({ 0: 'LOBBY', 1: 'ACTIVE', 2: 'SETTLED', 3: 'CANCELLED' } as Record<number, string>)[phase] ?? `UNKNOWN (${phase})`;
}

export default function SharedGamesRoomView(props: SharedGamesRoomViewProps) {
  const [room, setRoom] = useState<GameRoom>(props.initialRoom);
  const selectedPool = props.pools.find((pool) => pool.id === props.selectedPoolId) ?? null;
  const selectedTable = props.tables.find((table) => table.id === props.selectedTableId) ?? null;
  const pinReady = props.enabled
    && Boolean(props.packageId.trim())
    && Boolean(props.network)
    && props.network?.toLowerCase() !== 'mainnet';
  const selectedTableGuestEmpty = Boolean(
    selectedTable && (!selectedTable.guest || /^0x0+$/i.test(selectedTable.guest)),
  );
  const connectedWalletDiffersFromHost = Boolean(
    selectedTable
    && props.connectedAddress
    && normalizedAddress(props.connectedAddress) !== normalizedAddress(selectedTable.host),
  );
  const canJoinSelectedTable = Boolean(props.connectedAddress && selectedTableGuestEmpty && connectedWalletDiffersFromHost);
  const canAct = pinReady && !props.busy && Boolean(props.connectedAddress);
  const selectedPoolCanEnter = Boolean(
    selectedPool
    && selectedPool.phase === 0
    && BigInt(props.nowMs) < selectedPool.closesAtMs
    && selectedPool.entries.length < 64
    && !selectedPool.entries.some((entry) => props.connectedAddress
      && normalizedAddress(entry.player) === normalizedAddress(props.connectedAddress)),
  );
  const selectedPoolCanClose = Boolean(
    selectedPool
    && selectedPool.phase === 0
    && selectedPool.entries.length >= 2
    && props.connectedAddress
    && normalizedAddress(selectedPool.host) === normalizedAddress(props.connectedAddress),
  );
  const selectedPoolCanSettle = Boolean(
    selectedPool
    && selectedPool.entries.length >= 2
    && (selectedPool.phase === 1 || (selectedPool.phase === 0 && BigInt(props.nowMs) >= selectedPool.closesAtMs)),
  );
  const selectedPoolCanRefund = Boolean(
    selectedPool
    && selectedPool.phase === 0
    && selectedPool.entries.length < 2
    && BigInt(props.nowMs) >= selectedPool.closesAtMs,
  );
  const activePlayer = selectedTable?.turn === 0 ? selectedTable.host : selectedTable?.guest;
  const isActivePlayer = Boolean(
    selectedTable && props.connectedAddress && activePlayer
    && normalizedAddress(props.connectedAddress) === normalizedAddress(activePlayer),
  );
  const selectedTableCanMove = Boolean(
    selectedTable
    && selectedTable.phase === 1
    && BigInt(props.nowMs) < selectedTable.turnDeadlineMs
    && isActivePlayer,
  );
  const selectedTableCanTimeout = Boolean(
    selectedTable
    && selectedTable.phase === 1
    && BigInt(props.nowMs) >= selectedTable.turnDeadlineMs,
  );
  const selectedTableCanRefund = Boolean(
    selectedTable
    && selectedTable.phase === 0
    && BigInt(props.nowMs) >= selectedTable.lobbyDeadlineMs,
  );

  return (
    <section className="shared-games" aria-labelledby="shared-games-title">
      <header className="shared-games__header">
        <div>
          <span className="shared-games__eyebrow">SUIBETS ROYALE / SHARED TABLES</span>
          <h1 id="shared-games-title">The public <em>rooms.</em></h1>
          <p>Every room is an on-chain object. Read the table state before you make a move.</p>
        </div>
        <div className={`shared-games__readiness ${pinReady ? 'is-ready' : 'is-locked'}`} role="status">
          <span className="shared-games__signal" aria-hidden="true" />
          <span>{pinReady ? 'PACKAGE PIN READY' : 'WAGERING LOCKED'}</span>
        </div>
      </header>

      <div className="shared-games__safety" aria-live="polite">
        <div className="shared-games__safety-mark" aria-hidden="true">!</div>
        <div className="shared-games__safety-copy">
          <strong>{pinReady ? 'Non-mainnet package pin configured' : 'Source available. Wagers remain off.'}</strong>
          <p>{props.sourceOnlyReason || (props.network?.toLowerCase() === 'mainnet'
            ? 'Shared-game wagering is locked on mainnet. Configure and verify a package pin on a non-mainnet network.'
            : 'Wagering requires a verified package pin on a non-mainnet network.')}</p>
        </div>
        <div className="shared-games__safety-meta">
          <span>NETWORK <b>{props.network || 'UNSET'}</b></span>
          <span>PACKAGE <b title={props.packageId}>{props.packageId ? shortId(props.packageId) : 'NOT PINNED'}</b></span>
        </div>
      </div>

      <div className="shared-games__toolbar">
        <div className="shared-games__asset-picker" role="group" aria-label="Wager asset">
          <button type="button" className={props.asset === 'sui' ? 'is-active' : ''} aria-pressed={props.asset === 'sui'} onClick={() => props.onAssetChange('sui')}>SUI</button>
          <button type="button" className={props.asset === 'jason' ? 'is-active' : ''} aria-pressed={props.asset === 'jason'} onClick={() => props.onAssetChange('jason')}>JASON</button>
        </div>
        <div className="shared-games__connection">
          <span className={props.connectedAddress ? 'is-connected' : ''} aria-hidden="true" />
          {props.connectedAddress ? `PLAYER ${addressLabel(props.connectedAddress)}` : 'WALLET NOT CONNECTED'}
        </div>
        <button type="button" className="shared-games__refresh" onClick={props.onRefresh} disabled={props.loading || props.busy}>
          <span aria-hidden="true">↻</span> {props.loading ? 'Reading rooms' : 'Refresh state'}
        </button>
      </div>

      <nav className="shared-games__tabs" aria-label="Shared game rooms">
        <button type="button" className={room === 'horse' ? 'is-active' : ''} aria-pressed={room === 'horse'} onClick={() => setRoom('horse')}>
          <span className="shared-games__tab-index">01</span><span><b>Horse-Race</b><small>Pool / shared entries</small></span>
        </button>
        <button type="button" className={room === 'tic' ? 'is-active' : ''} aria-pressed={room === 'tic'} onClick={() => setRoom('tic')}>
          <span className="shared-games__tab-index">02</span><span><b>Tic-Tac-Toe</b><small>Head-to-head / turns</small></span>
        </button>
      </nav>

      {props.error && <div className="shared-games__notice is-error" role="alert"><strong>Shared-game error</strong><span>{props.error}</span></div>}
      {props.statusMessage && <div className="shared-games__notice is-status" role="status" aria-live="polite">{props.statusMessage}</div>}
      {props.busy && <div className="shared-games__pending" role="status" aria-live="polite"><span className="shared-games__pending-bar" />Action pending. Waiting for wallet approval or chain confirmation.</div>}

      {room === 'horse' ? (
        <div className="shared-games__room shared-games__horse">
          <div className="shared-games__room-heading">
            <div><span className="shared-games__eyebrow">ROOM TYPE / POOL RACE</span><h2>Horse-Race</h2><p>Entries and pool totals below reflect the selected object state.</p></div>
            <button type="button" className="shared-games__button is-primary" onClick={props.onCreatePool} disabled={!canAct}>Open a pool</button>
          </div>

          <div className="shared-games__split">
            <div className="shared-games__list-panel">
              <div className="shared-games__panel-head"><h3>Discoverable pools</h3><span>{props.loading ? 'READING' : `${props.pools.length} OBJECT${props.pools.length === 1 ? '' : 'S'}`}</span></div>
              {props.loading ? <div className="shared-games__skeletons" aria-label="Loading pools"><i /><i /><i /></div> : props.pools.length ? (
                <div className="shared-games__object-list">
                  {props.pools.map((pool, index) => (
                    <button type="button" key={pool.id} className={`shared-games__object-row ${selectedPool?.id === pool.id ? 'is-selected' : ''}`} onClick={() => props.onSelectPool(pool.id)} aria-pressed={selectedPool?.id === pool.id}>
                      <span className="shared-games__object-number">{String(index + 1).padStart(2, '0')}</span>
                      <span className="shared-games__object-main"><b>{shortId(pool.id)}</b><small>{horsePhaseLabel(pool.phase)} · {pool.entries.length} entries</small></span>
                      <span className="shared-games__object-value">{formatAmount(pool.total, props.asset)}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="shared-games__empty"><span className="shared-games__empty-rule" /><strong>{pinReady ? 'No public pools found' : 'Pool discovery is locked'}</strong><p>{pinReady ? 'No pool objects were returned for this package and asset. Refresh to check again.' : props.sourceOnlyReason}</p></div>
              )}
              {props.poolsHaveOlder && (
                <button
                  type="button"
                  className="shared-games__button mt-3 w-full"
                  onClick={() => props.onLoadOlder('horse')}
                  disabled={props.loadingOlder || props.loading || props.busy}
                >
                  {props.loadingOlder ? 'Loading older pools…' : 'Load older pools'}
                </button>
              )}
            </div>

            <div className="shared-games__detail-panel">
              {selectedPool ? (
                <>
                  <div className="shared-games__panel-head"><h3>Pool record</h3><span>OBJECT STATE</span></div>
                  <div className="shared-games__object-id"><small>POOL OBJECT ID</small><code title={selectedPool.id}>{selectedPool.id}</code></div>
                  <div className="shared-games__stat-grid">
                    <div><small>PHASE</small><b>{horsePhaseLabel(selectedPool.phase)}</b></div>
                    <div><small>POOL TOTAL</small><b>{formatAmount(selectedPool.total, props.asset)}</b></div>
                    <div><small>CLOSES IN</small><b>{deadlineLabel(selectedPool.closesAtMs, props.nowMs)}</b></div>
                    <div><small>ENTRIES</small><b>{selectedPool.entries.length}</b></div>
                    <div><small>RESULT</small><b>{selectedPool.phase === 2 ? `Runner ${selectedPool.winningRunner}` : selectedPool.phase === 3 ? 'Refunded' : 'Pending'}</b></div>
                  </div>
                  <div className="shared-games__entries">
                    <h4>Recorded entries</h4>
                    {selectedPool.entries.length ? selectedPool.entries.map((entry, index) => (
                      <div className="shared-games__entry" key={`${entry.player}-${index}`}>
                        <span>{addressLabel(entry.player)}</span><span>Runner {entry.runner}</span><b>{formatAmount(entry.stake, props.asset)}</b>
                      </div>
                    )) : <p className="shared-games__muted">No entries recorded in this object.</p>}
                  </div>
                  <div className="shared-games__action-row">
                    <button type="button" className="shared-games__button is-primary" onClick={() => props.onEnterPool(selectedPool.id)} disabled={!canAct || !selectedPoolCanEnter}>Enter pool</button>
                    <button type="button" className="shared-games__button" onClick={() => props.onSettlePool(selectedPool.id)} disabled={!canAct || !selectedPoolCanSettle}>Settle pool</button>
                    <button type="button" className="shared-games__button" onClick={() => props.onClosePool(selectedPool.id)} disabled={!canAct || !selectedPoolCanClose}>Close pool</button>
                    <button type="button" className="shared-games__button is-quiet" onClick={() => props.onRefundPool(selectedPool.id)} disabled={!canAct || !selectedPoolCanRefund}>Refund pool</button>
                  </div>
                </>
              ) : <div className="shared-games__empty shared-games__empty--detail"><span className="shared-games__empty-rule" /><strong>Select a pool to inspect</strong><p>Choose a discovered pool to review its object ID, phase, deadline, entries, and total.</p></div>}
            </div>
          </div>

          <section className="shared-games__entry-config" aria-labelledby="horse-entry-title">
            <div><span className="shared-games__eyebrow">ENTRY CONTROL</span><h3 id="horse-entry-title">Choose your stake.</h3><p>Asset precision follows the selected token. The contract state remains authoritative.</p></div>
            <label>STAKE <span>{props.asset.toUpperCase()}</span><input inputMode="decimal" value={props.stake} onChange={(event) => props.onStakeChange(event.target.value)} aria-label={`Stake amount in ${props.asset.toUpperCase()}`} /></label>
            <label>RUNNER <span>NUMBER</span><input type="number" value={props.selectedRunner} onChange={(event) => props.onRunnerChange(Number(event.target.value))} aria-label="Runner number" /></label>
          </section>
        </div>
      ) : (
        <div className="shared-games__room shared-games__tic">
          <div className="shared-games__room-heading">
            <div><span className="shared-games__eyebrow">ROOM TYPE / TWO PLAYERS</span><h2>Tic-Tac-Toe</h2><p>Seats, turn index, sequence, and deadlines are shown from the table object.</p></div>
            <button type="button" className="shared-games__button is-primary" onClick={props.onCreateTable} disabled={!canAct}>Create a table</button>
          </div>
          <section className="shared-games__entry-config" aria-label="Tic-Tac-Toe stake">
            <div><span className="shared-games__eyebrow">MATCH STAKE</span><h3>Set the table amount.</h3><p>Joining wallets must match the host’s exact stake.</p></div>
            <label>STAKE <span>{props.asset.toUpperCase()}</span><input inputMode="decimal" value={props.stake} onChange={(event) => props.onStakeChange(event.target.value)} aria-label={`Tic-Tac-Toe stake amount in ${props.asset.toUpperCase()}`} /></label>
          </section>
          <div className="shared-games__split">
            <div className="shared-games__list-panel">
              <div className="shared-games__panel-head"><h3>Discoverable tables</h3><span>{props.loading ? 'READING' : `${props.tables.length} OBJECT${props.tables.length === 1 ? '' : 'S'}`}</span></div>
              {props.loading ? <div className="shared-games__skeletons" aria-label="Loading tables"><i /><i /><i /></div> : props.tables.length ? (
                <div className="shared-games__object-list">
                  {props.tables.map((table, index) => (
                    <button type="button" key={table.id} className={`shared-games__object-row ${selectedTable?.id === table.id ? 'is-selected' : ''}`} onClick={() => props.onSelectTable(table.id)} aria-pressed={selectedTable?.id === table.id}>
                      <span className="shared-games__object-number">{String(index + 1).padStart(2, '0')}</span>
                      <span className="shared-games__object-main"><b>{shortId(table.id)}</b><small>{ticPhaseLabel(table.phase)} · Seq {table.actionSeq.toString()}</small></span>
                      <span className="shared-games__object-value">{table.guest && table.guest !== '0x0' ? 'TWO SEATS' : 'OPEN SEAT'}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="shared-games__empty"><span className="shared-games__empty-rule" /><strong>{pinReady ? 'No public tables found' : 'Table discovery is locked'}</strong><p>{pinReady ? 'No table objects were returned for this package and asset. Refresh to check again.' : props.sourceOnlyReason}</p></div>
              )}
              {props.tablesHaveOlder && (
                <button
                  type="button"
                  className="shared-games__button mt-3 w-full"
                  onClick={() => props.onLoadOlder('tic')}
                  disabled={props.loadingOlder || props.loading || props.busy}
                >
                  {props.loadingOlder ? 'Loading older tables…' : 'Load older tables'}
                </button>
              )}
            </div>

            <div className="shared-games__detail-panel">
              {selectedTable ? (
                <>
                  <div className="shared-games__panel-head">
                    <h3>Table record</h3>
                    <button
                      type="button"
                      className="shared-games__button is-quiet"
                      onClick={() => props.onCopyTableInvite(selectedTable.id)}
                      disabled={props.busy}
                    >
                      {props.copiedTableInviteId === selectedTable.id ? 'Copied link' : 'Copy invite link'}
                    </button>
                  </div>
                  <div className="shared-games__object-id"><small>TABLE OBJECT ID</small><code title={selectedTable.id}>{selectedTable.id}</code></div>
                  <div className="shared-games__seats">
                    <div><small>HOST</small><b>{addressLabel(selectedTable.host)}</b><span>{formatAmount(selectedTable.hostStake, props.asset)} stake</span></div>
                    <div><small>GUEST</small><b>{selectedTable.guest && selectedTable.guest !== '0x0' ? addressLabel(selectedTable.guest) : 'Seat open'}</b><span>{selectedTable.guest && selectedTable.guest !== '0x0' ? 'Joined' : 'Awaiting player'}</span></div>
                  </div>
                  <div className="shared-games__stat-grid">
                    <div><small>PHASE</small><b>{ticPhaseLabel(selectedTable.phase)}</b></div>
                    <div><small>TURN INDEX</small><b>{selectedTable.turn}</b></div>
                    <div><small>ACTION SEQ</small><b>{selectedTable.actionSeq.toString()}</b></div>
                    <div><small>TURN DEADLINE</small><b>{deadlineLabel(selectedTable.turnDeadlineMs, props.nowMs)}</b></div>
                  </div>
                  <div className="shared-games__turn-context">
                    <span className={`shared-games__turn-mark ${selectedTable.turn === 0 ? 'is-x' : 'is-o'}`}>{selectedTable.turn === 0 ? 'X' : 'O'}</span>
                    <div><small>ACTIVE TURN / {selectedTable.turn === 0 ? 'X · HOST' : 'O · GUEST'}</small><b>{addressLabel(selectedTable.turn === 0 ? selectedTable.host : selectedTable.guest)}</b></div>
                  </div>
                  {selectedTable.phase === 2 && (
                    <div className="shared-games__turn-context" role="status">
                      <span className={`shared-games__turn-mark ${selectedTable.result === 2 ? '' : selectedTable.result === 0 ? 'is-x' : 'is-o'}`}>
                        {selectedTable.result === 2 ? '=' : selectedTable.result === 0 ? 'X' : 'O'}
                      </span>
                      <div><small>FINAL RESULT</small><b>{selectedTable.result === 2 ? 'Draw' : selectedTable.result === 0 ? 'Host wins' : 'Guest wins'}</b></div>
                    </div>
                  )}
                  {selectedTable.phase === 3 && (
                    <div className="shared-games__notice is-status" role="status">Lobby expired. The host can claim the full stake refund.</div>
                  )}
                  <div className="shared-games__board-wrap">
                    <div className="shared-games__board-caption"><span>BOARD / X · O · 0 = EMPTY</span><span>LOBBY {deadlineLabel(selectedTable.lobbyDeadlineMs, props.nowMs)}</span></div>
                    <div className="shared-games__board" role="group" aria-label="Tic-Tac-Toe board. Empty cells show zero.">
                      {Array.from({ length: 9 }, (_, cell) => {
                        const value = selectedTable.board[cell] ?? 0;
                        return (
                          <button type="button" key={cell} className={`shared-games__cell ${value === 1 ? 'is-x' : value === 2 ? 'is-o' : ''}`} onClick={() => props.onPlayMove(selectedTable.id, cell)} disabled={!canAct || !selectedTableCanMove || value !== 0} aria-label={`Cell ${cell + 1}, ${value === 0 ? 'empty' : `board value ${value}`}`}>
                            {value === 0 ? <span>{String(cell + 1).padStart(2, '0')}</span> : value === 1 ? 'X' : value === 2 ? 'O' : value}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="shared-games__action-row">
                    <button type="button" className="shared-games__button is-primary" onClick={() => props.onJoinTable(selectedTable.id)} disabled={!canAct || !canJoinSelectedTable || selectedTable.phase !== 0 || BigInt(props.nowMs) >= selectedTable.lobbyDeadlineMs}>Join open table</button>
                    <button type="button" className="shared-games__button" onClick={() => props.onTimeout(selectedTable.id)} disabled={!canAct || !selectedTableCanTimeout}>Call timeout</button>
                    <button type="button" className="shared-games__button is-quiet" onClick={() => props.onRefundTable(selectedTable.id)} disabled={!canAct || !selectedTableCanRefund}>Refund table</button>
                  </div>
                </>
              ) : <div className="shared-games__empty shared-games__empty--detail"><span className="shared-games__empty-rule" /><strong>Select a table to inspect</strong><p>Choose a discovered table to review both seats, board values, turn index, and deadlines.</p></div>}
            </div>
          </div>
        </div>
      )}

      <section className="shared-games__settlement">
        <div className="shared-games__settlement-heading"><div><span className="shared-games__eyebrow">TRANSACTION REVIEW</span><h2>Before anything moves.</h2></div><span>{pinReady ? 'PIN STATUS / READY' : 'PIN STATUS / LOCKED'}</span></div>
        <div className="shared-games__preview">
          <div className="shared-games__preview-title"><span className="shared-games__preview-dot" /> PREVIEW LINES</div>
          {props.previewLines.length ? <ol>{props.previewLines.map((line, index) => <li key={`${index}-${line}`}>{line}</li>)}</ol> : <p>No transaction preview is available. A preview must be supplied before an action can be reviewed.</p>}
        </div>
        <div className="shared-games__payouts">
          <div className="shared-games__payout-head"><h3>Claimable payouts</h3><span>{props.payouts.length} OBJECT{props.payouts.length === 1 ? '' : 'S'}</span></div>
          {props.payouts.length ? props.payouts.map((payout) => (
            <div className="shared-games__payout" key={payout.id}>
              <div><small>PAYOUT OBJECT</small><b title={payout.id}>{shortId(payout.id)}</b></div>
              <strong>{formatAmount(payout.amount, payout.asset)}</strong>
              <button type="button" className="shared-games__button" onClick={() => props.onClaimPayout(payout.id)} disabled={!canAct}>Claim payout</button>
            </div>
          )) : <p className="shared-games__muted">No payout objects were returned for this player.</p>}
        </div>
      </section>
      <footer className="shared-games__footer"><span>STATE SOURCE / SHARED OBJECTS</span><span>NO OUTCOME IS ASSUMED BY THIS VIEW</span></footer>
    </section>
  );
}
