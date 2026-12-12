# Stocklytics

Stocklytics is a full-stack dashboard for exploring a simulated equity market. Follow five stocks on a searchable watchlist, switch between hourly and daily candles, and inspect how price and volume change over time. The feed runs continuously in UTC and requires no market-data account or API key.

The dashboard currently uses the FastAPI demo. The [NestJS starter](#nestjs-starter) gives the TypeScript backend a place to grow alongside it.

![Stocklytics dashboard showing the Microsoft watchlist selection, one month of simulated closing prices and the five most recent candles](docs/dashboard.png)

## Run the demo

With Docker and Docker Compose running, open a terminal in the project root and run:

```sh
docker compose up --build -d --wait
```

Open the [dashboard](http://localhost:3000). Search for **Microsoft**, select **MSFT**, and switch from **1M** to **1D**. The chart and the recent-candles table switch together. Quotes refresh every five seconds. To inspect what the worker has persisted so far, open the [latest recorded MSFT samples](http://localhost:8000/api/v1/stocks/MSFT/samples?limit=5).

Stop the stack with `docker compose down`. PostgreSQL keeps the samples in a named volume between runs. The default configuration binds the dashboard and API to the local machine.

## How it works

| Component | Responsibility |
| --- | --- |
| Next.js, TypeScript and Recharts | Render the watchlist, closing-price chart and candle table. The dashboard polls the REST API and retains the last quote during a feed interruption. |
| FastAPI | Serve typed quotes and price history over HTTP. A separate WebSocket endpoint streams the watchlist to clients that prefer push updates. |
| Redis | Cache quotes by symbol and five-second feed timestamp so clients requesting the same quote can reuse it. |
| Python worker and PostgreSQL | Record a snapshot for each configured symbol. A composite primary key and conflict-safe inserts make repeated writes for the same tick idempotent. |

The simulator derives each price from its symbol and UTC timestamp. This makes historical charts available on the first run. Candles summarize 25 sampled prices per interval, while the samples endpoint returns only observations the worker actually recorded. The simulator runs through weekends and outside exchange hours.

Explore the [interactive API reference](http://localhost:8000/docs), [API health](http://localhost:8000/api/v1/health) and [Prometheus metrics](http://localhost:8000/metrics). WebSocket clients can connect to `ws://localhost:8000/api/v1/ws/stocks`.

## Configuration

Defaults work as supplied. To customize the Compose setup, copy `.env.example` to `.env` in the project root. Set `SYMBOLS` to a comma-separated subset of AAPL, GOOGL, MSFT, TSLA and AMZN. Set `INGESTION_INTERVAL_SECONDS` to change how often the worker records a snapshot. Re-run the startup command after editing the file.

For an API and dashboard backed by SQLite, stop the full stack and run `docker compose -f docker-compose-simple.yml up --build -d --wait`. This smaller setup generates the same quotes and charts. Its recorded-samples endpoint stays empty because it runs without a worker. Stop it with `docker compose -f docker-compose-simple.yml down` before switching back.

To add monitoring to the full stack, run `docker compose --profile monitoring up -d --wait`. [Prometheus](http://localhost:9090) scrapes the API every 15 seconds. [Grafana](http://localhost:3001) includes the Prometheus data source. Stop these services with `docker compose --profile monitoring down`.

## Development and checks

For local development, use Python 3.12 with uv and Node.js 22.12 or later. Run the following in one terminal from the project root:

```sh
uv run --project backend --locked uvicorn app.main:app --app-dir backend --reload
```

In a second terminal:

```sh
cd frontend
npm ci
npm run dev
```

The local API uses SQLite by default. Stop any Compose stack using ports 3000 and 8000 before starting the development servers.

Run the backend tests from the project root:

```sh
uv run --project backend --locked --extra test pytest backend/tests
```

Run the frontend checks from `frontend/`. The browser tests expect a running dashboard and API on their default ports and the default watchlist.

```sh
npm ci
npm run lint
npm run typecheck
npm run build
npx playwright install chromium
npm test
```

GitHub Actions runs the backend and frontend checks on pushes and pull requests, builds the full Compose stack, tests the reviewer workflow and checks for a persisted quote. [Workflow configuration](.github/workflows/checks.yml)

## NestJS starter

Use Node.js 24.15 or later in the Node 24 LTS line. In a separate terminal, run:

```sh
cd api-nest
npm ci
npm run start:dev
```

Open the [NestJS health endpoint](http://127.0.0.1:8001/api/v1/health). The starter listens on port 8001 so it can run alongside the demo API on port 8000. Run `npm test` to compile the starter and exercise its health endpoint over HTTP.

The existing FastAPI OpenAPI schema and backend tests describe the market API contract. Start with a NestJS stocks module for quotes and history. Once those routes return the same payloads, point the dashboard at NestJS. PostgreSQL samples, Redis caching and the WebSocket stream belong to later migration steps.
