import { useQuery } from '@tanstack/react-query';
import { Activity, BarChart3, Bitcoin, Coins, Zap } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { fetchMarketPulse } from '@/services/marketDataService';

const compactUsd = (value: number) => new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2,
}).format(value);

const MarketPulse = () => {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['globalMarketPulse'],
    queryFn: fetchMarketPulse,
    refetchInterval: 60_000,
    staleTime: 30_000,
  });

  const rows = data ? [
    { label: 'Market cap', value: compactUsd(data.market_cap), icon: Coins },
    { label: '24h trading volume', value: compactUsd(data.trading_volume), icon: BarChart3 },
    {
      label: 'Market cap change (24h)',
      value: `${data.market_cap_change_percentage_24h >= 0 ? '+' : ''}${data.market_cap_change_percentage_24h.toFixed(2)}%`,
      icon: Activity,
      className: data.market_cap_change_percentage_24h >= 0 ? 'text-green-500' : 'text-red-500',
    },
    { label: 'Bitcoin dominance', value: `${data.btc_dominance.toFixed(1)}%`, icon: Bitcoin },
    { label: 'Active cryptocurrencies', value: data.active_cryptocurrencies.toLocaleString(), icon: Zap },
  ] : [];

  return (
    <Card className="bg-gradient-to-br from-gray-900/80 to-black/80 border-gray-800 hover:border-red-500/30 transition-all duration-300 glass-card">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-gray-400">Market Pulse</CardTitle>
        <Activity className="h-4 w-4 text-orange-500" />
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-4 py-3" aria-label="Loading market data">
            {[1, 2, 3, 4, 5].map((item) => <div key={item} className="h-5 animate-pulse rounded bg-gray-800" />)}
          </div>
        ) : isError ? (
          <p className="py-6 text-center text-sm text-red-400">Market data is temporarily unavailable.</p>
        ) : (
          <div className="space-y-3">
            {rows.map(({ label, value, icon: Icon, className }) => (
              <div key={label} className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm text-gray-300">
                  <Icon className="h-3.5 w-3.5 text-red-400" />
                  <span>{label}</span>
                </div>
                <span className={`text-sm font-medium text-white ${className ?? ''}`}>{value}</span>
              </div>
            ))}
            <div className="border-t border-gray-700 pt-2 text-center text-xs text-gray-500">
              CoinGecko - Updated {new Date(data!.timestamp).toLocaleTimeString()}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default MarketPulse;
