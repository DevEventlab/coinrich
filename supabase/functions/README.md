# Tuffy AI setup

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
