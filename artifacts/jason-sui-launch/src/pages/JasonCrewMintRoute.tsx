import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ConnectModal } from '@mysten/dapp-kit-react/ui';
import { useCurrentNetwork, useDAppKit, useWalletConnection } from '@mysten/dapp-kit-react';
import { Transaction } from '@mysten/sui/transactions';
import nftAfterglow from '@/assets/nft-characters/nft-afterglow.jpg';
import nftBlueShift from '@/assets/nft-characters/nft-blue-shift.jpg';
import nftChromeGhost from '@/assets/nft-characters/nft-chrome-ghost.jpg';
import nftLunarJason from '@/assets/nft-characters/nft-lunar-jason.jpg';
import nftNeonOracle from '@/assets/nft-characters/nft-neon-oracle.jpg';
import nftNightCircuit from '@/assets/nft-characters/nft-night-circuit.jpg';
import nftPlasmaBorn from '@/assets/nft-characters/nft-plasma-born.jpg';
import nftRedline from '@/assets/nft-characters/nft-redline.jpg';
import nftStarlet9 from '@/assets/nft-characters/nft-starlet-9.jpg';
import nftVoidRunner from '@/assets/nft-characters/nft-void-runner.jpg';
import { deriveCrewTokenTraits, JASON_CREW_COLLECTION, JASON_CREW_SUPPLY, crewImageFileName } from '@/lib/jason-crew-collection';
import { normalizeSuiAddress } from '@/lib/sui-coin-discovery';
import JasonCrewMintPage, { type JasonCrewMintPageProps } from './JasonCrewMintPage';

type MintNetwork = 'mainnet' | 'testnet' | 'devnet';
type PageStatus = JasonCrewMintPageProps['status'];

type MintConfiguration = {
  enabled: boolean;
  packageId: string;
  collectionId: string;
  verifiedPackageId: string;
  network: MintNetwork;
  networkValid: boolean;
  valid: boolean;
};

type LiveCollection = {
  mintedCount: number;
  maxSupply: number;
  priceMist: bigint;
  mintEnabled: boolean;
  imageBaseUri: string;
};

const SUI_TYPE = '0x2::sui::SUI';
const MINT_GAS_BUDGET = 100_000_000;
const mintNetworks: MintNetwork[] = ['mainnet', 'testnet', 'devnet'];
const characterImages: Record<string, string> = {
  'afterglow': nftAfterglow,
  'blue-shift': nftBlueShift,
  'chrome-ghost': nftChromeGhost,
  'lunar-jason': nftLunarJason,
  'neon-oracle': nftNeonOracle,
  'night-circuit': nftNightCircuit,
  'plasma-born': nftPlasmaBorn,
  'redline': nftRedline,
  'starlet-9': nftStarlet9,
  'void-runner': nftVoidRunner,
};

function readMintConfiguration(): MintConfiguration {
  const packageId = (import.meta.env.VITE_JASON_CREW_PACKAGE_ID || '').trim();
  const collectionId = (import.meta.env.VITE_JASON_CREW_COLLECTION_ID || '').trim();
  const verifiedPackageId = (import.meta.env.VITE_JASON_CREW_VERIFIED_PACKAGE_ID || '').trim();
  const rawNetworkValue = (import.meta.env.VITE_JASON_CREW_MINT_NETWORK || '').trim();
  const networkValue = rawNetworkValue || 'mainnet';
  const networkValid = mintNetworks.includes(networkValue as MintNetwork);
  const network = mintNetworks.includes(networkValue as MintNetwork)
    ? networkValue as MintNetwork
    : 'mainnet';
  const enabled = import.meta.env.VITE_JASON_CREW_MINT_ENABLED === 'true';
  const validIds = isSuiObjectId(packageId) && isSuiObjectId(collectionId);
  const verified = validIds
    && isSuiObjectId(verifiedPackageId)
    && sameSuiAddress(packageId, verifiedPackageId);

  return {
    enabled,
    packageId,
    collectionId,
    verifiedPackageId,
    network,
    networkValid,
    valid: enabled && verified && networkValid,
  };
}

function isSuiObjectId(value: string) {
  return /^0x[0-9a-f]{1,64}$/i.test(value);
}

function sameSuiAddress(left: string, right: string) {
  try {
    return normalizeSuiAddress(left) === normalizeSuiAddress(right);
  } catch {
    return false;
  }
}

