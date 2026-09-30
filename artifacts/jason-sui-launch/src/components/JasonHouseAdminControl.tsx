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
  STANDALONE_MAINNET_CASINO_PACKAGE_ID,
  type ValidatedHouse,
} from '@/lib/casino-config';
import { normalizeSuiAddress } from '@/lib/sui-coin-discovery';

const JASON_DECIMALS = 6;
const ADMIN_GAS_BUDGET = 100_000_000;
const JASON_HOUSE_OPERATOR_CONFIG = {
  network: 'mainnet' as const,
  packageId: STANDALONE_MAINNET_CASINO_PACKAGE_ID,
  originalPackageId: STANDALONE_MAINNET_CASINO_PACKAGE_ID,
  packageLineage: [STANDALONE_MAINNET_CASINO_PACKAGE_ID],
  jasonHouseId: '0x3f095614fc0c903138921da24ced99a7342025a19113be3383f2b9749b9eee86',
  revenueConfigId: '0x4870bd514c4c171237889d4f2d727794063b09280aae0ed677b1a2f14be7641c',
};

type HouseSnapshot = {
  house: ValidatedHouse;
  reserveMist: bigint;
  adminCapIds: string[];
  adminCapError: string;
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
  const [adminCapIds, setAdminCapIds] = useState<string[]>([]);
  const [adminCapScan, setAdminCapScan] = useState<'idle' | 'checking' | 'checked' | 'failed'>('idle');
  const [adminCapError, setAdminCapError] = useState('');
  const [selectedAdminCapId, setSelectedAdminCapId] = useState('');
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
    const [packageResponse, houseResponse, revenueResponse] = await Promise.all([
      client.getObject({ objectId: JASON_HOUSE_OPERATOR_CONFIG.packageId }),
      client.getObject({ objectId: JASON_HOUSE_OPERATOR_CONFIG.jasonHouseId, include: { json: true } }),
      client.getObject({ objectId: JASON_HOUSE_OPERATOR_CONFIG.revenueConfigId, include: { json: true } }),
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
    parseRevenueConfig(revenueResponse.object.json);
    const currentHouse = parseHouseObject(houseResponse.object.json);
    const reserveMist = requiredLiquidityMist(currentHouse.maxBet, currentHouse.maxPayoutBps);
    let foundAdminCaps: string[] = [];
    let foundAdminCapError = '';
    if (account?.address) {
      try {
        foundAdminCaps = await discoverAdminCaps(client, account.address);
      } catch (capError) {
        foundAdminCapError = capError instanceof Error ? capError.message : 'Could not verify AdminCap ownership for this wallet.';
      }
    }

    return { house: currentHouse, reserveMist, adminCapIds: foundAdminCaps, adminCapError: foundAdminCapError };
  }, [account?.address, configurationError, discoverAdminCaps, dAppKit]);

  const refreshStatus = useCallback(async () => {
    setLoading(true);
    setError('');
    setNotice('');
    setAdminCapScan(account?.address ? 'checking' : 'idle');
    setAdminCapError('');
    try {
      const snapshot = await inspectHouse();
      setHouse(snapshot.house);
      setAdminCapIds(snapshot.adminCapIds);
      setAdminCapError(snapshot.adminCapError);
      setAdminCapScan(account?.address ? (snapshot.adminCapError ? 'failed' : 'checked') : 'idle');
      setSelectedAdminCapId((current) => (
        snapshot.adminCapIds.includes(current) ? current : snapshot.adminCapIds[0] || ''
      ));
    } catch (refreshError) {
      setHouse(null);
      setAdminCapIds([]);
      setSelectedAdminCapId('');
      setAdminCapError(refreshError instanceof Error ? refreshError.message : 'Could not verify the live JASON House.');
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
      if (initial.house.vaultMist < initial.reserveMist) {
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
      if (latest.house.vaultMist < latest.reserveMist) {
        throw new Error(`The vault is now below the required reserve (${formatJason(latest.reserveMist)}). No transaction was created.`);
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

  const reserveCovered = Boolean(house && house.vaultMist >= requiredLiquidityMist(house.maxBet, house.maxPayoutBps));
  const selectedCapIsOwned = Boolean(selectedAdminCapId && adminCapIds.includes(selectedAdminCapId));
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