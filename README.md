# Welcome to CryptoTracker

This project is for a front-end dashboard.

## Live market data

- CoinGecko supplies global market statistics, rankings, historical charts, trending assets, and fallback prices.
- Binance, Coinbase Exchange, and Kraken public WebSocket feeds supply live ticker updates for supported major assets in Market, Dashboard, and Screener. These public market-data feeds do not require exchange account API keys; the interface falls back to CoinGecko if a stream is unavailable or stale.
- Binance prices are quoted in USDT; Coinbase and Kraken prices are quoted in USD. Market capitalization and global statistics remain sourced from CoinGecko.
- No exchange account is connected and no order is placed. Do not add Binance account secrets to frontend environment variables.
- CoinGecko's public API may throttle requests. If the project later uses a paid CoinGecko plan, proxy its key through a server-side function rather than exposing it in a `VITE_` variable.

Provider references: [Binance Spot WebSocket streams](https://developers.binance.com/docs/binance-spot-api-docs/web-socket-streams), [Coinbase Exchange WebSocket ticker](https://docs.cdp.coinbase.com/exchange/websocket-feed/channels#ticker-channel), and [Kraken WebSocket v2 ticker](https://docs.kraken.com/api/docs/websocket-v2/ticker).

## How can I run this code?

**Use your preferred IDE**

If you want to work locally using your own IDE, you can clone this repo and push changes.

The only requirement is having Node.js installed - [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating)

Follow these steps:

```sh
# Step 1: Clone the repository using the project's Git URL.
git clone <GIT_URL>

# Step 2: Navigate to the project directory.
cd <PROJECT_NAME>

# Step 3: Install the necessary dependencies.
npm i

# Step 4: Start the development server with auto-reloading and an instant preview.
npm run dev
#You can view the dashboard on localhost:8080.
```

## What technologies are used for this project?

This project is built with:

- Vite
- TypeScript
- React
- shadcn-ui
- Tailwind CSS
