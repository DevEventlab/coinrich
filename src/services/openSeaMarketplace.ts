import { OpenSeaSDK, Chain as OpenSeaChain } from '@opensea/sdk/viem';
import type { PublicClient, WalletClient } from 'viem';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

const openSeaChains: Record<string, OpenSeaChain> = {
  ethereum: OpenSeaChain.Mainnet,
  base: OpenSeaChain.Base,
  polygon: OpenSeaChain.Polygon,
};

function supabaseProxyFetch(input: RequestInfo | URL, init?: RequestInit) {
  if (!supabaseUrl || !supabaseKey) {
    throw new Error('Supabase is required to access the OpenSea marketplace.');
  }
  const headers = new Headers(init?.headers);
  headers.set('apikey', supabaseKey);
  headers.set('Authorization', `Bearer ${supabaseKey}`);
  headers.delete('x-api-key');
  return fetch(input, { ...init, headers });
}

export function createOpenSeaMarketplaceClient(
  chain: string,
  publicClient: PublicClient,
  walletClient?: WalletClient,
) {
  if (!supabaseUrl || !supabaseKey) {
    throw new Error('VITE_SUPABASE_URL et VITE_SUPABASE_PUBLISHABLE_KEY sont requis.');
  }
  const openSeaChain = openSeaChains[chain];
  if (!openSeaChain) throw new Error(`Unsupported OpenSea network: ${chain}`);

  return new OpenSeaSDK(
    { publicClient, ...(walletClient ? { walletClient } : {}) },
    {
      chain: openSeaChain,
      apiBaseUrl: `${supabaseUrl.replace(/\/$/, '')}/functions/v1/nft-market`,
      fetch: supabaseProxyFetch,
    },
  );
}
