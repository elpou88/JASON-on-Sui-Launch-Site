import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, RefreshCw, ShieldCheck, WalletCards } from 'lucide-react';
import { useCurrentNetwork, useDAppKit, useWalletConnection } from '@mysten/dapp-kit-react';
import { ConnectModal } from '@mysten/dapp-kit-react/ui';
import type { SuiClientTypes } from '@mysten/sui/client';
import { Transaction } from '@mysten/sui/transactions';
import {
  buildCasinoTarget,
  expectedStructType,
  loadCasinoConfig,
  parseHouseObject,
  parseRevenueConfig,
  requiredLiquidityMist,
  STANDALONE_MAINNET_CASINO_ORIGINAL_PACKAGE_ID,
  STANDALONE_MAINNET_CASINO_PACKAGE_ID,
  type ValidatedHouse,
} from '@/lib/casino-config';
import {
  canonicalMoveType,
  listAllFungibleCoins,
  normalizeSuiAddress,
  readFungibleBalance,
} from '@/lib/sui-coin-discovery';
import { readCasinoHouseReservationState } from '@/lib/casino-house-reserve-reader';
import {
  canEnableJasonBingoOnHouse,
  jasonBingoReservePerCardMist,
  validateJasonBingoKeeperCandidate,
} from '@/lib/jason-bingo';
import { HouseGameReserveMatrix } from '@/components/HouseGameReserveMatrix';

const JASON_DECIMALS = 6;
const MAX_JASON_HOUSE_BET_MIST = 1_000_000_000_000n;
const ADMIN_GAS_BUDGET = 100_000_000;
const SUI_COIN_TYPE = '0x2::sui::SUI';
const JASON_HOUSE_OPERATOR_CONFIG = {
  network: 'mainnet' as const,
  packageId: STANDALONE_MAINNET_CASINO_PACKAGE_ID,
  originalPackageId: STANDALONE_MAINNET_CASINO_ORIGINAL_PACKAGE_ID,
  packageLineage: [
    STANDALONE_MAINNET_CASINO_ORIGINAL_PACKAGE_ID,
    STANDALONE_MAINNET_CASINO_PACKAGE_ID,
  ],
  jasonHouseId: '0x5a83c77db891d65f6457a3a27fe828d86531b4d8463bc8008873da5d5006548a',
  revenueConfigId: '0x45a238693e0a4a7438185754ab3d8e8c0eb38a3bc8efa41c84042f653a6cb943',
};

type HouseSnapshot = {
  house: ValidatedHouse;
  reserveMist: bigint;
  lockedReserveMist: bigint;
  paidBingoEnabled: boolean;
  bingoKeeperAddress: string | null;
  pendingBingoRoundCount: number;
  revenueRecipient: string;
  adminCapIds: string[];
  adminCapError: string;
  walletJasonBalanceMist: bigint | null;
  walletBalanceError: string;
};

function isAdminCapType(type: string | undefined, packageLineage: string[]) {
  if (!type) return false;
  const [packageId, moduleName, structName] = type.split('::');
  return moduleName === 'casino'
    && structName === 'AdminCap'
    && packageLineage.some((candidate) => normalizeSuiAddress(candidate) === normalizeSuiAddress(packageId || ''));
}

function formatJason(mist: bigint) {
  const whole = mist / 10n ** BigInt(JASON_DECIMALS);
  const fraction = (mist % 10n ** BigInt(JASON_DECIMALS))
    .toString()
    .padStart(JASON_DECIMALS, '0')
    .replace(/0+$/, '');
  return `${whole.toLocaleString('en-US')}${fraction ? `.${fraction}` : ''} JASON`;
}

function formatJasonAmount(mist: bigint) {
  const whole = mist / 10n ** BigInt(JASON_DECIMALS);
  const fraction = (mist % 10n ** BigInt(JASON_DECIMALS))
    .toString()
    .padStart(JASON_DECIMALS, '0')
    .replace(/0+$/, '');
  return `${whole}${fraction ? `.${fraction}` : ''}`;
}

function parseJasonAmount(value: string) {
  const normalized = value.trim();
  if (!/^\d+(?:\.\d{1,6})?$/.test(normalized)) return null;
  const [whole, fraction = ''] = normalized.split('.');
  return BigInt(whole) * 10n ** BigInt(JASON_DECIMALS)
    + BigInt(fraction.padEnd(JASON_DECIMALS, '0') || '0');
}

function shortenId(value: string) {
  return `${value.slice(0, 8)}…${value.slice(-6)}`;
}

function wait(milliseconds: number) {
  return new Promise<void>((resolve) => window.setTimeout(resolve, milliseconds));
}