function isPublicImageBaseUri(value: string) {
  const uri = value.trim();
  if (!uri || /replace|placeholder|example\.com/i.test(uri) || !uri.endsWith('/')) return false;
  if (uri.startsWith('ipfs://')) return uri.length > 'ipfs://'.length + 20;
  try {
    const parsed = new URL(uri);
    return parsed.protocol === 'https:' && Boolean(parsed.host);
  } catch {
    return false;
  }
}

function parseUnsignedNumber(value: unknown, label: string) {
  const text = String(value ?? '');
  if (!/^\d+$/.test(text)) throw new Error(`The live collection returned an invalid ${label}.`);
  const number = Number(text);
  if (!Number.isSafeInteger(number) || number < 0) {
    throw new Error(`The live collection returned an invalid ${label}.`);
  }
  return number;
}

function parseUnsignedBigInt(value: unknown, label: string) {
  const text = String(value ?? '');
  if (!/^\d+$/.test(text)) throw new Error(`The live collection returned an invalid ${label}.`);
  return BigInt(text);
}

function formatSuiAmount(mist: bigint) {
  const scale = 1_000_000_000n;
  const whole = mist / scale;
  const fraction = (mist % scale).toString().padStart(9, '0').replace(/0+$/, '');
  return `${whole}${fraction ? `.${fraction}` : ''} SUI`;
}

function browserImageUrl(imageBaseUri: string, serial: number) {
  const imagePath = crewImageFileName(serial);
  if (imageBaseUri.startsWith('ipfs://')) {
    return `https://ipfs.io/ipfs/${imageBaseUri.slice('ipfs://'.length)}${imagePath}`;
  }
  return `${imageBaseUri}${imagePath}`;
}

function shortenError(error: unknown) {
  if (error instanceof Error) return error.message;
  return 'The Sui mint action could not be completed.';
}

