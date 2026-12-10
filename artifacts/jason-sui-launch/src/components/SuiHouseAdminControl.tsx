import { useCallback, useEffect, useRef, useState } from 'react';
import { ExternalLink, RefreshCw, ShieldCheck, WalletCards } from 'lucide-react';
import { useCurrentNetwork, useDAppKit, useWalletConnection } from '@mysten/dapp-kit-react';
import { ConnectModal } from '@mysten/dapp-kit-react/ui';
import type { SuiClientTypes } from '@mysten/sui/client';
import { Transaction } from '@mysten/sui/transactions';
import {
  buildCasinoTarget,
  expectedStructType,
  parseHouseObject,
  requiredLiquidityMist,
  STANDALONE_MAINNET_CASINO_ORIGINAL_PACKAGE_ID,
  STANDALONE_MAINNET_CASINO_PACKAGE_ID,
  type CasinoConfig,
  type ValidatedHouse,
} from '@/lib/casino-config';
import { normalizeSuiAddress } from '@/lib/sui-coin-discovery';
import { readCasinoHouseLockedReserve } from '@/lib/casino-house-reserve-reader';
import { HouseGameReserveMatrix } from '@/components/HouseGameReserveMatrix';

const SUI_DECIMALS = 9;
const SUI_SCALE = 10n ** BigInt(SUI_DECIMALS);
const MAX_SUI_HOUSE_BET_MIST = 100_000_000_000n;
const ADMIN_GAS_BUDGET = 100_000_000;
const SUI_HOUSE_CONFIG = {
  packageId: STANDALONE_MAINNET_CASINO_PACKAGE_ID,
  originalPackageId: STANDALONE_MAINNET_CASINO_ORIGINAL_PACKAGE_ID,
  packageLineage: [
    STANDALONE_MAINNET_CASINO_ORIGINAL_PACKAGE_ID,
    STANDALONE_MAINNET_CASINO_PACKAGE_ID,
  ],
  houseId: '0x335d3b6fd98005bd82f621f1a988c54bd7e83ed68295866cad9beb7b12454be0',
} satisfies Pick<CasinoConfig, 'packageId' | 'originalPackageId' | 'packageLineage'> & {
  houseId: string;
};

type HouseSnapshot = {
  house: ValidatedHouse;
  lockedReserveMist: bigint;
  adminCapIds: string[];
};

function formatSuiAmount(mist: bigint, localized = false) {
  const whole = mist / SUI_SCALE;
  const fraction = (mist % SUI_SCALE)
    .toString()
    .padStart(SUI_DECIMALS, '0')
    .replace(/0+$/, '');
  const formattedWhole = localized ? whole.toLocaleString('en-US') : whole.toString();
  return `${formattedWhole}${fraction ? `.${fraction}` : ''}`;
}

function parseSuiAmount(value: string) {
  const normalized = value.trim();
  if (!/^\d+(?:\.\d{1,9})?$/.test(normalized)) return null;
  const [whole, fraction = ''] = normalized.split('.');
  return BigInt(whole) * SUI_SCALE + BigInt(fraction.padEnd(SUI_DECIMALS, '0') || '0');
}

function isCasinoAdminCap(type: string | undefined) {
  if (!type) return false;
  const [packageId, moduleName, structName] = type.split('::');
  return moduleName === 'casino'
    && structName === 'AdminCap'
    && SUI_HOUSE_CONFIG.packageLineage.some(
      (candidate) => normalizeSuiAddress(candidate) === normalizeSuiAddress(packageId || ''),
    );
}

function shortenId(value: string) {
  return `${value.slice(0, 8)}…${value.slice(-6)}`;
}

function wait(milliseconds: number) {
  return new Promise<void>((resolve) => window.setTimeout(resolve, milliseconds));
}

