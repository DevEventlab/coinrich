import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createRemoteJWKSet, jwtVerify } from 'npm:jose@6.2.18';

type ChatMessage = { role: 'user' | 'assistant'; content: string };

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface LiveMarketSnapshot {
  source: 'CoinGecko';
  retrievedAt: string;
  market: Record<string, unknown>;
  topCoins: Array<Record<string, unknown>>;
}

let marketCache: { timestamp: number; snapshot: LiveMarketSnapshot } | null = null;
const requestTimesByUser = new Map<string, number[]>();
let clerkJwks: ReturnType<typeof createRemoteJWKSet> | null = null;
let clerkIssuer: string | null = null;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function getClerkIssuer(): string {
  const publishableKey = Deno.env.get('CLERK_PUBLISHABLE_KEY');
  const match = publishableKey?.match(/^pk_(?:test|live)_(.+)$/);
  if (!match) throw new Error('CLERK_PUBLISHABLE_KEY is missing or invalid.');

  const encodedDomain = match[1].replace(/-/g, '+').replace(/_/g, '/');
  const paddedDomain = encodedDomain.padEnd(Math.ceil(encodedDomain.length / 4) * 4, '=');
  const frontendApi = atob(paddedDomain).replace(/\$$/, '').toLowerCase();
  if (!/^[a-z0-9.-]+$/.test(frontendApi)) throw new Error('Clerk Frontend API domain is invalid.');
  return `https://${frontendApi}`;
}

