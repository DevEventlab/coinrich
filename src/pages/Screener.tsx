import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, ArrowUpDown, RefreshCw, Search, SlidersHorizontal, TrendingDown, TrendingUp } from 'lucide-react';
import Header from '@/components/Header';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { fetchScreenerCoins, type ScreenerCoin } from '@/services/marketScreenerService';
import { useLiveMarketTickers } from '@/hooks/useLiveMarketTickers';
import { getLiveMarketTickerForCoin } from '@/services/liveMarketTickerService';

type SortKey = 'market_cap' | 'current_price' | 'price_change_percentage_24h' | 'total_volume';
type TrendFilter = 'all' | 'gainers' | 'losers';

const formatCurrency = (value: number | null | undefined) => {
  if (value == null || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-US', {
    style: 'currency', currency: 'USD', notation: value >= 1 ? 'compact' : 'standard',
    maximumFractionDigits: value >= 100 ? 2 : value >= 1 ? 4 : 8,
  }).format(value);
};

const formatNumber = (value: number | null | undefined) => value == null || !Number.isFinite(value)
  ? '—'
  : new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(value);

const Screener = () => {
  const liveTickers = useLiveMarketTickers();
  const [search, setSearch] = useState('');
  const [trend, setTrend] = useState<TrendFilter>('all');
  const [sortKey, setSortKey] = useState<SortKey>('market_cap');
  const [ascending, setAscending] = useState(false);
  const [minimumMarketCap, setMinimumMarketCap] = useState('');

  const { data: coins = [], isLoading, isError, error, isFetching, dataUpdatedAt, refetch } = useQuery({
    queryKey: ['liveMarketScreener'],
    queryFn: ({ signal }) => fetchScreenerCoins(signal),
    refetchInterval: 60_000,
    staleTime: 30_000,
  });

  const filteredCoins = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    const minimumCap = minimumMarketCap ? Number(minimumMarketCap) : 0;

    return coins
      .filter((coin) => {
        const matchesSearch = !normalizedSearch || coin.name.toLowerCase().includes(normalizedSearch)
          || coin.symbol.toLowerCase().includes(normalizedSearch);
        const ticker = getLiveMarketTickerForCoin(coin.id, liveTickers);
        const change = ticker?.changePercent24h ?? coin.price_change_percentage_24h ?? 0;
        const matchesTrend = trend === 'all' || (trend === 'gainers' ? change > 0 : change < 0);
        const matchesCap = !minimumMarketCap || (coin.market_cap ?? 0) >= minimumCap;
        return matchesSearch && matchesTrend && matchesCap;
      })
      .sort((a, b) => {
        const leftTicker = getLiveMarketTickerForCoin(a.id, liveTickers);
        const rightTicker = getLiveMarketTickerForCoin(b.id, liveTickers);
        const left = sortKey === 'current_price' ? leftTicker?.price ?? a[sortKey] ?? 0 : a[sortKey] ?? 0;
        const right = sortKey === 'current_price' ? rightTicker?.price ?? b[sortKey] ?? 0 : b[sortKey] ?? 0;
        return (Number(left) - Number(right)) * (ascending ? 1 : -1);
      });
  }, [coins, search, trend, sortKey, ascending, minimumMarketCap, liveTickers]);

  const chooseSort = (key: SortKey) => {
    if (key === sortKey) setAscending((value) => !value);
    else {
      setSortKey(key);
      setAscending(false);
    }
  };

  const sortButton = (label: string, key: SortKey) => (
    <button className="inline-flex items-center gap-1 hover:text-white" onClick={() => chooseSort(key)}>
      {label}{sortKey === key ? (ascending ? <ArrowUp className="h-3.5 w-3.5" /> : <ArrowDown className="h-3.5 w-3.5" />) : <ArrowUpDown className="h-3.5 w-3.5 opacity-50" />}
    </button>
  );

  return (
    <div className="min-h-screen bg-black text-white">
      <Header />
      <main className="mx-auto max-w-7xl px-4 pb-12 pt-24 sm:px-8">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-2 text-sm font-medium uppercase tracking-widest text-red-400">Live market data</p>
            <h1 className="text-3xl font-bold sm:text-4xl">Crypto Screener</h1>
            <p className="mt-2 text-gray-400">Search and compare the top 100 cryptocurrencies by market cap.</p>
          </div>
          <Button onClick={() => refetch()} disabled={isFetching} variant="outline" className="border-gray-700 text-gray-200 hover:bg-gray-800">
            <RefreshCw className={`mr-2 h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} /> Refresh
          </Button>
        </header>

        <Card className="mb-6 border-gray-800 bg-gray-950/70">
          <CardContent className="grid gap-4 p-4 md:grid-cols-[minmax(220px,1fr)_auto_auto] md:items-end">
            <label className="block">
              <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-gray-400">Search asset</span>
              <span className="relative block">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name or symbol, e.g. Bitcoin or BTC" className="h-10 w-full rounded-md border border-gray-700 bg-gray-900 pl-10 pr-3 text-sm text-white outline-none focus:border-red-500" />
              </span>
            </label>
            <label className="block">
              <span className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-gray-400"><SlidersHorizontal className="h-3.5 w-3.5" /> 24h movement</span>
              <select value={trend} onChange={(event) => setTrend(event.target.value as TrendFilter)} className="h-10 w-full min-w-36 rounded-md border border-gray-700 bg-gray-900 px-3 text-sm text-white outline-none focus:border-red-500">
                <option value="all">All assets</option>
                <option value="gainers">Gainers</option>
                <option value="losers">Losers</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-gray-400">Minimum market cap (USD)</span>
              <input type="number" min="0" value={minimumMarketCap} onChange={(event) => setMinimumMarketCap(event.target.value)} placeholder="No minimum" className="h-10 w-full min-w-40 rounded-md border border-gray-700 bg-gray-900 px-3 text-sm text-white outline-none focus:border-red-500" />
            </label>
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-gray-800 bg-gray-950/70">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-800 px-5 py-4">
            <div>
              <h2 className="font-semibold">Market results <span className="ml-2 text-sm font-normal text-gray-500">{filteredCoins.length} assets</span></h2>
              <p className="mt-1 text-xs text-gray-500">Source: CoinGecko{dataUpdatedAt ? ` · Updated ${new Date(dataUpdatedAt).toLocaleTimeString()}` : ''}</p>
            </div>
            <span className="text-xs text-gray-500">Auto refresh every minute</span>
          </div>

          {isLoading ? (
            <div className="space-y-3 p-5">{Array.from({ length: 8 }, (_, index) => <div key={index} className="h-12 animate-pulse rounded bg-gray-800/70" />)}</div>
          ) : isError ? (
            <div className="p-10 text-center">
              <p className="mb-4 text-red-400">{error instanceof Error ? error.message : 'Market data is unavailable.'}</p>
              <Button onClick={() => refetch()} variant="outline" className="border-gray-700">Try again</Button>
            </div>
          ) : filteredCoins.length === 0 ? (
            <p className="p-10 text-center text-gray-400">No coins match these filters.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[800px] text-sm">
                <thead className="bg-gray-900/70 text-left text-xs uppercase text-gray-400">
                  <tr>
                    <th className="px-5 py-3">#</th>
                    <th className="px-5 py-3">Asset</th>
                    <th className="px-5 py-3 text-right">{sortButton('Price', 'current_price')}</th>
                    <th className="px-5 py-3 text-right">{sortButton('24h change', 'price_change_percentage_24h')}</th>
                    <th className="px-5 py-3 text-right">{sortButton('Market cap', 'market_cap')}</th>
                    <th className="px-5 py-3 text-right">{sortButton('Volume (24h)', 'total_volume')}</th>
                    <th className="px-5 py-3 text-right">Circulating supply</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCoins.map((coin: ScreenerCoin) => {
                    const ticker = getLiveMarketTickerForCoin(coin.id, liveTickers);
                    const change = ticker?.changePercent24h ?? coin.price_change_percentage_24h;
                    const positive = (change ?? 0) >= 0;
                    return (
                      <tr key={coin.id} className="border-t border-gray-800/80 transition-colors hover:bg-gray-900/70">
                        <td className="px-5 py-4 text-gray-500">{coin.market_cap_rank ?? '—'}</td>
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <img src={coin.image} alt="" className="h-8 w-8 rounded-full" loading="lazy" />
                            <div><p className="font-medium text-white">{coin.name}</p><p className="text-xs uppercase text-gray-500">{coin.symbol}</p></div>
                          </div>
                        </td>
                        <td className="px-5 py-4 text-right font-medium">
                          {formatCurrency(ticker?.price ?? coin.current_price)}
                          <span className="ml-2 block text-[10px] font-normal text-gray-500">{ticker ? `${ticker.provider} live · ${ticker.quoteCurrency}` : 'CoinGecko'}</span>
                        </td>
                        <td className={`px-5 py-4 text-right font-medium ${positive ? 'text-green-400' : 'text-red-400'}`}>
                          <span className="inline-flex items-center justify-end gap-1">{positive ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}{change == null ? '—' : `${positive ? '+' : ''}${change.toFixed(2)}%`}</span>
                        </td>
                        <td className="px-5 py-4 text-right">{formatCurrency(coin.market_cap)}</td>
                        <td className="px-5 py-4 text-right">{formatCurrency(coin.total_volume)}</td>
                        <td className="px-5 py-4 text-right text-gray-400">{formatNumber(coin.circulating_supply)} {coin.symbol.toUpperCase()}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </main>
    </div>
  );
};

export default Screener;
