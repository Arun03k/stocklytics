import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../dist/app.js';

test('quotes and history translate provider data, share requests, and handle errors', async (t) => {
  const calls = [];
  const originalFetch = globalThis.fetch;
  const previousKey = process.env.TWELVE_DATA_API_KEY;
  const previousSymbols = process.env.SYMBOLS;
  process.env.TWELVE_DATA_API_KEY = 'test-key';
  process.env.SYMBOLS = 'AAPL,MSFT,TSLA';
  t.after(() => {
    globalThis.fetch = originalFetch;
    if (previousKey === undefined) delete process.env.TWELVE_DATA_API_KEY;
    else process.env.TWELVE_DATA_API_KEY = previousKey;
    if (previousSymbols === undefined) delete process.env.SYMBOLS;
    else process.env.SYMBOLS = previousSymbols;
  });

  globalThis.fetch = async (input, options) => {
    const url = new URL(input);
    assert.equal(url.origin, 'https://api.twelvedata.com');
    assert.equal(options.headers.Authorization, 'apikey test-key');
    calls.push(url);
    const symbol = url.searchParams.get('symbol');
    if (symbol === 'TSLA') return Response.json({ code: 429, status: 'error' });
    if (url.pathname === '/quote') {
      return Response.json({
        symbol, currency: 'USD', close: '101.25', change: '-0.25', percent_change: '-0.2463',
        volume: null, average_volume: '200', timestamp: 1765814400, last_quote_at: 1765818000,
      });
    }
    const intraday = url.searchParams.get('interval') === '1h';
    const dates = intraday
      ? ['2025-12-15 19:30:00', '2025-12-15 18:30:00', '2025-12-12 20:30:00']
      : ['2025-12-15', '2025-12-12', '2025-11-03'];
    return Response.json({
      meta: { symbol, currency: 'USD' },
      values: dates.map(datetime => ({ datetime, open: '101', high: '103', low: '100', close: '102', volume: '50' })),
    });
  };

  const app = await createApp();
  t.after(() => app.close());
  await app.listen(0, '127.0.0.1');
  const base = await app.getUrl();
  const request = path => originalFetch(base + '/api/v1' + path, { headers: { Origin: 'http://localhost:3000' } });

  const [list, single] = await Promise.all([request('/stocks/?symbols=msft,AAPL,MSFT'), request('/stocks/msft')]);
  assert.equal(list.status, 200);
  assert.equal(list.headers.get('access-control-allow-origin'), 'http://localhost:3000');
  const quotes = await list.json();
  assert.deepEqual(quotes.map(quote => quote.symbol), ['MSFT', 'AAPL']);
  assert.deepEqual(quotes[0], await single.json());
  assert.equal(quotes[0].latest_price, 101.25);
  assert.equal(quotes[0].last_updated, new Date(1765818000 * 1000).toISOString());
  assert.equal(quotes[0].volume, null);
  assert.equal(quotes[0].market_cap, null);
  assert.equal(calls.length, 2);

  const hourly = await (await request('/stocks/aapl/history?timeframe=1d')).json();
  assert.equal(calls.at(-1).searchParams.get('timezone'), 'UTC');
  assert.deepEqual(hourly.data.map(candle => candle.timestamp), ['2025-12-15T18:30:00.000Z', '2025-12-15T19:30:00.000Z']);
  const month = await (await request('/stocks/aapl/history?timeframe=1m')).json();
  const quarter = await (await request('/stocks/aapl/history?timeframe=3m')).json();
  assert.equal(month.data.length, 2);
  assert.equal(quarter.data.length, 3);
  assert.equal(calls.length, 4);

  assert.equal((await request('/stocks/AAPL/history?timeframe=toString')).status, 400);
  assert.equal((await request('/stocks/UNKNOWN')).status, 404);
  assert.equal((await request('/stocks/TSLA')).status, 503);
  assert.equal((await request('/stocks/TSLA')).status, 503);
  assert.equal(calls.length, 5);
});
