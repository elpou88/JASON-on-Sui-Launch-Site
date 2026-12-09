import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCurrentNetwork, useDAppKit, useWalletConnection } from '@mysten/dapp-kit-react';
import { Transaction } from '@mysten/sui/transactions';
import SharedGamesRoomView, {
  type HorsePool,
  type Payout,
  type SharedGamesAsset,
  type TicTable,
} from '@/components/SharedGamesRoomView';
import { loadCasinoConfig, buildCasinoTarget } from '@/lib/casino-config';

const casinoConfig = loadCasinoConfig();
const gasBudgetMist = 100_000_000n;
const refreshIntervalMs = 5_000;
const zeroAddress = /^0x0+$/i;

type MoveRecord = Record<string, unknown>;
type SharedGameAction =
  | 'create-pool'
  | 'enter-pool'
  | 'close-pool'
  | 'settle-pool'
  | 'refund-pool'
  | 'create-table'
  | 'join-table'
  | 'play-move'
  | 'timeout-table'
  | 'refund-table'
  | 'claim-payout';

function unwrap(value: unknown): unknown {
  let current = value;
  for (let index = 0; index < 3; index += 1) {
    if (!current || typeof current !== 'object' || !('value' in current)) break;
    current = (current as { value: unknown }).value;
  }
  return current;
}

function moveUint(value: unknown, field: string): bigint {
  const scalar = unwrap(value);
  if (typeof scalar !== 'string' && typeof scalar !== 'number' && typeof scalar !== 'bigint') {
    throw new Error(`Shared-game field ${field} is missing.`);
  }
  try {
    const parsed = BigInt(scalar);
    if (parsed < 0n) throw new Error();
    return parsed;
  } catch {
    throw new Error(`Shared-game field ${field} is malformed.`);
  }
}

function moveAddress(value: unknown, field: string): string {
  const scalar = unwrap(value);
  if (typeof scalar !== 'string' || !/^0x[0-9a-f]{1,64}$/i.test(scalar)) {
    throw new Error(`Shared-game field ${field} is malformed.`);
  }
  return scalar;
}

function moveVector(value: unknown, field: string): unknown[] {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object') {
    const record = value as MoveRecord;
    for (const key of ['contents', 'values', 'fields']) {
      if (Array.isArray(record[key])) return record[key] as unknown[];
    }
  }
  throw new Error(`Shared-game field ${field} is malformed.`);
}

function eventData(event: unknown): MoveRecord | null {
  if (!event || typeof event !== 'object') return null;
  const record = event as MoveRecord;
  const json = record.json ?? record.parsedJson ?? record.eventJson;
  return json && typeof json === 'object' ? json as MoveRecord : null;
}

function normalizedMoveType(value: string) {
  return value
    .replace(/0x([0-9a-f]{1,64})/gi, (_match, address: string) => `0x${address.padStart(64, '0')}`)
    .replace(/\s+/g, '')
    .toLowerCase();
}

function assetCoinType(asset: SharedGamesAsset) {
  return asset === 'sui' ? '0x2::sui::SUI' : casinoConfig.jasonCoinType;
}

function isSharedStructType(type: string | undefined, structName: string, asset: SharedGamesAsset) {
  if (!type) return false;
  return casinoConfig.packageLineage.some((packageId) => (
    normalizedMoveType(type)
    === normalizedMoveType(`${packageId}::shared_games::${structName}<${assetCoinType(asset)}>`)
  ));
}

function parseHorsePool(id: string, json: MoveRecord | null | undefined): HorsePool {
  if (!json) throw new Error('Horse-Race pool content is unavailable.');
  const entries = moveVector(json.entries, 'entries').map((rawEntry) => {
    if (!rawEntry || typeof rawEntry !== 'object') throw new Error('A Horse-Race entry is malformed.');
    const entry = rawEntry as MoveRecord;
    const runner = Number(unwrap(entry.runner));
    if (!Number.isInteger(runner) || runner < 0 || runner > 3) {
      throw new Error('A Horse-Race runner value is malformed.');
    }
    return {
      player: moveAddress(entry.player, 'entry.player'),
      runner,
      stake: moveUint(entry.stake, 'entry.stake'),
    };
  });
  const phase = Number(unwrap(json.phase));
  const winningRunner = Number(unwrap(json.winning_runner));
  if (!Number.isInteger(phase) || ![0, 1, 2, 3].includes(phase)) {
    throw new Error('Horse-Race pool phase is malformed.');
  }
  if (!Number.isInteger(winningRunner) || ![0, 1, 2, 3, 255].includes(winningRunner)) {
    throw new Error('Horse-Race result is malformed.');
  }
  return {
    id,
    host: moveAddress(json.host, 'host'),
    phase,
    winningRunner,
    closesAtMs: moveUint(json.closes_at_ms, 'closes_at_ms'),
    total: moveUint(json.total, 'total'),
    entries,
  };
}

