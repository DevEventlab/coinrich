import { useQuery } from '@tanstack/react-query';
import { Activity, TrendingDown, TrendingUp } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { fetchMarketPulse } from '@/services/marketDataService';

const SentimentAnalysis = () => {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['globalMarketPulse'],
    queryFn: fetchMarketPulse,
    refetchInterval: 60_000,
    staleTime: 30_000,
  });
  const change = data?.market_cap_change_percentage_24h ?? 0;
  const isPositive = change >= 0;

  return (
    <Card className="bg-gradient-to-br from-gray-900/80 to-black/80 border-gray-800 hover:border-red-500/30 transition-all duration-300 glass-card">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-gray-400">24h Market Trend</CardTitle>
        <Activity className="h-4 w-4 text-red-500" />
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-3 py-4" aria-label="Loading market trend">
            <div className="mx-auto h-8 w-24 animate-pulse rounded bg-gray-800" />
            <div className="h-3 animate-pulse rounded bg-gray-800" />
          </div>
        ) : isError || !data ? (
          <p className="py-6 text-center text-sm text-red-400">Market trend is temporarily unavailable.</p>
        ) : (
          <div className="space-y-4">
            <div className="text-center">
              {isPositive ? <TrendingUp className="mx-auto mb-2 h-6 w-6 text-green-500" /> : <TrendingDown className="mx-auto mb-2 h-6 w-6 text-red-500" />}
              <div className={`text-2xl font-bold ${isPositive ? 'text-green-500' : 'text-red-500'}`}>
                {isPositive ? 'Market Up' : 'Market Down'}
              </div>
              <div className="text-3xl font-bold text-white">{isPositive ? '+' : ''}{change.toFixed(2)}%</div>
              <p className="text-xs text-gray-400">Global market cap change over 24 hours</p>
            </div>
            <div className="border-t border-gray-700 pt-2 text-center text-xs text-gray-500">
              CoinGecko - Updated {new Date(data.timestamp).toLocaleTimeString()}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default SentimentAnalysis;
