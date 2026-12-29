import { expect, test } from '@playwright/test'
import { indicators } from '../src/lib/indicators'

test('indicators seed on full windows and use only earlier closes', () => {
  const rising = indicators(Array.from({ length: 40 }, (_, i) => 100 + i))
  expect(rising.rsi[13]).toBeNull()
  expect(rising.rsi[14]).toBeCloseTo(100)
  expect(rising.macd[24]).toBeNull()
  expect(rising.macd[25]).toBeCloseTo(7)
  expect(rising.signal[32]).toBeNull()
  expect(rising.signal[33]).toBeCloseTo(7)
  expect(rising.histogram[33]).toBeCloseTo(0)
  const flat = indicators([...Array(34).fill(100), 110])
  expect(flat.rsi[33]).toBe(50)
  expect(flat.macd[34]).toBeCloseTo(10 * (2 / 13 - 2 / 27))
  expect(flat.histogram[34]).toBeCloseTo(8 * (2 / 13 - 2 / 27))
})

test.beforeEach(async ({ page }) => {
  const quotes = [
    { symbol: 'AAPL', company_name: 'Apple Inc.', currency: 'USD', exchange: 'Nasdaq', market: 'US' },
    { symbol: 'MSFT', company_name: 'Microsoft Corporation', currency: 'USD', exchange: 'Nasdaq', market: 'US' },
    { symbol: 'SAP.DE', company_name: 'SAP SE', currency: 'EUR', exchange: 'Xetra', market: 'Europe' },
    { symbol: 'RELIANCE.NS', company_name: 'Reliance Industries Limited', currency: 'INR', exchange: 'NSE', market: 'India' },
  ].map(company => ({
    ...company, source: 'Yahoo Finance', latest_price: 102, change: 1, change_percent: 0.99,
    volume: 100, avg_volume: 120, market_cap: null, last_updated: '2025-12-15T20:00:00Z',
  }))
  await page.route('**/api/v1/stocks/', route => route.fulfill({ json: quotes }))
  await page.route('**/api/v1/stocks/indices?*', route => {
    const region = new URL(route.request().url()).searchParams.get('market')
    const name = region === 'US' ? 'S&P 500' : region === 'Europe' ? 'DAX' : 'Sensex'
    return route.fulfill({ json: [{ name, symbol: '^TEST', level: 101, changePercent: 1, closes: [100, 101], asOf: '2025-12-15T20:00:00Z' }] })
  })
  await page.route('**/api/v1/stocks/*/risk', route => route.fulfill({ json: { required: 240, available: 180 } }))
  await page.route('**/api/v1/stocks/*/sentiment', route => {
    const symbol = new URL(route.request().url()).pathname.split('/')[4]
    return route.fulfill({ json: {
      fetchedAt: '2025-12-15T20:00:00Z', counts: { positive: 1, neutral: 0, negative: 0 },
      articles: [{ title: symbol + ' reports higher earnings', source: 'Press', publishedAt: '2025-12-15T10:00:00Z',
        url: 'https://news.google.com/rss/articles/123', confidence: 0.94, label: 'positive' }],
    } })
  })
  await page.route('**/api/v1/stocks/*/anomalies', route => route.fulfill({ json: {
    trainingSessions: 180, usesVolume: true, threshold: 97,
    sessions: [{ date: '2025-12-15', change: -5.44, volumeRatio: 3.2, flagged: true, percentile: 99 }],
  } }))
  await page.route('**/api/v1/stocks/*/history?*', route => {
    const url = new URL(route.request().url())
    const timeframe = url.searchParams.get('timeframe')
    const data = Array.from({ length: 5 }, (_, index) => ({
      timestamp: new Date(Date.UTC(2025, 11, 15, 15) + index * (timeframe === '1d' ? 3600000 : 86400000)).toISOString(),
      open: 100, high: 103, low: 99, close: 102, volume: 50,
    }))
    return route.fulfill({ json: { symbol: url.pathname.split('/')[4], timeframe, data } })
  })
})

