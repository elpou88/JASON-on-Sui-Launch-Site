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

export function getReadClient(network: keyof typeof graphqlClients) {
  return graphqlClients[network];
}

export const dAppKit = createDAppKit({
  networks: ['testnet', 'devnet', 'mainnet'] as const,
  defaultNetwork: 'mainnet',
  autoConnect: false,
  storage: null,
  // Register the web wallet explicitly so browsers that do not expose an
  // extension immediately still get a usable Sui connection option.
  slushWalletConfig: {
    appName: '$JASON Casino',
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