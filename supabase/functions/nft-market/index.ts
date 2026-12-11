import 'jsr:@supabase/functions-js/edge-runtime.d.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-app-id',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const OPEN_SEA_API = 'https://api.opensea.io/api/v2';
const chains = new Set(['ethereum', 'base', 'polygon']);
const supportedMethods = new Set(['GET', 'POST']);
const cache = new Map<string, { body: string; expiresAt: number }>();

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function isAllowedOpenSeaRequest(method: string, path: string): boolean {
  if (method === 'GET') {
    return path === '/collections/trending'
      || path === '/collections/top'
      || path === '/drops'
      || /^\/collections\/[a-zA-Z0-9_-]+(?:\/(?:stats|floor_prices))?$/.test(path)
      || /^\/collection\/[a-zA-Z0-9_-]+\/nfts$/.test(path)
      || /^\/listings\/collection\/[a-zA-Z0-9_-]+\/(?:best|all)$/.test(path)
      || /^\/listings\/collection\/[a-zA-Z0-9_-]+\/nfts\/[a-zA-Z0-9._-]+\/best$/.test(path)
      || /^\/chain\/(?:ethereum|base|polygon)\/account\/0x[a-fA-F0-9]{40}\/nfts$/.test(path)
      || /^\/chain\/(?:ethereum|base|polygon)\/contract\/0x[a-fA-F0-9]{40}\/nfts\/[a-zA-Z0-9._-]+$/.test(path)
      || /^\/chain\/(?:ethereum|base|polygon)\/payment_token\/0x[a-fA-F0-9]{40}$/.test(path)
      || /^\/drops\/[a-zA-Z0-9_-]+$/.test(path)
      || /^\/drops\/deploy\/(?:ethereum|base|polygon)\/0x[a-fA-F0-9]{64}\/receipt$/.test(path);
  }
  if (method === 'POST') {
    return path === '/listings/fulfillment_data'
      || path === '/nfts/batch'
      || path === '/listings/actions'
      || /^\/orders\/(?:ethereum|base|polygon)\/seaport\/listings$/.test(path)
      || path === '/drops/deploy'
      || /^\/drops\/[a-zA-Z0-9_-]+\/mint$/.test(path);
  }
  return false;
}

async function proxyOpenSea(request: Request, suffix: string, apiKey: string): Promise<Response> {
  const method = request.method.toUpperCase();
  const apiPath = suffix.replace(/^\/api\/v2/, '') || '/';
  if (!supportedMethods.has(method) || !isAllowedOpenSeaRequest(method, apiPath)) {
    return json({ error: 'OpenSea request is not allowed.' }, 400);
  }
  const incomingUrl = new URL(request.url);
  if (incomingUrl.search.length > 2000) return json({ error: 'OpenSea query parameters are too large.' }, 400);

  const cacheKey = `${apiPath}?${incomingUrl.searchParams.toString()}`;
  if (method === 'GET') {
    const cached = cache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
      return new Response(cached.body, { headers: { ...corsHeaders, 'Content-Type': 'application/json', 'X-NFT-Cache': 'HIT' } });
    }
  }

  try {
    const body = method === 'POST' ? await request.text() : undefined;
    if (body && body.length > 100_000) return json({ error: 'OpenSea request body is too large.' }, 413);
    const query = incomingUrl.searchParams.toString();
    const upstreamUrl = `${OPEN_SEA_API}${apiPath}${query ? `?${query}` : ''}`;
    const upstream = await fetch(upstreamUrl, {
      method,
      headers: { Accept: 'application/json', 'x-api-key': apiKey, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body,
    });
    const responseBody = await upstream.text();
    if (!upstream.ok) {
      let message = `OpenSea returned status ${upstream.status}.`;
      try { message = JSON.parse(responseBody)?.detail ?? JSON.parse(responseBody)?.message ?? message; } catch { /* Keep the safe status-only error. */ }
      return json({ error: message }, upstream.status);
    }
    if (method === 'GET') {
      cache.set(cacheKey, { body: responseBody, expiresAt: Date.now() + (apiPath === '/collections/trending' ? 60_000 : 20_000) });
    }
    return new Response(responseBody, { headers: { ...corsHeaders, 'Content-Type': 'application/json', 'X-NFT-Cache': 'MISS' } });
  } catch {
    return json({ error: 'Could not reach OpenSea. Try again shortly.' }, 503);
  }
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const apiKey = Deno.env.get('OPENSEA_API_KEY');
  if (!apiKey) return json({ error: 'The Supabase OPENSEA_API_KEY secret is missing.' }, 503);

  const incomingUrl = new URL(request.url);
  const pathParts = incomingUrl.pathname.split('/').filter(Boolean);
  const apiV2Index = pathParts.findIndex((part, index) => part === 'api' && pathParts[index + 1] === 'v2');
  if (apiV2Index >= 0) {
    const suffix = `/${pathParts.slice(apiV2Index).join('/')}`;
    return proxyOpenSea(request, suffix, apiKey);
  }
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

  let payload: { action?: string; chain?: string; address?: string };
  try {
    payload = await request.json();
  } catch {
    return json({ error: 'Invalid request.' }, 400);
  }

  const chain = payload.chain ?? 'ethereum';
  if (!chains.has(chain)) return json({ error: 'Unsupported NFT network.' }, 400);

  let path: string;
  let cacheKey: string;
  let ttl: number;
  if (payload.action === 'trending') {
    path = `/collections/trending?timeframe=one_day&chains=${chain}&limit=30`;
    cacheKey = `trending:${chain}`;
    ttl = 5 * 60_000;
  } else if (payload.action === 'owned') {
    if (!payload.address || !/^0x[a-fA-F0-9]{40}$/.test(payload.address)) {
      return json({ error: 'Invalid wallet address.' }, 400);
    }
    path = `/chain/${chain}/account/${payload.address}/nfts?limit=50`;
    cacheKey = `owned:${chain}:${payload.address.toLowerCase()}`;
    ttl = 30_000;
  } else {
    return json({ error: 'Unknown NFT action.' }, 400);
  }

  const cached = cache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return new Response(cached.body, { headers: { ...corsHeaders, 'Content-Type': 'application/json', 'X-NFT-Cache': 'HIT' } });
  }

  try {
    const upstream = await fetch(`${OPEN_SEA_API}${path}`, { headers: { Accept: 'application/json', 'x-api-key': apiKey } });
    const body = await upstream.text();
    if (!upstream.ok) {
      return json({ error: upstream.status === 429
        ? 'OpenSea rate limit reached. Try again shortly.'
        : `OpenSea returned status ${upstream.status}.` }, upstream.status);
    }
    cache.set(cacheKey, { body, expiresAt: Date.now() + ttl });
    return new Response(body, { headers: { ...corsHeaders, 'Content-Type': 'application/json', 'X-NFT-Cache': 'MISS' } });
  } catch {
    return json({ error: 'Could not reach OpenSea. Try again shortly.' }, 503);
  }
});
