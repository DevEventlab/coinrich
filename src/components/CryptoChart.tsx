import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Brush, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BarChart3, RefreshCw, TrendingDown, TrendingUp } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

const ASSETS = [
  { id: 'bitcoin', label: 'Bitcoin', symbol: 'BTC' },
  { id: 'ethereum', label: 'Ethereum', symbol: 'ETH' },
  { id: 'solana', label: 'Solana', symbol: 'SOL' },
  { id: 'binancecoin', label: 'BNB', symbol: 'BNB' },
];

const fetchCoinChart = async (coinId: string, days: number, signal?: AbortSignal) => {
  const response = await fetch(`https://api.coingecko.com/api/v3/coins/${coinId}/market_chart?vs_currency=usd&days=${days}`, { signal });
  if (!response.ok) throw new Error(`CoinGecko error (${response.status}). Please retry shortly.`);
  return response.json();
};

const TIMEFRAMES = [
  { label: '1D', days: 1 },
  { label: '7D', days: 7 },
  { label: '30D', days: 30 },
  { label: '90D', days: 90 },
];

const CryptoChart = () => {
  const [coinId, setCoinId] = useState(ASSETS[0].id);
  const [timeframe, setTimeframe] = useState(7);
  const asset = ASSETS.find((item) => item.id === coinId) ?? ASSETS[0];

  const { data, isLoading, isError, error, isFetching, refetch } = useQuery({
    queryKey: ['interactiveCoinChart', coinId, timeframe],
    queryFn: ({ signal }) => fetchCoinChart(coinId, timeframe, signal),
    refetchInterval: 60_000,
    staleTime: 30_000,
  });

  const chartData = (data?.prices ?? []).map(([timestamp, price]: [number, number]) => ({
    time: new Date(timestamp).toLocaleString(),
    price,
  }));
  const firstPrice = chartData[0]?.price ?? 0;
  const currentPrice = chartData[chartData.length - 1]?.price ?? 0;
  const periodChange = firstPrice ? ((currentPrice - firstPrice) / firstPrice) * 100 : 0;
  const isPositive = periodChange >= 0;

  return (
    <Card className="border-gray-800 bg-gradient-to-br from-gray-900/80 to-black/80">
      <CardHeader className="gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-red-400" />
            <CardTitle className="text-lg font-semibold text-white">Interactive Price Chart</CardTitle>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select value={coinId} onChange={(event) => setCoinId(event.target.value)} aria-label="Select cryptocurrency" className="h-8 rounded-md border border-gray-600 bg-gray-900 px-2 text-xs text-white outline-none focus:border-red-500">
              {ASSETS.map((item) => <option key={item.id} value={item.id}>{item.label} ({item.symbol})</option>)}
            </select>
            {TIMEFRAMES.map((item) => (
              <Button key={item.days} variant={timeframe === item.days ? 'default' : 'outline'} size="sm" onClick={() => setTimeframe(item.days)} className={timeframe === item.days ? 'h-8 bg-red-600 px-2 text-xs hover:bg-red-700' : 'h-8 border-gray-600 px-2 text-xs text-gray-300 hover:bg-gray-800'}>
                {item.label}
              </Button>
            ))}
            <Button onClick={() => refetch()} disabled={isFetching} size="sm" variant="ghost" className="h-8 px-2 text-gray-300" aria-label="Refresh chart data">
              <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </div>
        {!isLoading && !isError && chartData.length > 0 && (
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-xl font-bold text-white">{new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: currentPrice < 1 ? 6 : 2 }).format(currentPrice)}</span>
            <span className={`inline-flex items-center text-sm ${isPositive ? 'text-green-500' : 'text-red-500'}`}>
              {isPositive ? <TrendingUp className="mr-1 h-3.5 w-3.5" /> : <TrendingDown className="mr-1 h-3.5 w-3.5" />}
              {isPositive ? '+' : ''}{periodChange.toFixed(2)}% over {TIMEFRAMES.find((item) => item.days === timeframe)?.label}
            </span>
          </div>
        )}
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex h-64 items-center justify-center text-gray-400">Loading live price history...</div>
        ) : isError ? (
          <div className="flex h-64 flex-col items-center justify-center gap-3 text-center">
            <p className="text-sm text-red-400">{error instanceof Error ? error.message : 'Price history is unavailable.'}</p>
            <Button onClick={() => refetch()} size="sm" variant="outline" className="border-gray-600">Retry</Button>
          </div>
        ) : chartData.length === 0 ? (
          <div className="flex h-64 items-center justify-center text-gray-400">No price history available for {asset.label}.</div>
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={chartData} margin={{ top: 8, right: 12, bottom: 2, left: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
              <XAxis dataKey="time" stroke="#9CA3AF" fontSize={10} minTickGap={32} tickFormatter={(value) => timeframe === 1 ? new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : new Date(value).toLocaleDateString()} />
              <YAxis stroke="#9CA3AF" fontSize={10} width={72} tickFormatter={(value) => new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(value)} domain={['auto', 'auto']} />
              <Tooltip contentStyle={{ backgroundColor: '#111827', border: '1px solid #374151', borderRadius: 8, color: '#F9FAFB' }} labelStyle={{ color: '#9CA3AF' }} formatter={(value: number) => [new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: value < 1 ? 6 : 2 }).format(value), asset.symbol]} />
              <Line type="monotone" dataKey="price" name={asset.symbol} stroke="#EF4444" strokeWidth={2} dot={false} activeDot={{ r: 4, fill: '#EF4444' }} />
              <Brush dataKey="time" height={18} stroke="#EF4444" fill="#111827" travellerWidth={8} />
            </LineChart>
          </ResponsiveContainer>
        )}
        <p className="mt-2 text-right text-xs text-gray-500">CoinGecko · {asset.symbol}/USD · data refreshes every minute</p>
      </CardContent>
    </Card>
  );
};

export default CryptoChart;