export default function JasonCrewMintRoute() {
  const dAppKit = useDAppKit();
  const connection = useWalletConnection();
  const currentNetwork = useCurrentNetwork();
  const account = connection.account;
  const walletAddress = account?.address ?? null;
  const config = useMemo(readMintConfiguration, []);
  const [collection, setCollection] = useState<LiveCollection | null>(null);
  const [collectionMessage, setCollectionMessage] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [actionState, setActionState] = useState<Exclude<PageStatus, 'unconfigured' | 'wrong-network' | 'ready'> | null>(null);
  const [actionMessage, setActionMessage] = useState('');
  const [transactionDigest, setTransactionDigest] = useState('');
  const [connectOpen, setConnectOpen] = useState(false);
  const [connectNonce, setConnectNonce] = useState(0);
  const connectModalRef = useRef<HTMLElement | null>(null);

  const fetchCollection = useCallback(async () => {
    if (!config.valid) return null;
    const client = dAppKit.getClient(config.network);
    const response = await client.getObject({
      objectId: config.collectionId,
      include: { json: true },
    });
    const object = response.object;
    const type = object.type;
    const actualPackage = type?.split('::')[0];
    if (
      !type
      || !type.endsWith('::collection::Collection')
      || !actualPackage
      || !sameSuiAddress(actualPackage, config.packageId)
    ) {
      throw new Error('The configured object is not this verified JASON’S CREW collection. Minting remains locked.');
    }
    if (!object.json || typeof object.json !== 'object') {
      throw new Error('Sui returned no readable collection state. Minting remains locked.');
    }
    const data = object.json as Record<string, unknown>;
    return {
      mintedCount: parseUnsignedNumber(data.minted_count, 'minted count'),
      maxSupply: parseUnsignedNumber(data.max_supply, 'maximum supply'),
      priceMist: parseUnsignedBigInt(data.price_mist, 'mint price'),
      mintEnabled: data.mint_enabled === true,
      imageBaseUri: String(data.image_base_uri ?? ''),
    } satisfies LiveCollection;
  }, [config, dAppKit]);

  useEffect(() => {
    if (!config.valid) {
      setCollection(null);
      setCollectionMessage(
        config.networkValid
          ? 'The verified Sui package, shared collection, public image location, and explicit mint enable switch are not configured. No wallet approval is available.'
          : 'The configured Sui network is invalid. Correct the network setting before opening mint.',
      );
      return;
    }

    let active = true;
    const load = async () => {
      try {
        const current = await fetchCollection();
        if (!active) return;
        if (!current) {
          setCollectionMessage('The live collection is not available. Minting remains locked.');
          setCollection(null);
          return;
        }
        setCollection(current);
        const remaining = current.maxSupply - current.mintedCount;
        if (current.maxSupply !== JASON_CREW_SUPPLY) {
          setCollectionMessage('The on-chain supply does not match the 1,000-item manifest. Minting remains locked.');
        } else if (!current.mintEnabled) {
          setCollectionMessage('The on-chain collection is paused. Minting remains locked.');
        } else if (current.priceMist === 0n) {
          setCollectionMessage('The on-chain SUI mint price is not set. Minting remains locked.');
        } else if (!isPublicImageBaseUri(current.imageBaseUri)) {
          setCollectionMessage('The on-chain image directory is not a public, immutable location. Minting remains locked.');
        } else if (remaining <= 0) {
          setCollectionMessage('All 1,000 crew files have been minted.');
        } else {
          setCollectionMessage('');
        }
      } catch (error) {
        if (!active) return;
        setCollection(null);
        setCollectionMessage(`${shortenError(error)} No wallet approval was requested.`);
      }
    };

    void load();
    const refreshTimer = window.setInterval(() => void load(), 15_000);
    return () => {
      active = false;
      window.clearInterval(refreshTimer);
    };
  }, [config, fetchCollection]);

  useEffect(() => {
    const modal = connectModalRef.current;
    if (!modal) return;
    const handleClosed = () => setConnectOpen(false);
    modal.addEventListener('closed', handleClosed);
    return () => modal.removeEventListener('closed', handleClosed);
  }, [connectNonce]);

  useEffect(() => {
    if (walletAddress) setConnectOpen(false);
  }, [walletAddress]);

  const collectionReady = Boolean(
    config.valid
    && collection
    && collection.maxSupply === JASON_CREW_SUPPLY
    && collection.mintedCount <= collection.maxSupply
    && collection.priceMist > 0n
    && collection.mintEnabled
    && isPublicImageBaseUri(collection.imageBaseUri),
  );
  const status: PageStatus = actionState
    ?? (!collectionReady
      ? 'unconfigured'
      : currentNetwork !== config.network
        ? 'wrong-network'
        : 'ready');
  const nextSerial = Math.min(
    JASON_CREW_SUPPLY,
    Math.max(1, (collection?.mintedCount ?? 0) + 1),
  );
  const previewTraits = deriveCrewTokenTraits(nextSerial);
  const previewImage = collectionReady && collection
    ? browserImageUrl(collection.imageBaseUri, nextSerial)
    : characterImages[previewTraits.character.slug] ?? '';

  const onConnectWallet = async () => {
    setActionState(null);
    setActionMessage('');
    if (currentNetwork !== config.network) {
      try {
        await dAppKit.switchNetwork(config.network);
      } catch (error) {
        setActionState('error');
        setActionMessage(`Could not switch to ${config.network}: ${shortenError(error)}`);
        return;
      }
    }
    if (!walletAddress) {
      setConnectNonce((value) => value + 1);
      setConnectOpen(true);
    }
  };

  const handleMint = async () => {
    if (!collectionReady || !collection || !config.valid) {
      setActionState('error');
      setActionMessage(collectionMessage || 'The mint is not configured. No wallet approval was requested.');
      return;
    }
    if (!walletAddress) {
      await onConnectWallet();
      return;
    }
    if (currentNetwork !== config.network) {
      setActionState(null);
      setActionMessage(`Switch to ${config.network} before minting.`);
      return;
    }

    setActionState('minting');
    setActionMessage('');
    setTransactionDigest('');
    let submittedDigest = '';
    try {
      const latest = await fetchCollection();
      if (!latest || !latest.mintEnabled || latest.priceMist <= 0n) {
        throw new Error('The live mint is paused or its price is unset. No transaction was submitted.');
      }
      if (
        latest.maxSupply !== JASON_CREW_SUPPLY
        || !isPublicImageBaseUri(latest.imageBaseUri)
        || latest.mintedCount !== collection.mintedCount
      ) {
        setCollection(latest);
        throw new Error('The collection changed since the preview was loaded. Review the refreshed serial and try again.');
      }
      if (latest.maxSupply - latest.mintedCount < quantity) {
        setCollection(latest);
        throw new Error('There are not enough items left for that quantity. The collection status has been refreshed.');
      }

      const client = dAppKit.getClient(config.network);
      const transaction = new Transaction();
      transaction.setSender(walletAddress);
      transaction.setGasBudget(MINT_GAS_BUDGET);
      const totalPrice = latest.priceMist * BigInt(quantity);
      const aggregateSui = transaction.coin({
        balance: totalPrice,
        type: SUI_TYPE,
      });
      const individualPayments = transaction.splitCoins(
        aggregateSui,
        Array.from({ length: quantity }, () => latest.priceMist),
      );
      for (let index = 0; index < quantity; index += 1) {
        transaction.moveCall({
          target: `${config.packageId}::collection::mint`,
          arguments: [
            transaction.object(config.collectionId),
            individualPayments[index],
          ],
        });
      }

      const transactionBytes = await transaction.build({ client });
      const simulation = await client.simulateTransaction({
        transaction: transactionBytes,
        include: { effects: true },
      });
      if ('FailedTransaction' in simulation) {
        throw new Error(`${simulation.FailedTransaction?.status.error?.message || 'The mint did not pass Sui simulation.'} No wallet approval was requested.`);
      }
      if (!('Transaction' in simulation) || !simulation.Transaction) {
        throw new Error('Sui returned no simulation result. No wallet approval was requested.');
      }
      const effects = simulation.Transaction.effects as unknown as {
        status?: { success?: boolean; error?: string };
      };
      if (!effects.status?.success) {
        throw new Error(`${effects.status?.error || 'The mint did not pass Sui simulation.'} No wallet approval was requested.`);
      }

      const transactionJson = await Transaction.from(transactionBytes).toJSON();
      const result = await dAppKit.signAndExecuteTransaction({ transaction: transactionJson });
      if ('FailedTransaction' in result) {
        throw new Error(result.FailedTransaction?.status.error?.message || 'The transaction was rejected or failed.');
      }
      submittedDigest = result.Transaction.digest;
      setTransactionDigest(submittedDigest);
      const confirmation = await client.waitForTransaction({
        digest: submittedDigest,
        include: { events: true },
      });
      if (!('Transaction' in confirmation) || !confirmation.Transaction) {
        throw new Error(`Transaction ${submittedDigest} has no final result yet. Check it before retrying.`);
      }
      const mintedEvents = (confirmation.Transaction.events ?? []).filter((event) => (
        event.eventType.endsWith('::CrewMintedEvent')
      ));
      if (mintedEvents.length !== quantity) {
        throw new Error(`Transaction ${submittedDigest} finalized, but the expected mint events were not verified. Check it before retrying.`);
      }

      const refreshed = await fetchCollection();
      if (refreshed) setCollection(refreshed);
      setActionState('success');
      setActionMessage(`Confirmed on Sui: ${quantity} crew ${quantity === 1 ? 'NFT' : 'NFTs'} minted.`);
      window.setTimeout(() => {
        setActionState(null);
        setActionMessage('');
      }, 5000);
    } catch (error) {
      setActionState('error');
      setActionMessage(submittedDigest
        ? `${shortenError(error)} Check transaction ${submittedDigest} before retrying.`
        : shortenError(error));
    }
  };

  const roster = JASON_CREW_COLLECTION.characters.map((character) => ({
    name: character.name,
    archetype: character.archetype,
    accent: character.accent,
    image: characterImages[character.slug] ?? '',
  }));

  return (
    <>
      <JasonCrewMintPage
        status={status}
        walletAddress={walletAddress}
        quantity={quantity}
        onQuantityChange={(value) => setQuantity(Math.max(1, Math.min(5, Math.floor(value))))}
        onConnectWallet={() => void onConnectWallet()}
        onMint={() => void handleMint()}
        mintPrice={collection && collection.priceMist > 0n ? formatSuiAmount(collection.priceMist) : ''}
        supplyRemaining={collection ? Math.max(0, collection.maxSupply - collection.mintedCount) : 0}
        preview={{
          name: previewTraits.character.name,
          serial: nextSerial,
          image: previewImage,
          rarity: previewTraits.rarity,
          archetype: previewTraits.character.archetype,
          power: previewTraits.power,
          speed: previewTraits.speed,
          stamina: previewTraits.stamina,
        }}
        roster={roster}
        networkName={config.network}
        message={actionMessage || (status === 'unconfigured' ? collectionMessage : status === 'wrong-network' ? `Switch your connected wallet to ${config.network} to continue.` : undefined)}
        transactionDigest={transactionDigest}
      />
      <ConnectModal
        key={connectNonce}
        ref={(element) => { connectModalRef.current = element; }}
        open={connectOpen && !walletAddress}
      />
    </>
  );
}
