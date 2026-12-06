import { useCallback, useEffect, useRef, useState } from 'react';
import { ExternalLink, RefreshCw, ShieldCheck, WalletCards } from 'lucide-react';
import { useCurrentNetwork, useDAppKit, useWalletConnection } from '@mysten/dapp-kit-react';
import { ConnectModal } from '@mysten/dapp-kit-react/ui';
import type { SuiClientTypes } from '@mysten/sui/client';
import { Transaction } from '@mysten/sui/transactions';
import {
  canonicalMoveType,
  listAllFungibleCoins,
  normalizeSuiAddress,
  readFungibleBalance,
} from '@/lib/sui-coin-discovery';
import {
  JASON_SLOTS_MAX_BET_MIST,
  STANDALONE_MAINNET_SLOTS_ORIGINAL_PACKAGE_ID,
  STANDALONE_MAINNET_SLOTS_PACKAGE_ID,
} from '@/lib/jason-slots-config';

const SLOTS_MAINNET = {
  packageId: STANDALONE_MAINNET_SLOTS_PACKAGE_ID,
  jasonHouseId: '0x942adc6ec7de99043f3c42ab25458a7042fd50fa3ecaec4f286a6f127fd79716',
  adminCapId: '0x2d8af6b99aeab6bac581bef7f216162d3fe1a069cf4e1a329c8ec210347f5c1e',
  adminOwner: '0xd2cebe8666352e1ddb3dc7f271340432c983fc81017b3d6f7873dd66881433a4',
  jasonCoinType: '0x4ddca40b10ff92ccaa1b1797b14dc63ad15e0c87cb7b5669af9bdc49e11e8dab::suipump::SUIPUMP',
} as const;

const JASON_DECIMALS = 6;
const JASON_SCALE = 10n ** BigInt(JASON_DECIMALS);
const MAX_BET_CAP_MIST = JASON_SLOTS_MAX_BET_MIST;
const GAS_BUDGET = 100_000_000;
const SUI_COIN_TYPE = '0x2::sui::SUI';
const EXPECTED_HOUSE_TYPES = [
  `${STANDALONE_MAINNET_SLOTS_ORIGINAL_PACKAGE_ID}::slots::SlotHouse<${SLOTS_MAINNET.jasonCoinType}>`,
  `${SLOTS_MAINNET.packageId}::slots::SlotHouse<${SLOTS_MAINNET.jasonCoinType}>`,
];
const EXPECTED_CAP_TYPES = [
  `${STANDALONE_MAINNET_SLOTS_ORIGINAL_PACKAGE_ID}::slots::AdminCap`,
  `${SLOTS_MAINNET.packageId}::slots::AdminCap`,
];

type SlotHouseSnapshot = {
  paused: boolean;
  vaultMist: bigint;
  lockedReserveMist: bigint;
  minBetMist: bigint;
  maxBetMist: bigint;
};

type AdminSnapshot = {
  house: SlotHouseSnapshot;
  ownsAdminCap: boolean;
  jasonBalanceMist: bigint | null;
  suiAddressBalanceMist: bigint | null;
  spendableSuiMist: bigint | null;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function normalizeMoveTypeIds(value: string) {
  return value.replace(/0x[0-9a-f]{1,64}/gi, (address) => normalizeSuiAddress(address));
}

function readHouseFields(value: unknown) {
  const root = asRecord(value);
  const fields = asRecord(root?.fields);
  const result = fields || root;
  if (!result) throw new Error('The JASON slots house returned malformed object data.');
  return result;
}

function readBigIntField(fields: Record<string, unknown>, name: string) {
  let value = fields[name];
  let depth = 0;
  while (value !== null && typeof value === 'object' && depth < 4) {
    const record = asRecord(value);
    if (!record) break;
    const nestedFields = asRecord(record.fields);
    value = record.value ?? nestedFields?.value ?? record.balance ?? nestedFields?.balance;
    depth += 1;
  }
  if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'bigint') {
    throw new Error(`The JASON slots house is missing its ${name} value.`);
  }
  try {
    const parsed = BigInt(value);
    if (parsed < 0n) throw new Error();
    return parsed;
  } catch {
    throw new Error(`The JASON slots house returned an invalid ${name} value.`);
  }
}

function parseSlotHouse(value: unknown): SlotHouseSnapshot {
  const fields = readHouseFields(value);
  if (typeof fields.paused !== 'boolean') {
    throw new Error('The JASON slots house returned an invalid pause state.');
  }
  return {
    paused: fields.paused,
    vaultMist: readBigIntField(fields, 'vault'),
    lockedReserveMist: readBigIntField(fields, 'locked_reserve'),
    minBetMist: readBigIntField(fields, 'min_bet'),
    maxBetMist: readBigIntField(fields, 'max_bet'),
  };
}

function formatJason(mist: bigint) {
  return `${formatJasonAmount(mist)} JASON`;
}

function formatJasonAmount(mist: bigint) {
  const whole = mist / JASON_SCALE;
  const fraction = (mist % JASON_SCALE)
    .toString()
    .padStart(JASON_DECIMALS, '0')
    .replace(/0+$/, '');
  return `${whole}${fraction ? `.${fraction}` : ''}`;
}

