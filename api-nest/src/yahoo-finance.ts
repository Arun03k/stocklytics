import { BadGatewayException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { benchmarks, listing } from './markets.js';
import { numeric, record } from './twelve-data.js';

function array(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new BadGatewayException('Invalid Yahoo Finance series.');
  return value;
}

@Injectable()
export class YahooFinance {
  private readonly cache = new Map<string, { expires: number; pending: ReturnType<YahooFinance['load']> }>();

  async search(query: string, market?: string) {
    const url = new URL('/v1/finance/search', 'https://query1.finance.yahoo.com');
    url.search = new URLSearchParams({ q: query, quotesCount: '25', newsCount: '0' }).toString();
    const payload = await this.request(url);
    return array(payload.quotes).flatMap(value => {
      const item = record(value);
      if (item.quoteType !== 'EQUITY' || typeof item.symbol !== 'string') return [];
      const info = listing(item.symbol);
      if (!info || (market && info.market !== market)) return [];
      return [{
        symbol: item.symbol, company_name: typeof item.shortname === 'string' ? item.shortname.trim() : info.name,
        market: info.market, exchange: typeof item.exchDisp === 'string' ? item.exchDisp : info.exchange,
        currency: info.currency,
      }];
    });
  }

  chart(symbol: string, range: string, interval: string) {
    const key = [symbol, range, interval].join(':');
    const cached = this.cache.get(key);
    if (cached && cached.expires > Date.now()) return cached.pending;
    if (!cached && this.cache.size >= 512) {
      const idle = [...this.cache].find(([, entry]) => entry.expires !== Infinity);
      if (!idle) throw new ServiceUnavailableException('Too many market-data requests. Try again shortly.');
      this.cache.delete(idle[0]);
    }

    // Chart metadata carries the latest trade, even on a month of daily bars.
    const index = symbol.startsWith('^');
    const quote = range === '5d' && interval === '1d';
    const ttl = index ? 8_000 : quote ? 12_000 : range === '5d' ? 300_000 : 900_000;
    const entry = {
      expires: Infinity,
      pending: this.load(symbol, range, interval).finally(() => {
        if (entry.expires === Infinity) entry.expires = Date.now() + Math.min(ttl, 60_000);
      }).then(result => {
        entry.expires = Date.now() + ttl;
        return result;
      }),
    };
    this.cache.set(key, entry);
    return entry.pending;
  }

  private async load(symbol: string, range: string, interval: string) {
    const url = new URL('/v8/finance/chart/' + encodeURIComponent(symbol), 'https://query1.finance.yahoo.com');
    url.search = new URLSearchParams({ range, interval, includePrePost: 'false' }).toString();
    const chart = record((await this.request(url)).chart);
    const result = record(array(chart.result)[0]);
    const meta = record(result.meta);
    const index = Object.values(benchmarks).flat().find(item => item.symbol === symbol);
    const fx = /^USD([A-Z]{3})=X$/.exec(symbol)?.[1];
    const currency = fx ?? index?.currency ?? listing(symbol)?.currency;
    // Yahoo also identifies its USD-to-EUR series by the short ticker EUR=X.
    const euroAlias = symbol === 'USDEUR=X' && meta.symbol === 'EUR=X' && meta.instrumentType === 'CURRENCY';
    if ((meta.symbol !== symbol && !euroAlias) || !currency || meta.currency !== currency ||
      (meta.instrumentType !== undefined && meta.instrumentType !== (fx ? 'CURRENCY' : index ? 'INDEX' : 'EQUITY')) ||
      typeof meta.exchangeTimezoneName !== 'string') {
      throw new BadGatewayException('Invalid Yahoo Finance market metadata.');
    }

    const exchangeDate = new Intl.DateTimeFormat('sv-SE', {
      timeZone: meta.exchangeTimezoneName, year: 'numeric', month: '2-digit', day: '2-digit',
    });
    const dateFor = (timestamp: Date) => exchangeDate.format(timestamp);
    const prices = record(array(record(result.indicators).quote)[0]);
    const [opens, highs, lows, closes] = [prices.open, prices.high, prices.low, prices.close].map(array);
    const volumes = (index || fx) && prices.volume == null ? [] : array(prices.volume);
    const candles = array(result.timestamp).flatMap((value, index) => {
      const ohlc = [opens[index], highs[index], lows[index], closes[index]];
      if (ohlc.some(price => price == null)) return [];
      const instant = new Date(numeric(value) * 1000);
      if (!Number.isFinite(instant.getTime())) throw new BadGatewayException('Invalid candle timestamp.');
      const [open, high, low, close] = ohlc.map(price => numeric(price));
      const session = dateFor(instant);
      const timestamp = interval === '1h' ? instant.toISOString() : session + 'T00:00:00.000Z';
      return [{ session, timestamp, open, high, low, close, volume: numeric(volumes[index], true) }];
    }).sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    if (!candles.length) throw new BadGatewayException('Yahoo Finance returned no candles.');
    return { meta, candles, dateFor };
  }

  private async request(url: URL) {
    let response: Response;
    try {
      response = await fetch(url, { signal: AbortSignal.timeout(8000), redirect: 'error' });
    } catch {
      throw new BadGatewayException('Could not reach Yahoo Finance.');
    }
    if (response.status === 404) throw new NotFoundException('Stock is unavailable from Yahoo Finance.');
    if (response.status === 429) throw new ServiceUnavailableException('Yahoo Finance rate limit reached. Try again shortly.');
    if (!response.ok) throw new BadGatewayException('Yahoo Finance rejected the market-data request.');
    return record(await response.json().catch(() => null));
  }
}
