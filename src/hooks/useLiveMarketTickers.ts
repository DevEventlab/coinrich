import { useSyncExternalStore } from 'react';
import { getLiveMarketTickerSnapshot, subscribeToLiveMarketTickers } from '@/services/liveMarketTickerService';

export function useLiveMarketTickers() {
  return useSyncExternalStore(subscribeToLiveMarketTickers, getLiveMarketTickerSnapshot, getLiveMarketTickerSnapshot);
}
