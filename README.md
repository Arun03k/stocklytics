# Stocklytics

Stocklytics is a Next.js dashboard for exploring U.S., European and Indian equities. Its NestJS API serves quotes and historical open, high, low, close and volume data from [Yahoo Finance](https://finance.yahoo.com/), with support for [Twelve Data](https://twelvedata.com/) as a configurable provider. The watchlist supports search by ticker or company, and the dashboard pairs the closing-price chart with a table of recent candles.

## Public demo

The Next.js frontend includes a standalone recruiter demo with TradingView charts for Nasdaq, Xetra and BSE. It works without a backend service or API key. To deploy it on Vercel Hobby, import this repository using the Next.js preset and set the root directory to `frontend`. Keep Vercel system environment variables enabled so the site root opens the demo. Locally, preview it at [localhost:3000/demo](http://localhost:3000/demo).


## Run the full stack

Start Docker, then run this from the project root:

```sh
docker compose up --build -d --wait
```

Open the [dashboard](http://localhost:3000). Select **AAPL** (Nasdaq, USD), **SAP.DE** (Xetra, EUR) or **RELIANCE.NS** (NSE, INR) and switch between **1D** and **1M**. Search by ticker, company, exchange or market. The **1D** chart shows hourly candles from the most recent available trading session in UTC. Daily charts use exchange session dates. The quote timestamp reflects when the provider last observed a price. Quotes can be delayed and remain at the last available price when a market is closed.

The default feed uses Yahoo Finance’s unofficial chart endpoint without a key. Availability and update frequency depend on the upstream service. For a licensed integration, copy `.env.example` to `.env` and set `TWELVE_DATA_API_KEY` to a server-side key with access to the exchanges and intervals you need. The Twelve Data public `demo` key serves AAPL only. Review the provider’s usage and display terms before hosting a public instance. [Twelve Data coverage and licensing](https://twelvedata.com/pricing)

Leave `SYMBOLS` blank to include all configured listings or set a comma-separated subset of `AAPL,GOOGL,MSFT,TSLA,AMZN,SAP.DE,RELIANCE.NS`. Re-run the startup command after editing the configuration.


Use `docker compose down` to stop the demo.

## API

| Route | Returns |
| --- | --- |
| `GET /api/v1/health` | NestJS process status |
| `GET /api/v1/stocks/` | The watchlist, optionally filtered with `?symbols=AAPL,MSFT` |
| `GET /api/v1/stocks/:symbol` | Latest available quote, change versus the previous close, and volume |
| `GET /api/v1/stocks/:symbol/history?timeframe=1m` | Chronological candles for the requested range |

NestJS serves the API at [localhost:8000](http://localhost:8000/api/v1/health). The server caches Yahoo Finance quotes for five minutes and longer-range history for 15 minutes. Twelve Data quotes are cached for 15 minutes and history for one hour. Concurrent requests for the same data share the upstream call. The browser checks the API once a minute and keeps the last successful response during a temporary outage. Missing provider metrics are omitted or displayed as unavailable.

## Develop and test

Use Node.js 24.15 or later in the Node 24 LTS line. In separate terminals:

```sh
cd api-nest
npm ci
npm run start:dev
```

```sh
cd frontend
npm ci
npm run dev
```

For direct development, leave `TWELVE_DATA_API_KEY` unset for the default feed or set a Twelve Data key in the NestJS process environment. The root `.env` is read by Docker Compose. Stop the Docker demo first if it is using the development ports.

Run `npm test` in `api-nest/` for the HTTP contract tests. From `frontend/`, run `npm run lint`, `npm run typecheck`, and `npm run build`. To run the browser checks against a running dashboard, install Chromium with `npx playwright install chromium` and run `npm test`. The automated tests use fixtures so provider availability and credits do not affect CI.

### Archived simulator

The former FastAPI simulator, samples worker, and monitoring configuration are kept in the repo. Use `docker compose -f docker-compose.simulated.yml up --build -d --wait` to run them separately. Its API is on port 8001 and its samples remain synthetic. Stop it with the same Compose file and `down`. Add `--profile monitoring` to start Prometheus and Grafana with that stack.
