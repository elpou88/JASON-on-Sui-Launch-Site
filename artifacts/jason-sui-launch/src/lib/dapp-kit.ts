import { createDAppKit } from '@mysten/dapp-kit-react';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { SuiGraphQLClient } from '@mysten/sui/graphql';

const grpcUrls = {
  devnet: 'https://fullnode.devnet.sui.io:443',
  testnet: 'https://fullnode.testnet.sui.io:443',
  mainnet: 'https://fullnode.mainnet.sui.io:443',
} as const;

const graphqlUrls = {
  devnet: 'https://graphql.devnet.sui.io/graphql',
  testnet: 'https://graphql.testnet.sui.io/graphql',
  mainnet: 'https://graphql.mainnet.sui.io/graphql',
} as const;

const graphqlClients = {
  devnet: new SuiGraphQLClient({ network: 'devnet', url: graphqlUrls.devnet }),
  testnet: new SuiGraphQLClient({ network: 'testnet', url: graphqlUrls.testnet }),
  mainnet: new SuiGraphQLClient({ network: 'mainnet', url: graphqlUrls.mainnet }),
} as const;

const walletReadClients = {
  devnet: new SuiGrpcClient({ network: 'devnet', baseUrl: grpcUrls.devnet }),
  testnet: new SuiGrpcClient({ network: 'testnet', baseUrl: grpcUrls.testnet }),
  mainnet: new SuiGrpcClient({ network: 'mainnet', baseUrl: grpcUrls.mainnet }),
} as const;

export function getReadClient(network: keyof typeof graphqlClients) {
  return graphqlClients[network];
}

// Wallet coin discovery uses the same gRPC state service as dApp Kit. This
// avoids a stale GraphQL filtered-coin index making a wallet look empty even
// though its aggregate balance is already visible.
export function getWalletReadClient(network: keyof typeof walletReadClients) {
  return walletReadClients[network];
}

export const dAppKit = createDAppKit({
  networks: ['testnet', 'devnet', 'mainnet'] as const,
  defaultNetwork: 'mainnet',
  autoConnect: false,
  storage: null,
  // Register the web wallet explicitly so browsers that do not expose an
  // extension immediately still get a usable Sui connection option.
  slushWalletConfig: {
    appName: 'SuiBets Royale',
  },
  createClient: (network) => new SuiGrpcClient({
    network,
    baseUrl: grpcUrls[network],
  }),
});

declare module '@mysten/dapp-kit-react' {
  interface Register {
    dAppKit: typeof dAppKit;
  }
}