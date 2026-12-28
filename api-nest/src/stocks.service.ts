import { BadGatewayException, BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { numeric, record, TwelveData } from './twelve-data.js';
import { benchmarks, companies, listing } from './markets.js';
import { YahooFinance } from './yahoo-finance.js';
import { HistoryStore, type Candle, type History } from './history-store.js';

const dailyRanges = { '5d': 5, '1w': 7, '1m': 30, '3m': 90, '6m': 180, y: 365 };
const weeklyRanges = { '2y': 104, '5y': 260 };
type Timeframe = '1d' | keyof typeof dailyRanges | keyof typeof weeklyRanges;
type Backfill = '1d' | 'y' | '5y' | 'risk' | 'hourly';
const backfills = {
  hourly: { interval: '1h', yahooRange: '1mo', yahooInterval: '1h', outputsize: '180' },
  risk: { interval: '1day', yahooRange: '5y', yahooInterval: '1d', outputsize: '1260' },
  '1d': { interval: '1h', yahooRange: '5d', yahooInterval: '1h', outputsize: '24' },
  y: { interval: '1day', yahooRange: '1y', yahooInterval: '1d', outputsize: '366' },
  '5y': { interval: '1week', yahooRange: '5y', yahooInterval: '1wk', outputsize: '260' },
} as const;
const day = 86_400_000;

function hourlyBars(candles: Candle[]) {
  const bars: Candle[] = [];
  for (const candle of candles) {
    const previous = bars.at(-1);
    // Yahoo can append a quote-only point inside the final hour of a session.
    const flat = candle.open === candle.close && candle.high === candle.close && candle.low === candle.close;
    if (previous && flat && candle.volume === 0 &&
        Date.parse(candle.timestamp) - Date.parse(previous.timestamp) < 3_600_000) {
      bars[bars.length - 1] = {
        ...previous, close: candle.close,
        high: Math.max(previous.high, candle.close), low: Math.min(previous.low, candle.close),
      };
    } else {
      bars.push(candle);
    }
  }
  return bars;
}

export function isTimeframe(value: unknown): value is Timeframe {
  return typeof value === 'string' &&
    (value === '1d' || Object.hasOwn(dailyRanges, value) || Object.hasOwn(weeklyRanges, value));
}

@Injectable()
export class StocksService {
  private readonly logger = new Logger(StocksService.name);
  private readonly watchlist: string[];
  private readonly useTwelveData = Boolean(process.env.TWELVE_DATA_API_KEY?.trim());

  constructor(private readonly provider: TwelveData, private readonly yahoo: YahooFinance, private readonly store: HistoryStore) {
    const demo = this.useTwelveData && provider.demo;
    const configured = process.env.SYMBOLS?.trim() || (demo ? 'AAPL' : Object.keys(companies).join(','));
    const symbols = [...new Set(configured.split(',').map(symbol => symbol.trim().toUpperCase()).filter(Boolean))];
    if (!symbols.length || symbols.length > 25) throw new Error('SYMBOLS must have between 1 and 25 tickers.');
    this.watchlist = symbols.map(symbol => this.tracked(symbol));
  }

  async list(symbols?: string) {
    const requested = symbols === undefined ? this.watchlist : symbols.split(',');
    if (requested.length > 25) throw new BadRequestException('Request at most 25 symbols at a time.');
    const quotes = [...new Set(requested.map(symbol => this.tracked(symbol)))].map(symbol => this.quote(symbol));
    if (symbols !== undefined) return Promise.all(quotes);
    const results = await Promise.allSettled(quotes);
    const available = results.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
    return available.length ? available : quotes[0];
  }

  async portfolio(symbols: string[], base: string) {
    const stocks = symbols.map(symbol => this.tracked(symbol));
    const currencies = new Set(stocks.map(symbol => listing(symbol)!.currency));
    if (currencies.size === 1 && currencies.has(base)) currencies.clear();
    else currencies.add(base);
    currencies.delete('USD');
    const fx = await Promise.all([...currencies].map(async currency => {
      const { meta, candles } = await this.yahoo.chart('USD' + currency + '=X', '1y', '1d');
      const rate = numeric(meta.regularMarketPrice);
      if (rate <= 0) throw new BadGatewayException('Exchange rate unavailable.');
      return { currency, rate, updated: new Date(numeric(meta.regularMarketTime) * 1000).toISOString(),
        closes: Object.fromEntries(candles.map(c => [c.session, c.close])) };
    }));
    const assets = await Promise.all(stocks.map(async symbol => {
      const [quote, history] = await Promise.all([this.quote(symbol), this.history(symbol, 'y')]);
      if (quote.latest_price <= 0) throw new BadGatewayException('Price unavailable.');
      return { quote, stale: history.stale ?? false,
        closes: Object.fromEntries(history.data.map(c => [c.timestamp.slice(0, 10), c.close])) };
    }));
    return { assets, fx, base, cutoff: new Date().toISOString().slice(0, 10) };
  }

  async indices(market: keyof typeof benchmarks) {
    const items = benchmarks[market];
    const results = await Promise.allSettled(items.map(async ({ symbol, name }) => {
      const { meta, candles, dateFor } = await this.yahoo.chart(symbol, '1mo', '1d');
      const level = numeric(meta.regularMarketPrice);
      const asOf = new Date(numeric(meta.regularMarketTime) * 1000);
      const session = dateFor(asOf);
      const closes = candles.filter(c => c.session < session).map(c => c.close);
      const previous = closes.at(-1);
      if (!previous || previous < 0 || level <= 0) throw new BadGatewayException('Index unavailable.');
      return { symbol, name, level, changePercent: 100 * (level / previous - 1),
        asOf: asOf.toISOString(), closes: [...closes, level] };
    }));
    return results.map((result, i) => result.status === 'fulfilled' ? result.value :
      { symbol: items[i].symbol, name: items[i].name, level: null });
  }

  async quote(input: string) {
    const symbol = this.tracked(input);
    const { name, currency, market, exchange } = listing(symbol)!;
    const identity = { symbol, company_name: name, currency, market, exchange };
    if (!this.useTwelveData) {
      const { meta, candles, dateFor } = await this.yahoo.chart(symbol, '5d', '1d');
      const latest = numeric(meta.regularMarketPrice);
      const asOf = new Date(numeric(meta.regularMarketTime) * 1000);
      if (!Number.isFinite(asOf.getTime())) throw new BadGatewayException('Invalid quote timestamp.');
      const session = dateFor(asOf);
      const previous = candles.filter(candle => candle.session < session).at(-1)?.close;
      if (!previous || previous < 0) throw new BadGatewayException('Previous market close is unavailable.');
      return {
        ...identity, source: 'Yahoo Finance',
        company_name: typeof meta.longName === 'string' ? meta.longName : name,
        exchange: typeof meta.fullExchangeName === 'string' ? meta.fullExchangeName : exchange,
        latest_price: latest, change: Number((latest - previous).toFixed(2)),
        change_percent: Number((100 * (latest / previous - 1)).toFixed(4)),
        volume: numeric(meta.regularMarketVolume, true), avg_volume: null, market_cap: null,
        last_updated: asOf.toISOString(),
      };
    }

    const params = this.twelveParams(symbol);
    const quote = await this.provider.request('/quote', params, 15 * 60_000);
    const lastQuoteAt = new Date(numeric(quote.last_quote_at ?? quote.timestamp) * 1000);
    if (quote.symbol !== params.symbol || quote.currency !== currency || !Number.isFinite(lastQuoteAt.getTime())) {
      throw new BadGatewayException('Invalid market quote.');
    }
    return {
      ...identity,
      source: 'Twelve Data',
      company_name: typeof quote.name === 'string' ? quote.name : name,
      latest_price: numeric(quote.close),
      change: numeric(quote.change),
      change_percent: numeric(quote.percent_change),
      volume: numeric(quote.volume, true),
      avg_volume: numeric(quote.average_volume, true),
      market_cap: numeric(quote.market_cap, true),
      last_updated: lastQuoteAt.toISOString(),
    };
  }

  search(query: string, market?: string) {
    return this.yahoo.search(query, market);
  }

  async sentiment(input: string) {
    const symbol = this.tracked(input);
    const { market, name } = listing(symbol)!;
    const company = name === symbol ? (await this.quote(symbol)).company_name : name;
    return this.infer('sentiment', symbol, { symbol, company, market });
  }

  async analyze(input: string, task: 'forecast' | 'anomalies') {
    const symbol = this.tracked(input);
    const started = new Date().toISOString();
    const history = task === 'anomalies' ? await this.history(symbol, 'y') : await this.store.get(
      { source: this.useTwelveData ? 'twelve-data' : 'yahoo', symbol, interval: '1day', timeframe: 'risk' },
      () => this.fetchHistory(symbol, 'risk'),
    );
    // Exclude the potentially unfinished fetch-day session, including on stale reads.
    const cutoff = (history.fetched_at ?? started).slice(0, 10);
    const sessions = new Map<string, History['data'][number]>();
    for (const candle of history.data) {
      const date = candle.timestamp.slice(0, 10);
      if (date < cutoff) sessions.set(date, candle);
    }
    const bars = [...sessions.values()];
    const result = await this.infer(task, symbol, {
      dates: [...sessions.keys()], closes: bars.map(bar => bar.close),
      volumes: task === 'anomalies' ? bars.map(bar => bar.volume) : undefined,
    });
    return { ...result, stale: history.stale ?? false };
  }

  private async infer(task: string, symbol: string, body: object) {
    const endpoint = process.env.RISK_API_URL || 'http://127.0.0.1:8100';
    try {
      const response = await fetch(endpoint.replace(/\/$/, '') + '/' + task, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body), signal: AbortSignal.timeout(60_000),
      });
      if (response.ok) return { ...record(await response.json()), symbol };
      this.logger.warn(`Analysis ${task} returned HTTP ${response.status}`);
    } catch (error) {
      const cause = error instanceof Error ? error.cause : undefined;
      const code = cause instanceof Error && 'code' in cause ? cause.code : undefined;
      const reason = typeof code === 'string' ? code : error instanceof Error ? error.name : 'unknown';
      this.logger.warn(`Analysis ${task} failed (${reason}, ${process.env.RISK_API_URL ? 'configured' : 'local'} endpoint)`);
      throw new BadGatewayException('Could not reach the analysis service.');
    }
    throw new BadGatewayException('Analysis unavailable for this listing.');
  }

  async history(input: string, timeframe: Timeframe, warmup = false): Promise<History & { warmup?: History['data'] }> {
    const symbol = this.tracked(input);
    const coverage: Backfill = timeframe === '1d' ? (warmup ? 'hourly' : '1d')
      : Object.hasOwn(weeklyRanges, timeframe) ? '5y' : 'y';
    const { interval } = backfills[coverage];
    const source = this.useTwelveData ? 'twelve-data' : 'yahoo';
    const history = await this.store.get(
      { source, symbol, interval, timeframe: coverage },
      () => this.fetchHistory(symbol, coverage),
    );
    if (timeframe === coverage) return history;
    const bars = coverage === 'hourly' && source === 'yahoo' ? hourlyBars(history.data) : history.data;
    const last = Date.parse(bars.at(-1)!.timestamp);
    // Regular sessions for all supported venues stay within a single UTC date.
    let data: Candle[];
    if (timeframe === '1d') {
      data = bars.filter(candle => Date.parse(candle.timestamp) >= Math.floor(last / day) * day);
    } else if (Object.hasOwn(weeklyRanges, timeframe)) {
      data = bars.slice(-weeklyRanges[timeframe as keyof typeof weeklyRanges]);
    } else {
      const cutoff = last - (dailyRanges[timeframe as keyof typeof dailyRanges] - 1) * day;
      data = bars.filter(candle => Date.parse(candle.timestamp) >= cutoff);
    }
    if (warmup) return { ...history, data, timeframe, warmup: bars.slice(0, bars.length - data.length) };
    return { ...history, data, timeframe };
  }

  private async fetchHistory(symbol: string, timeframe: Backfill): Promise<History> {
    const info = listing(symbol)!;
    const intraday = timeframe === '1d' || timeframe === 'hourly';
    const { interval, yahooRange, yahooInterval, outputsize } = backfills[timeframe];
    if (!this.useTwelveData) {
      const { candles, meta } = await this.yahoo.chart(symbol, yahooRange, yahooInterval);
      const data = this.backfillCandles(candles, timeframe).map(({ session: _session, ...candle }) => candle);
      return { symbol, company_name: typeof meta.longName === 'string' ? meta.longName : info.name, data, timeframe };
    }

    const params = this.twelveParams(symbol);
    const series = await this.provider.request('/time_series', {
      ...params,
      interval,
      outputsize,
      ...(intraday ? { timezone: 'UTC' } : {}),
    }, 60 * 60_000);

    const meta = record(series.meta);
    if (meta.symbol !== params.symbol || meta.currency !== info.currency || !Array.isArray(series.values) || series.values.length === 0) {
      throw new BadGatewayException('Market history is unavailable.');
    }

    const candles = series.values.map(value => {
      const row = record(value);
      const raw = typeof row.datetime === 'string' ? row.datetime.replace(' ', 'T') : '';
      const timestamp = new Date(intraday ? raw + 'Z' : raw + 'T00:00:00Z');
      if (!Number.isFinite(timestamp.getTime())) throw new BadGatewayException('Invalid candle timestamp.');
      return {
        session: timestamp.toISOString().slice(0, 10),
        timestamp: timestamp.toISOString(),
        open: numeric(row.open),
        high: numeric(row.high),
        low: numeric(row.low),
        close: numeric(row.close),
        volume: numeric(row.volume, true),
      };
    }).sort((a, b) => a.timestamp.localeCompare(b.timestamp));

    const data = this.backfillCandles(candles, timeframe)
      .map(({ session: _session, ...candle }) => candle);
    return { symbol, company_name: info.name, data, timeframe };
  }

  private backfillCandles<T extends { session: string }>(candles: T[], timeframe: Backfill) {
    const latest = candles.at(-1)!.session;
    if (timeframe === '1d') return candles.filter(candle => candle.session === latest);
    if (timeframe === '5y') return candles.slice(-weeklyRanges['5y']);
    if (timeframe === 'risk' || timeframe === 'hourly') return candles;
    const cutoff = Date.parse(latest) - (dailyRanges.y - 1) * day;
    return candles.filter(candle => Date.parse(candle.session) >= cutoff);
  }

  private twelveParams(symbol: string): Record<string, string> {
    const mic = listing(symbol)?.mic;
    return { symbol: symbol.split('.')[0], ...(mic && !this.provider.demo ? { mic_code: mic } : {}) };
  }

  private tracked(input: string) {
    const symbol = input.trim().toUpperCase();
    if (!listing(symbol) || (this.useTwelveData && this.provider.demo && symbol !== 'AAPL')) {
      throw new NotFoundException('Stock is unavailable for the selected provider.');
    }
    return symbol;
  }
}
