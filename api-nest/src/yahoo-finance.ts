import { BadGatewayException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { companies, type Symbol } from './markets.js';
import { numeric, record } from './twelve-data.js';

function array(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new BadGatewayException('Invalid Yahoo Finance series.');
  return value;
}

@Injectable()
export class YahooFinance {
  private readonly cache = new Map<string, { expires: number; pending: ReturnType<YahooFinance['load']> }>();

  chart(symbol: Symbol, range: string, interval: string) {
    const key = [symbol, range, interval].join(':');
    const cached = this.cache.get(key);
    if (cached && cached.expires > Date.now()) return cached.pending;

    const entry = {
      expires: Infinity,
      pending: this.load(symbol, range, interval).finally(() => {
        if (entry.expires === Infinity) entry.expires = Date.now() + 60_000;
      }).then(result => {
        entry.expires = Date.now() + 60_000 * (range === '5d' ? 5 : 15);
        return result;
      }),
    };
    this.cache.set(key, entry);
    return entry.pending;
  }

  private async load(symbol: Symbol, range: string, interval: string) {
    const url = new URL('/v8/finance/chart/' + encodeURIComponent(symbol), 'https://query1.finance.yahoo.com');
    url.search = new URLSearchParams({ range, interval, includePrePost: 'false' }).toString();
    let response: Response;
    try {
      response = await fetch(url, { signal: AbortSignal.timeout(8000), redirect: 'error' });
    } catch {
      throw new BadGatewayException('Could not reach Yahoo Finance.');
    }
    if (response.status === 429) throw new ServiceUnavailableException('Yahoo Finance rate limit reached. Try again shortly.');
    if (!response.ok) throw new BadGatewayException('Yahoo Finance rejected the market-data request.');
    const payload = await response.json().catch(() => null);
    const chart = record(record(payload).chart);
    const result = record(array(chart.result)[0]);
    const meta = record(result.meta);
    if (meta.symbol !== symbol || meta.currency !== companies[symbol].currency || typeof meta.exchangeTimezoneName !== 'string') {
      throw new BadGatewayException('Invalid Yahoo Finance market metadata.');
    }

    const exchangeDate = new Intl.DateTimeFormat('sv-SE', {
      timeZone: meta.exchangeTimezoneName, year: 'numeric', month: '2-digit', day: '2-digit',
    });
    const dateFor = (timestamp: Date) => exchangeDate.format(timestamp);
    const prices = record(array(record(result.indicators).quote)[0]);
    const [opens, highs, lows, closes, volumes] = [prices.open, prices.high, prices.low, prices.close, prices.volume].map(array);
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
}
