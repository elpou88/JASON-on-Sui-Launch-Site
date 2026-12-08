import { useState } from 'react';
import { LockKeyhole, ShieldCheck } from 'lucide-react';
import { useCurrentNetwork, useDAppKit, useWalletConnection } from '@mysten/dapp-kit-react';
import { Transaction } from '@mysten/sui/transactions';
import { normalizeSuiAddress } from '@/lib/sui-coin-discovery';
import {
  assertSlotsActivationSimulationSucceeded,
  isSameSlotsActivationHouseState,
  isSlotsHouseActivationAllowed,
  requiredSlotsActivationReserve,
  SLOTS_ACTIVATION_VERIFIED_PACKAGE_ID,
  SLOTS_MAINNET,
  type SlotsActivationHouseState,
} from '@/lib/slots-admin-config';

const GAS_BUDGET = 100_000_000;

type ActivationHouse = SlotsActivationHouseState;

type ActivationSnapshot = {
  house: ActivationHouse;
  ownsAdminCap: boolean;
};

type Props = {
  house: ActivationHouse | null;
  ownsAdminCap: boolean;
  isExpectedWallet: boolean;
  loading: boolean;
  submitting: boolean;
  inspectHouse: () => Promise<ActivationSnapshot>;
  onRefresh: () => Promise<void>;
  onAcquireAdminAction: () => boolean;
  onReleaseAdminAction: () => void;
};

function formatJason(mist: bigint) {
  const scale = 1_000_000n;
  const whole = mist / scale;
  const fraction = (mist % scale).toString().padStart(6, '0').replace(/0+$/, '');
  return `${whole.toLocaleString('en-US')}${fraction ? `.${fraction}` : ''} JASON`;
}

function eventRecord(value: unknown) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

