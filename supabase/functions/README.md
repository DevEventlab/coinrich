# Tuffy AI setup

The `/chat` page calls the `tuffy-chat` Supabase Edge Function. The function fetches a fresh CoinGecko market snapshot and sends it, together with the recent conversation, to OpenAI's Responses API. Provider credentials stay in Supabase Function secrets and are never bundled into the browser.

## Deploy

1. Create an OpenAI API key in the OpenAI developer platform.
2. In a terminal at the repository root, install the project-scoped [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started?platform=npx&queryGroups=platform) and authenticate:

   ```powershell
   npm install --save-dev supabase
   npx supabase login
   ```

3. Add the key as a server-side secret in the Supabase Dashboard under **Edge Functions → Secrets**, then deploy the function to the same project used by the app:

   ```powershell
   npx supabase functions deploy tuffy-chat --project-ref nuincdeizywascuzjgkr
   ```

4. Keep Edge Function JWT verification enabled. Supabase must have the app's Clerk third-party authentication integration configured so it accepts the Clerk session token sent by the browser.

The model defaults to `gpt-6-luna`; `OPENAI_MODEL` can select another model available to the OpenAI project. Never put `OPENAI_API_KEY` in `.env`, a `VITE_` variable, or frontend code.

The function is read-only: it provides market context and answers questions, but cannot access private portfolio rows or submit wallet transactions. Its live market context currently covers global market indicators and the top 10 coins from CoinGecko.
