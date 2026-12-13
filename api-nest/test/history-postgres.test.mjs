import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import pg from 'pg';
import { createApp } from '../dist/app.js';

test('PostgreSQL persists and refreshes history for listings from all three markets', {
  skip: !process.env.TEST_DATABASE_URL && 'Set TEST_DATABASE_URL to run the PostgreSQL integration test.',
}, async () => {
  const fixtures = new Map([
    ['NVDA', ['USD', 'America/New_York']],
    ['SIE.DE', ['EUR', 'Europe/Berlin']],
    ['TCS.BO', ['INR', 'Asia/Kolkata']],
  ]);
  const schema = 'test_' + randomUUID().replaceAll('-', '');
  const isolated = new URL(process.env.TEST_DATABASE_URL);
  isolated.searchParams.set('options', '-csearch_path=' + schema);
  const admin = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const sql = new pg.Pool({ connectionString: isolated.href });
  const originalFetch = globalThis.fetch;
  const previous = { ...process.env };
  let app;
  let outage = false;
  let revision = 0;
  let upstreamCalls = 0;
  const day = Date.parse('2026-03-16T12:00:00Z') / 1000;

  try {
    await admin.query('CREATE SCHEMA ' + schema);
    process.env.DATABASE_URL = isolated.href;
    delete process.env.TWELVE_DATA_API_KEY;
    delete process.env.HISTORY_REFRESH_SYMBOLS;

    globalThis.fetch = async input => {
      const url = new URL(input);
      assert.equal(url.origin, 'https://query1.finance.yahoo.com');
      if (url.pathname === '/v1/finance/search') {
        return Response.json({ quotes: [...fixtures.keys()].map(symbol => ({ symbol, quoteType: 'EQUITY', shortname: symbol })) });
      }
      upstreamCalls += 1;
      if (outage) return new Response(null, { status: 503 });
      const symbol = url.pathname.split('/').at(-1);
      const [currency, exchangeTimezoneName] = fixtures.get(symbol);
      return Response.json({ chart: { result: [{
        meta: { symbol, currency, exchangeTimezoneName, regularMarketPrice: 103, regularMarketTime: day },
        timestamp: [day - 86400, day],
        indicators: { quote: [{
          open: [97, 102], low: [96, 101], high: [102, 110],
          close: [100, 103 + revision], volume: [200, 300],
        }] },
      }] } });
    };

    const start = async () => {
      app = await createApp();
      await app.listen(0, '127.0.0.1');
      return (await app.getUrl()) + '/api/v1/stocks';
    };
    let base = await start();
    const search = await originalFetch(base + '/search?q=tata&market=India');
    assert.equal(search.status, 200);
    assert.deepEqual((await search.json()).map(item => item.symbol), ['TCS.BO']);

    const request = async (symbol, range = '1m') => {
      const response = await originalFetch(base + '/' + symbol + '/history?timeframe=' + range);
      assert.equal(response.status, 200, await response.clone().text());
      return response.json();
    };
    for (const symbol of fixtures.keys()) {
      const [first, second] = await Promise.all([request(symbol), request(symbol)]);
      assert.deepEqual(first, second);
      assert.equal(first.data.length, 2);
      assert.equal(first.stale, false);
    }
    assert.equal(upstreamCalls, 3);

    await request('NVDA', '3m');
    assert.equal((await sql.query('SELECT count(*)::int AS count FROM historical_candles')).rows[0].count, 6);
    assert.equal((await sql.query('SELECT count(*)::int AS count FROM historical_coverage')).rows[0].count, 3);
    assert.equal(upstreamCalls, 3, 'shorter ranges use the same stored daily backfill');

    await app.close();
    outage = true;
    base = await start();
    assert.equal((await request('TCS.BO')).stale, false);
    assert.equal(upstreamCalls, 3, 'fresh rows survive an API restart without another upstream request');

    await sql.query("UPDATE historical_coverage SET fetched_at = now() - interval '2 hours'");
    const cached = await request('SIE.DE');
    assert.equal(cached.stale, true);
    assert.equal(cached.data.at(-1).close, 103);

    await app.close();
    outage = false;
    revision = 2;
    base = await start();
    const updated = await request('SIE.DE');
    assert.equal(updated.stale, false);
    assert.equal(updated.data.at(-1).close, 105);
    assert.equal((await sql.query('SELECT count(*)::int AS count FROM historical_candles')).rows[0].count, 6);
  } finally {
    globalThis.fetch = originalFetch;
    for (const key of ['DATABASE_URL', 'TWELVE_DATA_API_KEY', 'HISTORY_REFRESH_SYMBOLS']) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
    await app?.close();
    await sql.end();
    await admin.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE');
    await admin.end();
  }
});