export function JasonSlotsHouseActivationControl({
  house,
  ownsAdminCap,
  isExpectedWallet,
  loading,
  submitting,
  inspectHouse,
  onRefresh,
  onAcquireAdminAction,
  onReleaseAdminAction,
}: Props) {
  const dAppKit = useDAppKit();
  const connection = useWalletConnection();
  const currentNetwork = useCurrentNetwork();
  const account = connection.account;
  const [activating, setActivating] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [digest, setDigest] = useState('');

  const releaseVerified = SLOTS_ACTIVATION_VERIFIED_PACKAGE_ID === SLOTS_MAINNET.packageId;
  const required = house ? requiredSlotsActivationReserve(house.maxBetMist) : 0n;
  const reserveCovered = Boolean(
    house
    && house.vaultMist > 0n
    && house.vaultMist >= house.lockedReserveMist + required,
  );
  const canActivate = isSlotsHouseActivationAllowed({
    targetPackageId: SLOTS_MAINNET.packageId,
    verifiedPackageId: SLOTS_ACTIVATION_VERIFIED_PACKAGE_ID,
    paused: house?.paused ?? false,
    vaultMist: house?.vaultMist ?? 0n,
    lockedReserveMist: house?.lockedReserveMist ?? 0n,
    maxBetMist: house?.maxBetMist ?? 0n,
    ownsAdminCap,
    expectedWallet: isExpectedWallet,
    mainnet: currentNetwork === 'mainnet',
  }) && !loading && !submitting && !activating;

  const activate = async () => {
    setError('');
    setMessage('');
    setDigest('');
    if (!releaseVerified) {
      setError('Activation is locked: the live slots package has not passed the private-entrypoint and controlled-preview release checks.');
      return;
    }
    if (!account?.address || !isExpectedWallet) {
      setError(`Connect the verified slots AdminCap owner ${SLOTS_MAINNET.adminOwner}.`);
      return;
    }
    if (currentNetwork !== 'mainnet') {
      dAppKit.switchNetwork('mainnet');
      setMessage('Switch the connected wallet to mainnet, then refresh status. No transaction was created.');
      return;
    }
    if (activating || submitting) return;
    if (!onAcquireAdminAction()) {
      setError('Another slots admin action is already in progress. Refresh status before retrying.');
      return;
    }

    setActivating(true);
    try {
      const initial = await inspectHouse();
      if (!initial.ownsAdminCap) {
        throw new Error('The connected wallet does not own the verified slots AdminCap. Activation was not prepared.');
      }
      if (!initial.house.paused) {
        throw new Error('The House is already active. Refresh status before taking another action.');
      }
      const liveRequired = requiredSlotsActivationReserve(initial.house.maxBetMist);
      if (
        initial.house.vaultMist <= 0n
        || initial.house.vaultMist < initial.house.lockedReserveMist + liveRequired
      ) {
        throw new Error('The live vault does not cover the locked reserve plus the maximum-bet reserve. Activation is blocked.');
      }

      const client = dAppKit.getClient('mainnet');
      const transaction = new Transaction();
      transaction.setSender(account.address);
      transaction.setGasBudget(GAS_BUDGET);
      transaction.moveCall({
        target: `${SLOTS_MAINNET.packageId}::slots::set_paused`,
        typeArguments: [SLOTS_MAINNET.jasonCoinType],
        arguments: [
          transaction.object(SLOTS_MAINNET.jasonHouseId),
          transaction.object(SLOTS_MAINNET.adminCapId),
          transaction.pure.bool(false),
        ],
      });

      const resolvedBytes = await transaction.build({ client });
      const simulation = await client.simulateTransaction({
        transaction: resolvedBytes,
        include: { effects: true },
      });
      assertSlotsActivationSimulationSucceeded(simulation);

      const afterSimulation = await inspectHouse();
      if (
        !afterSimulation.ownsAdminCap
        || !isSameSlotsActivationHouseState(initial.house, afterSimulation.house)
      ) {
        throw new Error('The House or AdminCap changed during simulation. Refresh live status; no wallet approval was requested.');
      }
      if (!isSlotsHouseActivationAllowed({
        targetPackageId: SLOTS_MAINNET.packageId,
        verifiedPackageId: SLOTS_ACTIVATION_VERIFIED_PACKAGE_ID,
        paused: afterSimulation.house.paused,
        vaultMist: afterSimulation.house.vaultMist,
        lockedReserveMist: afterSimulation.house.lockedReserveMist,
        maxBetMist: afterSimulation.house.maxBetMist,
        ownsAdminCap: afterSimulation.ownsAdminCap,
        expectedWallet: isExpectedWallet,
        mainnet: currentNetwork === 'mainnet',
      })) {
        throw new Error('The refreshed House no longer meets every activation gate.');
      }

      const approved = window.confirm(
        `Activate the JASON Slots House on Sui mainnet?\n\n`
        + `House: ${SLOTS_MAINNET.jasonHouseId}\n`
        + `Pause state: PAUSED → ACTIVE\n`
        + `Vault: ${formatJason(initial.house.vaultMist)}\n`
        + `Locked reserve: ${formatJason(initial.house.lockedReserveMist)}\n`
        + `Maximum-bet reserve required: ${formatJason(liveRequired)}\n\n`
        + `This enables new spins for all five slot games. The exact transaction passed simulation and will still require final wallet review and signature.`,
      );
      if (!approved) return;

      const beforeApproval = await inspectHouse();
      if (
        !beforeApproval.ownsAdminCap
        || !isSameSlotsActivationHouseState(initial.house, beforeApproval.house)
        || !isSlotsHouseActivationAllowed({
          targetPackageId: SLOTS_MAINNET.packageId,
          verifiedPackageId: SLOTS_ACTIVATION_VERIFIED_PACKAGE_ID,
          paused: beforeApproval.house.paused,
          vaultMist: beforeApproval.house.vaultMist,
          lockedReserveMist: beforeApproval.house.lockedReserveMist,
          maxBetMist: beforeApproval.house.maxBetMist,
          ownsAdminCap: beforeApproval.ownsAdminCap,
          expectedWallet: isExpectedWallet,
          mainnet: currentNetwork === 'mainnet',
        })
      ) {
        throw new Error('The live House state changed before wallet approval. Refresh and simulate again; no wallet approval was requested.');
      }

      setMessage('Simulation passed. Waiting for the AdminCap wallet to approve the exact activation.');
      const transactionJson = await Transaction.from(resolvedBytes).toJSON();
      const result = await dAppKit.signAndExecuteTransaction({ transaction: transactionJson });
      if ('FailedTransaction' in result) {
        throw new Error(result.FailedTransaction?.status.error?.message || 'The activation was rejected or failed.');
      }
      const confirmedDigest = result.Transaction.digest;
      setDigest(confirmedDigest);
      const confirmation = await client.waitForTransaction({ digest: confirmedDigest, include: { events: true } });
      if (!('Transaction' in confirmation) || !confirmation.Transaction) {
        throw new Error(`Transaction ${confirmedDigest} has no final result. Verify the House state before retrying.`);
      }
      const pauseEvent = confirmation.Transaction.events?.find((event) => event.eventType.endsWith('::SlotHousePauseEvent'));
      const pauseData = eventRecord(pauseEvent?.json);
      if (
        !pauseEvent
        || String(pauseData.house_id || '').toLowerCase() !== SLOTS_MAINNET.jasonHouseId.toLowerCase()
        || pauseData.paused !== false
      ) {
        throw new Error(`Transaction ${confirmedDigest} finalized without the expected activation event. Refresh and verify state before retrying.`);
      }
      const verified = await inspectHouse();
      if (verified.house.paused) {
        throw new Error(`Activation event ${confirmedDigest} is confirmed, but the latest House read is still paused. Refresh status before any other action.`);
      }
      await onRefresh();
      setMessage(`Activation confirmed. Transaction: ${confirmedDigest}`);
    } catch (activationError) {
      setError(activationError instanceof Error ? activationError.message : 'The JASON Slots House activation failed.');
    } finally {
      setActivating(false);
      onReleaseAdminAction();
    }
  };

  const lockReason = !releaseVerified
    ? 'Locked until a compatible package passes private-entrypoint and controlled wallet-preview review.'
    : !house
      ? 'Refresh live House state before activation.'
      : !house.paused
        ? 'The House must be paused before the activation action is available.'
        : !reserveCovered
          ? 'The vault must cover the locked reserve and maximum-bet reserve.'
          : !ownsAdminCap || !isExpectedWallet
            ? 'Connect the verified AdminCap owner.'
            : currentNetwork !== 'mainnet'
              ? 'Connect the AdminCap wallet to mainnet.'
              : 'Activation enables new spins across all five slot games.';

  return (
    <section className="mt-5 border border-[#ffdf5d]/25 bg-[#050817]/60 p-4" data-testid="admin-jason-slots-activation">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="mono text-[8px] text-[#ffdf5d]">SEPARATE HOUSE ACTIVATION</p>
          <h3 className="mt-2 text-base font-semibold text-[#f5efd9]">Keep deposits and activation separate.</h3>
          <p className="mt-2 max-w-2xl text-xs leading-relaxed text-[#9eadaf]">{lockReason}</p>
          {house && (
            <p className="mt-2 text-[10px] text-[#a8b2d0]">
              Live reserve check: {reserveCovered ? 'covered' : 'not covered'} · required {formatJason(required)}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => void activate()}
          disabled={!canActivate}
          className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em] disabled:cursor-not-allowed disabled:opacity-40"
          data-testid="button-admin-activate-jason-slots"
          aria-describedby="jason-slots-activation-lock"
        >
          {releaseVerified ? <ShieldCheck size={12} /> : <LockKeyhole size={12} />}
          {activating ? 'Checking reserve' : 'Activate House'}
        </button>
      </div>
      <p id="jason-slots-activation-lock" className="sr-only">{lockReason}</p>
      {error && <p className="mt-3 text-xs text-[#ffb6a8]" role="alert">{error}</p>}
      {message && <p className="mt-3 text-xs text-[#ddff3f]" role="status">{message}</p>}
      {digest && <p className="mt-2 break-all text-[10px] text-[#a8b2d0]">Transaction: {digest}</p>}
    </section>
  );
}