function parseTicTable(id: string, json: MoveRecord | null | undefined): TicTable {
  if (!json) throw new Error('Tic-Tac-Toe table content is unavailable.');
  const phase = Number(unwrap(json.phase));
  const result = Number(unwrap(json.result));
  const turn = Number(unwrap(json.turn));
  const board = moveVector(json.board, 'board').map((value) => Number(unwrap(value)));
  if (
    !Number.isInteger(phase) || ![0, 1, 2, 3].includes(phase)
    || !Number.isInteger(result) || ![0, 1, 2, 3, 255].includes(result)
    || !Number.isInteger(turn) || ![0, 1].includes(turn)
    || board.length !== 9 || board.some((value) => !Number.isInteger(value) || value < 0 || value > 2)
  ) {
    throw new Error('Tic-Tac-Toe table state is malformed.');
  }
  return {
    id,
    host: moveAddress(json.host, 'host'),
    guest: moveAddress(json.guest, 'guest'),
    hostStake: moveUint(json.host_stake, 'host_stake'),
    phase,
    result,
    board,
    turn,
    actionSeq: moveUint(json.action_seq, 'action_seq'),
    lobbyDeadlineMs: moveUint(json.lobby_deadline_ms, 'lobby_deadline_ms'),
    turnDeadlineMs: moveUint(json.turn_deadline_ms, 'turn_deadline_ms'),
  };
}

function parseTokenAmount(value: string, decimals: number): bigint | null {
  if (!new RegExp(`^\\d+(?:\\.\\d{0,${decimals}})?$`).test(value.trim())) return null;
  const [whole, fraction = ''] = value.trim().split('.');
  try {
    return BigInt(whole) * 10n ** BigInt(decimals) + BigInt(fraction.padEnd(decimals, '0') || '0');
  } catch {
    return null;
  }
}

function formatTokenAmount(value: bigint, decimals: number) {
  const scale = 10n ** BigInt(decimals);
  const whole = value / scale;
  const fraction = (value % scale).toString().padStart(decimals, '0').replace(/0+$/, '');
  return `${whole}${fraction ? `.${fraction}` : ''}`;
}

function sameAddress(left: string, right: string) {
  const normalize = (value: string) => {
    const trimmed = value.trim().toLowerCase();
    return /^0x[0-9a-f]+$/.test(trimmed)
      ? `0x${trimmed.slice(2).padStart(64, '0')}`
      : trimmed;
  };
  return normalize(left) === normalize(right);
}

function friendlyError(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function readSharedGameInvite() {
  if (typeof window === 'undefined') return { asset: 'sui' as const, tableId: null, error: null };
  const params = new URLSearchParams(window.location.search);
  const requestedAsset = params.get('sharedAsset');
  const rawTableId = params.get('sharedTable')?.trim() || '';
  if (rawTableId && !/^0x[0-9a-f]{1,64}$/i.test(rawTableId)) {
    return {
      asset: requestedAsset === 'jason' ? 'jason' as const : 'sui' as const,
      tableId: null,
      error: 'This Tic-Tac-Toe invite has an invalid table ID.',
    };
  }
  return {
    asset: requestedAsset === 'jason' ? 'jason' as const : 'sui' as const,
    tableId: rawTableId || null,
    error: null,
  };
}

async function copyText(value: string) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return;
    } catch {
      // Fall through to the browser's synchronous clipboard fallback.
    }
  }
  const textArea = document.createElement('textarea');
  textArea.value = value;
  textArea.setAttribute('readonly', '');
  textArea.style.position = 'fixed';
  textArea.style.opacity = '0';
  document.body.appendChild(textArea);
  textArea.select();
  const copied = document.execCommand('copy');
  document.body.removeChild(textArea);
  if (!copied) throw new Error('Clipboard access is unavailable. Copy the table ID from the room details instead.');
}

