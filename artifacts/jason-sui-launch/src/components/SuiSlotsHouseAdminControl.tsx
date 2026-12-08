import { useCallback, useEffect, useRef, useState } from 'react';
import { ExternalLink, RefreshCw, ShieldCheck, WalletCards } from 'lucide-react';
import { useCurrentNetwork, useDAppKit, useWalletConnection } from '@mysten/dapp-kit-react';
import { ConnectModal } from '@mysten/dapp-kit-react/ui';
import type { SuiClientTypes } from '@mysten/sui/client';
import { Transaction } from '@mysten/sui/transactions';
import {
  canonicalMoveType,
  normalizeSuiAddress,
} from '@/lib/sui-coin-discovery';
import {
  SLOTS_MAINNET_RELEASE_ENABLED,
  SLOTS_MAINNET,
  SLOTS_MAINNET_ADMIN_CAP_TYPE,
  slotsHouseType,
} from '@/lib/slots-admin-config';

const SUI_TYPE = '0x2::sui::SUI';
const SUI_DECIMALS = 9;
const SUI_SCALE = 10n ** BigInt(SUI_DECIMALS);
const GAS_BUDGET = 100_000_000;
const EXPECTED_HOUSE_TYPE = slotsHouseType(SUI_TYPE);

type SuiSlotsHouseSnapshot = {
  paused: boolean;
  vaultMist: bigint;
  lockedReserveMist: bigint;
  minBetMist: bigint;
  maxBetMist: bigint;
  round: bigint;
};

type AdminSnapshot = {
  house: SuiSlotsHouseSnapshot;
  ownsAdminCap: boolean;
  suiBalanceMist: bigint | null;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function normalizeMoveTypeIds(value: string) {
  return value.replace(/0x[0-9a-f]{1,64}/gi, (address) => normalizeSuiAddress(address));
}

function readBigIntField(fields: Record<string, unknown>, name: string) {
  const value = fields[name];
  if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'bigint') {
    throw new Error(`The SUI Slots House is missing its ${name} value.`);
  }
  try {
    const parsed = BigInt(value);
    if (parsed < 0n) throw new Error();
    return parsed;
  } catch {
    throw new Error(`The SUI Slots House returned an invalid ${name} value.`);
  }
}

function parseSuiSlotsHouse(value: unknown): SuiSlotsHouseSnapshot {
  const root = asRecord(value);
  const fields = asRecord(root?.fields) || root;
  if (!fields || typeof fields.paused !== 'boolean') {
    throw new Error('The SUI Slots House returned malformed object data.');
  }
  return {
    paused: fields.paused,
    vaultMist: readBigIntField(fields, 'vault'),
    lockedReserveMist: readBigIntField(fields, 'locked_reserve'),
    minBetMist: readBigIntField(fields, 'min_bet'),
    maxBetMist: readBigIntField(fields, 'max_bet'),
    round: readBigIntField(fields, 'round'),
  };
}

function formatSui(mist: bigint) {
  const whole = mist / SUI_SCALE;
  const fraction = (mist % SUI_SCALE)
    .toString()
    .padStart(SUI_DECIMALS, '0')
    .replace(/0+$/, '');
  return `${whole.toLocaleString('en-US')}${fraction ? `.${fraction}` : ''} SUI`;
}

function parseSui(value: string) {
  const normalized = value.trim();
  if (!/^\d+(?:\.\d{1,9})?$/.test(normalized)) return null;
  const [whole, fraction = ''] = normalized.split('.');
  return BigInt(whole) * SUI_SCALE + BigInt(fraction.padEnd(SUI_DECIMALS, '0') || '0');
}

function requiredReserveFor(maxBetMist: bigint) {
  return maxBetMist * 2_500n / 100n + maxBetMist * 250n / 10_000n;
}

function shortenId(value: string) {
  return `${value.slice(0, 8)}…${value.slice(-6)}`;
}

function eventRecord(value: unknown) {
  return asRecord(value) || {};
}