async function verifyClerkSession(token: string, origin: string | null): Promise<string | null> {
  const issuer = clerkIssuer ?? getClerkIssuer();
  if (!clerkJwks || clerkIssuer !== issuer) {
    clerkIssuer = issuer;
    clerkJwks = createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`));
  }

  const { payload } = await jwtVerify(token, clerkJwks, {
    issuer,
    algorithms: ['RS256'],
  });
  if (payload.role !== 'authenticated' || typeof payload.sub !== 'string') return null;
  if (typeof payload.azp === 'string' && origin && payload.azp !== origin) return null;
  return payload.sub;
}

async function getLiveMarketSnapshot(): Promise<LiveMarketSnapshot> {
  if (marketCache && Date.now() - marketCache.timestamp < 60_000) return marketCache.snapshot;

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseKey = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY');
  if (!supabaseUrl || !supabaseKey) throw new Error('The live market data service is not configured.');

  const proxyUrl = `${supabaseUrl.replace(/\/$/, '')}/functions/v1/market-data`;
  const headers = { apikey: supabaseKey };
  const [globalResponse, coinsResponse] = await Promise.all([
    fetch(`${proxyUrl}?path=global`, { headers }),
    fetch(`${proxyUrl}?path=coins%2Fmarkets&vs_currency=usd&order=market_cap_desc&per_page=10&page=1&sparkline=false&price_change_percentage=24h`, { headers }),
  ]);

  if (!globalResponse.ok || !coinsResponse.ok) {
    throw new Error('Live market data is temporarily unavailable. Please try again shortly.');
  }

  const [globalPayload, coins] = await Promise.all([globalResponse.json(), coinsResponse.json()]);
  const globalData = globalPayload?.data;
  if (!globalData || !Array.isArray(coins)) throw new Error('CoinGecko returned invalid market data.');

  const snapshot: LiveMarketSnapshot = {
    source: 'CoinGecko',
    retrievedAt: new Date().toISOString(),
    market: {
      totalMarketCapUsd: globalData.total_market_cap?.usd,
      totalVolume24hUsd: globalData.total_volume?.usd,
      marketCapChange24hPercent: globalData.market_cap_change_percentage_24h_usd,
      bitcoinDominancePercent: globalData.market_cap_percentage?.btc,
      activeCryptocurrencies: globalData.active_cryptocurrencies,
    },
    topCoins: coins.map((coin: Record<string, unknown>) => ({
      rank: coin.market_cap_rank,
      name: coin.name,
      symbol: coin.symbol,
      priceUsd: coin.current_price,
      change24hPercent: coin.price_change_percentage_24h,
      marketCapUsd: coin.market_cap,
    })),
  };

  marketCache = { timestamp: Date.now(), snapshot };
  return snapshot;
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

  // Supabase's gateway cannot validate this Clerk asymmetric JWT, so this function
  // verifies its signature, issuer, expiry, role, and authorized party with Clerk JWKS.
  const authorization = request.headers.get('Authorization') ?? '';
  if (!authorization.startsWith('Bearer ')) {
    return json({ error: 'Authentication required. Sign in and try again.' }, 401);
  }
  let subject: string | null;
  try {
    subject = await verifyClerkSession(authorization.slice('Bearer '.length), request.headers.get('origin'));
  } catch (error) {
    console.error('Clerk session verification failed:', error);
    return json({ error: 'Your sign-in session is invalid or expired. Sign in again and retry.' }, 401);
  }
  if (!subject) return json({ error: 'Your user session is invalid. Sign in again and retry.' }, 401);

  // Best-effort per function instance throttle to curb rapid accidental repeats.
  const now = Date.now();
  for (const [userId, times] of requestTimesByUser) {
    if (times.every((time) => now - time >= 60_000)) requestTimesByUser.delete(userId);
  }
  const recentRequests = (requestTimesByUser.get(subject) ?? []).filter((time) => now - time < 60_000);
  if (recentRequests.length >= 10) {
    return json({ error: 'Tuffy AI has reached its request limit. Please try again in a minute.' }, 429);
  }
  recentRequests.push(now);
  requestTimesByUser.set(subject, recentRequests);

  const apiKey = Deno.env.get('OPENAI_API_KEY');
  if (!apiKey) return json({ error: 'Tuffy AI is not configured on the server. Add the OPENAI_API_KEY Supabase secret.' }, 503);

  let messages: ChatMessage[];
  try {
    const body = await request.json();
    if (!Array.isArray(body?.messages)) return json({ error: 'Invalid message format.' }, 400);
    messages = body.messages.slice(-12);
    if (messages.length === 0 || messages.some((message) =>
      !message || !['user', 'assistant'].includes(message.role)
      || typeof message.content !== 'string' || message.content.length > 2_000
    )) {
      return json({ error: 'The conversation is invalid or too long.' }, 400);
    }
    if (messages[messages.length - 1].role !== 'user') {
      return json({ error: 'The last message must be a user question.' }, 400);
    }
  } catch {
    return json({ error: 'Could not read the request.' }, 400);
  }

  try {
    const market = await getLiveMarketSnapshot();
    const model = Deno.env.get('OPENAI_MODEL') || 'gpt-6-luna';
    const systemPrompt = [
      'You are Tuffy AI, a careful educational assistant specializing in cryptocurrency.',
      'Always reply in English. Be clear, concise, and cautious.',
      'Use the CoinGecko context below for questions about prices and market conditions.',
      'Prices are snapshots, not guaranteed quotes. If an asset or fact is not in the context, say you cannot verify it live.',
      'Never invent prices, news, or market movements. Do not claim to have accessed the user’s private portfolio.',
      'Do not present a prediction or buy/sell recommendation as certain. Briefly state the risks when the user asks for a financial decision.',
      `Market context (JSON, source: CoinGecko, retrieved at ${market.retrievedAt}): ${JSON.stringify(market)}`,
    ].join('\n\n');

    const openAiResponse = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        instructions: systemPrompt,
        input: messages.map((message) => ({ role: message.role, content: message.content })),
        max_output_tokens: 500,
        reasoning: { effort: 'low' },
        store: false,
      }),
    });

    if (!openAiResponse.ok) {
      const status = openAiResponse.status === 429 ? 429 : 502;
      const responseText = await openAiResponse.text();
      console.error('OpenAI request failed:', openAiResponse.status, responseText);
      let providerError: { code?: string; type?: string } = {};
      try { providerError = JSON.parse(responseText)?.error ?? {}; } catch { /* Keep the generic provider error. */ }
      if (openAiResponse.status === 429) {
        const code = providerError.code ?? providerError.type;
        const error = code === 'credit_balance_exhausted' || code === 'insufficient_quota'
          ? 'Tuffy AI is out of OpenAI API credits. Add credits to the OpenAI account that owns the API key stored as OPENAI_API_KEY in Supabase.'
          : 'Tuffy AI is temporarily rate-limited. Please try again shortly.';
        return json({ error }, 429);
      }
      if (openAiResponse.status === 401) {
        return json({ error: 'OpenAI rejected the configured API key. Check the OPENAI_API_KEY Supabase secret.' }, 502);
      }
      return json({ error: 'The AI service encountered an error. Please try again later.' }, status);
    }

    const result = await openAiResponse.json();
    const reply = (result.output ?? [])
      .flatMap((item: { content?: Array<{ type?: string; text?: string }> }) => item.content ?? [])
      .filter((item: { type?: string }) => item.type === 'output_text')
      .map((item: { text?: string }) => item.text ?? '')
      .join('\n')
      .trim();

    if (!reply) return json({ error: 'Tuffy AI returned an empty response. Please try again.' }, 502);
    return json({ reply, source: 'CoinGecko', marketUpdatedAt: market.retrievedAt });
  } catch (error) {
    console.error('Tuffy chat error:', error);
    return json({ error: error instanceof Error ? error.message : 'Tuffy AI could not generate a response.' }, 503);
  }
});
