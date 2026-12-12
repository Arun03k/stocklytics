import { BadGatewayException, Injectable, NotFoundException } from '@nestjs/common';
import { numeric, record, TwelveData } from './twelve-data.js';
import { companies, type Symbol } from './markets.js';
import { YahooFinance } from './yahoo-finance.js';

const dailyRanges = { '5d': 5, '1w': 7, '1m': 30, '3m': 90, '6m': 180, y: 365 };
const weeklyRanges = { '2y': 104, '5y': 260 };
type Timeframe = '1d' | keyof typeof dailyRanges | keyof typeof weeklyRanges;
const yahooRanges: Record<Timeframe, string> = {
  '1d': '5d', '5d': '5d', '1w': '1mo', '1m': '1mo', '3m': '3mo',
  '6m': '6mo', y: '1y', '2y': '5y', '5y': '5y',
};
const day = 86_400_000;

export function isTimeframe(value: unknown): value is Timeframe {
  return typeof value === 'string' &&
    (value === '1d' || Object.hasOwn(dailyRanges, value) || Object.hasOwn(weeklyRanges, value));
}

@Injectable()
export class StocksService {
  private readonly watchlist: Symbol[];
  private readonly useTwelveData = Boolean(process.env.TWELVE_DATA_API_KEY?.trim());

  constructor(private readonly provider: TwelveData, private readonly yahoo: YahooFinance) {
    const demo = this.useTwelveData && provider.demo;
    const configured = process.env.SYMBOLS?.trim() || (demo ? 'AAPL' : Object.keys(companies).join(','));
    const symbols = [...new Set(configured.split(',').map(symbol => symbol.trim().toUpperCase()).filter(Boolean))];
    if (!symbols.length || symbols.some(symbol => !Object.hasOwn(companies, symbol) || (demo && symbol !== 'AAPL'))) {
      throw new Error('SYMBOLS must be a non-empty subset of ' + Object.keys(companies).join(', ') + '. The Twelve Data demo key supports AAPL only.');
    }
    this.watchlist = symbols as Symbol[];
  }

  async list(symbols?: string) {
    const requested = symbols === undefined ? this.watchlist : symbols.split(',').map(symbol => this.tracked(symbol));
    const quotes = [...new Set(requested)].map(symbol => this.quote(symbol));
    if (symbols !== undefined) return Promise.all(quotes);
    const results = await Promise.allSettled(quotes);
    const available = results.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
    return available.length ? available : quotes[0];
  }

  async quote(input: string) {
    const symbol = this.tracked(input);
    const { name, currency, market, exchange } = companies[symbol];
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
      latest_price: numeric(quote.close),
      change: numeric(quote.change),
      change_percent: numeric(quote.percent_change),
      volume: numeric(quote.volume, true),
      avg_volume: numeric(quote.average_volume, true),
      market_cap: numeric(quote.market_cap, true),
      last_updated: lastQuoteAt.toISOString(),
    };
  }

  async history(input: string, timeframe: Timeframe) {
    const symbol = this.tracked(input);
    const intraday = timeframe === '1d';
    const weekly = Object.hasOwn(weeklyRanges, timeframe);
    if (!this.useTwelveData) {
      const { candles } = await this.yahoo.chart(symbol, yahooRanges[timeframe], intraday ? '1h' : weekly ? '1wk' : '1d');
      const latestSession = candles[candles.length - 1].session;
      const data = this.sliceCandles(candles, timeframe, latestSession).map(({ session: _session, ...candle }) => candle);
      return { symbol, company_name: companies[symbol].name, data, timeframe };
    }

    const params = this.twelveParams(symbol);
    const series = await this.provider.request('/time_series', {
      ...params,
      interval: intraday ? '1h' : weekly ? '1week' : '1day',
      outputsize: intraday ? '24' : weekly ? '260' : '366',
      ...(intraday ? { timezone: 'UTC' } : {}),
    }, 60 * 60_000);

    const meta = record(series.meta);
    if (meta.symbol !== params.symbol || meta.currency !== companies[symbol].currency || !Array.isArray(series.values) || series.values.length === 0) {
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

    const data = this.sliceCandles(candles, timeframe, candles[candles.length - 1].session)
      .map(({ session: _session, ...candle }) => candle);
    return { symbol, company_name: companies[symbol].name, data, timeframe };
  }

  private sliceCandles<T extends { session: string }>(candles: T[], timeframe: Timeframe, latest: string) {
    if (timeframe === '1d') return candles.filter(candle => candle.session === latest);
    if (Object.hasOwn(weeklyRanges, timeframe)) return candles.slice(-weeklyRanges[timeframe as keyof typeof weeklyRanges]);
    const cutoff = Date.parse(latest) - (dailyRanges[timeframe as keyof typeof dailyRanges] - 1) * day;
    return candles.filter(candle => Date.parse(candle.session) >= cutoff);
  }

  private twelveParams(symbol: Symbol): Record<string, string> {
    return this.provider.demo ? { symbol } : { symbol: symbol.split('.')[0], mic_code: companies[symbol].mic };
  }

  private tracked(input: string) {
    const symbol = input.trim().toUpperCase() as Symbol;
    if (!this.watchlist.includes(symbol)) throw new NotFoundException('Symbol is outside the watchlist.');
    return symbol;
  }
}