test('theme persists and terminal tools switch charts, indicators and indices', async ({ page }) => {
  await page.goto('/dashboard')
  await expect(page.getByText('S&P 500', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Switch to light mode' }).click()
  await page.reload()
  await expect(page.locator('.market')).toHaveAttribute('data-theme', 'light')
  await page.getByRole('button', { name: 'Europe' }).click()
  await expect(page.getByText('DAX', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'India' }).click()
  await expect(page.getByText('Sensex', { exact: true })).toBeVisible()
  await expect(page.getByRole('img', { name: 'Candlesticks and volume' })).toBeVisible()
  await page.getByRole('button', { name: 'Line chart' }).click()
  await expect(page.getByRole('img', { name: 'Closing prices' })).toBeVisible()
  await expect(page.getByText('Signal needs 34 closes')).toBeVisible()
  await page.getByRole('button', { name: 'MACD' }).click()
  await expect(page.getByText('Signal needs 34 closes')).toHaveCount(0)
  await page.getByRole('button', { name: 'RSI' }).click()
  await expect(page.getByText('Needs 15 closes')).toHaveCount(0)
})

test('switches analysis with the listing and handles separate feed failures', async ({ page }) => {
  await page.route('**/api/v1/stocks/RELIANCE.NS/sentiment', route => route.abort())
  await page.goto('/dashboard')
  await expect(page.getByRole('link', { name: /AAPL reports/ })).toBeVisible()
  await expect(page.getByText('positive 94%')).toBeVisible()
  await page.getByRole('button', { name: 'Europe' }).click()
  await expect(page.getByRole('link', { name: /SAP.DE reports/ })).toBeVisible()
  await expect(page.getByText('3.20× volume')).toBeVisible()
  await page.getByText('How alerts work').click()
  await expect(page.getByText(/Isolation Forest/)).toBeVisible()
  await page.getByRole('button', { name: 'India' }).click()
  await expect(page.getByText(/News refresh failed/)).toBeVisible()
  await expect(page.locator('.news a')).toHaveCount(0)
  await expect(page.getByText('3.20× volume')).toBeVisible()
})

test('a reviewer can search for an equity and inspect its recent candles', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Market overview' })).toBeVisible()
  const search = page.getByRole('searchbox', { name: 'Filter watchlist' })
  await search.fill('Microsoft')
  await page.getByRole('button', { name: /MSFT/ }).click()
  await expect(page.getByRole('heading', { name: 'Microsoft Corporation' })).toBeVisible()
  await page.getByRole('button', { name: '1D', exact: true }).click()
  await expect(page.getByText('MSFT · Hourly · UTC')).toBeVisible()
  await expect(page.locator('tbody tr')).toHaveCount(5)
  await search.fill('no-such-company')
  await expect(page.getByText('No matching symbols.')).toBeVisible()
  await search.clear()
  await page.getByRole('button', { name: /AAPL/ }).click()
  await expect(page.getByRole('heading', { name: 'Apple Inc.' })).toBeVisible()
  await search.fill('Europe')
  await page.getByRole('button', { name: /SAP.DE/ }).click()
  await expect(page.getByRole('group', { name: 'Closing price chart in EUR' })).toBeVisible()
  await expect(page.getByText('SAP.DE · Xetra · EUR')).toBeVisible()
  await search.fill('India')
  await page.getByRole('button', { name: /RELIANCE.NS/ }).click()
  await expect(page.getByRole('group', { name: 'Closing price chart in INR' })).toBeVisible()
  await expect(page.getByText('RELIANCE.NS · NSE · INR')).toBeVisible()
  expect(errors).toEqual([])
})

test('the watchlist recovers after an API outage', async ({ page }) => {
  await page.clock.install()
  await page.route('**/api/v1/stocks/', route => route.abort(), { times: 1 })
  await page.goto('/')
  const feedAlert = page.getByRole('alert').filter({ hasText: 'Quote feed unavailable' })
  await expect(feedAlert).toBeVisible()
  await page.clock.fastForward(61_000)
  await expect(page.getByRole('button', { name: /AAPL/ })).toBeVisible()
  await expect(feedAlert).toHaveCount(0)
})

test('workspace navigation, market selection and mobile sections', async ({ page }) => {
  await page.goto('/dashboard#overview')
  await page.getByRole('link', {name:/RELIANCE.NS/}).click()
  await expect(page.locator('.indices time')).toContainText('IST')
  for (const name of ['Portfolio','AI Insights','Model Performance','Settings','AI Assistant','Stock Screener','Backtesting']) {
    await page.getByRole('navigation').getByRole('link', {name}).click()
    await expect(page.getByRole('heading', {name,exact:true})).toBeVisible()
  }
  await expect(page.getByText('Work in progress')).toBeVisible()
  await page.setViewportSize({width:375,height:812})
  await page.getByRole('button',{name:/Sections/}).click()
  await page.getByRole('navigation').getByText('Markets').click()
  await expect(page.getByRole('heading',{name:'Recent candles'})).toBeVisible()
})

test('research chat uses the selected stock, linked news, comparisons and local holdings', async ({page}) => {
  await page.goto('/dashboard#assistant')
  const input = page.getByLabel('Ask about stocks')
  const log = page.getByRole('log')
  await expect(page.locator('.assistant aside')).toContainText('AAPL')
  await input.fill('Reliance news')
  await input.press('Enter')
  await expect(log.getByRole('link')).toContainText('RELIANCE.NS reports higher earnings')
  await expect(page.getByLabel('Selected listing')).toHaveValue('RELIANCE.NS')
  await input.fill('What about SAP.DE?')
  await input.press('Enter')
  await expect(log.getByRole('link').last()).toContainText('SAP.DE reports higher earnings')
  await page.getByRole('button',{name:'Any unusual activity?'}).click()
  await expect(log).toContainText('3.2× volume')
  await page.getByRole('button',{name:'Compare AAPL and SAP.DE risk'}).click()
  await expect(log.getByText(/Insufficient history/)).toHaveCount(2)
  await page.getByRole('button',{name:'My portfolio in INR'}).click()
  await expect(log.getByRole('link',{name:/Open Portfolio/})).toHaveAttribute('href','#portfolio')
  await page.getByRole('button',{name:'Clear chat'}).click()
  await expect(log).not.toContainText('Insufficient history')
  await page.setViewportSize({width:375,height:812})
  await page.getByRole('button',{name:'Switch to light mode'}).click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
})

test('research chat rejects unknown tickers and recovers from unavailable feeds', async ({page}) => {
  await page.route('**/api/v1/stocks/AAPL/risk', r => r.fulfill({status:503}))
  await page.goto('/dashboard#assistant')
  await expect(page.locator('.assistant aside')).toContainText('AAPL')
  await page.getByRole('button',{name:'What is the five-session risk?'}).click()
  await expect(page.getByRole('log')).toContainText('Data unavailable')
  await page.getByLabel('Ask about stocks').fill('ZZZZ news')
  await page.getByLabel('Ask about stocks').press('Enter')
  await expect(page.getByRole('log')).toContainText('outside the current watchlist')
  await page.getByLabel('Ask about stocks').fill('zzzz news')
  await page.getByLabel('Ask about stocks').press('Enter')
  await expect(page.getByRole('log')).toContainText('couldn’t match')
})

test('index refresh preserves the previous level during a partial outage', async ({page}) => {
  await page.clock.install()
  await page.goto('/dashboard')
  await expect(page.getByText('S&P 500',{exact:true})).toBeVisible()
  await page.route('**/api/v1/stocks/indices?*',route=>route.fulfill({json:[{name:'S&P 500',symbol:'^TEST',level:null}]}))
  await page.clock.fastForward(11000)
  await expect(page.locator('.indices time')).toContainText('Cached')
  await expect(page.locator('.indices')).toContainText('101.00')
})

test('the dashboard fits a phone viewport', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Recent candles' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
})

test('a provider lookup opens a stock outside the watchlist', async ({ page }) => {
  const listing = { symbol: 'SIE.DE', company_name: 'Siemens', exchange: 'Xetra' }
  await page.route('**/api/v1/stocks/search?q=siemens', route => route.fulfill({ json: [listing] }))
  await page.route('**/api/v1/stocks/SIE.DE', route => route.fulfill({ json: {
    ...listing, currency: 'EUR', market: 'Europe', source: 'Yahoo Finance',
    latest_price: 241, change: 1, change_percent: 0.42, volume: 100,
    avg_volume: null, market_cap: null, last_updated: '2025-12-15T20:00:00Z',
  } }))
  await page.goto('/dashboard')
  await page.getByText('Find more stocks', { exact: true }).click()
  await page.getByRole('searchbox', { name: 'Ticker or company' }).fill('siemens')
  await page.getByRole('button', { name: 'Search market listings' }).click()
  await page.getByRole('button', { name: /SIE.DE Siemens/ }).click()
  await expect(page.getByRole('heading', { name: 'Siemens' })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Closing price chart in EUR' })).toBeVisible()
})
