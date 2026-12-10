export type MarketProvider = 'Binance' | 'Coinbase' | 'Kraken';

export interface LiveMarketTicker {
  provider: MarketProvider;
  baseAsset: string;
  price: number;
  quoteCurrency: 'USDT' | 'USD';
  changePercent24h: number;
  updatedAt: number;
}

export type LiveMarketTickerSnapshot = Readonly<Record<string, Partial<Record<MarketProvider, LiveMarketTicker>>>>;
type Listener = () => void;

const COIN_PAIRS: Record<string, { base: string; coinbase?: string; kraken?: string }> = {
  bitcoin: { base: 'BTC', coinbase: 'BTC-USD', kraken: 'XBT/USD' },
  ethereum: { base: 'ETH', coinbase: 'ETH-USD', kraken: 'ETH/USD' },
  binancecoin: { base: 'BNB' },
  solana: { base: 'SOL', coinbase: 'SOL-USD', kraken: 'SOL/USD' },
  ripple: { base: 'XRP', coinbase: 'XRP-USD', kraken: 'XRP/USD' },
  'usd-coin': { base: 'USDC', coinbase: 'USDC-USD', kraken: 'USDC/USD' },
  dogecoin: { base: 'DOGE', coinbase: 'DOGE-USD', kraken: 'DOGE/USD' },
  cardano: { base: 'ADA', coinbase: 'ADA-USD', kraken: 'ADA/USD' },
  tron: { base: 'TRX', coinbase: 'TRX-USD', kraken: 'TRX/USD' },
  chainlink: { base: 'LINK', coinbase: 'LINK-USD', kraken: 'LINK/USD' },
  'avalanche-2': { base: 'AVAX', coinbase: 'AVAX-USD', kraken: 'AVAX/USD' },
  polkadot: { base: 'DOT', coinbase: 'DOT-USD', kraken: 'DOT/USD' },
  litecoin: { base: 'LTC', coinbase: 'LTC-USD', kraken: 'LTC/USD' },
  'bitcoin-cash': { base: 'BCH', coinbase: 'BCH-USD', kraken: 'BCH/USD' },
  'shiba-inu': { base: 'SHIB', coinbase: 'SHIB-USD', kraken: 'SHIB/USD' },
  sui: { base: 'SUI', coinbase: 'SUI-USD', kraken: 'SUI/USD' },
  'the-open-network': { base: 'TON' },
  near: { base: 'NEAR', coinbase: 'NEAR-USD', kraken: 'NEAR/USD' },
  aptos: { base: 'APT', coinbase: 'APT-USD', kraken: 'APT/USD' },
  arbitrum: { base: 'ARB', coinbase: 'ARB-USD', kraken: 'ARB/USD' },
  optimism: { base: 'OP', coinbase: 'OP-USD', kraken: 'OP/USD' },
};

const BINANCE_STREAMS = Object.values(COIN_PAIRS).map(({ base }) => `${base.toLowerCase()}usdt@ticker`);
const COINBASE_PRODUCTS = Object.values(COIN_PAIRS).flatMap(({ coinbase }) => coinbase ? [coinbase] : []);
const KRAKEN_SYMBOLS = Object.values(COIN_PAIRS).flatMap(({ kraken }) => kraken ? [kraken] : []);
const EMPTY_SNAPSHOT: LiveMarketTickerSnapshot = Object.freeze({});
const PROVIDERS: MarketProvider[] = ['Binance', 'Coinbase', 'Kraken'];

let snapshot: LiveMarketTickerSnapshot = EMPTY_SNAPSHOT;
const listeners = new Set<Listener>();
const sockets: Partial<Record<MarketProvider, WebSocket>> = {};
const reconnectTimers: Partial<Record<MarketProvider, ReturnType<typeof setTimeout>>> = {};
const reconnectDelays: Record<MarketProvider, number> = { Binance: 1_000, Coinbase: 1_000, Kraken: 1_000 };

function notify() {
  for (const listener of listeners) listener();
}

function saveTicker(ticker: LiveMarketTicker) {
  snapshot = {
    ...snapshot,
    [ticker.baseAsset]: {
      ...snapshot[ticker.baseAsset],
      [ticker.provider]: ticker,
    },
  };
  notify();
}

function scheduleReconnect(provider: MarketProvider, connect: () => void) {
  if (listeners.size === 0 || reconnectTimers[provider]) return;
  reconnectTimers[provider] = setTimeout(() => {
    reconnectTimers[provider] = undefined;
    connect();
  }, reconnectDelays[provider]);
  reconnectDelays[provider] = Math.min(reconnectDelays[provider] * 2, 30_000);
}

