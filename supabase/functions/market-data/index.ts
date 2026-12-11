import 'jsr:@supabase/functions-js/edge-runtime.d.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

type CacheEntry = { body: string; expiresAt: number; staleUntil: number };
const cache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<Response>>();
const CG_BASE = 'https://api.coingecko.com/api/v3/';
let upstreamCooldownUntil = 0;

function json(body: unknown, status = 200, extraHeaders: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json', ...extraHeaders },
  });
}

function allowedEndpoint(path: string): boolean {
  return path === 'global'
    || path === 'search/trending'
    || path === 'coins/list'
    || path === 'coins/markets'
    || path === 'simple/price'
    || /^coins\/[a-z0-9-]+\/market_chart$/.test(path);
}

function ttlFor(path: string): number {
  if (path === 'search/trending') return 5 * 60_000;
  if (path === 'coins/list') return 24 * 60 * 60_000;
  if (path.endsWith('/market_chart')) return 5 * 60_000;
  if (path === 'global' || path === 'simple/price') return 60_000;
  return 60_000;
}

async function getCoinGecko(path: string, query: string): Promise<Response> {
  const key = `${path}?${query}`;
  const now = Date.now();
  const cached = cache.get(key);
  if (cached && now < cached.expiresAt) {
    return new Response(cached.body, { headers: { ...corsHeaders, 'Content-Type': 'application/json', 'X-Market-Cache': 'HIT' } });
  }

  const pending = inFlight.get(key);
  if (pending) return pending;

  if (now < upstreamCooldownUntil) {
    if (cached && now < cached.staleUntil) {
      return new Response(cached.body, {
        headers: { ...corsHeaders, 'Content-Type': 'application/json', 'X-Market-Cache': 'STALE', 'Warning': '110 - "Serving stale market data"' },
      });
    }
    return json({ error: 'CoinGecko limite temporairement les requêtes. Les données actualisées seront de nouveau disponibles bientôt.' }, 429, {
      'Retry-After': String(Math.max(1, Math.ceil((upstreamCooldownUntil - now) / 1000))),
    });
  }

  const request = (async () => {
    const headers = new Headers({ Accept: 'application/json' });
    const apiKey = Deno.env.get('COINGECKO_API_KEY');
    if (apiKey) headers.set('x-cg-demo-api-key', apiKey);
    const upstreamUrl = `${CG_BASE}${path}${query ? `?${query}` : ''}`;
    try {
      const upstream = await fetch(upstreamUrl, { headers });
      if (!upstream.ok) {
        if (upstream.status === 429) {
          const retryAfter = Number(upstream.headers.get('retry-after'));
          upstreamCooldownUntil = now + (Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter, 300) * 1000 : 30_000);
        }
        if (cached && now < cached.staleUntil && (upstream.status === 429 || upstream.status >= 500)) {
          return new Response(cached.body, {
            headers: { ...corsHeaders, 'Content-Type': 'application/json', 'X-Market-Cache': 'STALE', 'Warning': '110 - "Serving stale market data"' },
          });
        }
        return json({ error: upstream.status === 429
          ? 'CoinGecko limite temporairement les requêtes. Réessayez dans quelques instants.'
          : `CoinGecko a répondu avec le statut ${upstream.status}.` }, upstream.status, {
          ...(upstream.headers.get('retry-after') ? { 'Retry-After': upstream.headers.get('retry-after')! } : {}),
        });
      }
      const body = await upstream.text();
      const ttl = ttlFor(path);
      cache.set(key, { body, expiresAt: now + ttl, staleUntil: now + ttl + 30 * 60_000 });
      return new Response(body, { headers: { ...corsHeaders, 'Content-Type': 'application/json', 'X-Market-Cache': 'MISS' } });
    } catch {
      if (cached && now < cached.staleUntil) {
        return new Response(cached.body, {
          headers: { ...corsHeaders, 'Content-Type': 'application/json', 'X-Market-Cache': 'STALE', 'Warning': '110 - "Serving stale market data"' },
        });
      }
      return json({ error: 'Impossible de joindre CoinGecko pour le moment.' }, 503);
    }
  })();

  inFlight.set(key, request);
  try { return await request; } finally { inFlight.delete(key); }
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'GET') return json({ error: 'Méthode non autorisée.' }, 405);

  const url = new URL(request.url);
  const path = url.searchParams.get('path') ?? '';
  if (!allowedEndpoint(path)) return json({ error: 'Endpoint CoinGecko non autorisé.' }, 400);

  if (url.search.length > 1500) return json({ error: 'Paramètres CoinGecko trop volumineux.' }, 400);

  url.searchParams.delete('path');
  const params = new URLSearchParams(url.searchParams);
  params.sort();
  return getCoinGecko(path, params.toString());
});
