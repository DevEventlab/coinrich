import { useQuery } from '@tanstack/react-query';
import { Brain } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { fetchFearGreedIndex } from '@/services/marketDataService';

const FearGreedIndex = () => {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['fearGreedIndex'],
    queryFn: fetchFearGreedIndex,
    refetchInterval: 60 * 60 * 1000,
    staleTime: 30 * 60 * 1000,
  });

  const value = data?.value ?? 0;
  const color = value <= 25 ? 'text-red-500' : value <= 45 ? 'text-orange-500' : value <= 55 ? 'text-yellow-500' : 'text-green-500';

  return (
    <Card className="bg-gradient-to-br from-gray-900/80 to-black/80 border-gray-800 hover:border-red-500/30 transition-all duration-300">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-gray-400">Fear &amp; Greed Index</CardTitle>
        <Brain className="h-4 w-4 text-red-500" />
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-2"><div className="h-8 animate-pulse rounded bg-gray-700" /><div className="h-4 animate-pulse rounded bg-gray-700" /></div>
        ) : isError || !data ? (
          <p className="py-6 text-center text-sm text-red-400">Index data is temporarily unavailable.</p>
        ) : (
          <div className="space-y-4">
            <div className="text-center">
              <div className={`text-4xl font-bold ${color}`}>{value}</div>
              <div className={`text-lg font-semibold ${color}`}>{data.value_classification}</div>
            </div>
            <div>
              <div className="h-2 w-full rounded-full bg-gray-700">
                <div className="h-2 rounded-full bg-gradient-to-r from-red-500 via-yellow-400 to-green-500 transition-all" style={{ width: `${value}%` }} />
              </div>
              <div className="mt-1 flex justify-between text-xs text-gray-400"><span>Extreme Fear</span><span>Extreme Greed</span></div>
            </div>
            <p className="text-center text-xs text-gray-500">Alternative.me - Updated {new Date(data.timestamp).toLocaleTimeString()}</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default FearGreedIndex;
