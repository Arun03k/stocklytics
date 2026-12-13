import { Injectable, Logger, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common';
import pg from 'pg';

export type Candle = {
  timestamp: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number | null;
};

export type History = {
  symbol: string; company_name: string; timeframe: string; data: Candle[];
  fetched_at?: string; stale?: boolean;
};
export type Series = { source: string; symbol: string; interval: string; timeframe: string };

const migration = `
  CREATE TABLE IF NOT EXISTS historical_candles (
    source text NOT NULL,
    symbol text NOT NULL,
    candle_interval text NOT NULL,
    candle_at timestamptz NOT NULL,
    open numeric NOT NULL,
    high numeric NOT NULL,
    low numeric NOT NULL,
    close numeric NOT NULL,
    volume bigint CHECK (volume >= 0),
    fetched_at timestamptz NOT NULL,
    PRIMARY KEY (source, symbol, candle_interval, candle_at),
    CHECK (low <= LEAST(open, close) AND high >= GREATEST(open, close))
  );

  CREATE TABLE IF NOT EXISTS historical_coverage (
    source text NOT NULL,
    symbol text NOT NULL,
    candle_interval text NOT NULL,
    timeframe text NOT NULL,
    company_name text NOT NULL,
    first_at timestamptz NOT NULL,
    last_at timestamptz NOT NULL,
    fetched_at timestamptz NOT NULL,
    PRIMARY KEY (source, symbol, candle_interval, timeframe),
    CHECK (first_at <= last_at)
  );
`;

function params(series: Series) {
  return [series.source, series.symbol, series.interval, series.timeframe];
}

@Injectable()
export class HistoryStore implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(HistoryStore.name);
  private readonly pool = process.env.DATABASE_URL
    ? new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 8, connectionTimeoutMillis: 5000, statement_timeout: 5000 })
    : null;
  private readonly refreshes = new Map<string, Promise<History>>();
  get enabled() { return this.pool !== null; }

  async ping() {
    await this.pool?.query('SELECT 1');
  }

  async onModuleInit() {
    this.pool?.on('error', () => this.logger.error('An idle PostgreSQL connection failed.'));
    const client = await this.pool?.connect();
    if (!client) return;
    try {
      await client.query('BEGIN');
      // Serialize schema initialization if multiple API processes start together.
      await client.query('SELECT pg_advisory_xact_lock(163500711, 1)');
      await client.query(migration);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async onApplicationShutdown() {
    await this.pool?.end();
  }

  get(series: Series, load: () => Promise<History>): Promise<History> {
    if (!this.pool) return load();
    const key = JSON.stringify(params(series));
    const existing = this.refreshes.get(key);
    if (existing) return existing;
    const pending = this.refresh(series, load).finally(() => this.refreshes.delete(key));
    this.refreshes.set(key, pending);
    return pending;
  }

  private async refresh(series: Series, load: () => Promise<History>): Promise<History> {
    const cached = await this.read(series);
    const maxAge = series.interval === '1h' ? 5 * 60_000 : 60 * 60_000;
    if (cached && Date.now() - Date.parse(cached.fetched_at) < maxAge) {
      return { ...cached, stale: false };
    }
    const started = new Date();
    let data: History;
    try {
      data = await load();
    } catch (error) {
      if (!cached) throw error;
      this.logger.warn(`Serving stored history after provider failure for ${series.symbol} ${series.timeframe}`);
      return { ...cached, stale: true };
    }
    const bars = [...new Map(data.data.map(candle => [candle.timestamp, candle])).values()];
    const history = { ...data, data: bars, fetched_at: started.toISOString(), stale: false };
    await this.write(series, history, started);
    return history;
  }

  private async read(series: Series) {
    const result = await this.pool!.query<{
      company_name: string; fetched_at: Date; timestamp: Date;
      open: number; high: number; low: number; close: number; volume: number | null;
    }>(`
      SELECT s.company_name, s.fetched_at, c.candle_at AS timestamp,
        c.open::float8, c.high::float8, c.low::float8, c.close::float8, c.volume::float8
      FROM historical_coverage s
      JOIN historical_candles c USING (source, symbol, candle_interval)
      WHERE s.source=$1 AND s.symbol=$2 AND s.candle_interval=$3 AND s.timeframe=$4
        AND c.candle_at BETWEEN s.first_at AND s.last_at
      ORDER BY c.candle_at
    `, params(series));
    const first = result.rows[0];
    if (!first) return null;
    return {
      symbol: series.symbol, company_name: first.company_name, timeframe: series.timeframe,
      fetched_at: first.fetched_at.toISOString(),
      data: result.rows.map(({ timestamp, open, high, low, close, volume }) =>
        ({ timestamp: timestamp.toISOString(), open, high, low, close, volume })),
    };
  }

  private async write(series: Series, history: History, fetchedAt: Date) {
    const client = await this.pool!.connect();
    try {
      await client.query('BEGIN');
      await client.query(`
        INSERT INTO historical_candles
          (source, symbol, candle_interval, candle_at, open, high, low, close, volume, fetched_at)
        SELECT $1, $2, $3, timestamp, open, high, low, close, volume, $4
        FROM jsonb_to_recordset($5::jsonb)
          AS b(timestamp timestamptz, open numeric, high numeric, low numeric, close numeric, volume bigint)
        ON CONFLICT (source, symbol, candle_interval, candle_at) DO UPDATE SET
          open=EXCLUDED.open, high=EXCLUDED.high, low=EXCLUDED.low, close=EXCLUDED.close,
          volume=EXCLUDED.volume, fetched_at=EXCLUDED.fetched_at
        WHERE historical_candles.fetched_at <= EXCLUDED.fetched_at
      `, [series.source, series.symbol, series.interval, fetchedAt, JSON.stringify(history.data)]);
      await client.query(`
        INSERT INTO historical_coverage
          (source, symbol, candle_interval, timeframe, company_name, first_at, last_at, fetched_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        ON CONFLICT (source, symbol, candle_interval, timeframe) DO UPDATE SET
          company_name=EXCLUDED.company_name, first_at=EXCLUDED.first_at,
          last_at=EXCLUDED.last_at, fetched_at=EXCLUDED.fetched_at
        WHERE historical_coverage.fetched_at <= EXCLUDED.fetched_at
      `, [...params(series), history.company_name, history.data[0].timestamp, history.data.at(-1)!.timestamp, fetchedAt]);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}
