import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../dist/app.js';
import { YahooFinance } from '../dist/yahoo-finance.js';

test('Yahoo accepts the euro alias only for matching USD-to-EUR currency data', async t => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  const meta = { symbol: 'EUR=X', currency: 'EUR', instrumentType: 'CURRENCY', exchangeTimezoneName: 'Europe/London' };
  globalThis.fetch = async () => Response.json({ chart: { result: [{
    meta, timestamp: [1700000000],
    indicators: { quote: [{ open: [0.93], high: [0.94], low: [0.92], close: [0.93] }] },
  }] } });
  const load = () => new YahooFinance().chart('USDEUR=X', '1y', '1d');
  assert.equal((await load()).candles[0].close, 0.93);
  meta.currency = 'INR';
  await assert.rejects(load(), /Invalid Yahoo Finance market metadata/);
  meta.currency = 'EUR';
  meta.symbol = 'EURUSD=X';
  await assert.rejects(load(), /Invalid Yahoo Finance market metadata/);
});

test('Yahoo Finance serves three markets with local currencies and trading-session dates', async (t) => {
  const fixtures = new Map([
    ['AAPL', ['USD', 'America/New_York', 'US']],
    ['SAP.DE', ['EUR', 'Europe/Berlin', 'Europe']],
    ['RELIANCE.NS', ['INR', 'Asia/Kolkata', 'India']],
  ]);
  const originalFetch = globalThis.fetch;
  const previousKey = process.env.TWELVE_DATA_API_KEY;
  const previousSymbols = process.env.SYMBOLS;
  delete process.env.TWELVE_DATA_API_KEY;
  process.env.SYMBOLS = [...fixtures.keys()].join(',');
  t.after(() => {
    globalThis.fetch = originalFetch;
    if (previousKey !== undefined) process.env.TWELVE_DATA_API_KEY = previousKey;
    if (previousSymbols === undefined) delete process.env.SYMBOLS;
    else process.env.SYMBOLS = previousSymbols;
  });

  const last = Date.parse('2025-12-15T17:00:00Z') / 1000;
  let unavailable;
  globalThis.fetch = async (input) => {
    const url = new URL(input);
    assert.equal(url.origin, 'https://query1.finance.yahoo.com');
    const symbol = decodeURIComponent(url.pathname.split('/').at(-1));
    if (symbol.startsWith('^')) {
      if (symbol === '^IXIC') return new Response(null, { status: 503 });
      return Response.json({ chart: { result: [{
        meta: { symbol, currency: 'USD', instrumentType: 'INDEX', exchangeTimezoneName: 'America/New_York',
          regularMarketPrice: 105, regularMarketTime: last },
        timestamp: [last - 86400, last],
        indicators: { quote: [{ open: [99, 102], high: [102, 106], low: [98, 101], close: [100, 104] }] },
      }] } });
    }
    const [currency, exchangeTimezoneName] = fixtures.get(symbol);
    const interval = url.searchParams.get('interval');
    if (interval === '1h' && url.searchParams.get('range') === '1mo') {
      return Response.json({ chart: { result: [{
        meta: { symbol, currency, exchangeTimezoneName },
        timestamp: [last - 86400, last - 1800, last],
        indicators: { quote: [{
          open: [99, 102, 105], high: [102, 104, 105], low: [98, 101, 105],
          close: [100, 103, 105], volume: [200, 300, 0],
        }] },
      }] } });
    }
    if (unavailable === symbol && interval === '1d') return new Response(null, { status: 503 });
    return Response.json({ chart: { result: [{
      meta: { symbol, currency, exchangeTimezoneName, regularMarketPrice: 103, regularMarketTime: last },
      timestamp: [last - 86400, last - 3600, last],
      indicators: { quote: [{
        open: [99, null, 102], high: [102, null, 104], low: [98, null, 101],
        close: [100, null, 103], volume: [200, null, 300],
      }] },
    }] } });
  };

  const app = await createApp();
  t.after(() => app.close());
  await app.listen(0, '127.0.0.1');
  const base = (await app.getUrl()) + '/api/v1/stocks';
  const indices = await (await originalFetch(base + '/indices?market=US')).json();
  assert.deepEqual(indices.map(item => item.level), [105, null, 105]);
  assert.deepEqual(indices[0].closes, [100, 105]);
  assert.equal((await originalFetch(base + '/indices?market=unknown')).status, 400);
  const hourly = await (await originalFetch(base + '/AAPL/history?timeframe=1d&warmup=true')).json();
  assert.deepEqual(hourly.warmup.map(item => item.close), [100]);
  assert.deepEqual(hourly.data, [{
    timestamp: '2025-12-15T16:30:00.000Z', open: 102, high: 105, low: 101, close: 105, volume: 300,
  }]);
  unavailable = 'SAP.DE';
  const unavailableList = await originalFetch(base);
  assert.equal(unavailableList.status, 200);
  assert.deepEqual((await unavailableList.json()).map(quote => quote.symbol), ['AAPL', 'RELIANCE.NS']);
  assert.equal((await originalFetch(base + '?symbols=SAP.DE')).status, 502);
  const quotes = await (await originalFetch(base + '?symbols=AAPL,RELIANCE.NS')).json();
  assert.equal(quotes[0].change_percent, 3);
  assert.equal(quotes[1].market, 'India');
  assert.equal(quotes[1].currency, 'INR');

  for (const [symbol] of fixtures) {
    const response = await originalFetch(base + '/' + symbol + '/history?timeframe=1d');
    assert.equal(response.status, 200);
    const history = await response.json();
    assert.equal(history.data.length, 1);
    assert.equal(history.data[0].timestamp, '2025-12-15T17:00:00.000Z');
  }
  const daily = await originalFetch(base + '/RELIANCE.NS/history?timeframe=1m');
  assert.equal(daily.status, 200);
  assert.deepEqual((await daily.json()).data.map(row => row.timestamp), [
    '2025-12-14T00:00:00.000Z', '2025-12-15T00:00:00.000Z',
  ]);
});
