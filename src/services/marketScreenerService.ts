import { fetchCoinGecko } from './coinGeckoService';

export interface ScreenerCoin {
  id: string;
  symbol: string;
  name: string;
  image: string;
  market_cap_rank: number | null;
  current_price: number | null;
  market_cap: number | null;
  total_volume: number | null;
  price_change_percentage_24h: number | null;
  circulating_supply: number | null;
}

export const fetchScreenerCoins = async (signal?: AbortSignal): Promise<ScreenerCoin[]> => {
  const params = {
    vs_currency: 'usd',
    order: 'market_cap_desc',
    per_page: '100',
    page: '1',
    sparkline: 'false',
    price_change_percentage: '24h',
  };
  return fetchCoinGecko<ScreenerCoin[]>('coins/markets', { params, signal });
};