export function SuiSlotsHouseAdminControl() {
  const dAppKit = useDAppKit();
  const connection = useWalletConnection();
  const currentNetwork = useCurrentNetwork();
  const account = connection.account;
  const [connectOpen, setConnectOpen] = useState(false);
  const [connectNonce, setConnectNonce] = useState(0);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [snapshot, setSnapshot] = useState<AdminSnapshot | null>(null);
  const [depositAmountInput, setDepositAmountInput] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [transactionDigest, setTransactionDigest] = useState('');
  const busyRef = useRef(false);
  const walletModalRef = useRef<HTMLElement | null>(null);
  const isExpectedWallet = Boolean(
    account?.address
    && normalizeSuiAddress(account.address) === normalizeSuiAddress(SLOTS_MAINNET.adminOwner),
  );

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

  const discoverAdminCap = useCallback(async (
    client: ReturnType<typeof dAppKit.getClient>,
    owner: string,
  ) => {
    let cursor: string | null = null;
    do {
      const page: SuiClientTypes.ListOwnedObjectsResponse<{ json: true }> =
        await client.listOwnedObjects<{ json: true }>({
          owner: normalizeSuiAddress(owner),
          limit: 50,
          cursor,
          include: { json: true },
        });
      const found = page.objects.some((object) => (
        normalizeMoveTypeIds(object.type || '') === normalizeMoveTypeIds(SLOTS_MAINNET_ADMIN_CAP_TYPE)
        && normalizeSuiAddress(object.objectId) === normalizeSuiAddress(SLOTS_MAINNET.adminCapId)
      ));
      if (found) return true;
      cursor = page.hasNextPage ? page.cursor : null;
      if (page.hasNextPage && !cursor) {
        throw new Error('The wallet returned an incomplete AdminCap ownership page.');
      }
    } while (cursor);
    return false;
  }, [dAppKit]);

  const inspectHouse = useCallback(async (): Promise<AdminSnapshot> => {
    if (!SLOTS_MAINNET_RELEASE_ENABLED) {
      throw new Error('The secure SUI House is empty and paused. Deposits remain locked until its reserve and wallet preview are reviewed.');
    }
    const client = dAppKit.getClient('mainnet');
    const [packageResponse, houseResponse] = await Promise.all([
      client.getObject({ objectId: SLOTS_MAINNET.packageId }),
      client.getObject({ objectId: SLOTS_MAINNET.suiHouseId, include: { json: true } }),
    ]);
    if (packageResponse.object.type !== 'package') {
      throw new Error('The isolated Slots v2 package is not published on mainnet.');
    }
    if (
      normalizeMoveTypeIds(houseResponse.object.type || '')
      !== normalizeMoveTypeIds(EXPECTED_HOUSE_TYPE)
    ) {
      throw new Error(`The live SUI Slots House has an unexpected type: ${houseResponse.object.type}.`);
    }
    const house = parseSuiSlotsHouse(houseResponse.object.json);
    if (!account?.address || !isExpectedWallet) {
      return { house, ownsAdminCap: false, suiBalanceMist: null };
    }
    const [ownsAdminCap, suiBalance] = await Promise.all([
      discoverAdminCap(client, account.address),
      client.getBalance({
        owner: normalizeSuiAddress(account.address),
        coinType: canonicalMoveType(SUI_TYPE),
      }),
    ]);
    return {
      house,
      ownsAdminCap,
      suiBalanceMist: BigInt(suiBalance.balance.balance),
    };
  }, [account?.address, dAppKit, discoverAdminCap, isExpectedWallet]);

  const refreshStatus = useCallback(async () => {
    setLoading(true);
    setError('');
    setNotice('');
    try {
      setSnapshot(await inspectHouse());
    } catch (refreshError) {
      setSnapshot(null);
      setError(refreshError instanceof Error ? refreshError.message : 'Could not verify the live SUI Slots House.');
    } finally {
      setLoading(false);
    }
  }, [inspectHouse]);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  const depositSui = async () => {
    const depositMist = parseSui(depositAmountInput);
    if (depositMist === null || depositMist <= 0n) {
      setError('Enter a deposit greater than 0 SUI, using up to 9 decimal places.');
      return;
    }
    if (busyRef.current) return;
    if (!account?.address) {
      openWalletPicker();
      setError('Connect the wallet that owns the Slots AdminCap.');
      return;
    }
    if (!isExpectedWallet) {
      setError(`This operation is restricted to the verified AdminCap owner ${SLOTS_MAINNET.adminOwner}.`);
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
      if (!initial.ownsAdminCap) {
        throw new Error('This wallet does not own the verified Slots AdminCap. No transaction was created.');
      }
      if ((initial.suiBalanceMist ?? 0n) < depositMist) {
        throw new Error(`The wallet has less than the requested ${formatSui(depositMist)} available to deposit.`);
      }

      const client = dAppKit.getClient('mainnet');
      const transaction = new Transaction();
      transaction.setSender(account.address);
      transaction.setGasBudget(GAS_BUDGET);
      const funds = transaction.coin({
        balance: depositMist,
        type: canonicalMoveType(SUI_TYPE),
      });
      transaction.moveCall({
        target: `${SLOTS_MAINNET.packageId}::slots::deposit_sui`,
        arguments: [
          transaction.object(SLOTS_MAINNET.suiHouseId),
          transaction.object(SLOTS_MAINNET.adminCapId),
          funds,
        ],
      });

      const resolvedBytes = await transaction.build({ client });
      const simulation = await client.simulateTransaction({
        transaction: resolvedBytes,
        include: { effects: true },
      });
      if ('FailedTransaction' in simulation) {
        throw new Error(simulation.FailedTransaction?.status.error?.message || 'The SUI Slots deposit failed mainnet simulation.');
      }
      if (!('Transaction' in simulation) || !simulation.Transaction) {
        throw new Error('Mainnet simulation returned no transaction result. No wallet approval was requested.');
      }
      const effects = simulation.Transaction.effects as unknown as {
        status?: { success?: boolean; error?: string };
      };
      if (!effects.status?.success) {
        throw new Error(effects.status?.error || 'The SUI Slots deposit did not pass mainnet simulation.');
      }

      const transactionJson = await Transaction.from(resolvedBytes).toJSON();
      const approved = window.confirm(
        `Deposit SUI into the isolated Slots House on Sui mainnet?\n\n`
        + `Package: ${SLOTS_MAINNET.packageId}\n`
        + `House: ${SLOTS_MAINNET.suiHouseId}\n`
        + `Deposit: ${formatSui(depositMist)}\n`
        + `Vault before: ${formatSui(initial.house.vaultMist)}\n`
        + `Vault after: ${formatSui(initial.house.vaultMist + depositMist)}\n`
        + `House ${initial.house.paused ? 'remains paused' : 'remains active'}.\n`
        + `The deposit does not unpause the House. Gas is paid separately by the wallet.\n\n`
        + `The transaction passed simulation. The connected AdminCap wallet must review and sign it.`,
      );
      if (!approved) return;

      const latest = await inspectHouse();
      if (!latest.ownsAdminCap) {
        throw new Error('The selected AdminCap is no longer owned by this wallet. No transaction was sent.');
      }
      if (
        latest.house.paused !== initial.house.paused
        || latest.house.vaultMist !== initial.house.vaultMist
        || latest.house.lockedReserveMist !== initial.house.lockedReserveMist
      ) {
        throw new Error('The live House changed while you reviewed the deposit. Refresh and review again.');
      }

      setNotice('Simulation passed. Waiting for the verified AdminCap wallet to approve the exact deposit.');
      const result = await dAppKit.signAndExecuteTransaction({ transaction: transactionJson });
      if ('FailedTransaction' in result) {
        throw new Error(result.FailedTransaction?.status.error?.message || 'The wallet-rejected or failed SUI Slots deposit was not applied.');
      }
      const digest = result.Transaction.digest;
      setTransactionDigest(digest);
      const confirmation = await client.waitForTransaction({ digest, include: { events: true } });
      if (!('Transaction' in confirmation) || !confirmation.Transaction) {
        throw new Error(`Transaction ${digest} did not return a final on-chain result. Check it before retrying.`);
      }
      const funded = confirmation.Transaction.events?.find((event) => (
        event.eventType.endsWith('::SlotHouseFundedEvent')
      ));
      const fundedData = eventRecord(funded?.json);
      if (
        !funded
        || String(fundedData.house_id || '').toLowerCase() !== SLOTS_MAINNET.suiHouseId.toLowerCase()
        || BigInt(String(fundedData.amount ?? '-1')) !== depositMist
        || Number(fundedData.asset) !== 0
      ) {
        throw new Error(`Transaction ${digest} finalized without the expected SUI deposit event. Review it before retrying.`);
      }

      let verifiedHouse: SuiSlotsHouseSnapshot | null = null;
      for (let attempt = 0; attempt < 10; attempt += 1) {
        const updated = await client.getObject({
          objectId: SLOTS_MAINNET.suiHouseId,
          include: { json: true },
        });
        if (
          normalizeMoveTypeIds(updated.object.type || '')
          !== normalizeMoveTypeIds(EXPECTED_HOUSE_TYPE)
        ) {
          throw new Error(`Transaction ${digest} confirmed, but the live SUI Slots House type changed.`);
        }
        const parsed = parseSuiSlotsHouse(updated.object.json);
        if (
          parsed.paused === initial.house.paused
          && parsed.vaultMist >= initial.house.vaultMist + depositMist
        ) {
          verifiedHouse = parsed;
          break;
        }
        await new Promise((resolve) => window.setTimeout(resolve, 900));
      }
      if (!verifiedHouse) {
        throw new Error(`The deposit is confirmed in ${digest}, but the House read has not caught up. Refresh before retrying.`);
      }
      setSnapshot({
        ...initial,
        house: verifiedHouse,
        suiBalanceMist: (initial.suiBalanceMist ?? 0n) - depositMist,
      });
      setNotice(`Confirmed: ${formatSui(depositMist)} deposited. The SUI Slots House is ${verifiedHouse.paused ? 'still paused' : 'active'}.`);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'The SUI Slots deposit failed.');
    } finally {
      busyRef.current = false;
      setSubmitting(false);
    }
  };

  const enteredDepositMist = parseSui(depositAmountInput);
  const depositBalanceReady = Boolean(
    enteredDepositMist !== null
    && enteredDepositMist > 0n
    && snapshot?.suiBalanceMist !== null
    && snapshot?.suiBalanceMist !== undefined
    && snapshot.suiBalanceMist >= enteredDepositMist,
  );
  const canDeposit = Boolean(
    snapshot?.house
    && depositBalanceReady
    && isExpectedWallet
    && snapshot.ownsAdminCap
    && currentNetwork === 'mainnet'
    && !loading
    && !submitting,
  );
  const requiredReserveMist = snapshot ? requiredReserveFor(snapshot.house.maxBetMist) : 0n;
  const reserveCovered = Boolean(
    snapshot
    && snapshot.house.vaultMist >= snapshot.house.lockedReserveMist + requiredReserveMist,
  );

  return (
    <section className="admin-form mt-8 border border-[#67c7ff]/30 bg-[#0b1230]/90 p-5 sm:p-7" data-testid="admin-sui-slots-house-control">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <p className="mono text-[9px] text-[#67c7ff]">Mainnet isolated Slots v2 treasury</p>
          <h2 className="display mt-2 text-4xl leading-[.9] text-[#f5efd9] sm:text-5xl">SUI SLOTS HOUSE</h2>
          <p className="mt-3 max-w-2xl text-xs leading-relaxed text-[#9eadaf]">
            Deposits target the fresh Slots type lineage and the new SUI House. Funding never unpauses the House.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refreshStatus()}
          disabled={loading || submitting}
          className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]"
          data-testid="button-admin-refresh-sui-slots"
        >
          <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
          {loading ? 'Checking' : 'Refresh status'}
        </button>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div className="border border-white/10 bg-[#050817]/60 p-4">
          <p className="mono text-[8px] text-[#73878b]">LIVE MAINNET SLOTS HOUSE</p>
          <p className="mt-2 text-sm font-semibold text-[#f5efd9]">
            {!SLOTS_MAINNET.suiHouseId ? 'NOT CREATED' : loading && !snapshot ? 'Reading mainnet…' : snapshot ? (snapshot.house.paused ? 'PAUSED' : 'ACTIVE') : 'STATUS UNAVAILABLE'}
          </p>
          <p className="mt-2 break-all text-[10px] leading-relaxed text-[#73878b]">{SLOTS_MAINNET.suiHouseId || 'Pending secure SUI House creation'}</p>
          {snapshot && (
            <div className="mt-4 space-y-1 text-xs text-[#a8b2d0]">
              <p>Vault: <strong className="text-[#f5efd9]">{formatSui(snapshot.house.vaultMist)}</strong></p>
              <p>Locked reserve: {formatSui(snapshot.house.lockedReserveMist)}</p>
              <p>Round: {snapshot.house.round.toString()} · Bet: {formatSui(snapshot.house.minBetMist)}–{formatSui(snapshot.house.maxBetMist)}</p>
              <p>Reserve needed for one max bet: <strong className={reserveCovered ? 'text-[#ddff3f]' : 'text-[#f5efd9]'}>{formatSui(requiredReserveMist)}</strong></p>
              {!reserveCovered && <p className="text-[#ffb6a8]">The vault is short of the current max-bet reserve.</p>}
            </div>
          )}
        </div>

        <div className="border border-white/10 bg-[#050817]/60 p-4">
          <p className="mono text-[8px] text-[#73878b]">WALLET AUTHORIZATION</p>
          {account?.address ? (
            <>
              <p className="mt-2 break-all text-xs text-[#f5efd9]">{account.address}</p>
              <p className={`mt-2 text-[10px] ${isExpectedWallet ? 'text-[#ddff3f]' : 'text-[#ffb6a8]'}`}>
                {isExpectedWallet ? 'Verified AdminCap owner' : `Wrong wallet: use ${SLOTS_MAINNET.adminOwner}`}
              </p>
              <p className={`mt-2 text-[10px] ${currentNetwork === 'mainnet' ? 'text-[#ddff3f]' : 'text-[#ffb6a8]'}`}>
                Wallet network: {currentNetwork || 'unknown'}
              </p>
              {isExpectedWallet && (
                <p className="mt-3 text-[10px] text-[#9eadaf]">
                  Slots AdminCap: {snapshot?.ownsAdminCap ? 'verified in this wallet' : 'not found in this wallet'}
                  {snapshot?.suiBalanceMist !== null && snapshot?.suiBalanceMist !== undefined
                    ? ` · SUI balance: ${formatSui(snapshot.suiBalanceMist)}`
                    : ''}
                </p>
              )}
            </>
          ) : (
            <p className="mt-2 text-xs leading-relaxed text-[#9eadaf]">
              Connect the wallet that owns the verified Slots AdminCap.
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            {!account?.address ? (
              <button
                type="button"
                onClick={openWalletPicker}
                className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]"
                data-testid="button-admin-connect-sui-slots-wallet"
              >
                <WalletCards size={12} /> Connect wallet
              </button>
            ) : currentNetwork !== 'mainnet' ? (
              <button
                type="button"
                onClick={() => dAppKit.switchNetwork('mainnet')}
                className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]"
                data-testid="button-admin-switch-sui-slots-mainnet"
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

      <div className="mt-5 border border-white/10 bg-[#050817]/60 p-4" data-testid="admin-sui-slots-deposit">
        <p className="mono text-[8px] text-[#67c7ff]">DEPOSIT SUI INTO THE NEW SLOTS HOUSE</p>
        <p className="mt-2 text-xs leading-relaxed text-[#9eadaf]">
          Enter an amount up to the verified AdminCap wallet’s balance. This deposit changes only the vault balance; it never changes the paused state.
        </p>
        <label className="mt-4 block max-w-sm text-[10px] uppercase tracking-[.08em] text-[#9eadaf]">
          Deposit · SUI
          <input
            type="text"
            inputMode="decimal"
            value={depositAmountInput}
            onChange={(event) => setDepositAmountInput(event.currentTarget.value)}
            disabled={loading || submitting}
            placeholder="Enter any amount"
            aria-label="SUI Slots amount to deposit"
            data-testid="input-admin-sui-slots-deposit"
            className="mt-2 w-full border border-white/15 bg-[#0b1230] px-3 py-2 text-sm text-[#f5efd9] outline-none focus:border-[#67c7ff] disabled:opacity-50"
          />
        </label>
        <p className="mt-2 text-[10px] text-[#9eadaf]">
          {snapshot?.suiBalanceMist !== null && snapshot?.suiBalanceMist !== undefined
            ? `Available: ${formatSui(snapshot.suiBalanceMist)}`
            : 'Connect the verified AdminCap wallet to check its SUI balance.'}
        </p>
        {depositAmountInput.trim() && (enteredDepositMist === null || enteredDepositMist <= 0n) && (
          <p className="mt-2 text-[10px] text-[#ffb6a8]" role="alert">
            Enter a positive amount with no more than 9 decimal places.
          </p>
        )}
        {enteredDepositMist !== null && enteredDepositMist > 0n && !depositBalanceReady && snapshot?.suiBalanceMist !== null && snapshot?.suiBalanceMist !== undefined && (
          <p className="mt-2 text-[10px] text-[#ffb6a8]" role="alert">
            Deposit amount exceeds the available SUI balance.
          </p>
        )}
        <p className="mt-2 text-[10px] leading-relaxed text-[#9eadaf]">
          {snapshot?.house.paused
            ? 'The House remains paused after the deposit. A separate explicit approval is required to activate it.'
            : 'The active House remains active; the deposit only adds to its vault.'}
        </p>
        <button
          type="button"
          onClick={() => void depositSui()}
          disabled={!canDeposit}
          className="outline-button mt-4 inline-flex items-center gap-2 px-4 py-2.5 text-[9px] font-bold uppercase tracking-[.12em] disabled:cursor-not-allowed disabled:opacity-40"
          data-testid="button-admin-deposit-sui-slots"
        >
          <ShieldCheck size={13} />
          {submitting ? 'Awaiting wallet / confirming' : snapshot?.house.paused ? 'Deposit SUI while paused' : 'Deposit SUI'}
        </button>
      </div>

      {error && <p className="mt-4 border-l-2 border-[#ff6955] bg-[#ff6955]/[.06] p-3 text-xs leading-relaxed text-[#ffb6a8]" role="alert" data-testid="status-admin-sui-slots-error">{error}</p>}
      {notice && <p className="mt-4 border-l-2 border-[#67c7ff] bg-[#67c7ff]/[.06] p-3 text-xs leading-relaxed text-[#67c7ff]" role="status" data-testid="status-admin-sui-slots-notice">{notice}</p>}
      {transactionDigest && (
        <a
          href={`https://suiscan.xyz/mainnet/tx/${encodeURIComponent(transactionDigest)}`}
          target="_blank"
          rel="noreferrer"
          className="mono mt-3 inline-flex items-center gap-2 text-[9px] text-[#67c7ff] underline underline-offset-4"
          data-testid="link-admin-sui-slots-transaction"
        >
          Transaction {shortenId(transactionDigest)} <ExternalLink size={11} />
        </a>
      )}
      <p className="mono mt-5 text-[8px] leading-relaxed text-[#536b70]">
        Safety checks: isolated package and House type · AdminCap ownership · exact SUI deposit simulation · wallet signature. This panel never unpauses the House.
      </p>
    </section>
  );
}
