# Stocklytics

**[Open the live dashboard](https://stocklytics-nine.vercel.app/dashboard)** · [Backtest results](#backtest-results) · [Architecture](#architecture) · [Machine learning](#machine-learning) · [Run locally](#run-locally) · [API](#api)

Stocklytics is a trading terminal for US, European and Indian equities. It combines candlestick charts and nine regional indices with five-session volatility forecasts, Isolation Forest anomaly detection and FinBERT news sentiment.

[![US dashboard showing Apple candlesticks, RSI, MACD, a volatility backtest and FinBERT headlines in dark mode](docs/screenshots/us.png)](https://stocklytics-nine.vercel.app/dashboard)

| Europe · SAP SE (`SAP.DE`) | India · Reliance Industries (`RELIANCE.NS`) |
| --- | --- |
| [![European dashboard showing SAP's closing prices in light mode with DAX, FTSE 100 and CAC 40](docs/screenshots/europe.png)](docs/screenshots/europe.png) | [![Indian dashboard showing Reliance candlesticks in rupees with Nifty 50, Sensex and Nifty Bank](docs/screenshots/india.png)](docs/screenshots/india.png) |

## Explore the terminal

1. **Switch markets.** Start with Apple (`AAPL`), then select **Europe** or **India**. The watchlist, currency and three regional indices change together. Use **Find more stocks** to search outside the watchlist.
2. **Inspect a session.** Choose candles or a closing-price line. Hover over the chart or focus it and use the arrow keys to compare price, volume, RSI and MACD at the same point in time. The sun and moon controls save your theme preference.
3. **Check the forecast.** Expand **Backtest** in **Risk Outlook** to see how the selected model performed against a simple baseline. **Unusual activity** highlights atypical sessions. **News sentiment** links each classified headline to its source.

The [standalone TradingView demo](https://stocklytics-nine.vercel.app/demo) offers 24 featured stocks and a separate ticker picker. It runs without the API or model service.

## Portfolio and risk

Expand **Portfolio** above the watchlist. Select a stock, enter shares and average cost per share in its trading currency, then choose **Add holding**. Switch markets to combine up to 20 listings. Click a holding's ticker to edit its total shares or average cost. Positions persist in this browser. Only ticker symbols and the reporting currency go to the portfolio endpoint.

Choose USD, EUR or INR. Current value uses the latest available prices and Yahoo Finance FX rates via USD. Unrealized P&L converts local price gains at current FX. It excludes currency gains on invested principal, dividends, fees and taxes. This is a virtual holdings tracker with no order execution or transaction ledger.

The [risk calculations](frontend/src/lib/portfolio.ts) use one year of daily closes converted at historical FX rates. Only dates shared by all assets and required FX series before the UTC fetch date are included. A minimum of 60 returns is required. Exchange holidays can create multi-day gaps and markets close at different times.

- **Sharpe and volatility** assume daily rebalancing to current weights and 252 sessions a year. Sharpe divides mean daily excess return by sample standard deviation and multiplies by the square root of 252. Set the annual risk-free rate for your currency (default 0%). Zero variance leaves Sharpe undefined.
- **95% one-day historical VaR** multiplies portfolio value by the negative fifth percentile of returns (nearest rank, floored at zero). Losses can exceed this estimate.
- **Monte Carlo** compounds 10,000 seeded paths over 5, 20 or 60 sessions. Sampling whole portfolio returns preserves same-day co-movement but assumes independent draws over time. The band displays the 5th and 95th percentiles around the median.

To run the optional live browser test against Docker, set `LIVE_PORTFOLIO=1` in the test environment and run `npm --prefix frontend test -- portfolio.spec.ts` with Chromium installed.

## Roadmap and progress

The dashboard opens in Markets. Use the navigation bar (Sections on small screens) to switch views. Each section has a shareable URL such as `/dashboard#overview`. A gold dot marks a work-in-progress page.

| Section | Working today | Next milestone |
| --- | --- | --- |
| Overview | Regional watchlist movers and advance/decline counts | Sector heatmaps and broader market coverage |
| Markets | Three markets, nine indices, candles, RSI, MACD and saved themes | Licensed streaming feed, WebSockets and shared Redis cache |
| Portfolio | Local holdings, FX, P&L, Sharpe, VaR and 10,000 simulated paths | Transaction ledger, Sortino ratio, drawdown, correlation matrix and portfolio optimization |
| AI Insights | Forecasts, FinBERT and Isolation Forest | SHAP explanations, prediction intervals and market-specific anomaly calibration |
| Stock Screener | Work in progress | Filter by volatility, RSI, volume and sentiment |
| Backtesting | Work in progress | Compare trading strategies, benchmarks, transaction costs and drawdowns |
| AI Assistant | Research chat with linked news, model results, comparisons and portfolio risk | Semantic retrieval with pgvector and open-ended follow-ups |
| Model Performance | Per-listing forecast backtests and model selection errors | Prediction archive, cross-market leaderboard, model drift and alerts |
| Settings | Theme preferences and refresh information | Authentication, synced watchlists, currency preferences and notifications |

### AI Assistant

Open **AI Assistant** at `/dashboard#assistant`. Try “Compare AAPL and SAP.DE risk”, “Reliance news”, “What about AAPL?” or “Review my portfolio in INR”. A single named listing becomes the selection for follow-ups. For other stocks, find the listing in Markets first.

The browser matches supported questions to market API requests using rules. It formats results from the volatility models, FinBERT and Isolation Forest without a generative model or an additional API key. The chat keeps the latest 20 turns in memory until you clear it or leave the section. Only the requested symbols and reporting currency are needed by the portfolio API. Share counts, costs and question text stay in the browser. Portfolio answers default to USD and use a 0% risk-free rate for Sharpe.

### Engineering milestones

- [x] Docker Compose, PostgreSQL history, private inference, Vercel deployment and automated checks
- [x] Faster visible-tab polling, index timestamps, age labels from two minutes onward and cached fallback on partial feed failures
- [ ] Exchange calendars, freshness alerts and provider failover
- [ ] Scheduled training, MLflow experiment tracking, model registry and automated promotion gates
- [ ] Persist forecasts and score them as outcomes arrive, with Evidently drift reports
- [ ] API quotas, rate limits and integration tests across NestJS and FastAPI
- [ ] Prometheus and Grafana dashboards for latency, upstream failures and cache hit rates

## Backtest results

For Apple, Extra Trees reduced mean absolute error (MAE) by **14.0%** compared with using the trailing 20 sessions’ volatility as the forecast. Its predictions differed from realized volatility by 8.82 percentage points on average, compared with 10.26 for the baseline.

Each backtest covers **50 non-overlapping five-session periods** through **18 December 2026**. Both MAE columns use percentage points of annualized volatility. Lower is better.

| Listing · live result | Selected model | Model MAE | Baseline MAE | MAE reduction |
| --- | --- | ---: | ---: | ---: |
| [Apple · AAPL](https://stocklytics-nine.vercel.app/api/v1/stocks/AAPL/risk) | Extra Trees | 8.819 | 10.259 | 14.0% |
| [SAP · SAP.DE](https://stocklytics-nine.vercel.app/api/v1/stocks/SAP.DE/risk) | Log ridge | 15.291 | 17.835 | 14.3% |
| [Reliance · RELIANCE.NS](https://stocklytics-nine.vercel.app/api/v1/stocks/RELIANCE.NS/risk) | Log ridge | 6.874 | 8.759 | 21.5% |

Select a listing to inspect the live API response. The `backtest` array pairs each prediction with its realized outcome. Calculate the reduction as `100 × (1 − mae / baselineMae)`. Results change as new sessions arrive. These examples measure historical error for three listings and offer no guarantee of future performance.

## Architecture

![Next.js calls NestJS, which fetches provider data, optionally stores history in PostgreSQL and sends analysis requests to FastAPI. FastAPI retrieves Google News headlines.](docs/architecture.svg)

- **[Next.js and TypeScript](frontend/app/dashboard/page.tsx)** poll indices every 10 seconds, quotes every 15 seconds and chart history every minute while visible. Polls resume on return. Yahoo index and quote caches expire after 8 and 12 seconds respectively. The optional Twelve Data quote cache lasts 15 minutes. Provider timestamps show when prices were observed (IST for India, UTC elsewhere). Polling cannot eliminate upstream delays. The [indicator code](frontend/src/lib/indicators.ts) initializes RSI (14) and MACD (12, 26, 9) with earlier candles. The 1D chart uses hourly bars in UTC. Longer dashboard ranges use daily bars with exchange session dates.
- **[NestJS](api-nest/src/stocks.service.ts)** validates listings, fetches market data and exposes one public API. The forecast and anomaly routes exclude the UTC fetch date to avoid incomplete sessions. Independent requests let the chart remain usable when a news or model request fails.
- **[FastAPI](risk/server.py)** runs scikit-learn and ONNX Runtime on CPU. It caches results for repeated inputs and serializes forecast training within each process. The Vercel deployment exposes this service to the market API through a private binding.
- **[PostgreSQL](api-nest/src/history-store.ts)** stores candles and coverage metadata in the full Docker stack. With `DATABASE_URL` configured, the API shares concurrent refreshes for the same series, updates both tables in one transaction and can return cached data marked `stale` after a provider failure.

## Machine learning

### Five-session volatility forecast

[Forecast implementation](risk/forecast.py) · [Tests for look-ahead bias](risk/test_forecast.py)

The model estimates the size of price swings in either direction. A displayed value of **21.10%** means the next five sessions’ expected volatility expressed at an annual rate. It does not predict a 21.10% price move.

| Step | Method |
| --- | --- |
| Target | Compute daily log returns in percent. For the next five returns, take the square root of 252 times their mean squared value. |
| Inputs | Use up to five years of daily closes, with at least 240 required. Eight features capture trailing volatility over 5, 10, 20 and 60 sessions, returns over 1, 5 and 20 sessions, and the largest absolute daily return over 20 sessions. |
| Candidates | Compare standardized ridge regression, Extra Trees and histogram gradient boosting with the trailing 20-session volatility baseline. The three regressors learn `log1p` of the target. |
| Selection | Reserve two equal sets of up to 50 periods each. Use the earlier set to select the candidate with the lowest MAE for each listing. The baseline can win. Keep the later set for testing. |
| Walk-forward test | Split each phase into four chronological blocks. Refit at each block boundary using only outcomes already known at that point. Compare the selected model and baseline on the same later periods, then refit the winner for the latest forecast. |

### Headline sentiment

[News pipeline](risk/news.py) · [Pinned model download](risk/download_model.py)

The service filters English Google News RSS results by company, ticker and publication date. It removes duplicate titles and scores up to 12 headlines from the last seven days in one batch. The quantized **FinBERT** model assigns positive, neutral or negative labels. Results are cached in ten-minute windows.

The [US screenshot](docs/screenshots/us.png) shows a headline labeled **Neutral 79%**. That number is the model’s confidence in the headline’s tone. FinBERT sees at most 128 tokens per headline and has no access to the full article or subsequent prices.

### Unusual trading activity

[Anomaly detector](risk/anomalies.py) · [Anomaly and sentiment tests](risk/test_insights.py)

A **128-tree Isolation Forest** learns from earlier sessions and scores the most recent 20 separately. It requires at least 140 completed sessions. The inputs are daily log return and the log of volume relative to the median of the previous 20 sessions. A score above the 97th percentile of training scores triggers a flag.

In the Apple example, volume reached **3.60 times** its recent median and the session scored at the **98.1st percentile**. The flag identifies an unusual session without assigning a cause.

A volume ratio requires at least 15 positive past observations. If any recent ratio is missing or fewer than 90% of training ratios are available, the detector uses returns alone.

## Run locally

With Docker Compose installed, run the following from the repository root. The first build downloads the pinned FinBERT weights. The default configuration requires no API key.

```sh
docker compose up --build -d --wait
```

Open the [local dashboard](http://localhost:3000/dashboard) and check [API health](http://localhost:8000/api/v1/health). Stop the services with `docker compose down`. The named PostgreSQL volume persists across normal shutdowns.

For a lighter setup without PostgreSQL, use `docker compose -f docker-compose-simple.yml up --build -d --wait` instead. Stop it with `docker compose -f docker-compose-simple.yml down`.

<details>
<summary><strong>Configure data providers and history refresh</strong></summary>

Copy [`.env.example`](.env.example) to `.env` for Docker Compose overrides.

| Variable | Purpose |
| --- | --- |
| `TWELVE_DATA_API_KEY` | Optional server-side key for Twelve Data equity quotes and history. The provider’s public `demo` key covers AAPL only. |
| `SYMBOLS` | Up to 25 comma-separated watchlist tickers. Leave blank for the provider defaults. |
| `HISTORY_REFRESH_SYMBOLS` | In the full stack, refresh one year of daily candles for `AAPL,SAP.DE,RELIANCE.NS` by default. Set to an empty string for on-demand ingestion only. |
| `HISTORY_REFRESH_INTERVAL_MINUTES` | Background refresh interval, 60 minutes by default. |
| `NEXT_PUBLIC_API_URL` | Market API address for the local frontend. Defaults to `http://localhost:8000`. |
| `BACKEND_CORS_ORIGINS` | Comma-separated frontend origins allowed by NestJS. |

PostgreSQL keys each candle by provider, ticker, interval and timestamp. Hourly history stays fresh for five minutes and daily or weekly history for one hour. Shorter chart ranges share the same underlying series. The API can backfill up to five years for weekly charts and daily risk analysis.

</details>

## API

All routes use `GET`. Try the [live health check](https://stocklytics-nine.vercel.app/api/v1/health) or inspect a response locally.

```sh
curl "http://localhost:8000/api/v1/stocks/AAPL/risk"
```

| Route | Returns |
| --- | --- |
| `GET /api/v1/health` | NestJS readiness, including PostgreSQL when configured |
| `GET /api/v1/stocks/` | The watchlist, optionally filtered with `?symbols=AAPL,MSFT` |
| `GET /api/v1/stocks/portfolio?symbols=AAPL,SAP.DE,RELIANCE.NS&base=USD` | Quotes, daily closes and FX series for browser-side portfolio calculations |
| `GET /api/v1/stocks/indices?market=US` | Regional benchmarks for US, Europe or India, with individual unavailable states |
| `GET /api/v1/stocks/:symbol` | Latest available quote, change versus the previous close, and volume |
| `GET /api/v1/stocks/search?q=siemens&market=Europe` | Yahoo Finance equity matches for a ticker or company name, with optional market filter |
| `GET /api/v1/stocks/:symbol/history?timeframe=1m` | Chronological candles. Add `&warmup=true` to include earlier bars separately when available |
| `GET /api/v1/stocks/:symbol/sentiment` | Headline links, FinBERT classifications, counts and fetch time |
| `GET /api/v1/stocks/:symbol/anomalies` | Recent activity, return and volume measurements, anomaly percentiles and flags |
| `GET /api/v1/stocks/:symbol/risk` | Five-session volatility forecast and walk-forward test results |

## Development and verification

[GitHub Actions](.github/workflows/checks.yml) runs API tests against PostgreSQL, frontend lint and type checks, the Docker build, Python tests and Playwright browser tests. Controlled feed responses keep the automated tests independent of live quote availability.

<details>
<summary><strong>Run the services outside Docker</strong></summary>

Use Node.js 24.15+ in the 24 LTS line and Python 3.12. Stop any Docker services using the same ports. Run each service in its own terminal from the repository root. Activate a Python virtual environment before installing the inference dependencies.

```sh
cd risk
python -m pip install -r requirements.txt
python download_model.py
python -m uvicorn server:app --port 8100
```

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

For direct development, set variables in the process environment. NestJS uses `http://127.0.0.1:8100` for inference unless `RISK_API_URL` is set. Supply `DATABASE_URL` for persistent history.

</details>

<details>
<summary><strong>Run the test suites against the Docker stack</strong></summary>

Start the full stack first. Use Node.js 24.15+ for the JavaScript checks. To include the PostgreSQL integration test, set `TEST_DATABASE_URL` to a test database in the shell that runs the API tests. The local Compose database listens on `127.0.0.1:5433`. The test creates and removes an isolated schema.

```sh
docker compose exec -T risk python -m unittest -v
npm --prefix api-nest ci
npm --prefix api-nest test
cd frontend
npm ci
npm run lint
npm run typecheck
npm run build
npx playwright install chromium
npm test
```

</details>

### Deploy on Vercel

Leave **Root Directory** empty so Vercel reads [`vercel.json`](vercel.json) from the repository root. The web service builds from `frontend/`, the market API from `api-nest/`, and the private inference service from `risk/`. The `RISK_API_URL` binding connects the two backend services. Verify `/api/v1/health`, then open `/dashboard` and check that all three analysis panels populate.

## Copyright

© 2026 Arun Kumar. All rights reserved for the original Stocklytics code and documentation.

## Data and model credits

[Yahoo Finance](https://finance.yahoo.com/) supplies the default quotes, history and regional benchmarks through an unofficial endpoint. [Twelve Data](https://twelvedata.com/pricing) is optional for equity data. Coverage and timing depend on the provider. Quotes may be delayed or show the last available session. Review data-provider terms before redistributing market data.

FinBERT weights © MIH AI B.V., licensed for noncommercial use under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). The dashboard uses the [Xenova ONNX conversion](https://huggingface.co/Xenova/finbert) of [ProsusAI FinBERT](https://huggingface.co/ProsusAI/finbert).