export function JasonHouseAdminControl() {
  const dAppKit = useDAppKit();
  const connection = useWalletConnection();
  const currentNetwork = useCurrentNetwork();
  const account = connection.account;
  const releaseConfig = useMemo(() => loadCasinoConfig(), []);
  const [connectOpen, setConnectOpen] = useState(false);
  const [connectNonce, setConnectNonce] = useState(0);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [house, setHouse] = useState<ValidatedHouse | null>(null);
  const [lockedReserveMist, setLockedReserveMist] = useState<bigint | null>(null);
  const [paidBingoEnabled, setPaidBingoEnabled] = useState<boolean | null>(null);
  const [bingoKeeperAddress, setBingoKeeperAddress] = useState<string | null>(null);
  const [pendingBingoRoundCount, setPendingBingoRoundCount] = useState<number | null>(null);
  const [revenueRecipient, setRevenueRecipient] = useState('');
  const [bingoKeeperInput, setBingoKeeperInput] = useState('');
  const [adminCapIds, setAdminCapIds] = useState<string[]>([]);
  const [adminCapScan, setAdminCapScan] = useState<'idle' | 'checking' | 'checked' | 'failed'>('idle');
  const [adminCapError, setAdminCapError] = useState('');
  const [selectedAdminCapId, setSelectedAdminCapId] = useState('');
  const [maximumBetInput, setMaximumBetInput] = useState('');
  const [depositAmountInput, setDepositAmountInput] = useState('');
  const [walletJasonBalanceMist, setWalletJasonBalanceMist] = useState<bigint | null>(null);
  const [walletBalanceError, setWalletBalanceError] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [transactionDigest, setTransactionDigest] = useState('');
  const busyRef = useRef(false);
  const walletModalRef = useRef<HTMLElement | null>(null);

  const configurationError = useMemo(() => {
    if (releaseConfig.network !== 'mainnet') {
      return 'The JASON House operator control is restricted to Sui mainnet.';
    }
    if (
      !releaseConfig.commitRevealEnabled
      || !releaseConfig.payoutClaimEnabled
      || !releaseConfig.fairOddsEnabled
      || !releaseConfig.newGamesEnabled
      || releaseConfig.claimablePlayEnabled
    ) {
      return 'Unpausing is blocked until mainnet uses commit/reveal, separate payout claims, fair odds, enabled games, and the disabled one-transaction claimable rail.';
    }
    return '';
  }, [releaseConfig]);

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

  const changeWallet = async () => {
    try {
      await dAppKit.disconnectWallet();
    } catch (disconnectError) {
      console.warn('Wallet disconnect was not acknowledged by the wallet extension.', disconnectError);
    } finally {
      openWalletPicker();
    }
  };

  const discoverAdminCaps = useCallback(async (client: ReturnType<typeof dAppKit.getClient>, owner: string) => {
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
        if (isAdminCapType(object.type, JASON_HOUSE_OPERATOR_CONFIG.packageLineage)) found.push(object.objectId);
      }
      cursor = page.hasNextPage ? page.cursor : null;
      if (page.hasNextPage && !cursor) {
        throw new Error('The wallet returned an incomplete owned-object page while looking for the casino AdminCap.');
      }
    } while (cursor);
    return found;
  }, [dAppKit]);

  const inspectHouse = useCallback(async (): Promise<HouseSnapshot> => {
    if (configurationError) throw new Error(configurationError);

    const client = dAppKit.getClient('mainnet');
    const [packageResponse, houseResponse, revenueResponse, reservationState] = await Promise.all([
      client.getObject({ objectId: JASON_HOUSE_OPERATOR_CONFIG.packageId }),
      client.getObject({ objectId: JASON_HOUSE_OPERATOR_CONFIG.jasonHouseId, include: { json: true } }),
      client.getObject({ objectId: JASON_HOUSE_OPERATOR_CONFIG.revenueConfigId, include: { json: true } }),
      readCasinoHouseReservationState(
        JASON_HOUSE_OPERATOR_CONFIG.jasonHouseId,
        'mainnet',
        JASON_HOUSE_OPERATOR_CONFIG.originalPackageId,
      ),
    ]);
    if (packageResponse.object.type !== 'package') {
      throw new Error('The configured casino package is not a published Move package.');
    }
    if (!expectedStructType(JASON_HOUSE_OPERATOR_CONFIG, 'JasonHouse')(houseResponse.object.type)) {
      throw new Error(`The configured JASON House has an unexpected type: ${houseResponse.object.type}.`);
    }
    if (!expectedStructType(JASON_HOUSE_OPERATOR_CONFIG, 'RevenueConfig')(revenueResponse.object.type)) {
      throw new Error(`The configured RevenueConfig has an unexpected type: ${revenueResponse.object.type}.`);
    }
    const parsedRevenue = parseRevenueConfig(revenueResponse.object.json);
    const currentHouse = parseHouseObject(houseResponse.object.json);
    const reserveMist = requiredLiquidityMist(currentHouse.maxBet, currentHouse.maxPayoutBps);
    let foundAdminCaps: string[] = [];
    let foundAdminCapError = '';
    let walletJasonBalanceMist: bigint | null = null;
    let walletBalanceError = '';
    if (account?.address) {
      try {
        [foundAdminCaps, walletJasonBalanceMist] = await Promise.all([
          discoverAdminCaps(client, account.address),
          readFungibleBalance(client, account.address, releaseConfig.jasonCoinType),
        ]);
      } catch (capError) {
        foundAdminCapError = capError instanceof Error
          ? capError.message
          : 'Could not verify AdminCap ownership for this wallet.';
        try {
          walletJasonBalanceMist = await readFungibleBalance(client, account.address, releaseConfig.jasonCoinType);
        } catch (balanceError) {
          walletBalanceError = balanceError instanceof Error
            ? balanceError.message
            : 'Could not read this wallet’s JASON balance.';
        }
      }
    }

    return {
      house: currentHouse,
      reserveMist,
      lockedReserveMist: reservationState.lockedReserveMist,
      paidBingoEnabled: reservationState.paidBingoEnabled,
      bingoKeeperAddress: reservationState.bingoKeeperAddress,
      pendingBingoRoundCount: reservationState.pendingBingoRoundIds.length,
      revenueRecipient: parsedRevenue.recipient,
      adminCapIds: foundAdminCaps,
      adminCapError: foundAdminCapError,
      walletJasonBalanceMist,
      walletBalanceError,
    };
  }, [account?.address, configurationError, discoverAdminCaps, dAppKit, releaseConfig.jasonCoinType]);

  const refreshStatus = useCallback(async () => {
    setLoading(true);
    setError('');
    setNotice('');
    setAdminCapScan(account?.address ? 'checking' : 'idle');
    setAdminCapError('');
    try {
      const snapshot = await inspectHouse();
      setHouse(snapshot.house);
      setLockedReserveMist(snapshot.lockedReserveMist);
      setPaidBingoEnabled(snapshot.paidBingoEnabled);
      setBingoKeeperAddress(snapshot.bingoKeeperAddress);
      setPendingBingoRoundCount(snapshot.pendingBingoRoundCount);
      setRevenueRecipient(snapshot.revenueRecipient);
      setBingoKeeperInput((current) => current || snapshot.bingoKeeperAddress || '');
      setMaximumBetInput(formatJasonAmount(snapshot.house.maxBet));
      setAdminCapIds(snapshot.adminCapIds);
      setAdminCapError(snapshot.adminCapError);
      setWalletJasonBalanceMist(snapshot.walletJasonBalanceMist);
      setWalletBalanceError(snapshot.walletBalanceError);
      setAdminCapScan(account?.address ? (snapshot.adminCapError ? 'failed' : 'checked') : 'idle');
      setSelectedAdminCapId((current) => (
        snapshot.adminCapIds.includes(current) ? current : snapshot.adminCapIds[0] || ''
      ));
    } catch (refreshError) {
      setHouse(null);
      setLockedReserveMist(null);
      setPaidBingoEnabled(null);
      setBingoKeeperAddress(null);
      setPendingBingoRoundCount(null);
      setRevenueRecipient('');
      setMaximumBetInput('');
      setAdminCapIds([]);
      setSelectedAdminCapId('');
      setAdminCapError(refreshError instanceof Error ? refreshError.message : 'Could not verify the live JASON House.');
      setWalletJasonBalanceMist(null);
      setWalletBalanceError(refreshError instanceof Error ? refreshError.message : 'Could not read this wallet’s JASON balance.');
      setAdminCapScan(account?.address ? 'failed' : 'idle');
      setError(refreshError instanceof Error ? refreshError.message : 'Could not verify the live JASON House.');
    } finally {
      setLoading(false);
    }
  }, [account?.address, inspectHouse]);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  const unpauseHouse = async () => {
    if (busyRef.current) return;
    if (!account?.address) {
      openWalletPicker();
      setError('Connect the wallet that owns the casino AdminCap before continuing.');
      return;
    }
    if (currentNetwork !== 'mainnet') {
      dAppKit.switchNetwork('mainnet');
      setNotice(`Switch the connected wallet to mainnet, then refresh status. No transaction was sent.`);
      return;
    }

    busyRef.current = true;
    setSubmitting(true);
    setError('');
    setNotice('');
    setTransactionDigest('');
    try {
      const initial = await inspectHouse();
      if (!initial.house.paused) throw new Error('The JASON House is already unpaused.');
      if (
        initial.house.vaultMist < initial.lockedReserveMist
        || initial.house.vaultMist - initial.lockedReserveMist < initial.reserveMist
      ) {
        throw new Error(`The vault is below the required reserve (${formatJason(initial.reserveMist)}). No transaction was created.`);
      }
      const adminCapId = selectedAdminCapId || initial.adminCapIds[0];
      if (!adminCapId || !initial.adminCapIds.includes(adminCapId)) {
        throw new Error(initial.adminCapError || 'No casino AdminCap for the verified mainnet package was found in this wallet.');
      }

      const approved = window.confirm(
        `Unpause the JASON House on Sui mainnet?\n\n`
        + `House: ${JASON_HOUSE_OPERATOR_CONFIG.jasonHouseId}\n`
        + `Vault: ${formatJason(initial.house.vaultMist)}\n`
        + `Locked liabilities: ${formatJason(initial.lockedReserveMist)}\n`
        + `Free vault: ${formatJason(initial.house.vaultMist - initial.lockedReserveMist)}\n`
        + `Required reserve: ${formatJason(initial.reserveMist)}\n`
        + `Max bet: ${formatJason(initial.house.maxBet)}\n`
        + `Payout cap: ${(Number(initial.house.maxPayoutBps) / 100).toFixed(2)}x\n\n`
        + `Your connected wallet will review and sign the transaction.`,
      );
      if (!approved) return;

      // Re-read the shared house and capability after the confirmation dialog;
      // never submit based on a stale pause state or a capability moved away.
      const latest = await inspectHouse();
      if (!latest.house.paused) throw new Error('The JASON House was unpaused before this transaction was submitted.');
      if (
        latest.house.vaultMist < latest.lockedReserveMist
        || latest.house.vaultMist - latest.lockedReserveMist < latest.reserveMist
      ) {
        throw new Error(`The vault is now below the required reserve (${formatJason(latest.reserveMist)}). No transaction was created.`);
      }
      if (latest.lockedReserveMist !== initial.lockedReserveMist) {
        throw new Error('The JASON House locked reserve changed while you reviewed the transaction. Refresh and retry.');
      }
      if (!latest.adminCapIds.includes(adminCapId)) {
        throw new Error(latest.adminCapError || 'The selected AdminCap is no longer owned by the connected wallet. No transaction was created.');
      }

      const transaction = new Transaction();
      transaction.setSender(account.address);
      transaction.setGasBudget(ADMIN_GAS_BUDGET);
      transaction.moveCall({
        target: buildCasinoTarget(
          { network: 'mainnet', packageId: JASON_HOUSE_OPERATOR_CONFIG.packageId },
          'casino',
          'set_jason_paused',
        ),
        arguments: [
          transaction.object(JASON_HOUSE_OPERATOR_CONFIG.jasonHouseId),
          transaction.pure.bool(false),
          transaction.object(adminCapId),
        ],
      });

      const client = dAppKit.getClient('mainnet');
      const resolvedBytes = await transaction.build({ client });
      const resolvedTransaction = Transaction.from(resolvedBytes);
      const transactionJson = await resolvedTransaction.toJSON();
      const result = await dAppKit.signAndExecuteTransaction({ transaction: transactionJson });
      if ('FailedTransaction' in result) {
        throw new Error(result.FailedTransaction?.status.error?.message || 'The wallet-rejected or failed unpause transaction was not applied.');
      }
      const digest = result.Transaction.digest;
      setTransactionDigest(digest);

      const confirmation = await client.waitForTransaction({ digest, include: { events: true } });
      if (!('Transaction' in confirmation) || !confirmation.Transaction) {
        throw new Error(`Transaction ${digest} did not return a final on-chain result.`);
      }
      const pauseEvent = confirmation.Transaction.events?.find((event) => (
        event.eventType.endsWith('::JasonPauseChangeEvent')
      ));
      const pauseEventData = pauseEvent?.json as { new_paused?: unknown } | undefined;
      if (pauseEventData && pauseEventData.new_paused !== false) {
        throw new Error(`Transaction ${digest} did not confirm the expected unpause event.`);
      }

      let verifiedHouse: ValidatedHouse | null = null;
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const updated = await client.getObject({ objectId: JASON_HOUSE_OPERATOR_CONFIG.jasonHouseId, include: { json: true } });
        if (!expectedStructType(JASON_HOUSE_OPERATOR_CONFIG, 'JasonHouse')(updated.object.type)) {
          throw new Error('The live JASON House type changed while verifying the unpause.');
        }
        const parsed = parseHouseObject(updated.object.json);
        if (!parsed.paused) {
          verifiedHouse = parsed;
          break;
        }
        await wait(900);
      }

      if (verifiedHouse) {
        setHouse(verifiedHouse);
        setLockedReserveMist(latest.lockedReserveMist);
        setNotice('JASON House is unpaused. The live mainnet object was re-read and verified.');
      } else if (pauseEventData?.new_paused === false) {
        setNotice('The unpause event is confirmed on-chain. The shared-house read is still catching up; refresh status shortly.');
      } else {
        throw new Error(`Transaction ${digest} was submitted, but the JASON House is still reported as paused. Check the transaction before retrying.`);
      }
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'The JASON House unpause failed.');
    } finally {
      busyRef.current = false;
      setSubmitting(false);
    }
  };

  const updateMaximumBet = async () => {
    const maxBetMist = parseJasonAmount(maximumBetInput);
    if (maxBetMist === null || maxBetMist <= 0n) {
      setError('Enter a maximum bet greater than 0 JASON, using up to 6 decimal places.');
      return;
    }
    if (maxBetMist > MAX_JASON_HOUSE_BET_MIST) {
      setError('The maximum bet cannot exceed the 1,000,000 JASON contract ceiling.');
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
      if (maxBetMist < initial.house.minBet) {
        throw new Error(`The maximum bet must be at least the current minimum of ${formatJason(initial.house.minBet)}.`);
      }
      const adminCapId = selectedAdminCapId || initial.adminCapIds[0];
      if (!adminCapId || !initial.adminCapIds.includes(adminCapId)) {
        throw new Error(initial.adminCapError || 'No casino AdminCap for the verified mainnet package was found in this wallet.');
      }
      if (maxBetMist === initial.house.maxBet) {
        setHouse(initial.house);
        setLockedReserveMist(initial.lockedReserveMist);
        setNotice('That maximum bet is already live on the JASON House.');
        return;
      }

      const client = dAppKit.getClient('mainnet');
      const transaction = new Transaction();
      transaction.setSender(account.address);
      transaction.setGasBudget(ADMIN_GAS_BUDGET);
      transaction.moveCall({
        target: buildCasinoTarget(
          { network: 'mainnet', packageId: JASON_HOUSE_OPERATOR_CONFIG.packageId },
          'casino',
          'set_jason_limits',
        ),
        arguments: [
          transaction.object(JASON_HOUSE_OPERATOR_CONFIG.jasonHouseId),
          transaction.pure.u64(initial.house.minBet),
          transaction.pure.u64(maxBetMist),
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
          `${simulation.FailedTransaction?.status.error?.message || 'The exact max-bet update failed mainnet simulation.'} `
          + 'No wallet approval was requested. Confirm that the live package has the 1,000,000 JASON ceiling.',
        );
      }
      if (!('Transaction' in simulation) || !simulation.Transaction) {
        throw new Error('Mainnet simulation returned no transaction result. No wallet approval was requested.');
      }
      const simulationEffects = simulation.Transaction.effects as unknown as {
        status?: { success?: boolean; error?: string };
      };
      if (!simulationEffects.status?.success) {
        throw new Error(
          `${simulationEffects.status?.error || 'The exact max-bet update did not pass mainnet simulation.'} `
          + 'No wallet approval was requested. Confirm that the live package has the 1,000,000 JASON ceiling.',
        );
      }

      const transactionJson = await Transaction.from(resolvedBytes).toJSON();
      const targetReserveMist = requiredLiquidityMist(maxBetMist, initial.house.maxPayoutBps);
      const freeVaultMist = initial.house.vaultMist >= initial.lockedReserveMist
        ? initial.house.vaultMist - initial.lockedReserveMist
        : 0n;
      const targetReserveCovered = initial.house.vaultMist >= initial.lockedReserveMist
        && freeVaultMist >= targetReserveMist;
      const approved = window.confirm(
        `Update the JASON House maximum bet on Sui mainnet?\n\n`
        + `House: ${JASON_HOUSE_OPERATOR_CONFIG.jasonHouseId}\n`
        + `Current maximum: ${formatJason(initial.house.maxBet)}\n`
        + `New maximum: ${formatJason(maxBetMist)}\n`
        + `Minimum bet remains: ${formatJason(initial.house.minBet)}\n`
        + `Payout cap remains: ${(Number(initial.house.maxPayoutBps) / 100).toFixed(2)}x\n`
        + `Vault: ${formatJason(initial.house.vaultMist)}\n`
        + `Locked liabilities: ${formatJason(initial.lockedReserveMist)}\n`
        + `Free vault: ${formatJason(freeVaultMist)}\n`
        + `Reserve needed at the new maximum: ${formatJason(targetReserveMist)}\n`
        + `${targetReserveCovered
          ? 'The free vault after locked liabilities covers this reserve.'
          : 'The free vault does not cover this reserve; wagers requiring it will fail until the House is funded.'}\n\n`
        + `This package must already be upgraded to allow the 1,000,000 JASON ceiling. The transaction passed simulation and will be shown in your wallet for final review and signature.`,
      );
      if (!approved) return;

      const latest = await inspectHouse();
      if (!latest.adminCapIds.includes(adminCapId)) {
        throw new Error(latest.adminCapError || 'The selected AdminCap is no longer owned by the connected wallet. No transaction was created.');
      }
      if (
        latest.house.minBet !== initial.house.minBet
        || latest.house.maxBet !== initial.house.maxBet
        || latest.house.maxPayoutBps !== initial.house.maxPayoutBps
        || latest.lockedReserveMist !== initial.lockedReserveMist
      ) {
        throw new Error('The live House limits changed while you were reviewing the transaction. Refresh status and try again.');
      }

      setNotice('Simulation passed. Waiting for the AdminCap wallet to approve the exact max-bet update.');
      const result = await dAppKit.signAndExecuteTransaction({ transaction: transactionJson });
      if ('FailedTransaction' in result) {
        throw new Error(result.FailedTransaction?.status.error?.message || 'The wallet-rejected or failed max-bet update was not applied.');
      }
      const digest = result.Transaction.digest;
      setTransactionDigest(digest);

      const confirmation = await client.waitForTransaction({ digest, include: { events: true } });
      if (!('Transaction' in confirmation) || !confirmation.Transaction) {
        throw new Error(`Transaction ${digest} did not return a final on-chain result. Check it before retrying.`);
      }
      const limitsEvent = confirmation.Transaction.events?.find((event) => (
        event.eventType.endsWith('::JasonLimitChangeEvent')
      ));
      const limitsData = limitsEvent?.json as Record<string, unknown> | undefined;
      if (
        !limitsEvent
        || BigInt(String(limitsData?.new_min_bet ?? '-1')) !== initial.house.minBet
        || BigInt(String(limitsData?.new_max_bet ?? '-1')) !== maxBetMist
        || BigInt(String(limitsData?.new_max_payout_bps ?? '-1')) !== initial.house.maxPayoutBps
      ) {
        throw new Error(`Transaction ${digest} finalized without the expected JASON House limits event. Verify mainnet state before retrying.`);
      }

      let verifiedHouse: ValidatedHouse | null = null;
      for (let attempt = 0; attempt < 10; attempt += 1) {
        const updated = await client.getObject({
          objectId: JASON_HOUSE_OPERATOR_CONFIG.jasonHouseId,
          include: { json: true },
        });
        if (!expectedStructType(JASON_HOUSE_OPERATOR_CONFIG, 'JasonHouse')(updated.object.type)) {
          throw new Error('The live JASON House type changed while verifying the max-bet update.');
        }
        const parsed = parseHouseObject(updated.object.json);
        if (
          parsed.minBet === initial.house.minBet
          && parsed.maxBet === maxBetMist
          && parsed.maxPayoutBps === initial.house.maxPayoutBps
        ) {
          verifiedHouse = parsed;
          break;
        }
        await wait(900);
      }

      if (!verifiedHouse) {
        throw new Error(`The max-bet update is confirmed in ${digest}, but the live House read has not caught up. Refresh status before playing.`);
      }
      setHouse(verifiedHouse);
      setLockedReserveMist(latest.lockedReserveMist);
      setMaximumBetInput(formatJasonAmount(maxBetMist));
      setNotice(`Confirmed: the live JASON House maximum bet is ${formatJason(maxBetMist)}. The minimum and payout cap are unchanged.`);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'The JASON House max-bet update failed.');
    } finally {
      busyRef.current = false;
      setSubmitting(false);
    }
  };

  const depositJason = async () => {
    const depositMist = parseJasonAmount(depositAmountInput);
    if (depositMist === null || depositMist <= 0n) {
      setError('Enter a deposit greater than 0 JASON, using up to 6 decimal places.');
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
      const adminCapId = selectedAdminCapId || initial.adminCapIds[0];
      if (!adminCapId || !initial.adminCapIds.includes(adminCapId)) {
        throw new Error(initial.adminCapError || 'No casino AdminCap for the verified mainnet package was found in this wallet.');
      }
      if (initial.walletJasonBalanceMist === null) {
        throw new Error(initial.walletBalanceError || 'Could not verify the connected wallet’s JASON balance.');
      }
      if (depositMist > initial.walletJasonBalanceMist) {
        throw new Error(`The wallet has less than the requested ${formatJason(depositMist)} available to deposit.`);
      }

      const client = dAppKit.getClient('mainnet');
      const gasBalance = await client.getBalance({
        owner: normalizeSuiAddress(account.address),
        coinType: canonicalMoveType(SUI_COIN_TYPE),
      });
      const suiAddressBalanceMist = BigInt(gasBalance.balance.addressBalance ?? '0');
      const totalSuiBalanceMist = BigInt(gasBalance.balance.balance);
      const reportedCoinBalanceMist = BigInt(
        gasBalance.balance.coinBalance ?? (totalSuiBalanceMist - suiAddressBalanceMist).toString(),
      );
      if (suiAddressBalanceMist < BigInt(ADMIN_GAS_BUDGET)) {
        if (reportedCoinBalanceMist < BigInt(ADMIN_GAS_BUDGET)) {
          throw new Error('The wallet needs at least 0.1 SUI available for gas. No transaction was created.');
        }
        const gasCoins = await listAllFungibleCoins(client, account.address, SUI_COIN_TYPE, 'gas SUI');
        const spendableGasMist = gasCoins.reduce((total, coin) => total + BigInt(coin.balance), 0n);
        if (spendableGasMist < BigInt(ADMIN_GAS_BUDGET)) {
          throw new Error('The wallet needs at least 0.1 SUI in its address balance or spendable Coin<SUI> objects for gas. No transaction was created.');
        }
      }

      const transaction = new Transaction();
      transaction.setSender(account.address);
      transaction.setGasBudget(ADMIN_GAS_BUDGET);
      const funds = transaction.coin({
        balance: depositMist,
        type: canonicalMoveType(releaseConfig.jasonCoinType),
      });
      transaction.moveCall({
        target: buildCasinoTarget(
          { network: 'mainnet', packageId: JASON_HOUSE_OPERATOR_CONFIG.packageId },
          'casino',
          'deposit_jason',
        ),
        arguments: [
          transaction.object(JASON_HOUSE_OPERATOR_CONFIG.jasonHouseId),
          funds,
          transaction.object(adminCapId),
        ],
      });

      const resolvedBytes = await transaction.build({ client });
      const simulation = await client.simulateTransaction({
        transaction: resolvedBytes,
        include: { effects: true },
      });
      if ('FailedTransaction' in simulation) {
        throw new Error(simulation.FailedTransaction?.status.error?.message || 'The exact JASON House deposit failed mainnet simulation.');
      }
      if (!('Transaction' in simulation) || !simulation.Transaction) {
        throw new Error('Mainnet simulation returned no transaction result. No wallet approval was requested.');
      }
      const simulationEffects = simulation.Transaction.effects as unknown as {
        status?: { success?: boolean; error?: string };
      };
      if (!simulationEffects.status?.success) {
        throw new Error(simulationEffects.status?.error || 'The JASON House deposit did not pass mainnet simulation.');
      }

      const latest = await inspectHouse();
      if (!latest.adminCapIds.includes(adminCapId)) {
        throw new Error(latest.adminCapError || 'The selected AdminCap is no longer owned by the connected wallet. No transaction was created.');
      }
      if (
        latest.house.minBet !== initial.house.minBet
        || latest.house.maxBet !== initial.house.maxBet
        || latest.house.maxPayoutBps !== initial.house.maxPayoutBps
        || latest.house.paused !== initial.house.paused
      ) {
        throw new Error('The live JASON House settings changed while the deposit was simulated. Refresh and retry.');
      }
      if (latest.walletJasonBalanceMist === null || depositMist > latest.walletJasonBalanceMist) {
        throw new Error('The connected wallet’s available JASON balance changed before approval. Refresh and retry.');
      }

      const requiredReserveMist = requiredLiquidityMist(latest.house.maxBet, latest.house.maxPayoutBps);
      const projectedVaultMist = latest.house.vaultMist + depositMist;
      const projectedFreeVaultMist = projectedVaultMist >= latest.lockedReserveMist
        ? projectedVaultMist - latest.lockedReserveMist
        : 0n;
      const projectedReserveCovered = projectedVaultMist >= latest.lockedReserveMist
        && projectedFreeVaultMist >= requiredReserveMist;
      const approved = window.confirm(
        `Deposit JASON into the casino House on Sui mainnet?\n\n`
        + `Funding wallet: ${account.address}\n`
        + `House: ${JASON_HOUSE_OPERATOR_CONFIG.jasonHouseId}\n`
        + `Deposit: ${formatJason(depositMist)}\n`
        + `Current vault: ${formatJason(latest.house.vaultMist)}\n`
        + `Vault after deposit: ${formatJason(projectedVaultMist)}\n`
        + `Locked liabilities: ${formatJason(latest.lockedReserveMist)}\n`
        + `Free vault after deposit: ${formatJason(projectedFreeVaultMist)}\n`
        + `Required reserve for the live max bet: ${formatJason(requiredReserveMist)}\n`
        + `${projectedReserveCovered
          ? 'The projected free vault covers the reserve.'
          : `The projected free vault remains short by ${formatJason(requiredReserveMist - projectedFreeVaultMist)}.`}\n`
        + `House state: ${latest.house.paused ? 'remains paused' : 'remains active'}; limits and pause state will not change.\n\n`
        + `The deposit passed simulation. Your connected AdminCap wallet must review and sign it.`,
      );
      if (!approved) return;

      setNotice('Simulation passed. Waiting for the AdminCap wallet to approve the exact JASON deposit.');
      const transactionJson = await Transaction.from(resolvedBytes).toJSON();
      const result = await dAppKit.signAndExecuteTransaction({ transaction: transactionJson });
      if ('FailedTransaction' in result) {
        throw new Error(result.FailedTransaction?.status.error?.message || 'The wallet-rejected or failed JASON House deposit was not applied.');
      }
      const digest = result.Transaction.digest;
      setTransactionDigest(digest);

      const confirmation = await client.waitForTransaction({ digest, include: { events: true } });
      if (!('Transaction' in confirmation) || !confirmation.Transaction) {
        throw new Error(`Transaction ${digest} did not return a final on-chain result. Check it before retrying.`);
      }
      const depositEvent = confirmation.Transaction.events?.find((event) => (
        event.eventType.endsWith('::JasonDepositEvent')
      ));
      const depositData = depositEvent?.json as Record<string, unknown> | undefined;
      const eventAmount = BigInt(String(depositData?.amount ?? '-1'));
      const eventVaultBalance = BigInt(String(depositData?.vault_balance ?? '-1'));
      if (!depositEvent || eventAmount !== depositMist || eventVaultBalance < depositMist) {
        throw new Error(`Transaction ${digest} finalized without the expected JASON House deposit event. Review mainnet before retrying.`);
      }

      let verifiedHouse: ValidatedHouse | null = null;
      for (let attempt = 0; attempt < 10; attempt += 1) {
        const updated = await client.getObject({
          objectId: JASON_HOUSE_OPERATOR_CONFIG.jasonHouseId,
          include: { json: true },
        });
        if (!expectedStructType(JASON_HOUSE_OPERATOR_CONFIG, 'JasonHouse')(updated.object.type)) {
          throw new Error('The live JASON House type changed while verifying the deposit.');
        }
        const parsed = parseHouseObject(updated.object.json);
        if (
          parsed.minBet === latest.house.minBet
          && parsed.maxBet === latest.house.maxBet
          && parsed.maxPayoutBps === latest.house.maxPayoutBps
          && parsed.paused === latest.house.paused
          && (parsed.vaultMist >= eventVaultBalance || parsed.round > latest.house.round)
        ) {
          verifiedHouse = parsed;
          break;
        }
        await wait(900);
      }

      setDepositAmountInput('');
      setWalletJasonBalanceMist(latest.walletJasonBalanceMist - depositMist);
      if (verifiedHouse) {
        setHouse(verifiedHouse);
        setLockedReserveMist(latest.lockedReserveMist);
        setNotice(`Confirmed: ${formatJason(depositMist)} deposited into the JASON House. The live vault is ${formatJason(verifiedHouse.vaultMist)}.`);
      } else {
        setNotice(`The deposit is confirmed in ${digest}. The shared-house read is catching up; refresh status before any further action.`);
      }
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'The JASON House deposit failed.');
    } finally {
      busyRef.current = false;
      setSubmitting(false);
    }
  };

  const updateBingoKeeper = async () => {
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
    const candidateCheck = validateJasonBingoKeeperCandidate({
      candidate: bingoKeeperInput,
      adminAddress: account.address,
      revenueRecipient,
    });
    if (!candidateCheck.ok) {
      setError(candidateCheck.reason);
      return;
    }

    busyRef.current = true;
    setSubmitting(true);
    setError('');
    setNotice('');
    setTransactionDigest('');
    try {
      const initial = await inspectHouse();
      const latestCheck = validateJasonBingoKeeperCandidate({
        candidate: bingoKeeperInput,
        adminAddress: account.address,
        revenueRecipient: initial.revenueRecipient,
      });
      if (!latestCheck.ok) throw new Error(latestCheck.reason);

      const adminCapId = selectedAdminCapId || initial.adminCapIds[0];
      if (!adminCapId || !initial.adminCapIds.includes(adminCapId)) {
        throw new Error(initial.adminCapError || 'No casino AdminCap for the verified mainnet package was found in this wallet.');
      }
      if (initial.bingoKeeperAddress && normalizeSuiAddress(initial.bingoKeeperAddress) === latestCheck.normalized) {
        setBingoKeeperAddress(initial.bingoKeeperAddress);
        setNotice('That Bingo keeper address is already registered on the JASON House.');
        return;
      }

      const client = dAppKit.getClient('mainnet');
      const transaction = new Transaction();
      transaction.setSender(account.address);
      transaction.setGasBudget(ADMIN_GAS_BUDGET);
      transaction.moveCall({
        target: buildCasinoTarget(
          { network: 'mainnet', packageId: JASON_HOUSE_OPERATOR_CONFIG.packageId },
          'casino',
          'set_jason_bingo_keeper',
        ),
        arguments: [
          transaction.object(JASON_HOUSE_OPERATOR_CONFIG.jasonHouseId),
          transaction.pure.address(latestCheck.normalized),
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
          `${simulation.FailedTransaction?.status.error?.message || 'The Bingo keeper update failed mainnet simulation.'} `
          + 'No wallet approval was requested. Confirm that the live package includes the paid Bingo upgrade.',
        );
      }
      if (!('Transaction' in simulation) || !simulation.Transaction) {
        throw new Error('Mainnet simulation returned no transaction result. No wallet approval was requested.');
      }
      const simulationEffects = simulation.Transaction.effects as unknown as {
        status?: { success?: boolean; error?: string };
      };
      if (!simulationEffects.status?.success) {
        throw new Error(
          `${simulationEffects.status?.error || 'The Bingo keeper update did not pass mainnet simulation.'} `
          + 'No wallet approval was requested. Confirm that the live package includes the paid Bingo upgrade.',
        );
      }

      const approved = window.confirm(
        `Register a dedicated Bingo keeper on Sui mainnet?\n\n`
        + `House: ${JASON_HOUSE_OPERATOR_CONFIG.jasonHouseId}\n`
        + `Current keeper: ${initial.bingoKeeperAddress || 'None registered'}\n`
        + `New keeper: ${latestCheck.normalized}\n`
        + `Paid Bingo state: ${initial.paidBingoEnabled ? 'ENABLED' : 'DISABLED'} (unchanged)\n\n`
        + `This transfers a Bingo-only JasonBingoKeeperCap to the new wallet. The transaction passed simulation and will open in your AdminCap wallet for approval.`,
      );
      if (!approved) return;

      const latest = await inspectHouse();
      if (!latest.adminCapIds.includes(adminCapId)) {
        throw new Error(latest.adminCapError || 'The selected AdminCap is no longer owned by the connected wallet. No transaction was created.');
      }

      setNotice('Simulation passed. Waiting for the AdminCap wallet to approve the Bingo keeper update.');
      const transactionJson = await Transaction.from(resolvedBytes).toJSON();
      const result = await dAppKit.signAndExecuteTransaction({ transaction: transactionJson });
      if ('FailedTransaction' in result) {
        throw new Error(result.FailedTransaction?.status.error?.message || 'The Bingo keeper update was rejected or failed.');
      }
      const digest = result.Transaction.digest;
      setTransactionDigest(digest);

      const confirmation = await client.waitForTransaction({ digest, include: { events: true } });
      if (!('Transaction' in confirmation) || !confirmation.Transaction) {
        throw new Error(`Transaction ${digest} did not return a final on-chain result. Check it before retrying.`);
      }
      const keeperEvent = confirmation.Transaction.events?.find((event) => (
        event.eventType.endsWith('::JasonBingoKeeperChangedEvent')
      ));
      const keeperEventData = keeperEvent?.json as Record<string, unknown> | undefined;
      if (
        !keeperEvent
        || typeof keeperEventData?.keeper !== 'string'
        || normalizeSuiAddress(keeperEventData.keeper) !== latestCheck.normalized
      ) {
        throw new Error(`Transaction ${digest} finalized without the expected Bingo keeper event. Verify mainnet state before retrying.`);
      }

      let verifiedKeeper: string | null = null;
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const updated = await readCasinoHouseReservationState(
          JASON_HOUSE_OPERATOR_CONFIG.jasonHouseId,
          'mainnet',
          JASON_HOUSE_OPERATOR_CONFIG.originalPackageId,
        );
        if (updated.bingoKeeperAddress && normalizeSuiAddress(updated.bingoKeeperAddress) === latestCheck.normalized) {
          verifiedKeeper = updated.bingoKeeperAddress;
          setLockedReserveMist(updated.lockedReserveMist);
          setPaidBingoEnabled(updated.paidBingoEnabled);
          setPendingBingoRoundCount(updated.pendingBingoRoundIds.length);
          break;
        }
        await wait(900);
      }

      if (verifiedKeeper) {
        setBingoKeeperAddress(verifiedKeeper);
        setBingoKeeperInput(verifiedKeeper);
        setNotice(`Confirmed: Bingo keeper registered at ${shortenId(verifiedKeeper)}.`);
      } else {
        setNotice(`Bingo keeper change confirmed in ${digest}. Refresh status shortly while the shared-house read catches up.`);
      }
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'The Bingo keeper update failed.');
    } finally {
      busyRef.current = false;
      setSubmitting(false);
    }
  };

  const togglePaidBingo = async (nextEnabled: boolean) => {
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
      const adminCapId = selectedAdminCapId || initial.adminCapIds[0];
      if (!adminCapId || !initial.adminCapIds.includes(adminCapId)) {
        throw new Error(initial.adminCapError || 'No casino AdminCap for the verified mainnet package was found in this wallet.');
      }
      if (initial.paidBingoEnabled === nextEnabled) {
        setPaidBingoEnabled(initial.paidBingoEnabled);
        setNotice(`Paid Bingo is already ${nextEnabled ? 'enabled' : 'disabled'} on the JASON House.`);
        return;
      }
      if (nextEnabled) {
        const readiness = canEnableJasonBingoOnHouse({
          keeperAddress: initial.bingoKeeperAddress,
          house: initial.house,
          lockedReserveMist: initial.lockedReserveMist,
        });
        if (!readiness.ok) throw new Error(readiness.reason);
      }

      const client = dAppKit.getClient('mainnet');
      const transaction = new Transaction();
      transaction.setSender(account.address);
      transaction.setGasBudget(ADMIN_GAS_BUDGET);
      transaction.moveCall({
        target: buildCasinoTarget(
          { network: 'mainnet', packageId: JASON_HOUSE_OPERATOR_CONFIG.packageId },
          'casino',
          'set_jason_bingo_enabled',
        ),
        arguments: [
          transaction.object(JASON_HOUSE_OPERATOR_CONFIG.jasonHouseId),
          transaction.pure.bool(nextEnabled),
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
          `${simulation.FailedTransaction?.status.error?.message || 'The paid Bingo toggle failed mainnet simulation.'} `
          + 'No wallet approval was requested. Confirm that the live package includes the paid Bingo upgrade.',
        );
      }
      if (!('Transaction' in simulation) || !simulation.Transaction) {
        throw new Error('Mainnet simulation returned no transaction result. No wallet approval was requested.');
      }
      const simulationEffects = simulation.Transaction.effects as unknown as {
        status?: { success?: boolean; error?: string };
      };
      if (!simulationEffects.status?.success) {
        throw new Error(
          `${simulationEffects.status?.error || 'The paid Bingo toggle did not pass mainnet simulation.'} `
          + 'No wallet approval was requested. Confirm that the live package includes the paid Bingo upgrade.',
        );
      }

      const freeVaultMist = initial.house.vaultMist >= initial.lockedReserveMist
        ? initial.house.vaultMist - initial.lockedReserveMist
        : 0n;
      const approved = window.confirm(
        `${nextEnabled ? 'Enable' : 'Disable'} paid JASON Bingo on Sui mainnet?\n\n`
        + `House: ${JASON_HOUSE_OPERATOR_CONFIG.jasonHouseId}\n`
        + `Registered keeper: ${initial.bingoKeeperAddress || 'None registered'}\n`
        + `Pending Bingo rounds: ${initial.pendingBingoRoundCount}\n`
        + `Free vault: ${formatJason(freeVaultMist)}\n`
        + `One-card reserve required: ${formatJason(jasonBingoReservePerCardMist())}\n\n`
        + `The transaction passed simulation and will open in your AdminCap wallet for final review and signature.`,
      );
      if (!approved) return;

      const latest = await inspectHouse();
      if (!latest.adminCapIds.includes(adminCapId)) {
        throw new Error(latest.adminCapError || 'The selected AdminCap is no longer owned by the connected wallet. No transaction was created.');
      }
      if (latest.paidBingoEnabled === nextEnabled) {
        setPaidBingoEnabled(latest.paidBingoEnabled);
        setNotice(`Paid Bingo is already ${nextEnabled ? 'enabled' : 'disabled'} on the JASON House.`);
        return;
      }

      setNotice(`Simulation passed. Waiting for the AdminCap wallet to ${nextEnabled ? 'enable' : 'disable'} paid Bingo.`);
      const transactionJson = await Transaction.from(resolvedBytes).toJSON();
      const result = await dAppKit.signAndExecuteTransaction({ transaction: transactionJson });
      if ('FailedTransaction' in result) {
        throw new Error(result.FailedTransaction?.status.error?.message || 'The paid Bingo toggle was rejected or failed.');
      }
      const digest = result.Transaction.digest;
      setTransactionDigest(digest);

      const confirmation = await client.waitForTransaction({ digest, include: { events: true } });
      if (!('Transaction' in confirmation) || !confirmation.Transaction) {
        throw new Error(`Transaction ${digest} did not return a final on-chain result. Check it before retrying.`);
      }
      const toggleEvent = confirmation.Transaction.events?.find((event) => (
        event.eventType.endsWith('::JasonBingoReleaseChangedEvent')
      ));
      const toggleData = toggleEvent?.json as Record<string, unknown> | undefined;
      if (!toggleEvent || toggleData?.enabled !== nextEnabled) {
        throw new Error(`Transaction ${digest} finalized without the expected Bingo release event. Verify mainnet state before retrying.`);
      }

      let verified = false;
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const updated = await readCasinoHouseReservationState(
          JASON_HOUSE_OPERATOR_CONFIG.jasonHouseId,
          'mainnet',
          JASON_HOUSE_OPERATOR_CONFIG.originalPackageId,
        );
        if (updated.paidBingoEnabled === nextEnabled) {
          verified = true;
          setPaidBingoEnabled(updated.paidBingoEnabled);
          setLockedReserveMist(updated.lockedReserveMist);
          setBingoKeeperAddress(updated.bingoKeeperAddress);
          setPendingBingoRoundCount(updated.pendingBingoRoundIds.length);
          break;
        }
        await wait(900);
      }

      if (verified) {
        setNotice(`Confirmed: paid JASON Bingo is now ${nextEnabled ? 'enabled' : 'disabled'} on the JASON House.`);
      } else {
        setNotice(`Paid Bingo toggle confirmed in ${digest}. Refresh status shortly while the shared-house read catches up.`);
      }
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'The paid Bingo toggle failed.');
    } finally {
      busyRef.current = false;
      setSubmitting(false);
    }
  };

  const reserveCovered = Boolean(
    house
    && lockedReserveMist !== null
    && house.vaultMist >= lockedReserveMist
    && house.vaultMist - lockedReserveMist >= requiredLiquidityMist(house.maxBet, house.maxPayoutBps),
  );
  const selectedCapIsOwned = Boolean(selectedAdminCapId && adminCapIds.includes(selectedAdminCapId));
  const targetMaxBetMist = parseJasonAmount(maximumBetInput);
  const targetMaxBetValid = Boolean(
    house
    && targetMaxBetMist !== null
    && targetMaxBetMist >= house.minBet
    && targetMaxBetMist <= MAX_JASON_HOUSE_BET_MIST,
  );
  const targetMaxBetReserveMist = house && targetMaxBetMist !== null && targetMaxBetMist > 0n
    ? requiredLiquidityMist(targetMaxBetMist, house.maxPayoutBps)
    : null;
  const targetMaxBetReserveCovered = Boolean(
    house
    && lockedReserveMist !== null
    && targetMaxBetReserveMist !== null
    && house.vaultMist >= lockedReserveMist
    && house.vaultMist - lockedReserveMist >= targetMaxBetReserveMist,
  );
  const canUpdateMaximumBet = Boolean(
    targetMaxBetValid
    && house
    && targetMaxBetMist !== house.maxBet
    && account?.address
    && currentNetwork === 'mainnet'
    && selectedCapIsOwned
    && !loading
    && !submitting,
  );
  const enteredDepositMist = parseJasonAmount(depositAmountInput);
  const depositAmountValid = Boolean(enteredDepositMist !== null && enteredDepositMist > 0n);
  const depositBalanceReady = Boolean(
    depositAmountValid
    && walletJasonBalanceMist !== null
    && enteredDepositMist !== null
    && enteredDepositMist <= walletJasonBalanceMist,
  );
  const projectedDepositVaultMist = house && enteredDepositMist !== null && enteredDepositMist > 0n
    ? house.vaultMist + enteredDepositMist
    : null;
  const depositReserveMist = house ? requiredLiquidityMist(house.maxBet, house.maxPayoutBps) : null;
  const projectedDepositReserveCovered = Boolean(
    projectedDepositVaultMist !== null
    && lockedReserveMist !== null
    && depositReserveMist !== null
    && projectedDepositVaultMist >= lockedReserveMist
    && projectedDepositVaultMist - lockedReserveMist >= depositReserveMist,
  );
  const canDeposit = Boolean(
    depositBalanceReady
    && account?.address
    && currentNetwork === 'mainnet'
    && selectedCapIsOwned
    && !loading
    && !submitting,
  );
  const canUnpause = Boolean(
    !configurationError
    && house?.paused
    && reserveCovered
    && account?.address
    && currentNetwork === 'mainnet'
    && selectedCapIsOwned
    && !loading
    && !submitting,
  );
  const bingoKeeperValidation = validateJasonBingoKeeperCandidate({
    candidate: bingoKeeperInput,
    adminAddress: account?.address || '',
    revenueRecipient,
  });
  const bingoKeeperUnchanged = Boolean(
    bingoKeeperValidation.ok
    && bingoKeeperAddress
    && normalizeSuiAddress(bingoKeeperAddress) === bingoKeeperValidation.normalized,
  );
  const canSetBingoKeeper = Boolean(
    bingoKeeperValidation.ok
    && !bingoKeeperUnchanged
    && account?.address
    && currentNetwork === 'mainnet'
    && selectedCapIsOwned
    && !loading
    && !submitting,
  );
  const bingoEnableReadiness = house && lockedReserveMist !== null
    ? canEnableJasonBingoOnHouse({
      keeperAddress: bingoKeeperAddress,
      house,
      lockedReserveMist,
    })
    : { ok: false as const, reason: 'Reading the live JASON House reserve and keeper state…' };
  const canTogglePaidBingo = Boolean(
    paidBingoEnabled !== null
    && (paidBingoEnabled || bingoEnableReadiness.ok)
    && account?.address
    && currentNetwork === 'mainnet'
    && selectedCapIsOwned
    && !loading
    && !submitting,
  );

  return (
    <section className="admin-form mt-8 border border-[#ddff3f]/30 bg-[#0b1230]/90 p-5 sm:p-7" data-testid="admin-jason-house-control">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <p className="mono text-[9px] text-[#ddff3f]">Mainnet operator control</p>
          <h2 className="display mt-2 text-5xl leading-[.9] text-[#f5efd9]">JASON HOUSE</h2>
          <p className="mt-3 max-w-2xl text-xs leading-relaxed text-[#9eadaf]">
            The browser never holds an admin key. Connect the wallet that owns this package’s AdminCap; the wallet itself must approve the on-chain change.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refreshStatus()}
          disabled={loading || submitting}
          className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]"
          data-testid="button-admin-refresh-jason-house"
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
          <p className="mt-2 break-all text-[10px] leading-relaxed text-[#73878b]">{JASON_HOUSE_OPERATOR_CONFIG.jasonHouseId}</p>
          {house && (
            <div className="mt-4 space-y-1 text-xs text-[#a8b2d0]">
              <p>Vault: <strong className="text-[#f5efd9]">{formatJason(house.vaultMist)}</strong></p>
              <p>Locked liabilities: {lockedReserveMist === null ? 'Reading…' : formatJason(lockedReserveMist)}</p>
              <p>Free vault: {lockedReserveMist === null || house.vaultMist < lockedReserveMist
                ? 'Not verified'
                : formatJason(house.vaultMist - lockedReserveMist)}</p>
              <p>Required reserve: <strong className={reserveCovered ? 'text-[#ddff3f]' : 'text-[#ffb6a8]'}>{formatJason(requiredLiquidityMist(house.maxBet, house.maxPayoutBps))}</strong></p>
              <p>Max bet: {formatJason(house.maxBet)} · Payout cap: {(Number(house.maxPayoutBps) / 100).toFixed(2)}x</p>
            </div>
          )}
        </div>

        <div className="border border-white/10 bg-[#050817]/60 p-4">
          <p className="mono text-[8px] text-[#73878b]">WALLET AUTHORIZATION</p>
          {account?.address ? (
            <>
              <p className="mt-2 break-all text-xs text-[#f5efd9]">{account.address}</p>
              <p className="mt-2 text-[10px] leading-relaxed text-[#73878b]">
                Your connection stays active when you move between pages in this app. After a full reload, reconnect for safety.
              </p>
              <p className={`mt-2 text-[10px] ${currentNetwork === 'mainnet' ? 'text-[#ddff3f]' : 'text-[#ffb6a8]'}`}>
                Wallet network: {currentNetwork || 'unknown'}
              </p>
              {adminCapScan === 'checking' ? (
                <p className="mt-3 text-[10px] leading-relaxed text-[#73878b]">Checking this wallet for the verified package AdminCap…</p>
              ) : adminCapScan === 'failed' ? (
                <p className="mt-3 text-[10px] leading-relaxed text-[#ffb6a8]">
                  AdminCap ownership could not be verified. {adminCapError}
                </p>
              ) : adminCapIds.length > 0 ? (
                <label className="mono mt-4 block text-[8px] text-[#73878b]" htmlFor="admin-jason-cap">
                  Owned casino AdminCap
                  <select
                    id="admin-jason-cap"
                    value={selectedAdminCapId}
                    onChange={(event) => setSelectedAdminCapId(event.target.value)}
                    className="meme-input mt-2"
                    data-testid="select-admin-jason-cap"
                  >
                    {adminCapIds.map((id) => <option key={id} value={id}>{shortenId(id)}</option>)}
                  </select>
                </label>
              ) : adminCapScan === 'checked' ? (
                <p className="mt-3 text-[10px] leading-relaxed text-[#ffb6a8]">
                  No AdminCap for the verified mainnet package was found in this wallet. Change wallet or refresh after selecting the authorized account.
                </p>
              ) : null}
            </>
          ) : (
            <p className="mt-2 text-xs leading-relaxed text-[#9eadaf]">Connect the account that owns the casino AdminCap. Only that capability can authorize this Move call.</p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            {!account?.address ? (
              <button
                type="button"
                onClick={openWalletPicker}
                className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]"
                data-testid="button-admin-connect-wallet"
              >
                <WalletCards size={12} /> Connect wallet
              </button>
            ) : currentNetwork !== 'mainnet' ? (
              <button
                type="button"
                onClick={() => dAppKit.switchNetwork('mainnet')}
                className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]"
                data-testid="button-admin-switch-mainnet"
              >
                <WalletCards size={12} /> Switch to mainnet
              </button>
            ) : null}
            {account?.address && (
              <button
                type="button"
                onClick={() => void changeWallet()}
                disabled={submitting}
                className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em] disabled:opacity-40"
                data-testid="button-admin-change-wallet"
              >
                <WalletCards size={12} /> Change wallet
              </button>
            )}
            <ConnectModal
              key={connectNonce}
              ref={(element) => { walletModalRef.current = element; }}
              open={connectOpen && !account?.address}
            />
            <button
              type="button"
              onClick={() => void unpauseHouse()}
              disabled={!canUnpause}
              className="lime-button inline-flex items-center gap-2 px-4 py-2.5 text-[9px] font-bold uppercase tracking-[.12em] disabled:cursor-not-allowed disabled:opacity-40"
              data-testid="button-admin-unpause-jason-house"
            >
              <ShieldCheck size={13} />
              {submitting ? 'Awaiting wallet / confirming' : house?.paused ? 'Unpause JASON House' : 'House already active'}
            </button>
          </div>
        </div>
      </div>

      {house && lockedReserveMist !== null && (
        <HouseGameReserveMatrix
          asset="JASON"
          maxBetMist={house.maxBet}
          proposedMaxBetMist={targetMaxBetValid ? targetMaxBetMist : null}
          housePayoutCapBps={house.maxPayoutBps}
          vaultMist={house.vaultMist}
          lockedReserveMist={lockedReserveMist}
          formatAmount={formatJason}
        />
      )}

      <div className="mt-5 border border-white/10 bg-[#050817]/60 p-4" data-testid="admin-jason-house-limits">
        <p className="mono text-[8px] text-[#ddff3f]">JASON HOUSE MAXIMUM BET</p>
        <p className="mt-2 max-w-3xl text-xs leading-relaxed text-[#9eadaf]">
          Set the maximum JASON stake for House games. The current minimum bet and payout cap stay unchanged. The contract ceiling is 1,000,000 JASON.
        </p>
        <label className="mt-4 block max-w-sm text-[10px] uppercase tracking-[.08em] text-[#9eadaf]">
          New maximum · JASON
          <input
            type="text"
            inputMode="decimal"
            value={maximumBetInput}
            onChange={(event) => setMaximumBetInput(event.currentTarget.value)}
            disabled={loading || submitting}
            placeholder="Enter an amount up to 1,000,000"
            aria-label="Maximum JASON House bet"
            data-testid="input-admin-jason-house-max-bet"
            className="mt-2 w-full border border-white/15 bg-[#0b1230] px-3 py-2 text-sm text-[#f5efd9] outline-none focus:border-[#ddff3f] disabled:opacity-50"
          />
        </label>
        <p
          className={`mt-3 text-[10px] ${targetMaxBetValid && targetMaxBetReserveCovered ? 'text-[#9eadaf]' : 'text-[#ffb6a8]'}`}
          data-testid="status-admin-jason-house-max-bet"
        >
          {targetMaxBetMist === null
            ? 'Enter a positive amount with no more than 6 decimal places.'
            : targetMaxBetMist > MAX_JASON_HOUSE_BET_MIST
              ? 'Maximum cannot exceed 1,000,000 JASON.'
              : house && targetMaxBetMist < house.minBet
                ? `Maximum must be at least the current minimum of ${formatJason(house.minBet)}.`
                : targetMaxBetReserveMist === null
                  ? 'Reading the live House reserve…'
                  : `Reserve required at this maximum: ${formatJason(targetMaxBetReserveMist)}. ${
                      targetMaxBetReserveCovered
                        ? 'The free vault after locked liabilities covers it.'
                        : lockedReserveMist !== null && house && house.vaultMist >= lockedReserveMist
                          ? `The free vault is short by ${formatJason(targetMaxBetReserveMist - (house.vaultMist - lockedReserveMist))}.`
                          : 'Locked liabilities could not be subtracted from the vault.'
                    }`}
        </p>
        <p className="mt-2 text-[10px] leading-relaxed text-[#73878b]">
          If mainnet still has the earlier 10,000 JASON package ceiling, a higher value will be rejected by simulation before wallet approval. The package upgrade must be published first.
        </p>
        <button
          type="button"
          onClick={() => void updateMaximumBet()}
          disabled={!canUpdateMaximumBet}
          className="outline-button mt-4 inline-flex items-center gap-2 px-4 py-2.5 text-[9px] font-bold uppercase tracking-[.12em] disabled:cursor-not-allowed disabled:opacity-40"
          data-testid="button-admin-set-jason-house-max-bet"
        >
          <ShieldCheck size={13} />
          {submitting ? 'Awaiting wallet / confirming' : 'Update maximum bet'}
        </button>
      </div>

      <div className="mt-5 border border-white/10 bg-[#050817]/60 p-4" data-testid="admin-jason-house-deposit">
        <p className="mono text-[8px] text-[#ddff3f]">DEPOSIT JASON INTO HOUSE</p>
        <p className="mt-2 max-w-3xl text-xs leading-relaxed text-[#9eadaf]">
          Fund the casino House from the connected wallet. Deposits are available while the House is active or paused and require approval from the wallet that owns the casino AdminCap.
        </p>
        <label className="mt-4 block max-w-sm text-[10px] uppercase tracking-[.08em] text-[#9eadaf]">
          Deposit · JASON
          <input
            type="text"
            inputMode="decimal"
            value={depositAmountInput}
            onChange={(event) => setDepositAmountInput(event.currentTarget.value)}
            disabled={loading || submitting}
            placeholder="Enter any amount"
            aria-label="JASON amount to deposit into the House"
            data-testid="input-admin-jason-house-deposit"
            className="mt-2 w-full border border-white/15 bg-[#0b1230] px-3 py-2 text-sm text-[#f5efd9] outline-none focus:border-[#ddff3f] disabled:opacity-50"
          />
        </label>
        <p className="mt-2 text-[10px] text-[#9eadaf]">
          {walletJasonBalanceMist !== null
            ? `Available: ${formatJason(walletJasonBalanceMist)}`
            : account?.address
              ? walletBalanceError || 'Could not read this wallet’s available JASON balance.'
              : 'Connect the wallet that owns the casino AdminCap to check its available balance.'}
        </p>
        {depositAmountInput.trim() && !depositAmountValid && (
          <p className="mt-2 text-[10px] text-[#ffb6a8]" role="alert">
            Enter a positive amount with no more than 6 decimal places.
          </p>
        )}
        {depositAmountValid && !depositBalanceReady && walletJasonBalanceMist !== null && (
          <p className="mt-2 text-[10px] text-[#ffb6a8]" role="alert">
            Deposit amount exceeds the available JASON balance.
          </p>
        )}
        <p className="mt-2 text-[10px] leading-relaxed text-[#9eadaf]" data-testid="status-admin-jason-house-deposit-reserve">
          {projectedDepositVaultMist !== null && depositReserveMist !== null
            ? projectedDepositReserveCovered
              ? `After locked liabilities, the free vault will cover the live reserve of ${formatJason(depositReserveMist)}. The deposit will not change the House’s pause state.`
              : lockedReserveMist === null
                ? 'Reading locked liabilities before checking reserve coverage.'
                : `After locked liabilities, the free vault will remain below the live reserve of ${formatJason(depositReserveMist)}. The House will stay ${house?.paused ? 'paused' : 'active'}; this deposit does not change its pause state.`
            : 'Deposits add to the House vault and do not change its pause state.'}
        </p>
        <button
          type="button"
          onClick={() => void depositJason()}
          disabled={!canDeposit}
          className="lime-button mt-4 inline-flex items-center gap-2 px-4 py-2.5 text-[9px] font-bold uppercase tracking-[.12em] disabled:cursor-not-allowed disabled:opacity-40"
          data-testid="button-admin-deposit-jason-house"
        >
          <ShieldCheck size={13} />
          {submitting ? 'Awaiting wallet / confirming' : 'Deposit JASON'}
        </button>
      </div>

      <div className="mt-5 border border-white/10 bg-[#050817]/60 p-4" data-testid="admin-jason-house-bingo">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="mono text-[8px] text-[#ddff3f]">PAID BINGO KEEPER &amp; RELEASE SWITCH</p>
            <p className="mt-2 max-w-3xl text-xs leading-relaxed text-[#9eadaf]">
              Register a dedicated Bingo keeper wallet separate from the AdminCap and revenue wallets, then control the on-chain paid Bingo release flag on this JASON House.
            </p>
          </div>
          <span
            className={`mono border px-2.5 py-1 text-[8px] ${
              paidBingoEnabled
                ? 'border-[#ddff3f]/40 bg-[#ddff3f]/10 text-[#ddff3f]'
                : 'border-white/15 bg-white/[.03] text-[#9eadaf]'
            }`}
            data-testid="status-admin-paid-bingo-flag"
          >
            {paidBingoEnabled === null ? 'CHECKING…' : paidBingoEnabled ? 'ON-CHAIN: ENABLED' : 'ON-CHAIN: DISABLED'}
          </span>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="border border-white/10 bg-[#0b1230]/60 p-3">
            <p className="mono text-[8px] text-[#73878b]">REGISTERED KEEPER</p>
            <p className="mt-1.5 break-all text-xs text-[#f5efd9]" data-testid="status-admin-bingo-keeper">
              {bingoKeeperAddress ? shortenId(bingoKeeperAddress) : loading ? 'Reading…' : 'Not registered'}
            </p>
          </div>
          <div className="border border-white/10 bg-[#0b1230]/60 p-3">
            <p className="mono text-[8px] text-[#73878b]">PENDING BINGO ROUNDS</p>
            <p className="mt-1.5 text-xs text-[#f5efd9]" data-testid="status-admin-bingo-pending-count">
              {pendingBingoRoundCount === null ? 'Reading…' : pendingBingoRoundCount}
            </p>
          </div>
          <div className="border border-white/10 bg-[#0b1230]/60 p-3">
            <p className="mono text-[8px] text-[#73878b]">ONE-CARD RESERVE CHECK</p>
            <p className={`mt-1.5 text-xs ${bingoEnableReadiness.ok ? 'text-[#ddff3f]' : 'text-[#ffb6a8]'}`}>
              {bingoEnableReadiness.ok
                ? `Covered (${formatJason(jasonBingoReservePerCardMist())})`
                : 'Needs keeper / reserve'}
            </p>
          </div>
        </div>

        <label className="mt-4 block max-w-xl text-[10px] uppercase tracking-[.08em] text-[#9eadaf]">
          Dedicated Bingo keeper address
          <input
            type="text"
            value={bingoKeeperInput}
            onChange={(event) => setBingoKeeperInput(event.currentTarget.value)}
            disabled={loading || submitting}
            placeholder="0x… (distinct from AdminCap and revenue recipient)"
            aria-label="Dedicated Bingo keeper wallet address"
            data-testid="input-admin-bingo-keeper"
            className="mt-2 w-full border border-white/15 bg-[#0b1230] px-3 py-2 font-mono text-xs text-[#f5efd9] outline-none focus:border-[#ddff3f] disabled:opacity-50"
          />
        </label>
        {bingoKeeperInput.trim() && !bingoKeeperValidation.ok && (
          <p className="mt-2 text-[10px] text-[#ffb6a8]" role="alert" data-testid="status-admin-bingo-keeper-error">
            {bingoKeeperValidation.reason}
          </p>
        )}
        {bingoKeeperUnchanged && (
          <p className="mt-2 text-[10px] text-[#9eadaf]">
            This address is already the active Bingo keeper on the JASON House.
          </p>
        )}
        {!paidBingoEnabled && !bingoEnableReadiness.ok && (
          <p className="mt-2 text-[10px] text-[#ffb6a8]" data-testid="status-admin-bingo-enable-blocked">
            {bingoEnableReadiness.reason}
          </p>
        )}
        <p className="mt-2 text-[10px] leading-relaxed text-[#73878b]">
          Both actions simulate against mainnet before opening your wallet. If the live package does not yet include the paid Bingo upgrade, simulation will reject the call safely.
        </p>

        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void updateBingoKeeper()}
            disabled={!canSetBingoKeeper}
            className="outline-button inline-flex items-center gap-2 px-4 py-2.5 text-[9px] font-bold uppercase tracking-[.12em] disabled:cursor-not-allowed disabled:opacity-40"
            data-testid="button-admin-set-bingo-keeper"
          >
            <ShieldCheck size={13} />
            {submitting ? 'Awaiting wallet / confirming' : bingoKeeperAddress ? 'Rotate Bingo keeper' : 'Register Bingo keeper'}
          </button>
          <button
            type="button"
            onClick={() => void togglePaidBingo(!paidBingoEnabled)}
            disabled={!canTogglePaidBingo}
            className="lime-button inline-flex items-center gap-2 px-4 py-2.5 text-[9px] font-bold uppercase tracking-[.12em] disabled:cursor-not-allowed disabled:opacity-40"
            data-testid="button-admin-toggle-paid-bingo"
          >
            <ShieldCheck size={13} />
            {submitting
              ? 'Awaiting wallet / confirming'
              : paidBingoEnabled
                ? 'Disable paid Bingo on-chain'
                : 'Enable paid Bingo on-chain'}
          </button>
        </div>
      </div>

      {configurationError && <p className="mt-4 border-l-2 border-[#ff6955] bg-[#ff6955]/[.06] p-3 text-xs leading-relaxed text-[#ffb6a8]" role="alert" data-testid="status-admin-jason-config">{configurationError}</p>}
      {error && <p className="mt-4 border-l-2 border-[#ff6955] bg-[#ff6955]/[.06] p-3 text-xs leading-relaxed text-[#ffb6a8]" role="alert" data-testid="status-admin-jason-error">{error}</p>}
      {notice && <p className="mt-4 border-l-2 border-[#ddff3f] bg-[#ddff3f]/[.06] p-3 text-xs leading-relaxed text-[#ddff3f]" role="status" data-testid="status-admin-jason-notice">{notice}</p>}
      {transactionDigest && (
        <a
          href={`https://suiscan.xyz/mainnet/tx/${encodeURIComponent(transactionDigest)}`}
          target="_blank"
          rel="noreferrer"
          className="mono mt-3 inline-flex items-center gap-2 text-[9px] text-[#67c7ff] underline underline-offset-4"
          data-testid="link-admin-jason-transaction"
        >
          Transaction {shortenId(transactionDigest)} <ExternalLink size={11} />
        </a>
      )}
      <p className="mono mt-5 text-[8px] leading-relaxed text-[#536b70]">
        Safety checks: standalone mainnet package · commit/reveal · separate claims · reserve coverage · AdminCap ownership · wallet signature
      </p>
    </section>
  );
}