function openProviderSocket(provider: MarketProvider, url: string, onOpen: (socket: WebSocket) => void, onMessage: (payload: any) => void) {
  if (listeners.size === 0 || (sockets[provider] && sockets[provider]!.readyState <= WebSocket.OPEN)) return;

  try {
    const socket = new WebSocket(url);
    sockets[provider] = socket;
    socket.onopen = () => {
      reconnectDelays[provider] = 1_000;
      onOpen(socket);
    };
    socket.onmessage = (event) => {
      try { onMessage(JSON.parse(String(event.data))); } catch { /* Ignore malformed frames. */ }
    };
    socket.onerror = () => socket.close();
    socket.onclose = () => {
      if (sockets[provider] === socket) delete sockets[provider];
      notify();
      scheduleReconnect(provider, () => connectProvider(provider));
    };
  } catch {
    scheduleReconnect(provider, () => connectProvider(provider));
  }
}

function connectProvider(provider: MarketProvider) {
  if (provider === 'Binance') {
    const url = `wss://stream.binance.com:9443/stream?streams=${BINANCE_STREAMS.join('/')}`;
    openProviderSocket(provider, url, () => undefined, (payload) => {
      const ticker = payload?.data;
      const symbol = String(ticker?.s ?? '').toUpperCase();
      const price = Number(ticker?.c);
      if (!symbol.endsWith('USDT') || !Number.isFinite(price) || price <= 0) return;
      saveTicker({
        provider,
        baseAsset: symbol.slice(0, -4),
        price,
        quoteCurrency: 'USDT',
        changePercent24h: Number(ticker?.P ?? 0),
        updatedAt: Number(ticker?.E ?? Date.now()),
      });
    });
    return;
  }

  if (provider === 'Coinbase') {
    openProviderSocket(provider, 'wss://ws-feed.exchange.coinbase.com', (socket) => {
      socket.send(JSON.stringify({
        type: 'subscribe',
        channels: [{ name: 'ticker', product_ids: COINBASE_PRODUCTS }],
      }));
    }, (payload) => {
      if (payload?.type !== 'ticker') return;
      const pair = Object.values(COIN_PAIRS).find((item) => item.coinbase === payload.product_id);
      const price = Number(payload.price);
      if (!pair || !Number.isFinite(price) || price <= 0) return;
      const open24h = Number(payload.open_24h);
      saveTicker({
        provider,
        baseAsset: pair.base,
        price,
        quoteCurrency: 'USD',
        changePercent24h: open24h > 0 ? ((price - open24h) / open24h) * 100 : 0,
        updatedAt: payload.time ? Date.parse(payload.time) : Date.now(),
      });
    });
    return;
  }

  openProviderSocket(provider, 'wss://ws.kraken.com/v2', (socket) => {
    socket.send(JSON.stringify({
      method: 'subscribe',
      params: { channel: 'ticker', symbol: KRAKEN_SYMBOLS, snapshot: true },
    }));
  }, (payload) => {
    if (payload?.channel !== 'ticker' || !Array.isArray(payload.data)) return;
    for (const data of payload.data) {
      const pair = Object.values(COIN_PAIRS).find((item) => item.kraken === data.symbol);
      const price = Number(data.last);
      if (!pair || !Number.isFinite(price) || price <= 0) continue;
      saveTicker({
        provider,
        baseAsset: pair.base,
        price,
        quoteCurrency: 'USD',
        changePercent24h: Number(data.change_pct ?? 0),
        updatedAt: data.timestamp ? Date.parse(data.timestamp) : Date.now(),
      });
    }
  });
}

function connectAllProviders() {
  for (const provider of PROVIDERS) connectProvider(provider);
}

export function subscribeToLiveMarketTickers(listener: Listener) {
  listeners.add(listener);
  connectAllProviders();

  return () => {
    listeners.delete(listener);
    if (listeners.size !== 0) return;
    for (const provider of PROVIDERS) {
      if (reconnectTimers[provider]) clearTimeout(reconnectTimers[provider]);
      delete reconnectTimers[provider];
      const socket = sockets[provider];
      delete sockets[provider];
      if (socket && socket.readyState < WebSocket.CLOSING) socket.close();
    }
  };
}

export function getLiveMarketTickerSnapshot() {
  return snapshot;
}

export function getLiveMarketTickerForCoin(coinId: string, currentSnapshot = snapshot) {
  const pair = COIN_PAIRS[coinId];
  if (!pair) return undefined;
  const now = Date.now();
  return Object.values(currentSnapshot[pair.base] ?? {})
    .filter((ticker): ticker is LiveMarketTicker => Boolean(ticker) && now - ticker.updatedAt < 120_000)
    .sort((a, b) => b.updatedAt - a.updatedAt)[0];
}