export function SuiHouseAdminControl() {
  const dAppKit = useDAppKit();
  const connection = useWalletConnection();
  const currentNetwork = useCurrentNetwork();
  const account = connection.account;
  const [house, setHouse] = useState<ValidatedHouse | null>(null);
  const [lockedReserveMist, setLockedReserveMist] = useState<bigint | null>(null);
  const [maximumBetInput, setMaximumBetInput] = useState('');
  const [adminCapIds, setAdminCapIds] = useState<string[]>([]);
  const [selectedAdminCapId, setSelectedAdminCapId] = useState('');
  const [capScan, setCapScan] = useState<'idle' | 'checking' | 'checked' | 'failed'>('idle');
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [transactionDigest, setTransactionDigest] = useState('');
  const [connectOpen, setConnectOpen] = useState(false);
  const [connectNonce, setConnectNonce] = useState(0);
  const [capError, setCapError] = useState('');
  const busyRef = useRef(false);
  const walletModalRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const modal = walletModalRef.current;
    if (!modal) return;
    const handleClosed = () => setConnectOpen(false);
    modal.addEventListener('closed', handleClosed);
    return () => modal.removeEventListener('closed', handleClosed);
  }, [connectNonce]);

  useEffect(() => {
    if (account?.address) setConnectOpen(false);
  }, [account?.address]);

  const openWalletPicker = () => {
    setConnectNonce((current) => current + 1);
    setConnectOpen(true);
  };

  const discoverAdminCaps = useCallback(async (
    client: ReturnType<typeof dAppKit.getClient>,
    owner: string,
  ) => {
    const found: string[] = [];
    let cursor: string | null = null;
    do {
      const page: SuiClientTypes.ListOwnedObjectsResponse<{ json: true }> = await client.listOwnedObjects<{ json: true }>({
        owner: normalizeSuiAddress(owner),
        limit: 50,
        cursor,
        include: { json: true },
      });
      for (const object of page.objects) {
        if (isCasinoAdminCap(object.type)) found.push(object.objectId);
      }
      cursor = page.hasNextPage ? page.cursor : null;
      if (page.hasNextPage && !cursor) {
        throw new Error('The wallet returned an incomplete AdminCap ownership page.');
      }
    } while (cursor);
    return found;
  }, [dAppKit]);

  const inspectHouse = useCallback(async (): Promise<HouseSnapshot> => {
    const client = dAppKit.getClient('mainnet');
    const [packageResponse, houseResponse, currentLockedReserveMist] = await Promise.all([
      client.getObject({ objectId: SUI_HOUSE_CONFIG.packageId }),
      client.getObject({ objectId: SUI_HOUSE_CONFIG.houseId, include: { json: true } }),
      readCasinoHouseLockedReserve(SUI_HOUSE_CONFIG.houseId),
    ]);
    if (packageResponse.object.type !== 'package') {
      throw new Error('The configured casino package is not a published Move package.');
    }
    if (!expectedStructType(SUI_HOUSE_CONFIG, 'House')(houseResponse.object.type)) {
      throw new Error(`The configured SUI House has an unexpected type: ${houseResponse.object.type}.`);
    }
    const currentHouse = parseHouseObject(houseResponse.object.json);
    let foundAdminCaps: string[] = [];
    if (account?.address) foundAdminCaps = await discoverAdminCaps(client, account.address);
    return {
      house: currentHouse,
      lockedReserveMist: currentLockedReserveMist,
      adminCapIds: foundAdminCaps,
    };
  }, [account?.address, dAppKit, discoverAdminCaps]);

  const refreshStatus = useCallback(async () => {
    setLoading(true);
    setError('');
    setNotice('');
    setCapError('');
    setCapScan(account?.address ? 'checking' : 'idle');
    try {
      const snapshot = await inspectHouse();
      setHouse(snapshot.house);
      setLockedReserveMist(snapshot.lockedReserveMist);
      setMaximumBetInput(formatSuiAmount(snapshot.house.maxBet));
      setAdminCapIds(snapshot.adminCapIds);
      setSelectedAdminCapId((current) => (
        snapshot.adminCapIds.includes(current) ? current : snapshot.adminCapIds[0] || ''
      ));
      setCapScan(account?.address ? 'checked' : 'idle');
    } catch (refreshError) {
      setHouse(null);
      setLockedReserveMist(null);
      setMaximumBetInput('');
      setAdminCapIds([]);
      setSelectedAdminCapId('');
      setCapError(refreshError instanceof Error ? refreshError.message : 'Could not verify the live SUI House.');
      setCapScan(account?.address ? 'failed' : 'idle');
      setError(refreshError instanceof Error ? refreshError.message : 'Could not verify the live SUI House.');
    } finally {
      setLoading(false);
    }
  }, [account?.address, inspectHouse]);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  const updateMaximumBet = async () => {
    const targetMaxBet = parseSuiAmount(maximumBetInput);
    if (targetMaxBet === null || targetMaxBet <= 0n) {
      setError('Enter a maximum bet greater than 0 SUI, using up to 9 decimal places.');
      return;
    }
    if (targetMaxBet > MAX_SUI_HOUSE_BET_MIST) {
      setError('The SUI House maximum cannot exceed the 100 SUI contract ceiling.');
      return;
    }
    if (busyRef.current) return;
    if (!account?.address) {
      openWalletPicker();
      setError('Connect the wallet that owns the casino AdminCap before continuing.');
      return;
    }
    if (currentNetwork !== 'mainnet') {
      dAppKit.switchNetwork('mainnet');
      setNotice('Switch the connected wallet to mainnet, then refresh status. No transaction was created.');
      return;
    }

    busyRef.current = true;
    setSubmitting(true);
    setError('');
    setNotice('');
    setTransactionDigest('');
    try {
      const initial = await inspectHouse();
      if (targetMaxBet < initial.house.minBet) {
        throw new Error(`The maximum bet must be at least the current minimum of ${formatSuiAmount(initial.house.minBet, true)} SUI.`);
      }
      const adminCapId = selectedAdminCapId || initial.adminCapIds[0];
      if (!adminCapId || !initial.adminCapIds.includes(adminCapId)) {
        throw new Error('No AdminCap for the verified casino package was found in this wallet.');
      }
      if (targetMaxBet === initial.house.maxBet) {
        setHouse(initial.house);
        setLockedReserveMist(initial.lockedReserveMist);
        setNotice('That maximum bet is already live on the SUI House.');
        return;
      }

      const client = dAppKit.getClient('mainnet');
      const transaction = new Transaction();
      transaction.setSender(account.address);
      transaction.setGasBudget(ADMIN_GAS_BUDGET);
      transaction.moveCall({
        target: buildCasinoTarget(
          { network: 'mainnet', packageId: SUI_HOUSE_CONFIG.packageId },
          'casino',
          'set_limits',
        ),
        arguments: [
          transaction.object(SUI_HOUSE_CONFIG.houseId),
          transaction.pure.u64(initial.house.minBet),
          transaction.pure.u64(targetMaxBet),
          transaction.pure.u64(initial.house.maxPayoutBps),
          transaction.object(adminCapId),
        ],
      });

      const resolvedBytes = await transaction.build({ client });
      const simulation = await client.simulateTransaction({
        transaction: resolvedBytes,
        include: { effects: true },
      });
      if ('FailedTransaction' in simulation) {
        throw new Error(
          `${simulation.FailedTransaction?.status.error?.message || 'The max-bet update failed mainnet simulation.'} No wallet approval was requested.`,
        );
      }
      if (!('Transaction' in simulation) || !simulation.Transaction) {
        throw new Error('Mainnet simulation returned no transaction result. No wallet approval was requested.');
      }
      const effects = simulation.Transaction.effects as unknown as {
        status?: { success?: boolean; error?: string };
      };
      if (!effects.status?.success) {
        throw new Error(`${effects.status?.error || 'The max-bet update did not pass mainnet simulation.'} No wallet approval was requested.`);
      }

      const targetReserve = requiredLiquidityMist(targetMaxBet, initial.house.maxPayoutBps);
      const freeVaultMist = initial.house.vaultMist >= initial.lockedReserveMist
        ? initial.house.vaultMist - initial.lockedReserveMist
        : 0n;
      const reserveCovered = initial.house.vaultMist >= initial.lockedReserveMist
        && freeVaultMist >= targetReserve;
      const transactionJson = await Transaction.from(resolvedBytes).toJSON();
      const approved = window.confirm(
        `Update the SUI House maximum bet on Sui mainnet?\n\n`
        + `House: ${SUI_HOUSE_CONFIG.houseId}\n`
        + `Current maximum: ${formatSuiAmount(initial.house.maxBet, true)} SUI\n`
        + `New maximum: ${formatSuiAmount(targetMaxBet, true)} SUI\n`
        + `Minimum and payout cap remain unchanged.\n`
        + `Vault: ${formatSuiAmount(initial.house.vaultMist, true)} SUI\n`
        + `Locked liabilities: ${formatSuiAmount(initial.lockedReserveMist, true)} SUI\n`
        + `Free vault: ${formatSuiAmount(freeVaultMist, true)} SUI\n`
        + `Required reserve: ${formatSuiAmount(targetReserve, true)} SUI\n`
        + `${reserveCovered
          ? 'The free vault after locked liabilities covers this reserve.'
          : 'The free vault is short; wagers requiring this reserve will fail until the House is funded.'}\n\n`
        + `The transaction passed simulation. Your connected wallet must review and sign it.`,
      );
      if (!approved) return;

      const latest = await inspectHouse();
      if (!latest.adminCapIds.includes(adminCapId)) {
        throw new Error('The selected AdminCap is no longer owned by the connected wallet. No transaction was sent.');
      }
      if (
        latest.house.minBet !== initial.house.minBet
        || latest.house.maxBet !== initial.house.maxBet
        || latest.house.maxPayoutBps !== initial.house.maxPayoutBps
        || latest.lockedReserveMist !== initial.lockedReserveMist
      ) {
        throw new Error('The live SUI House limits changed while you reviewed the transaction. Refresh and retry.');
      }

      setNotice('Simulation passed. Waiting for the AdminCap wallet to approve the exact max-bet update.');
      const result = await dAppKit.signAndExecuteTransaction({ transaction: transactionJson });
      if ('FailedTransaction' in result) {
        throw new Error(result.FailedTransaction?.status.error?.message || 'The wallet-rejected or failed update was not applied.');
      }
      const digest = result.Transaction.digest;
      setTransactionDigest(digest);
      const confirmation = await client.waitForTransaction({ digest, include: { events: true } });
      if (!('Transaction' in confirmation) || !confirmation.Transaction) {
        throw new Error(`Transaction ${digest} did not return a final on-chain result. Check it before retrying.`);
      }
      const limitsEvent = confirmation.Transaction.events?.find((event) => (
        event.eventType.endsWith('::LimitChangeEvent')
      ));
      const limits = limitsEvent?.json as Record<string, unknown> | undefined;
      if (
        !limitsEvent
        || BigInt(String(limits?.new_min_bet ?? '-1')) !== initial.house.minBet
        || BigInt(String(limits?.new_max_bet ?? '-1')) !== targetMaxBet
        || BigInt(String(limits?.new_max_payout_bps ?? '-1')) !== initial.house.maxPayoutBps
      ) {
        throw new Error(`Transaction ${digest} finalized without the expected SUI House limit event. Verify mainnet before retrying.`);
      }

      let verifiedHouse: ValidatedHouse | null = null;
      for (let attempt = 0; attempt < 10; attempt += 1) {
        const updated = await client.getObject({
          objectId: SUI_HOUSE_CONFIG.houseId,
          include: { json: true },
        });
        if (!expectedStructType(SUI_HOUSE_CONFIG, 'House')(updated.object.type)) {
          throw new Error('The live SUI House type changed while verifying the limit update.');
        }
        const parsed = parseHouseObject(updated.object.json);
        if (
          parsed.minBet === initial.house.minBet
          && parsed.maxBet === targetMaxBet
          && parsed.maxPayoutBps === initial.house.maxPayoutBps
        ) {
          verifiedHouse = parsed;
          break;
        }
        await wait(900);
      }
      if (!verifiedHouse) {
        throw new Error(`The update is confirmed in ${digest}, but the live House read has not caught up. Refresh before playing.`);
      }
      setHouse(verifiedHouse);
      setLockedReserveMist(latest.lockedReserveMist);
      setMaximumBetInput(formatSuiAmount(targetMaxBet));
      setNotice(`Confirmed: the live SUI House maximum bet is ${formatSuiAmount(targetMaxBet, true)} SUI.`);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'The SUI House max-bet update failed.');
    } finally {
      busyRef.current = false;
      setSubmitting(false);
    }
  };

  const targetMaxBet = parseSuiAmount(maximumBetInput);
  const targetValid = Boolean(
    house
    && targetMaxBet !== null
    && targetMaxBet >= house.minBet
    && targetMaxBet <= MAX_SUI_HOUSE_BET_MIST,
  );
  const targetReserve = house && targetMaxBet !== null && targetMaxBet > 0n
    ? requiredLiquidityMist(targetMaxBet, house.maxPayoutBps)
    : null;
  const targetReserveCovered = Boolean(
    house
    && lockedReserveMist !== null
    && targetReserve !== null
    && house.vaultMist >= lockedReserveMist
    && house.vaultMist - lockedReserveMist >= targetReserve,
  );
  const hasSelectedCap = Boolean(selectedAdminCapId && adminCapIds.includes(selectedAdminCapId));
  const canUpdate = Boolean(
    targetValid
    && house
    && targetMaxBet !== house.maxBet
    && account?.address
    && currentNetwork === 'mainnet'
    && hasSelectedCap
    && !loading
    && !submitting,
  );

  return (
    <section className="admin-form mt-8 border border-[#67c7ff]/30 bg-[#0b1230]/90 p-5 sm:p-7" data-testid="admin-sui-house-control">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <p className="mono text-[9px] text-[#67c7ff]">Mainnet operator control</p>
          <h2 className="display mt-2 text-5xl leading-[.9] text-[#f5efd9]">SUI HOUSE</h2>
          <p className="mt-3 max-w-2xl text-xs leading-relaxed text-[#9eadaf]">
            Set the maximum SUI stake for casino games. The connected wallet must own this package’s AdminCap and approve the change.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refreshStatus()}
          disabled={loading || submitting}
          className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]"
          data-testid="button-admin-refresh-sui-house"
        >
          <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
          {loading ? 'Checking' : 'Refresh status'}
        </button>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div className="border border-white/10 bg-[#050817]/60 p-4">
          <p className="mono text-[8px] text-[#73878b]">LIVE HOUSE</p>
          <p className="mt-2 text-sm font-semibold text-[#f5efd9]">
            {loading && !house ? 'Reading mainnet…' : house ? (house.paused ? 'PAUSED' : 'ACTIVE') : 'STATUS UNAVAILABLE'}
          </p>
          <p className="mt-2 break-all text-[10px] leading-relaxed text-[#73878b]">{SUI_HOUSE_CONFIG.houseId}</p>
          {house && (
            <div className="mt-4 space-y-1 text-xs text-[#a8b2d0]">
              <p>Vault: <strong className="text-[#f5efd9]">{formatSuiAmount(house.vaultMist, true)} SUI</strong></p>
              <p>Locked liabilities: {lockedReserveMist === null ? 'Reading…' : `${formatSuiAmount(lockedReserveMist, true)} SUI`}</p>
              <p>Free vault: {lockedReserveMist === null || house.vaultMist < lockedReserveMist
                ? 'Not verified'
                : `${formatSuiAmount(house.vaultMist - lockedReserveMist, true)} SUI`}</p>
              <p>Max bet: {formatSuiAmount(house.maxBet, true)} SUI · Payout cap: {(Number(house.maxPayoutBps) / 100).toFixed(2)}x</p>
              <p>Current max-bet reserve: {formatSuiAmount(requiredLiquidityMist(house.maxBet, house.maxPayoutBps), true)} SUI</p>
            </div>
          )}
        </div>

        <div className="border border-white/10 bg-[#050817]/60 p-4">
          <p className="mono text-[8px] text-[#73878b]">WALLET AUTHORIZATION</p>
          {account?.address ? (
            <>
              <p className="mt-2 break-all text-xs text-[#f5efd9]">{account.address}</p>
              <p className={`mt-2 text-[10px] ${currentNetwork === 'mainnet' ? 'text-[#ddff3f]' : 'text-[#ffb6a8]'}`}>
                Wallet network: {currentNetwork || 'unknown'}
              </p>
              {capScan === 'checking' ? (
                <p className="mt-3 text-[10px] text-[#73878b]">Checking this wallet for the casino AdminCap…</p>
              ) : capScan === 'failed' ? (
                <p className="mt-3 text-[10px] text-[#ffb6a8]">AdminCap ownership could not be verified. {capError}</p>
              ) : adminCapIds.length > 0 ? (
                <label className="mono mt-4 block text-[8px] text-[#73878b]" htmlFor="admin-sui-casino-cap">
                  Owned casino AdminCap
                  <select
                    id="admin-sui-casino-cap"
                    value={selectedAdminCapId}
                    onChange={(event) => setSelectedAdminCapId(event.target.value)}
                    className="meme-input mt-2"
                    data-testid="select-admin-sui-casino-cap"
                  >
                    {adminCapIds.map((id) => <option key={id} value={id}>{shortenId(id)}</option>)}
                  </select>
                </label>
              ) : capScan === 'checked' ? (
                <p className="mt-3 text-[10px] leading-relaxed text-[#ffb6a8]">
                  This wallet has no AdminCap for the verified casino package.
                </p>
              ) : null}
            </>
          ) : (
            <p className="mt-2 text-xs leading-relaxed text-[#9eadaf]">
              Connect the account that owns the casino AdminCap. Only that capability can authorize this Move call.
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            {!account?.address ? (
              <button
                type="button"
                onClick={openWalletPicker}
                className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]"
                data-testid="button-admin-connect-sui-casino-wallet"
              >
                <WalletCards size={12} /> Connect wallet
              </button>
            ) : currentNetwork !== 'mainnet' ? (
              <button
                type="button"
                onClick={() => dAppKit.switchNetwork('mainnet')}
                className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]"
              >
                <WalletCards size={12} /> Switch to mainnet
              </button>
            ) : null}
            <ConnectModal
              key={connectNonce}
              ref={(element) => { walletModalRef.current = element; }}
              open={connectOpen && !account?.address}
            />
          </div>
        </div>
      </div>

      {house && lockedReserveMist !== null && (
        <HouseGameReserveMatrix
          asset="SUI"
          maxBetMist={house.maxBet}
          proposedMaxBetMist={targetValid ? targetMaxBet : null}
          housePayoutCapBps={house.maxPayoutBps}
          vaultMist={house.vaultMist}
          lockedReserveMist={lockedReserveMist}
          formatAmount={(amount) => `${formatSuiAmount(amount, true)} SUI`}
        />
      )}

      <div className="mt-5 border border-white/10 bg-[#050817]/60 p-4" data-testid="admin-sui-house-limits">
        <p className="mono text-[8px] text-[#67c7ff]">SUI HOUSE MAXIMUM BET</p>
        <p className="mt-2 max-w-3xl text-xs leading-relaxed text-[#9eadaf]">
          Set the maximum SUI stake for the casino’s SUI House. The current minimum and payout cap stay unchanged. Contract ceiling: 100 SUI.
        </p>
        <label className="mt-4 block max-w-sm text-[10px] uppercase tracking-[.08em] text-[#9eadaf]">
          New maximum · SUI
          <input
            type="text"
            inputMode="decimal"
            value={maximumBetInput}
            onChange={(event) => setMaximumBetInput(event.currentTarget.value)}
            disabled={loading || submitting}
            placeholder="Enter an amount up to 100"
            aria-label="Maximum SUI House bet"
            data-testid="input-admin-sui-house-max-bet"
            className="mt-2 w-full border border-white/15 bg-[#0b1230] px-3 py-2 text-sm text-[#f5efd9] outline-none focus:border-[#67c7ff] disabled:opacity-50"
          />
        </label>
        <p
          className={`mt-3 text-[10px] ${targetValid && targetReserveCovered ? 'text-[#9eadaf]' : 'text-[#ffb6a8]'}`}
          data-testid="status-admin-sui-house-max-bet"
        >
          {targetMaxBet === null
            ? 'Enter a positive amount with no more than 9 decimal places.'
            : targetMaxBet > MAX_SUI_HOUSE_BET_MIST
              ? 'Maximum cannot exceed 100 SUI.'
              : house && targetMaxBet < house.minBet
                ? `Maximum must be at least the current minimum of ${formatSuiAmount(house.minBet, true)} SUI.`
                : targetReserve === null
                  ? 'Reading the live House reserve…'
                  : `Reserve required at this maximum: ${formatSuiAmount(targetReserve, true)} SUI. ${
                      targetReserveCovered
                        ? 'The free vault after locked liabilities covers this reserve.'
                        : lockedReserveMist !== null && house && house.vaultMist >= lockedReserveMist
                          ? `The free vault is short by ${formatSuiAmount(targetReserve - (house.vaultMist - lockedReserveMist), true)} SUI.`
                          : 'Locked liabilities could not be subtracted from the vault.'
                    }`}
        </p>
        <button
          type="button"
          onClick={() => void updateMaximumBet()}
          disabled={!canUpdate}
          className="outline-button mt-4 inline-flex items-center gap-2 px-4 py-2.5 text-[9px] font-bold uppercase tracking-[.12em] disabled:cursor-not-allowed disabled:opacity-40"
          data-testid="button-admin-set-sui-house-max-bet"
        >
          <ShieldCheck size={13} />
          {submitting ? 'Awaiting wallet / confirming' : 'Update maximum bet'}
        </button>
      </div>

      {error && <p className="mt-4 border-l-2 border-[#ff6955] bg-[#ff6955]/[.06] p-3 text-xs leading-relaxed text-[#ffb6a8]" role="alert" data-testid="status-admin-sui-house-error">{error}</p>}
      {notice && <p className="mt-4 border-l-2 border-[#67c7ff] bg-[#67c7ff]/[.06] p-3 text-xs leading-relaxed text-[#67c7ff]" role="status" data-testid="status-admin-sui-house-notice">{notice}</p>}
      {transactionDigest && (
        <a
          href={`https://suiscan.xyz/mainnet/tx/${encodeURIComponent(transactionDigest)}`}
          target="_blank"
          rel="noreferrer"
          className="mono mt-3 inline-flex items-center gap-2 text-[9px] text-[#67c7ff] underline underline-offset-4"
          data-testid="link-admin-sui-house-transaction"
        >
          Transaction {shortenId(transactionDigest)} <ExternalLink size={11} />
        </a>
      )}
      <p className="mono mt-5 text-[8px] leading-relaxed text-[#536b70]">
        Safety checks: standalone mainnet package · live House type · reserve estimate · AdminCap ownership · transaction simulation · wallet signature
      </p>
    </section>
  );
}