function parseJasonAmount(value: string) {
  const normalized = value.trim();
  if (!/^\d+(?:\.\d{1,6})?$/.test(normalized)) return null;
  const [whole, fraction = ''] = normalized.split('.');
  return BigInt(whole) * JASON_SCALE + BigInt(fraction.padEnd(JASON_DECIMALS, '0') || '0');
}

function requiredReserveFor(maxBetMist: bigint) {
  return maxBetMist * 2_500n / 100n + (maxBetMist * 250n) / 10_000n;
}

function formatSui(mist: bigint) {
  const scale = 1_000_000_000n;
  const whole = mist / scale;
  const fraction = (mist % scale)
    .toString()
    .padStart(9, '0')
    .replace(/0+$/, '');
  return `${whole.toLocaleString('en-US')}${fraction ? `.${fraction}` : ''} SUI`;
}

function shortenId(value: string) {
  return `${value.slice(0, 8)}…${value.slice(-6)}`;
}

function wait(milliseconds: number) {
  return new Promise<void>((resolve) => window.setTimeout(resolve, milliseconds));
}

function eventRecord(value: unknown) {
  return asRecord(value) || {};
}

export function JasonSlotsHouseAdminControl() {
  const dAppKit = useDAppKit();
  const connection = useWalletConnection();
  const currentNetwork = useCurrentNetwork();
  const account = connection.account;
  const [connectOpen, setConnectOpen] = useState(false);
  const [connectNonce, setConnectNonce] = useState(0);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [snapshot, setSnapshot] = useState<AdminSnapshot | null>(null);
  const [minimumBetInput, setMinimumBetInput] = useState('');
  const [maximumBetInput, setMaximumBetInput] = useState('');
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

  const changeWallet = async () => {
    try {
      await dAppKit.disconnectWallet();
    } catch (disconnectError) {
      console.warn('Wallet disconnect was not acknowledged by the wallet extension.', disconnectError);
    } finally {
      openWalletPicker();
    }
  };

  const discoverAdminCap = useCallback(async (
    client: ReturnType<typeof dAppKit.getClient>,
    owner: string,
  ) => {
    let cursor: string | null = null;
    do {
      const page: SuiClientTypes.ListOwnedObjectsResponse<{ json: true }> = await client.listOwnedObjects<{ json: true }>({
        owner: normalizeSuiAddress(owner),
        limit: 50,
        cursor,
        include: { json: true },
      });
      const found = page.objects.some((object) => (
        EXPECTED_CAP_TYPES.some((expectedType) =>
          normalizeMoveTypeIds(object.type || '') === normalizeMoveTypeIds(expectedType),
        )
        && normalizeSuiAddress(object.objectId) === normalizeSuiAddress(SLOTS_MAINNET.adminCapId)
      ));
      if (found) return true;
      cursor = page.hasNextPage ? page.cursor : null;
      if (page.hasNextPage && !cursor) {
        throw new Error('The wallet returned an incomplete owned-object page while checking the slots AdminCap.');
      }
    } while (cursor);
    return false;
  }, [dAppKit]);

  const inspectHouse = useCallback(async (): Promise<AdminSnapshot> => {
    const client = dAppKit.getClient('mainnet');
    const [packageResponse, houseResponse] = await Promise.all([
      client.getObject({ objectId: SLOTS_MAINNET.packageId }),
      client.getObject({ objectId: SLOTS_MAINNET.jasonHouseId, include: { json: true } }),
    ]);
    if (packageResponse.object.type !== 'package') {
      throw new Error('The configured JASON slots package is not published on mainnet.');
    }
    if (
      !EXPECTED_HOUSE_TYPES.some((expectedType) =>
        normalizeMoveTypeIds(houseResponse.object.type || '') === normalizeMoveTypeIds(expectedType),
      )
    ) {
      throw new Error(`The live JASON slots house has an unexpected type: ${houseResponse.object.type}.`);
    }
    const house = parseSlotHouse(houseResponse.object.json);
    if (!account?.address || !isExpectedWallet) {
      return {
        house,
        ownsAdminCap: false,
        jasonBalanceMist: null,
        suiAddressBalanceMist: null,
        spendableSuiMist: null,
      };
    }

    const ownsAdminCap = await discoverAdminCap(client, account.address);
    const [jasonBalanceMist, suiBalance] = await Promise.all([
      readFungibleBalance(client, account.address, SLOTS_MAINNET.jasonCoinType),
      client.getBalance({
        owner: normalizeSuiAddress(account.address),
        coinType: canonicalMoveType(SUI_COIN_TYPE),
      }),
    ]);
    const suiAddressBalanceMist = BigInt(suiBalance.balance.addressBalance ?? '0');
    const totalSuiBalanceMist = BigInt(suiBalance.balance.balance);
    const reportedCoinBalanceMist = BigInt(
      suiBalance.balance.coinBalance ?? (totalSuiBalanceMist - suiAddressBalanceMist).toString(),
    );
    let spendableSuiMist = 0n;
    if (suiAddressBalanceMist < BigInt(GAS_BUDGET) && reportedCoinBalanceMist >= BigInt(GAS_BUDGET)) {
      const gasCoins = await listAllFungibleCoins(client, account.address, SUI_COIN_TYPE, 'gas SUI');
      spendableSuiMist = gasCoins.reduce((total, coin) => total + BigInt(coin.balance), 0n);
    }
    return { house, ownsAdminCap, jasonBalanceMist, suiAddressBalanceMist, spendableSuiMist };
  }, [account?.address, dAppKit, discoverAdminCap, isExpectedWallet]);

  const refreshStatus = useCallback(async () => {
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const next = await inspectHouse();
      const suggestedMaximum = next.house.maxBetMist > MAX_BET_CAP_MIST
        ? MAX_BET_CAP_MIST
        : next.house.maxBetMist;
      const suggestedMinimum = next.house.minBetMist > suggestedMaximum
        ? suggestedMaximum
        : next.house.minBetMist;
      setSnapshot(next);
      setMinimumBetInput(formatJasonAmount(suggestedMinimum));
      setMaximumBetInput(formatJasonAmount(suggestedMaximum));
    } catch (refreshError) {
      setSnapshot(null);
      setError(refreshError instanceof Error ? refreshError.message : 'Could not verify the live JASON slots house.');
    } finally {
      setLoading(false);
    }
  }, [inspectHouse]);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  const setLiveLimits = async () => {
    const minBetMist = parseJasonAmount(minimumBetInput);
    const maxBetMist = parseJasonAmount(maximumBetInput);
    if (minBetMist === null || minBetMist <= 0n) {
      setError('Enter a minimum bet greater than 0 JASON, using up to 6 decimal places.');
      return;
    }
    if (maxBetMist === null || maxBetMist < minBetMist) {
      setError('The maximum bet must be at least the minimum bet.');
      return;
    }
    if (maxBetMist > MAX_BET_CAP_MIST) {
      setError('The maximum bet cannot exceed the shared 2,500 JASON per-spin cap.');
      return;
    }
    if (busyRef.current) return;
    if (!account?.address) {
      openWalletPicker();
      setError('Connect the wallet that owns the slots AdminCap.');
      return;
    }
    if (!isExpectedWallet) {
      setError(`This operation is restricted to the AdminCap owner ${SLOTS_MAINNET.adminOwner}.`);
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
        throw new Error('This wallet does not own the verified slots AdminCap. No transaction was created.');
      }
      if (
        initial.house.minBetMist === minBetMist
        && initial.house.maxBetMist === maxBetMist
      ) {
        setSnapshot(initial);
        setNotice('Those JASON slots limits are already live across all five games.');
        return;
      }

      const client = dAppKit.getClient('mainnet');
      const transaction = new Transaction();
      transaction.setSender(account.address);
      transaction.setGasBudget(GAS_BUDGET);
      transaction.moveCall({
        target: `${SLOTS_MAINNET.packageId}::slots::set_jason_limits`,
        arguments: [
          transaction.object(SLOTS_MAINNET.jasonHouseId),
          transaction.object(SLOTS_MAINNET.adminCapId),
          transaction.pure.u64(minBetMist),
          transaction.pure.u64(maxBetMist),
        ],
      });

      const resolvedBytes = await transaction.build({ client });
      const simulation = await client.simulateTransaction({
        transaction: resolvedBytes,
        include: { effects: true },
      });
      if ('FailedTransaction' in simulation) {
        throw new Error(simulation.FailedTransaction?.status.error?.message || 'The exact betting-limit update failed mainnet simulation.');
      }
      if (!('Transaction' in simulation) || !simulation.Transaction) {
        throw new Error('Mainnet simulation returned no transaction result. No wallet approval was requested.');
      }
      const simulationEffects = simulation.Transaction.effects as unknown as {
        status?: { success?: boolean; error?: string };
      };
      if (!simulationEffects.status?.success) {
        throw new Error(simulationEffects.status?.error || 'The exact betting-limit update did not pass mainnet simulation.');
      }

      const transactionJson = await Transaction.from(resolvedBytes).toJSON();
      const approved = window.confirm(
        `Update the JASON slots betting limits on Sui mainnet?\n\n`
        + `House: ${SLOTS_MAINNET.jasonHouseId}\n`
        + `Current limits: ${formatJason(initial.house.minBetMist)} – ${formatJason(initial.house.maxBetMist)}\n`
        + `New minimum: ${formatJason(minBetMist)}\n`
        + `New maximum: ${formatJason(maxBetMist)}\n`
        + `Vault: ${formatJason(initial.house.vaultMist)}\n`
        + `Locked reserve: ${formatJason(initial.house.lockedReserveMist)}\n\n`
        + `This changes the on-chain JASON betting limits for new spins across all five slot games. The maximum cannot exceed 2,500 JASON; existing committed rounds keep their reserved funds. The transaction will be simulated and shown in the wallet for final review and signature.`,
      );
      if (!approved) return;

      setNotice('Simulation passed. Waiting for the AdminCap wallet to approve the exact limits update.');
      const result = await dAppKit.signAndExecuteTransaction({ transaction: transactionJson });
      if ('FailedTransaction' in result) {
        throw new Error(result.FailedTransaction?.status.error?.message || 'The wallet-rejected or failed betting-limit update was not applied.');
      }
      const digest = result.Transaction.digest;
      setTransactionDigest(digest);

      const confirmation = await client.waitForTransaction({ digest, include: { events: true } });
      if (!('Transaction' in confirmation) || !confirmation.Transaction) {
        throw new Error(`Transaction ${digest} did not return a final on-chain result. Check it before retrying.`);
      }
      const limitsEvent = confirmation.Transaction.events?.find((event) => event.eventType.endsWith('::SlotHouseLimitsEvent'));
      const limitsData = eventRecord(limitsEvent?.json);
      if (
        !limitsEvent
        || String(limitsData.house_id || '').toLowerCase() !== SLOTS_MAINNET.jasonHouseId.toLowerCase()
        || BigInt(String(limitsData.min_bet ?? '-1')) !== minBetMist
        || BigInt(String(limitsData.max_bet ?? '-1')) !== maxBetMist
      ) {
        throw new Error(`Transaction ${digest} finalized without the expected betting-limit event. Verify mainnet state before retrying.`);
      }

      let verifiedSnapshot: AdminSnapshot | null = null;
      for (let attempt = 0; attempt < 10; attempt += 1) {
        const updated = await inspectHouse();
        if (
          updated.house.minBetMist === minBetMist
          && updated.house.maxBetMist === maxBetMist
        ) {
          verifiedSnapshot = updated;
          break;
        }
        await wait(900);
      }
      if (!verifiedSnapshot) {
        throw new Error(`The limits update is confirmed in ${digest}, but the live house read has not caught up. Refresh status before playing.`);
      }
      setSnapshot(verifiedSnapshot);
      setMinimumBetInput(formatJasonAmount(minBetMist));
      setMaximumBetInput(formatJasonAmount(maxBetMist));
      setNotice(`Confirmed: the live JASON slots limits are ${formatJason(minBetMist)} minimum and ${formatJason(maxBetMist)} maximum per spin across all five games.`);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'The JASON slots limits update failed.');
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
      setError('Connect the wallet that owns the slots AdminCap.');
      return;
    }
    if (!isExpectedWallet) {
      setError(`This operation is restricted to the AdminCap owner ${SLOTS_MAINNET.adminOwner}.`);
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
        throw new Error('This wallet does not own the verified slots AdminCap. No transaction was created.');
      }
      if ((initial.jasonBalanceMist ?? 0n) < depositMist) {
        throw new Error(`The wallet has less than the requested ${formatJason(depositMist)} available to deposit.`);
      }
      if (
        (initial.suiAddressBalanceMist ?? 0n) < BigInt(GAS_BUDGET)
        && (initial.spendableSuiMist ?? 0n) < BigInt(GAS_BUDGET)
      ) {
        throw new Error('The wallet needs at least 0.1 SUI in its address balance or spendable Coin<SUI> objects for gas. No transaction was created.');
      }
      const requiredReserveMist = requiredReserveFor(initial.house.maxBetMist);
      const shouldUnpause = initial.house.paused
        && initial.house.vaultMist + depositMist >= initial.house.lockedReserveMist + requiredReserveMist;

      const client = dAppKit.getClient('mainnet');
      const transaction = new Transaction();
      transaction.setSender(account.address);
      transaction.setGasBudget(GAS_BUDGET);
      const funds = transaction.coin({
        balance: depositMist,
        type: canonicalMoveType(SLOTS_MAINNET.jasonCoinType),
      });
      transaction.moveCall({
        target: `${SLOTS_MAINNET.packageId}::slots::deposit_jason`,
        arguments: [
          transaction.object(SLOTS_MAINNET.jasonHouseId),
          transaction.object(SLOTS_MAINNET.adminCapId),
          funds,
        ],
      });
      if (shouldUnpause) {
        transaction.moveCall({
          target: `${SLOTS_MAINNET.packageId}::slots::set_paused`,
          typeArguments: [canonicalMoveType(SLOTS_MAINNET.jasonCoinType)],
          arguments: [
            transaction.object(SLOTS_MAINNET.jasonHouseId),
            transaction.object(SLOTS_MAINNET.adminCapId),
            transaction.pure.bool(false),
          ],
        });
      }

      const resolvedBytes = await transaction.build({ client });
      const simulation = await client.simulateTransaction({
        transaction: resolvedBytes,
        include: { effects: true },
      });
      if ('FailedTransaction' in simulation) {
        throw new Error(simulation.FailedTransaction?.status.error?.message || 'The exact JASON deposit failed mainnet simulation.');
      }
      if (!('Transaction' in simulation) || !simulation.Transaction) {
        throw new Error('Mainnet simulation returned no transaction result. No wallet approval was requested.');
      }
      const simulationEffects = simulation.Transaction.effects as unknown as {
        status?: { success?: boolean; error?: string };
      };
      if (!simulationEffects.status?.success) {
        throw new Error(simulationEffects.status?.error || 'The exact JASON deposit did not pass mainnet simulation.');
      }

      const resolvedTransaction = Transaction.from(resolvedBytes);
      const transactionJson = await resolvedTransaction.toJSON();
      const approved = window.confirm(
        `Deposit JASON into the slots house on Sui mainnet?\n\n`
        + `Funding wallet: ${account.address}\n`
        + `House: ${SLOTS_MAINNET.jasonHouseId}\n`
        + `Deposit: ${formatJason(depositMist)}\n`
        + `Max bet: ${formatJason(initial.house.maxBetMist)}\n`
        + `Required reserve for one max bet: ${formatJason(requiredReserveMist)}\n`
        + `Current vault: ${formatJason(initial.house.vaultMist)}\n`
        + `Vault after deposit: ${formatJason(initial.house.vaultMist + depositMist)}\n`
        + `House after deposit: ${shouldUnpause ? 'unpaused' : initial.house.paused ? 'remains paused' : 'remains active'}\n\n`
        + `Gas budget: up to ${formatSui(BigInt(GAS_BUDGET))} from the wallet's SUI balance.\n`
        + `The wallet will show the transaction for your final review and signature. The house is only unpaused automatically when it is currently paused and the resulting vault covers the live reserve.`,
      );
      if (!approved) return;

      setNotice('Simulation passed. Waiting for the AdminCap wallet to approve the exact deposit.');
      const result = await dAppKit.signAndExecuteTransaction({ transaction: transactionJson });
      if ('FailedTransaction' in result) {
        throw new Error(result.FailedTransaction?.status.error?.message || 'The wallet-rejected or failed JASON deposit was not applied.');
      }
      const digest = result.Transaction.digest;
      setTransactionDigest(digest);

      const confirmation = await client.waitForTransaction({ digest, include: { events: true } });
      if (!('Transaction' in confirmation) || !confirmation.Transaction) {
        throw new Error(`Transaction ${digest} did not return a final on-chain result. Check it before retrying.`);
      }
      const events = confirmation.Transaction.events || [];
      const funded = events.find((event) => event.eventType.endsWith('::SlotHouseFundedEvent'));
      const unpaused = events.find((event) => event.eventType.endsWith('::SlotHousePauseEvent'));
      const fundedData = eventRecord(funded?.json);
      const unpausedData = eventRecord(unpaused?.json);
      if (
        !funded
        || String(fundedData.house_id || '').toLowerCase() !== SLOTS_MAINNET.jasonHouseId.toLowerCase()
        || BigInt(String(fundedData.amount ?? '-1')) !== depositMist
        || Number(fundedData.asset) !== 1
        || (shouldUnpause && (
          !unpaused
          || String(unpausedData.house_id || '').toLowerCase() !== SLOTS_MAINNET.jasonHouseId.toLowerCase()
          || unpausedData.paused !== false
        ))
      ) {
        throw new Error(`Transaction ${digest} finalized without the expected deposit${shouldUnpause ? ' and unpause' : ''} events. Do not retry until the transaction is reviewed.`);
      }

      let verifiedHouse: SlotHouseSnapshot | null = null;
      for (let attempt = 0; attempt < 10; attempt += 1) {
        const updated = await client.getObject({
          objectId: SLOTS_MAINNET.jasonHouseId,
          include: { json: true },
        });
        if (
        !EXPECTED_HOUSE_TYPES.some((expectedType) =>
          normalizeMoveTypeIds(updated.object.type || '') === normalizeMoveTypeIds(expectedType),
        )
        ) {
          throw new Error(`Transaction ${digest} confirmed, but the live house type changed. Review the transaction before retrying.`);
        }
        const parsed = parseSlotHouse(updated.object.json);
        if (
          parsed.paused === (shouldUnpause ? false : initial.house.paused)
          && parsed.vaultMist >= initial.house.vaultMist + depositMist
        ) {
          verifiedHouse = parsed;
          break;
        }
        await wait(900);
      }

      if (verifiedHouse) {
        setSnapshot({ ...initial, house: verifiedHouse, jasonBalanceMist: (initial.jasonBalanceMist ?? 0n) - depositMist });
        setNotice(`Confirmed: ${formatJason(depositMist)} deposited. The house is ${verifiedHouse.paused ? 'still paused' : 'active'}.`);
      } else {
        setNotice(`The deposit${shouldUnpause ? ' and unpause' : ''} is confirmed in ${digest}. The shared-house read is catching up; refresh status before any further action.`);
      }
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'The JASON slots deposit failed.');
    } finally {
      busyRef.current = false;
      setSubmitting(false);
    }
  };

  const house = snapshot?.house;
  const targetMinBetMist = parseJasonAmount(minimumBetInput);
  const targetMaxBetMist = parseJasonAmount(maximumBetInput);
  const enteredDepositMist = parseJasonAmount(depositAmountInput);
  const targetLimitsValid = Boolean(
    targetMinBetMist !== null
    && targetMinBetMist > 0n
    && targetMaxBetMist !== null
    && targetMaxBetMist >= targetMinBetMist
    && targetMaxBetMist <= MAX_BET_CAP_MIST,
  );
  const liveRequiredReserveMist = house ? requiredReserveFor(house.maxBetMist) : 0n;
  const targetRequiredReserveMist = requiredReserveFor(
    targetMaxBetMist !== null && targetMaxBetMist > 0n
      ? targetMaxBetMist
      : house?.maxBetMist ?? MAX_BET_CAP_MIST,
  );
  const reserveCovered = Boolean(
    house
    && house.vaultMist >= house.lockedReserveMist + liveRequiredReserveMist,
  );
  const capOwned = Boolean(snapshot?.ownsAdminCap);
  const canUpdateLimits = Boolean(
    house
    && targetLimitsValid
    && (
      house.minBetMist !== targetMinBetMist
      || house.maxBetMist !== targetMaxBetMist
    )
    && isExpectedWallet
    && capOwned
    && currentNetwork === 'mainnet'
    && !loading
    && !submitting,
  );
  const depositBalanceReady = Boolean(
    enteredDepositMist !== null
    && enteredDepositMist > 0n
    && snapshot?.jasonBalanceMist !== null
    && snapshot?.jasonBalanceMist !== undefined
    && snapshot.jasonBalanceMist >= enteredDepositMist,
  );
  const gasAvailableFromAddressBalance = Boolean(
    (snapshot?.suiAddressBalanceMist ?? 0n) >= BigInt(GAS_BUDGET),
  );
  const gasAvailableFromCoins = Boolean((snapshot?.spendableSuiMist ?? 0n) >= BigInt(GAS_BUDGET));
  const gasReady = gasAvailableFromAddressBalance || gasAvailableFromCoins;
  const canDeposit = Boolean(
    house
    && depositBalanceReady
    && isExpectedWallet
    && capOwned
    && gasReady
    && currentNetwork === 'mainnet'
    && !loading
    && !submitting,
  );
  const depositWillUnpause = Boolean(
    house?.paused
    && enteredDepositMist !== null
    && enteredDepositMist > 0n
    && house.vaultMist + enteredDepositMist
      >= house.lockedReserveMist + liveRequiredReserveMist,
  );

  return (
    <section className="admin-form mt-8 border border-[#ddff3f]/30 bg-[#0b1230]/90 p-5 sm:p-7" data-testid="admin-jason-slots-house-control">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <p className="mono text-[9px] text-[#ddff3f]">Mainnet slots treasury control</p>
          <h2 className="display mt-2 text-4xl leading-[.9] text-[#f5efd9] sm:text-5xl">JASON SLOTS HOUSE</h2>
          <p className="mt-3 max-w-2xl text-xs leading-relaxed text-[#9eadaf]">
            The five slot games share a 2,500 JASON per-spin on-chain cap. Set the live limit with a separate simulated, wallet-approved transaction; the browser never holds an admin key.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refreshStatus()}
          disabled={loading || submitting}
          className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]"
          data-testid="button-admin-refresh-jason-slots"
        >
          <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
          {loading ? 'Checking' : 'Refresh status'}
        </button>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div className="border border-white/10 bg-[#050817]/60 p-4">
          <p className="mono text-[8px] text-[#73878b]">LIVE MAINNET HOUSE</p>
          <p className="mt-2 text-sm font-semibold text-[#f5efd9]">
            {loading && !house ? 'Reading mainnet…' : house ? (house.paused ? 'PAUSED' : 'ACTIVE') : 'STATUS UNAVAILABLE'}
          </p>
          <p className="mt-2 break-all text-[10px] leading-relaxed text-[#73878b]">{SLOTS_MAINNET.jasonHouseId}</p>
          {house && (
            <div className="mt-4 space-y-1 text-xs text-[#a8b2d0]">
              <p>Vault: <strong className="text-[#f5efd9]">{formatJason(house.vaultMist)}</strong></p>
              <p>Locked reserve: {formatJason(house.lockedReserveMist)}</p>
              <p>Max bet: {formatJason(house.maxBetMist)} · Min bet: {formatJason(house.minBetMist)}</p>
              <p>Maximum allowed across all five games: <strong className="text-[#ddff3f]">{formatJason(MAX_BET_CAP_MIST)} per spin</strong></p>
              <p>Reserve needed for the live max bet: <strong className={reserveCovered ? 'text-[#ddff3f]' : 'text-[#f5efd9]'}>{formatJason(liveRequiredReserveMist)}</strong></p>
              {house.maxBetMist > MAX_BET_CAP_MIST && (
                <p className="text-[#ffb6a8]">The live max is above 2,500 JASON. JASON spins remain locked until the on-chain limit is lowered.</p>
              )}
              {house.vaultMist < house.lockedReserveMist + liveRequiredReserveMist && (
                <p className="text-[#ffb6a8]">The vault does not currently cover the live max-bet reserve.</p>
              )}
            </div>
          )}
        </div>

        <div className="border border-white/10 bg-[#050817]/60 p-4">
          <p className="mono text-[8px] text-[#73878b]">WALLET AUTHORIZATION</p>
          {account?.address ? (
            <>
              <p className="mt-2 break-all text-xs text-[#f5efd9]">{account.address}</p>
              <p className={`mt-2 text-[10px] ${isExpectedWallet ? 'text-[#ddff3f]' : 'text-[#ffb6a8]'}`}>
                {isExpectedWallet ? 'Expected wallet dev / AdminCap owner' : `Wrong wallet: use ${SLOTS_MAINNET.adminOwner}`}
              </p>
              <p className={`mt-2 text-[10px] ${currentNetwork === 'mainnet' ? 'text-[#ddff3f]' : 'text-[#ffb6a8]'}`}>
                Wallet network: {currentNetwork || 'unknown'}
              </p>
              {isExpectedWallet && (
                <div className="mt-3 space-y-1 text-[10px] text-[#9eadaf]">
                  <p>Slots AdminCap: {capOwned ? 'verified in this wallet' : 'not found in this wallet'}</p>
                  {snapshot?.jasonBalanceMist !== null && snapshot?.jasonBalanceMist !== undefined && (
                    <p>JASON balance: {formatJason(snapshot.jasonBalanceMist)}</p>
                  )}
                  {snapshot?.spendableSuiMist !== null && snapshot?.spendableSuiMist !== undefined && (
                    <>
                      <p>SUI address balance: {formatSui(snapshot.suiAddressBalanceMist ?? 0n)}</p>
                      <p className={gasReady ? 'text-[#ddff3f]' : 'text-[#ffb6a8]'}>
                        {gasAvailableFromAddressBalance
                          ? 'Gas ready: paid from the SUI address balance'
                          : gasAvailableFromCoins
                            ? `Gas ready: ${formatSui(snapshot.spendableSuiMist)} in spendable SUI coins`
                            : `Gas unavailable: need ${formatSui(BigInt(GAS_BUDGET))} in address balance or spendable coins`}
                      </p>
                    </>
                  )}
                </div>
              )}
            </>
          ) : (
            <p className="mt-2 text-xs leading-relaxed text-[#9eadaf]">Connect wallet dev, the wallet that owns the verified slots AdminCap.</p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            {!account?.address ? (
              <button
                type="button"
                onClick={openWalletPicker}
                className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]"
                data-testid="button-admin-connect-jason-slots-wallet"
              >
                <WalletCards size={12} /> Connect wallet dev
              </button>
            ) : currentNetwork !== 'mainnet' ? (
              <button
                type="button"
                onClick={() => dAppKit.switchNetwork('mainnet')}
                className="outline-button inline-flex items-center gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]"
                data-testid="button-admin-switch-jason-slots-mainnet"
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
                data-testid="button-admin-change-jason-slots-wallet"
              >
                <WalletCards size={12} /> Change wallet
              </button>
            )}
            <ConnectModal
              key={connectNonce}
              ref={(element) => { walletModalRef.current = element; }}
              open={connectOpen && !account?.address}
            />
          </div>
        </div>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div className="border border-white/10 bg-[#050817]/60 p-4" data-testid="admin-jason-slots-limits">
          <p className="mono text-[8px] text-[#ddff3f]">SHARED BETTING LIMITS · ALL FIVE SLOT GAMES</p>
          <p className="mt-2 text-xs leading-relaxed text-[#9eadaf]">
            Set the JASON minimum and maximum per spin. The maximum is capped at 2,500 JASON.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block text-[10px] uppercase tracking-[.08em] text-[#9eadaf]">
              New minimum · JASON
              <input
                type="text"
                inputMode="decimal"
                value={minimumBetInput}
                onChange={(event) => setMinimumBetInput(event.currentTarget.value)}
                disabled={loading || submitting}
                placeholder="1"
                aria-label="Minimum JASON slots bet"
                data-testid="input-admin-jason-slots-min-bet"
                className="mt-2 w-full border border-white/15 bg-[#0b1230] px-3 py-2 text-sm text-[#f5efd9] outline-none focus:border-[#ddff3f] disabled:opacity-50"
              />
            </label>
            <label className="block text-[10px] uppercase tracking-[.08em] text-[#9eadaf]">
              New maximum · JASON
              <input
                type="text"
                inputMode="decimal"
                value={maximumBetInput}
                onChange={(event) => setMaximumBetInput(event.currentTarget.value)}
                disabled={loading || submitting}
                placeholder="2,500"
                aria-label="Maximum JASON slots bet"
                data-testid="input-admin-jason-slots-max-bet"
                className="mt-2 w-full border border-white/15 bg-[#0b1230] px-3 py-2 text-sm text-[#f5efd9] outline-none focus:border-[#ddff3f] disabled:opacity-50"
              />
            </label>
          </div>
          <p className={`mt-3 text-[10px] ${targetLimitsValid ? 'text-[#9eadaf]' : 'text-[#ffb6a8]'}`} data-testid="status-admin-jason-slots-limit-validation">
            {targetMaxBetMist !== null && targetMaxBetMist > MAX_BET_CAP_MIST
              ? 'Maximum cannot exceed 2,500 JASON.'
              : targetMinBetMist !== null && targetMinBetMist <= 0n
                ? 'Minimum must be greater than 0.'
                : targetMaxBetMist !== null && targetMinBetMist !== null && targetMaxBetMist < targetMinBetMist
                  ? 'Maximum must be at least the minimum.'
                  : `Reserve required for this maximum: ${formatJason(targetRequiredReserveMist)}.`}
          </p>
          <button
            type="button"
            onClick={() => void setLiveLimits()}
            disabled={!canUpdateLimits}
            className="outline-button mt-4 inline-flex items-center gap-2 px-4 py-2.5 text-[9px] font-bold uppercase tracking-[.12em] disabled:cursor-not-allowed disabled:opacity-40"
            data-testid="button-admin-set-jason-slots-limits"
          >
            <ShieldCheck size={13} />
            {submitting ? 'Awaiting wallet / confirming' : 'Update betting limits'}
          </button>
        </div>

        <div className="border border-white/10 bg-[#050817]/60 p-4" data-testid="admin-jason-slots-deposit">
          <p className="mono text-[8px] text-[#ddff3f]">DEPOSIT ANY JASON AMOUNT</p>
          <p className="mt-2 text-xs leading-relaxed text-[#9eadaf]">
            Enter an amount up to the connected admin wallet’s available balance. Deposits can be made while the house is active or paused.
          </p>
          <label className="mt-4 block text-[10px] uppercase tracking-[.08em] text-[#9eadaf]">
            Deposit · JASON
            <input
              type="text"
              inputMode="decimal"
              value={depositAmountInput}
              onChange={(event) => setDepositAmountInput(event.currentTarget.value)}
              disabled={loading || submitting}
              placeholder="Enter any amount"
              aria-label="JASON amount to deposit"
              data-testid="input-admin-jason-slots-deposit"
              className="mt-2 w-full border border-white/15 bg-[#0b1230] px-3 py-2 text-sm text-[#f5efd9] outline-none focus:border-[#ddff3f] disabled:opacity-50"
            />
          </label>
          <p className="mt-2 text-[10px] text-[#9eadaf]">
            {snapshot?.jasonBalanceMist !== null && snapshot?.jasonBalanceMist !== undefined
              ? `Available: ${formatJason(snapshot.jasonBalanceMist)}`
              : 'Connect the verified AdminCap wallet to check the available balance.'}
          </p>
          {depositAmountInput.trim() && (enteredDepositMist === null || enteredDepositMist <= 0n) && (
            <p className="mt-2 text-[10px] text-[#ffb6a8]" role="alert">
              Enter a positive amount with no more than 6 decimal places.
            </p>
          )}
          {enteredDepositMist !== null && enteredDepositMist > 0n && !depositBalanceReady && snapshot?.jasonBalanceMist !== null && snapshot?.jasonBalanceMist !== undefined && (
            <p className="mt-2 text-[10px] text-[#ffb6a8]" role="alert">
              Deposit amount exceeds the available JASON balance.
            </p>
          )}
          <p className="mt-2 text-[10px] leading-relaxed text-[#9eadaf]">
            {house?.paused
              ? depositWillUnpause
                ? 'This deposit will cover the live reserve, so the paused house will be unpaused in the same approved transaction.'
                : 'This deposit will not cover the live reserve, so the house will remain paused.'
              : 'An active house stays active; the deposit only adds to its vault.'}
          </p>
          <button
            type="button"
            onClick={() => void depositJason()}
            disabled={!canDeposit}
            className="lime-button mt-4 inline-flex items-center gap-2 px-4 py-2.5 text-[9px] font-bold uppercase tracking-[.12em] disabled:cursor-not-allowed disabled:opacity-40"
            data-testid="button-admin-deposit-jason-slots"
          >
            <ShieldCheck size={13} />
            {submitting
              ? 'Awaiting wallet / confirming'
              : house?.paused
                ? depositWillUnpause ? 'Deposit and unpause house' : 'Deposit JASON while paused'
                : 'Deposit JASON'}
          </button>
        </div>
      </div>

      {error && <p className="mt-4 border-l-2 border-[#ff6955] bg-[#ff6955]/[.06] p-3 text-xs leading-relaxed text-[#ffb6a8]" role="alert" data-testid="status-admin-jason-slots-error">{error}</p>}
      {notice && <p className="mt-4 border-l-2 border-[#ddff3f] bg-[#ddff3f]/[.06] p-3 text-xs leading-relaxed text-[#ddff3f]" role="status" data-testid="status-admin-jason-slots-notice">{notice}</p>}
      {transactionDigest && (
        <a
          href={`https://suiscan.xyz/mainnet/tx/${encodeURIComponent(transactionDigest)}`}
          target="_blank"
          rel="noreferrer"
          className="mono mt-3 inline-flex items-center gap-2 text-[9px] text-[#67c7ff] underline underline-offset-4"
          data-testid="link-admin-jason-slots-transaction"
        >
          Transaction {shortenId(transactionDigest)} <ExternalLink size={11} />
        </a>
      )}
      <p className="mono mt-5 text-[8px] leading-relaxed text-[#536b70]">
        Safety checks: mainnet package and house type · 2,500 JASON maximum cap · AdminCap ownership · transaction simulation · exact wallet-approved values. All five games share these limits and this vault.
      </p>
    </section>
  );
}