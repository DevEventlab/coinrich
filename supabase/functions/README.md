# Tuffy AI setup

## OpenSea NFT market

The `/nft` page uses the official OpenSea SDK through the `nft-market` Supabase Edge Function for live collection listings and prices, wallet holdings, purchases, listings for sale, drop mints, and collection contract deployment. OpenSea API credentials stay in Supabase Function secrets and are never sent to the browser. The function only proxies the read and transaction-preparation endpoints the page needs. Creating a collection deploys its SeaDrop contract; uploading NFT media/metadata and configuring or publishing its drop continues in OpenSea Studio.

Create a production API key in the [OpenSea Developer settings](https://opensea.io/settings/developer), then set it as a server-side secret and deploy the function to the app's Supabase project:

```powershell
npx supabase secrets set OPENSEA_API_KEY=VOTRE_CLE --project-ref nuincdeizywascuzjgkr
npx supabase functions deploy nft-market --no-verify-jwt --project-ref nuincdeizywascuzjgkr
```

After updating the OpenSea function code, redeploy it with the same command. The Vite app must also be rebuilt and deployed to publish frontend changes.

OpenSea also offers an instant free-tier API key, but it expires after seven days; use a production key for this application. Until `OPENSEA_API_KEY` is configured and the function is deployed, the NFT page reports that live data is unavailable rather than showing placeholder assets.

## CoinGecko market-data proxy

Browser requests for CoinGecko data go through the `market-data` Supabase Edge Function. It caches identical requests, joins concurrent requests, serves recent cached data during temporary CoinGecko rate limits, and returns CORS-enabled errors to the app. This avoids exposing a CoinGecko key in the browser and reduces duplicated calls across the Market, Dashboard, Screener, chart, and portfolio.

Deploy it once to the same Supabase project as the app:

```powershell
npx supabase functions deploy market-data --no-verify-jwt --project-ref nuincdeizywascuzjgkr
```

The function uses CoinGecko's public API when no key is configured. If you have a CoinGecko Demo API key, store it as a server-side Supabase secret to raise the applicable quota; never add it to `.env` or a `VITE_` variable:

```powershell
npx supabase secrets set COINGECKO_API_KEY=VOTRE_CLE --project-ref nuincdeizywascuzjgkr
```

The cache is held in Edge Function memory, so Supabase may maintain separate caches on separate function instances. Public or Demo access can still be rate-limited; the function serves a cached response for up to 30 minutes during upstream 429/server errors when that exact request has a cached result.

The `/chat` page calls the `tuffy-chat` Supabase Edge Function. The function fetches a fresh CoinGecko market snapshot and sends it, together with the recent conversation, to OpenAI's Responses API. Provider credentials stay in Supabase Function secrets and are never bundled into the browser.

## Deploy

1. Create an OpenAI API key in the OpenAI developer platform.
2. In a terminal at the repository root, install the project-scoped [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started?platform=npx&queryGroups=platform) and authenticate:

   ```powershell
   npm install --save-dev supabase
   npx supabase login
   ```

3. In the Supabase Dashboard under **Edge Functions → Secrets**, add `OPENAI_API_KEY` and `CLERK_PUBLISHABLE_KEY`. Set the latter to the same publishable key as `VITE_CLERK_PUBLISHABLE_KEY` in the local `.env`. `OPENAI_MODEL` is optional; it defaults to `gpt-6-luna`.
4. Deploy the function to the same project used by the app. The Supabase gateway check is disabled only for this endpoint because it rejects Clerk's asymmetric JWT; the function verifies the signature, issuer, expiry, authenticated role, and authorized party itself:

   ```powershell
   npx supabase functions deploy tuffy-chat --no-verify-jwt --project-ref nuincdeizywascuzjgkr
   ```

The model defaults to `gpt-6-luna`; `OPENAI_MODEL` can select another model available to the OpenAI project. Never put `OPENAI_API_KEY` in `.env`, a `VITE_` variable, or frontend code.

The function is read-only: it provides market context and answers questions, but cannot access private portfolio rows or submit wallet transactions. Its live market context currently covers global market indicators and the top 10 coins from CoinGecko.
