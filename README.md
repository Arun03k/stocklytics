# Stocklytics

Stocklytics is a Next.js dashboard for exploring U.S., European and Indian equities. Its NestJS API serves quotes and historical open, high, low, close and volume data from [Yahoo Finance](https://finance.yahoo.com/), with support for [Twelve Data](https://twelvedata.com/) as a configurable provider. The watchlist supports search by ticker or company, and the dashboard pairs the closing-price chart with a table of recent candles.

## Public demo

The terminal opens at `/dashboard`. The [standalone TradingView demo](https://stocklytics-nine.vercel.app/demo) includes 24 featured stocks. Choose **Open another ticker**, select an exchange and enter a symbol to chart additional U.S., European and BSE listings. Availability and timing depend on TradingView. The demo runs without a backend service or API key. Locally, preview it at [localhost:3000/demo](http://localhost:3000/demo).

## Run the full stack

Start Docker, then run this from the project root:

```sh
docker compose up --build -d --wait
```

Open the [dashboard](http://localhost:3000). Select **AAPL** (Nasdaq, USD), **SAP.DE** (Xetra, EUR) or **RELIANCE.NS** (NSE, INR) and switch between **1D** and **1M**. Search by ticker, company, exchange or market. The **1D** chart shows hourly candles from the most recent available trading session in UTC. Daily charts use exchange session dates. The quote timestamp reflects when the provider last observed a price. Quotes can be delayed and remain at the last available price when a market is closed.

The default feed uses Yahoo Finance’s unofficial chart endpoint without a key. Availability and update frequency depend on the upstream service. For a licensed integration, copy `.env.example` to `.env` and set `TWELVE_DATA_API_KEY` to a server-side key with access to the exchanges and intervals you need. The Twelve Data public `demo` key serves AAPL only. Review the provider’s usage and display terms before hosting a public instance. [Twelve Data coverage and licensing](https://twelvedata.com/pricing)

Leave `SYMBOLS` blank for the starter watchlist or set up to 25 comma-separated tickers. Use **Find more stocks** in the local dashboard to look up listings by name or ticker. The default provider accepts U.S. tickers such as `NVDA`, German Xetra symbols such as `SIE.DE`, other supported European suffixes such as `.PA` and `.AS`, and Indian listings on NSE (`.NS`) or BSE (`.BO`). The Twelve Data demo key covers AAPL.

## Live analysis

The terminal starts in dark mode. The sun or moon button saves the theme in this browser. Switch markets to see three Yahoo Finance indices per region with the latest level, change from the previous close and a one-month sparkline. Hover over an index for its quote timestamp. Data may be delayed.

Select candles or the closing-price line and toggle RSI and MACD independently. Move the pointer across the chart or focus it and use the arrow keys to inspect one bar across all panels. The 1D view uses hourly candles and the longer views use daily candles. Earlier bars initialize Wilder's 14-period RSI and the 12/26-period EMA difference with its 9-period EMA signal. Blue shows MACD, gold shows the signal and the histogram shows their difference. Short histories display the number of closes needed.

Open [the Docker dashboard](http://localhost:3000/dashboard) and use the U.S., Europe and India buttons to switch watchlists. The standalone TradingView demo runs separately. The first Docker build downloads a pinned, quantized ONNX version of FinBERT. Inference runs on CPU inside the `risk` container.

- **News sentiment** classifies up to 12 English Google News RSS headlines from the past seven days. The service uses the selected company's name and market, filters titles, removes matching duplicates and caches results in ten-minute windows. Each link shows the publisher, date, predicted headline tone and model confidence. Names can be ambiguous and stories may discuss multiple companies. A missing feed and an empty result have distinct states.
- **Unusual activity** uses one year of daily bars and requires at least 140 completed sessions. Isolation Forest trains on earlier sessions and scores the last 20 separately. Features are daily log returns and the log of volume divided by the median of the previous 20 sessions. A ratio needs at least 15 positive past volumes. The model uses returns alone if recent ratios are missing or fewer than 90% of training ratios are available. Orange bars mark scores above the training set's 97th percentile.
- **Risk Outlook** uses up to five years of daily closes and requires at least 240. It selects a five-session volatility model on earlier validation dates and compares its error with a trailing baseline on later dates. Both price analyses exclude the UTC fetch date to avoid incomplete sessions.

FinBERT weights © MIH AI B.V., licensed for noncommercial use under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). The dashboard uses the [Xenova ONNX conversion](https://huggingface.co/Xenova/finbert) of [ProsusAI FinBERT](https://huggingface.co/ProsusAI/finbert).

Run `docker compose exec -T risk python -m unittest -v` for model, anomaly and feed tests. For local Python 3.12 development, install `risk/requirements.txt` in a virtual environment, then run `python download_model.py` and `python -m uvicorn server:app --port 8100` from `risk/`. NestJS defaults to that local port and accepts `RISK_API_URL` for a separate host.

## Historical prices in PostgreSQL

The full Compose stack runs PostgreSQL with a named volume. NestJS initializes the schema at startup. On first access or refresh, the API backfills up to a year of daily candles or five years of weekly candles. Shorter chart ranges share those stored bars. The intraday route keeps hourly candles for the latest trading session. The primary key is provider, ticker, interval and timestamp. One transaction upserts candles and updates coverage. Freshness is five minutes for hourly history and one hour for daily and weekly history. If a refresh fails, the API can return the last stored range with `stale: true` and its `fetched_at` timestamp.

A background job refreshes one year of daily candles for `HISTORY_REFRESH_SYMBOLS` once an hour by default, starting with AAPL, SAP.DE and RELIANCE.NS. Change the symbols and cadence with `HISTORY_REFRESH_INTERVAL_MINUTES` or leave the refresh list empty for on-demand ingestion only. History for additional listings is fetched when requested. Coverage is limited by the provider and account plan.

Use `docker compose down` to stop the stack. Its PostgreSQL volume persists across normal shutdowns. Use `docker compose -f docker-compose-simple.yml up --build -d --wait` for direct provider access without PostgreSQL.

## API

| Route | Returns |
| --- | --- |
| `GET /api/v1/health` | NestJS readiness, including PostgreSQL when configured |
| `GET /api/v1/stocks/` | The watchlist, optionally filtered with `?symbols=AAPL,MSFT` |
| `GET /api/v1/stocks/indices?market=US` | Regional benchmarks for US, Europe or India, with individual unavailable states |
| `GET /api/v1/stocks/:symbol` | Latest available quote, change versus the previous close, and volume |
| `GET /api/v1/stocks/search?q=siemens&market=Europe` | Yahoo Finance equity matches for a ticker or company name, with optional market filter |
| `GET /api/v1/stocks/:symbol/history?timeframe=1m` | Chronological candles. Add `&warmup=true` to include earlier bars separately when available |
| `GET /api/v1/stocks/:symbol/sentiment` | Headline links, FinBERT classifications, counts and fetch time |
| `GET /api/v1/stocks/:symbol/anomalies` | Recent activity, return and volume measurements, anomaly percentiles and flags |
| `GET /api/v1/stocks/:symbol/risk` | Five-session volatility forecast and walk-forward test results |

NestJS serves the API at [localhost:8000](http://localhost:8000/api/v1/health). Concurrent requests for the same in-process series share an upstream call. The browser checks for updated quotes and history once a minute.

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

Run `npm test` in `api-nest/` for HTTP contract tests. Set `TEST_DATABASE_URL` to a PostgreSQL test database to run the integration test. The local Compose database listens on `127.0.0.1:5433`; the integration test creates and removes an isolated schema. GitHub Actions runs it against PostgreSQL. Set `DATABASE_URL` on NestJS for persistent history when running directly.

From `frontend/`, run `npm run lint`, `npm run typecheck`, and `npm run build`. To run the browser checks against a running dashboard, install Chromium with `npx playwright install chromium` and run `npm test`. Automated tests use upstream fixtures so provider availability and credits do not affect CI.

### Archived simulator

The former FastAPI simulator, samples worker, and monitoring configuration are kept in the repo. Use `docker compose -f docker-compose.simulated.yml up --build -d --wait` to run them separately. Its API is on port 8001 and its samples remain synthetic. Stop it with the same Compose file and `down`. Add `--profile monitoring` to start Prometheus and Grafana with that stack.
