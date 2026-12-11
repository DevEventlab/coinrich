const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

/** Fetch CoinGecko data through the Supabase edge cache to avoid browser CORS and shared-IP bursts. */
export async function fetchCoinGecko<T = any>(
  endpoint: string,
  options: { params?: Record<string, string>; signal?: AbortSignal } = {},
): Promise<T> {
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    throw new Error('Supabase market-data proxy is not configured.');
  }

  const url = new URL(`${SUPABASE_URL.replace(/\/$/, '')}/functions/v1/market-data`);
  url.searchParams.set('path', endpoint.replace(/^\/+/, ''));
  for (const [key, value] of Object.entries(options.params ?? {})) url.searchParams.set(key, value);

  const response = await fetch(url, {
    signal: options.signal,
    headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
  });
  if (!response.ok) {
    let message = `CoinGecko proxy error (${response.status}).`;
    try {
      const body = await response.json();
      if (typeof body?.error === 'string') message = body.error;
    } catch {
      // Keep the status-based message for non-JSON gateway errors.
    }
    throw new Error(message);
  }
  return response.json();
}