export default function SharedGamesRoom({ room }: { room: 'horse' | 'tic' }) {
  const dAppKit = useDAppKit();
  const connection = useWalletConnection();
  const currentNetwork = useCurrentNetwork();
  const account = connection.account;
  const [invite] = useState(readSharedGameInvite);
  const [asset, setAsset] = useState<SharedGamesAsset>(invite.asset);
  const [stake, setStake] = useState('0.01');
  const [selectedRunner, setSelectedRunner] = useState(0);
  const [pools, setPools] = useState<HorsePool[]>([]);
  const [tables, setTables] = useState<TicTable[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [selectedPoolId, setSelectedPoolId] = useState<string | null>(null);
  const [selectedTableId, setSelectedTableId] = useState<string | null>(invite.tableId);
  const [loading, setLoading] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [poolsHaveOlder, setPoolsHaveOlder] = useState(false);
  const [tablesHaveOlder, setTablesHaveOlder] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(invite.error);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [copiedTableInviteId, setCopiedTableInviteId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());
  const submittingRef = useRef(false);
  const refreshGenerationRef = useRef(0);
  const knownPoolIds = useRef<string[]>([]);
  const knownTableIds = useRef<string[]>([]);
  const poolEventCursors = useRef(new Map<string, string | null>());
  const tableEventCursors = useRef(new Map<string, string | null>());

  const decimals = asset === 'sui' ? 9 : 6;
  const coinType = assetCoinType(asset);
  const connectedAddress = account?.address ?? null;
  const enabled = casinoConfig.sharedGamesEnabled
    && Boolean(casinoConfig.network)
    && casinoConfig.network !== 'mainnet'
    && currentNetwork === casinoConfig.network;

  const sourceOnlyReason = useMemo(() => {
    if (casinoConfig.network === 'mainnet') {
      return 'Horse-Race Pools and Tic-Tac-Toe are source-only and are never enabled on mainnet.';
    }
    if (!casinoConfig.sharedGamesEnabled) {
      return 'Room state is read-only. Transactions stay locked until the exact non-mainnet package, ABI, and wallet-preview gates pass.';
    }
    if (!connectedAddress) return 'Room state is read-only until a wallet connects; transaction submission remains disabled.';
    if (currentNetwork !== casinoConfig.network) {
      return `The wallet is connected to ${currentNetwork}; switch it to ${casinoConfig.network} before signing.`;
    }
    return 'Shared-game calls are restricted to the verified non-mainnet package.';
  }, [connectedAddress, currentNetwork]);

  const refreshRooms = useCallback(async () => {
    const requestId = ++refreshGenerationRef.current;
    const network = casinoConfig.network;
    if (!network || !casinoConfig.packageId || !/^0x[0-9a-f]{1,64}$/i.test(casinoConfig.packageId)) {
      setPools([]);
      setTables([]);
      setPayouts([]);
      setError('A valid configured casino package and network are required to read shared-game state.');
      return;
    }
    if (network.toLowerCase() === 'mainnet') {
      setPools([]);
      setTables([]);
      setPayouts([]);
      setPoolsHaveOlder(false);
      setTablesHaveOlder(false);
      setError(invite.error);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const client = dAppKit.getClient(network);
      const packageIds = [...new Set(casinoConfig.packageLineage)].filter(Boolean);
      const [poolEventPages, tableEventPages] = await Promise.all([
        Promise.all(packageIds.map((packageId) => client.listEvents({
          filter: { eventType: `${packageId}::shared_games::HorseRacePoolCreatedEvent` },
          limit: 50,
          order: 'descending',
        }))),
        Promise.all(packageIds.map((packageId) => client.listEvents({
          filter: { eventType: `${packageId}::shared_games::TicTacToeCreatedEvent` },
          limit: 50,
          order: 'descending',
        }))),
      ]);
      for (const [index, packageId] of packageIds.entries()) {
        const poolPage = poolEventPages[index];
        const tablePage = tableEventPages[index];
        if (!poolEventCursors.current.has(packageId)) {
          if (poolPage.hasNextPage && !poolPage.endCursor) {
            throw new Error('The wallet returned an incomplete Horse-Race event page.');
          }
          poolEventCursors.current.set(packageId, poolPage.hasNextPage ? poolPage.endCursor : null);
        }
        if (!tableEventCursors.current.has(packageId)) {
          if (tablePage.hasNextPage && !tablePage.endCursor) {
            throw new Error('The wallet returned an incomplete Tic-Tac-Toe event page.');
          }
          tableEventCursors.current.set(packageId, tablePage.hasNextPage ? tablePage.endCursor : null);
        }
      }
      setPoolsHaveOlder([...poolEventCursors.current.values()].some(Boolean));
      setTablesHaveOlder([...tableEventCursors.current.values()].some(Boolean));
      const newPoolIds = poolEventPages.flatMap((page) => page.events.map((event) => {
        const data = eventData(event);
        return typeof data?.pool_id === 'string' ? data.pool_id : '';
      }).filter(Boolean));
      const newTableIds = tableEventPages.flatMap((page) => page.events.map((event) => {
        const data = eventData(event);
        return typeof data?.table_id === 'string' ? data.table_id : '';
      }).filter(Boolean));
      const poolIds = [...new Set([...newPoolIds, ...knownPoolIds.current])];
      const tableIds = [...new Set([...newTableIds, ...knownTableIds.current, ...(invite.tableId ? [invite.tableId] : [])])];
      const [poolResults, tableResults] = await Promise.all([
        Promise.all(poolIds.map(async (id) => {
          try {
            const response = await client.getObject({ objectId: id, include: { json: true } });
            const object = response.object as { type?: string; json?: MoveRecord | null };
            if (!isSharedStructType(object.type, 'HorseRacePool', asset)) return null;
            return parseHorsePool(id, object.json);
          } catch {
            return null;
          }
        })),
        Promise.all(tableIds.map(async (id) => {
          try {
            const response = await client.getObject({ objectId: id, include: { json: true } });
            const object = response.object as { type?: string; json?: MoveRecord | null };
            if (!isSharedStructType(object.type, 'TicTacToeTable', asset)) {
              if (id === invite.tableId) {
                throw new Error('This invite does not point to a Tic-Tac-Toe table for the selected asset and package.');
              }
              return null;
            }
            return parseTicTable(id, object.json);
          } catch (tableError) {
            if (id === invite.tableId) throw tableError;
            return null;
          }
        })),
      ]);
      if (requestId !== refreshGenerationRef.current) return;
      knownPoolIds.current = poolIds;
      knownTableIds.current = tableIds;
      const nextPools = poolResults.filter((value): value is HorsePool => value !== null);
      const nextTables = tableResults.filter((value): value is TicTable => value !== null);
      setPools(nextPools);
      setTables(nextTables);
      setSelectedPoolId((current) => nextPools.some((pool) => pool.id === current) ? current : nextPools[0]?.id ?? null);
      setSelectedTableId((current) => nextTables.some((table) => table.id === current) ? current : nextTables[0]?.id ?? null);
      if (invite.error) setError(invite.error);

      if (connectedAddress) {
        const owned: Payout[] = [];
        let cursor: string | null = null;
        do {
          const page: {
            objects: Array<{ type?: string; objectId?: string; json?: unknown }>;
            cursor: string | null;
            hasNextPage: boolean;
          } = await client.listOwnedObjects({
            owner: connectedAddress,
            limit: 50,
            cursor,
            include: { json: true },
          });
          for (const object of page.objects) {
            const type = normalizedMoveType(object.type || '');
            const payoutAsset = (['sui', 'jason'] as const).find((candidate) => (
              casinoConfig.packageLineage.some((packageId) => type === normalizedMoveType(
                `${packageId}::shared_games::SharedGamePayout<${assetCoinType(candidate)}>`,
              ))
            ));
            if (!payoutAsset || !object.objectId) continue;
            const json = object.json && typeof object.json === 'object'
              ? object.json as MoveRecord
              : {};
            if (String(unwrap(json.player) || '').toLowerCase() !== connectedAddress.toLowerCase()) {
              throw new Error('An owned shared-game payout has a different player address. It remains unavailable.');
            }
            owned.push({
              id: object.objectId,
              amount: moveUint(json.amount, 'payout.amount'),
              asset: payoutAsset,
            });
          }
          cursor = page.hasNextPage ? page.cursor : null;
          if (page.hasNextPage && !cursor) throw new Error('The wallet returned an incomplete payout-object list.');
        } while (cursor);
        if (requestId !== refreshGenerationRef.current) return;
        setPayouts(owned);
      } else {
        setPayouts([]);
      }
    } catch (refreshError) {
      if (requestId === refreshGenerationRef.current) setError(friendlyError(refreshError));
    } finally {
      if (requestId === refreshGenerationRef.current) setLoading(false);
    }
  }, [asset, connectedAddress, dAppKit, invite]);

  const loadOlderRooms = useCallback(async (room: 'horse' | 'tic') => {
    if (loadingOlder || !casinoConfig.network) return;
    const cursors = room === 'horse' ? poolEventCursors.current : tableEventCursors.current;
    const available = [...cursors.entries()].filter((entry): entry is [string, string] => Boolean(entry[1]));
    if (available.length === 0) {
      room === 'horse' ? setPoolsHaveOlder(false) : setTablesHaveOlder(false);
      return;
    }
    setLoadingOlder(true);
    setError(null);
    try {
      const client = dAppKit.getClient(casinoConfig.network);
      const pages = await Promise.all(available.map(([packageId, cursor]) => client.listEvents({
        filter: {
          eventType: `${packageId}::shared_games::${room === 'horse' ? 'HorseRacePoolCreatedEvent' : 'TicTacToeCreatedEvent'}`,
        },
        limit: 50,
        order: 'descending',
        before: cursor,
      })));
      const olderIds = pages.flatMap((page) => page.events.map((event) => {
        const data = eventData(event);
        const id = room === 'horse' ? data?.pool_id : data?.table_id;
        return typeof id === 'string' ? id : '';
      }).filter(Boolean));
      pages.forEach((page, index) => {
        const [packageId] = available[index];
        if (page.hasNextPage && !page.endCursor) {
          throw new Error(`The wallet returned an incomplete ${room === 'horse' ? 'Horse-Race' : 'Tic-Tac-Toe'} event page.`);
        }
        cursors.set(packageId, page.hasNextPage ? page.endCursor : null);
      });
      if (room === 'horse') {
        knownPoolIds.current = [...new Set([...knownPoolIds.current, ...olderIds])];
        setPoolsHaveOlder([...poolEventCursors.current.values()].some(Boolean));
      } else {
        knownTableIds.current = [...new Set([...knownTableIds.current, ...olderIds])];
        setTablesHaveOlder([...tableEventCursors.current.values()].some(Boolean));
      }
      await refreshRooms();
    } catch (pageError) {
      setError(friendlyError(pageError));
    } finally {
      setLoadingOlder(false);
    }
  }, [dAppKit, loadingOlder, refreshRooms]);

  const copyTableInvite = useCallback(async (tableId: string) => {
    const inviteUrl = new URL(
      `${import.meta.env.BASE_URL.replace(/\/$/, '')}/casino`,
      window.location.origin,
    );
    inviteUrl.searchParams.set('sharedTable', tableId);
    inviteUrl.searchParams.set('sharedAsset', asset);
    inviteUrl.hash = 'floor';
    try {
      await copyText(inviteUrl.toString());
      setCopiedTableInviteId(tableId);
      setStatusMessage('Tic-Tac-Toe invite link copied.');
    } catch (copyError) {
      setStatusMessage(friendlyError(copyError));
    }
  }, [asset]);

  useEffect(() => {
    void refreshRooms();
    const interval = window.setInterval(() => void refreshRooms(), refreshIntervalMs);
    return () => window.clearInterval(interval);
  }, [refreshRooms]);

  useEffect(() => {
    const interval = window.setInterval(() => setNowMs(Date.now()), 1_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    setStake(asset === 'jason' ? '1' : '0.01');
  }, [asset]);

  const selectedPool = pools.find((pool) => pool.id === selectedPoolId) ?? null;
  const selectedTable = tables.find((table) => table.id === selectedTableId) ?? null;

  const previewLines = useMemo(() => {
    const stakeValue = parseTokenAmount(stake, decimals);
    const lines = [
      `Target: ${casinoConfig.packageId}::shared_games`,
      `Asset type: ${coinType}`,
    ];
    if (selectedPool) {
      lines.push(`Pool: ${selectedPool.id}`);
      lines.push(`Entry: enter_${asset}_horse_race_pool(pool, runner=${selectedRunner}, Coin<${coinType}>, Clock)`);
      lines.push(`Entry stake: ${stakeValue === null ? 'invalid amount' : `${formatTokenAmount(stakeValue, decimals)} ${asset.toUpperCase()}`}`);
      lines.push(`Close: close_${asset}_horse_race_pool(pool) · host only`);
      lines.push(`Settle: settle_${asset}_horse_race_pool(pool, Random, Clock)`);
      lines.push(`Refund: refund_${asset}_horse_race_pool(pool, Clock) · fewer than two entries after close`);
    } else {
      lines.push(`Create: create_${asset}_horse_race_pool(Clock)`);
    }
    if (selectedTable) {
      lines.push(`Table: ${selectedTable.id}`);
      lines.push(`Join: join_${asset}_tic_tac_toe(table, exact host stake Coin<${coinType}>, Clock)`);
      lines.push(`Move: play_${asset}_tic_tac_toe(table, cell, expected_action_seq=${selectedTable.actionSeq}, Clock)`);
      lines.push(`Timeout: timeout_${asset}_tic_tac_toe(table, expected_action_seq=${selectedTable.actionSeq}, Clock)`);
      lines.push(`Refund: refund_expired_${asset}_tic_tac_toe(table, Clock) · expired one-player lobby`);
    } else {
      lines.push(`Create: create_${asset}_tic_tac_toe(Coin<${coinType}>, Clock)`);
    }
    lines.push(`Payout: claim_shared_game_payout<${coinType}>(owned payout object)`);
    return lines;
  }, [asset, coinType, decimals, selectedPool, selectedRunner, selectedTable, stake]);

  const submit = async (action: SharedGameAction, objectId?: string, cell?: number, payout?: Payout) => {
    if (submittingRef.current) return;
    if (!enabled || !account || !casinoConfig.network) {
      setStatusMessage(sourceOnlyReason || 'This shared-game action is locked.');
      return;
    }
    if (currentNetwork !== casinoConfig.network) {
      setStatusMessage(`Wallet network mismatch. Switch to ${casinoConfig.network} before signing.`);
      return;
    }
    submittingRef.current = true;
    setBusy(true);
    setError(null);
    setStatusMessage('Building the exact shared-game transaction for wallet review.');
    try {
      const client = dAppKit.getClient(casinoConfig.network);
      const latestPool = objectId && action.includes('pool')
        ? await client.getObject({ objectId, include: { json: true } })
        : null;
      const latestTable = objectId && (
        action.includes('table') || action === 'join-table' || action === 'play-move'
      )
        ? await client.getObject({ objectId: objectId!, include: { json: true } })
        : null;
      const poolObject = latestPool?.object as { type?: string; json?: MoveRecord | null } | undefined;
      const tableObject = latestTable?.object as { type?: string; json?: MoveRecord | null } | undefined;
      const freshPool = poolObject && isSharedStructType(poolObject.type, 'HorseRacePool', asset)
        ? parseHorsePool(objectId!, poolObject.json)
        : null;
      const freshTable = tableObject && isSharedStructType(tableObject.type, 'TicTacToeTable', asset)
        ? parseTicTable(objectId!, tableObject.json)
        : null;
      if (latestPool && !freshPool) throw new Error('The selected object is not a Horse-Race pool for the selected asset.');
      if (latestTable && !freshTable) throw new Error('The selected object is not a Tic-Tac-Toe table for the selected asset.');
      const tx = new Transaction();
      tx.setSender(account.address);
      tx.setGasBudget(gasBudgetMist);
      const selectedStake = parseTokenAmount(stake, decimals);
      const takeStake = (amount: bigint) => tx.coin({ balance: amount, type: coinType });
      const requireValidStake = (amount: bigint | null, label: string): bigint => {
        if (amount === null || amount < 1_000_000n || amount > 10_000_000_000n) {
          const range = asset === 'sui' ? '0.001 and 10 SUI' : '1 and 10,000 JASON';
          throw new Error(`${label} must be between ${range}.`);
        }
        return amount;
      };
      const clock = () => tx.object('0x6');
      let functionName = '';
      let argumentsList: Parameters<typeof tx.moveCall>[0]['arguments'] = [];
      let typeArguments: string[] | undefined;
      switch (action) {
        case 'create-pool':
          functionName = `create_${asset}_horse_race_pool`;
          argumentsList = [clock()];
          break;
        case 'enter-pool':
          if (!objectId || !freshPool) throw new Error('Refresh and select a Horse-Race pool first.');
          const entryStake = requireValidStake(selectedStake, 'Entry stake');
          if (
            freshPool.phase !== 0
            || BigInt(Date.now()) >= freshPool.closesAtMs
            || freshPool.entries.length >= 64
            || freshPool.entries.some((entry) => sameAddress(entry.player, account.address))
          ) {
            throw new Error('This pool is closed, full, expired, or already contains an entry from this wallet.');
          }
          if (!Number.isInteger(selectedRunner) || selectedRunner < 0 || selectedRunner > 3) {
            throw new Error('Choose a runner number from 0 through 3.');
          }
          functionName = `enter_${asset}_horse_race_pool`;
          argumentsList = [tx.object(objectId), tx.pure.u8(selectedRunner), takeStake(entryStake), clock()];
          break;
        case 'close-pool':
          if (!objectId || !freshPool) throw new Error('Select a Horse-Race pool first.');
          if (
            freshPool.phase !== 0
            || freshPool.entries.length < 2
            || !sameAddress(freshPool.host, account.address)
          ) {
            throw new Error('Only the host can close an open pool after at least two wallets have entered.');
          }
          functionName = `close_${asset}_horse_race_pool`;
          argumentsList = [tx.object(objectId)];
          break;
        case 'settle-pool':
          if (!objectId || !freshPool) throw new Error('Select a Horse-Race pool first.');
          if (
            freshPool.entries.length < 2
            || !(freshPool.phase === 1 || (freshPool.phase === 0 && BigInt(Date.now()) >= freshPool.closesAtMs))
          ) {
            throw new Error('A Horse-Race pool can settle only after closing, with at least two entries.');
          }
          functionName = `settle_${asset}_horse_race_pool`;
          argumentsList = [tx.object(objectId), tx.object('0x8'), clock()];
          break;
        case 'refund-pool':
          if (!objectId || !freshPool) throw new Error('Select a Horse-Race pool first.');
          if (
            freshPool.phase !== 0
            || freshPool.entries.length >= 2
            || BigInt(Date.now()) < freshPool.closesAtMs
          ) {
            throw new Error('Only an expired open pool with fewer than two entries can be refunded.');
          }
          functionName = `refund_${asset}_horse_race_pool`;
          argumentsList = [tx.object(objectId), clock()];
          break;
        case 'create-table':
          const tableStake = requireValidStake(selectedStake, 'Tic-Tac-Toe stake');
          functionName = `create_${asset}_tic_tac_toe`;
          argumentsList = [takeStake(tableStake), clock()];
          break;
        case 'join-table': {
          if (!objectId || !freshTable) throw new Error('Select an open Tic-Tac-Toe table first.');
          if (
            freshTable.phase !== 0
            || BigInt(Date.now()) >= freshTable.lobbyDeadlineMs
            || !zeroAddress.test(freshTable.guest)
            || sameAddress(account.address, freshTable.host)
          ) {
            throw new Error('This Tic-Tac-Toe lobby is closed, expired, already joined, or belongs to this wallet.');
          }
          if (selectedStake === null || selectedStake !== freshTable.hostStake) {
            throw new Error(`Joining requires the exact host stake of ${formatTokenAmount(freshTable.hostStake, decimals)} ${asset.toUpperCase()}.`);
          }
          functionName = `join_${asset}_tic_tac_toe`;
          argumentsList = [tx.object(objectId), takeStake(freshTable.hostStake), clock()];
          break;
        }
        case 'play-move': {
          if (!objectId || cell === undefined || !freshTable) throw new Error('Refresh the table before playing a move.');
          const activePlayer = freshTable.turn === 0 ? freshTable.host : freshTable.guest;
          if (
            freshTable.phase !== 1
            || BigInt(Date.now()) >= freshTable.turnDeadlineMs
            || !sameAddress(account.address, activePlayer)
            || !Number.isInteger(cell)
            || cell < 0 || cell > 8
            || freshTable.board[cell] !== 0
          ) {
            throw new Error('This move is invalid for the current player, turn deadline, or board state. Refresh before trying again.');
          }
          functionName = `play_${asset}_tic_tac_toe`;
          argumentsList = [
            tx.object(objectId),
            tx.pure.u8(cell),
            tx.pure.u64(freshTable.actionSeq),
            clock(),
          ];
          break;
        }
        case 'timeout-table':
          if (!objectId || !freshTable) throw new Error('Refresh the table before calling a timeout.');
          if (freshTable.phase !== 1 || BigInt(Date.now()) < freshTable.turnDeadlineMs) {
            throw new Error('The active turn deadline has not passed.');
          }
          functionName = `timeout_${asset}_tic_tac_toe`;
          argumentsList = [tx.object(objectId), tx.pure.u64(freshTable.actionSeq), clock()];
          break;
        case 'refund-table':
          if (!objectId || !freshTable) throw new Error('Select an expired Tic-Tac-Toe lobby first.');
          if (freshTable.phase !== 0 || BigInt(Date.now()) < freshTable.lobbyDeadlineMs) {
            throw new Error('Only an expired one-player Tic-Tac-Toe lobby can be refunded.');
          }
          functionName = `refund_expired_${asset}_tic_tac_toe`;
          argumentsList = [tx.object(objectId), clock()];
          break;
        case 'claim-payout':
          if (!payout) throw new Error('Select an owned payout object first.');
          functionName = 'claim_shared_game_payout';
          typeArguments = [assetCoinType(payout.asset)];
          argumentsList = [tx.object(payout.id)];
          break;
      }
      tx.moveCall({
        target: buildCasinoTarget(casinoConfig, 'shared_games', functionName),
        arguments: argumentsList,
        ...(typeArguments ? { typeArguments } : {}),
      });

      const resolvedTx = Transaction.from(await tx.build({ client }));
      setStatusMessage('Transaction built. Review the shared-object IDs and exact token amount in your wallet.');
      const result = await dAppKit.signAndExecuteTransaction({ transaction: await resolvedTx.toJSON() });
      if ('FailedTransaction' in result) {
        throw new Error(result.FailedTransaction?.status.error?.message || 'The wallet transaction failed.');
      }
      const digest = result.Transaction.digest;
      setStatusMessage(`Wallet approved. Confirming shared-game transaction ${digest.slice(0, 10)}…`);
      const confirmation = await client.waitForTransaction({
        digest,
        include: { events: true },
        timeout: 45_000,
        pollSchedule: [0, 250, 600, 1_200, 2_500, 5_000, 9_000, 15_000],
      });
      if (!('Transaction' in confirmation) || !confirmation.Transaction) {
        throw new Error(`Transaction ${digest} was submitted, but its final status could not be read. Refresh the room before retrying.`);
      }
      if (!confirmation.Transaction.status.success) {
        throw new Error(
          confirmation.Transaction.status.error?.message
          || `Transaction ${digest} reached the chain but did not succeed.`,
        );
      }
      const events = confirmation.Transaction.events || [];
      if (action === 'create-pool') {
        const created = events.find((event) => event.eventType.endsWith('::HorseRacePoolCreatedEvent'));
        const id = eventData(created)?.pool_id;
        if (typeof id !== 'string') throw new Error(`Transaction ${digest} confirmed without a Horse-Race pool ID.`);
        knownPoolIds.current = [id, ...knownPoolIds.current.filter((knownId) => knownId !== id)];
        setSelectedPoolId(id);
      }
      if (action === 'create-table') {
        const created = events.find((event) => event.eventType.endsWith('::TicTacToeCreatedEvent'));
        const id = eventData(created)?.table_id;
        if (typeof id !== 'string') throw new Error(`Transaction ${digest} confirmed without a Tic-Tac-Toe table ID.`);
        knownTableIds.current = [id, ...knownTableIds.current.filter((knownId) => knownId !== id)];
        setSelectedTableId(id);
      }
      setStatusMessage(`Transaction confirmed on ${casinoConfig.network}. Digest: ${digest}`);
      await refreshRooms();
    } catch (transactionError) {
      const message = friendlyError(transactionError);
      setError(message);
      setStatusMessage(`Transaction failed or needs review: ${message}`);
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  };

  return (
    <SharedGamesRoomView
      asset={asset}
      network={casinoConfig.network}
      verifiedPackageId={casinoConfig.sharedGamesVerifiedPackageId}
      connectedAddress={connectedAddress}
      enabled={enabled}
      sourceOnlyReason={sourceOnlyReason}
      pools={pools}
      tables={tables}
      payouts={payouts}
      selectedPoolId={selectedPoolId}
      selectedTableId={selectedTableId}
      stake={stake}
      selectedRunner={selectedRunner}
      loading={loading}
      error={error}
      busy={busy}
      statusMessage={statusMessage}
      previewLines={previewLines}
      nowMs={nowMs}
      room={room}
      copiedTableInviteId={copiedTableInviteId}
      poolsHaveOlder={poolsHaveOlder}
      tablesHaveOlder={tablesHaveOlder}
      loadingOlder={loadingOlder}
      onAssetChange={setAsset}
      onStakeChange={setStake}
      onRunnerChange={setSelectedRunner}
      onSelectPool={setSelectedPoolId}
      onSelectTable={setSelectedTableId}
      onCreatePool={() => void submit('create-pool')}
      onEnterPool={(id) => void submit('enter-pool', id)}
      onSettlePool={(id) => void submit('settle-pool', id)}
      onRefundPool={(id) => void submit('refund-pool', id)}
      onClosePool={(id) => void submit('close-pool', id)}
      onCreateTable={() => void submit('create-table')}
      onJoinTable={(id) => void submit('join-table', id)}
      onPlayMove={(id, cell) => void submit('play-move', id, cell)}
      onTimeout={(id) => void submit('timeout-table', id)}
      onRefundTable={(id) => void submit('refund-table', id)}
      onClaimPayout={(id) => {
        const payout = payouts.find((item) => item.id === id);
        if (payout) void submit('claim-payout', id, undefined, payout);
      }}
      onRefresh={() => void refreshRooms()}
      onCopyTableInvite={(id) => void copyTableInvite(id)}
      onLoadOlder={(room) => void loadOlderRooms(room)}
    />
  );
}
