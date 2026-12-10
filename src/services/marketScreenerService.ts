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
  const params = new URLSearchParams({
    vs_currency: 'usd',
    order: 'market_cap_desc',
    per_page: '100',
    page: '1',
    sparkline: 'false',
    price_change_percentage: '24h',
  });
  const response = await fetch(`https://api.coingecko.com/api/v3/coins/markets?${params}`, { signal });
  if (!response.ok) throw new Error(`CoinGecko error (${response.status}). Please retry shortly.`);
  return response.json();
};
