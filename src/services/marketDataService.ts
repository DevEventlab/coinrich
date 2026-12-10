export interface FearGreedData {
  value: number;
  value_classification: string;
  timestamp: string;
}

export interface MarketPulseData {
  market_cap: number;
  trading_volume: number;
  market_cap_change_percentage_24h: number;
  btc_dominance: number;
  active_cryptocurrencies: number;
  timestamp: string;
}

export const fetchFearGreedIndex = async (): Promise<FearGreedData> => {
  const response = await fetch('https://api.alternative.me/fng/?limit=1');
  if (!response.ok) throw new Error('Failed to fetch the Fear & Greed index.');

  const payload = await response.json();
  const item = payload?.data?.[0];
  const value = Number(item?.value);
  if (!item || !Number.isFinite(value)) {
    throw new Error('Invalid Fear & Greed index response.');
  }

  return {
    value,
    value_classification: String(item.value_classification),
    timestamp: new Date(Number(item.timestamp) * 1000).toISOString(),
  };
};

export const fetchMarketPulse = async (): Promise<MarketPulseData> => {
  const response = await fetch('https://api.coingecko.com/api/v3/global');
  if (!response.ok) throw new Error('Failed to fetch global market data.');

  const payload = await response.json();
  const data = payload?.data;
  if (!data) throw new Error('Invalid CoinGecko global response.');

  return {
    market_cap: Number(data.total_market_cap?.usd ?? 0),
    trading_volume: Number(data.total_volume?.usd ?? 0),
    market_cap_change_percentage_24h: Number(data.market_cap_change_percentage_24h_usd ?? 0),
    btc_dominance: Number(data.market_cap_percentage?.btc ?? 0),
    active_cryptocurrencies: Number(data.active_cryptocurrencies ?? 0),
    timestamp: new Date().toISOString(),
  };
};
