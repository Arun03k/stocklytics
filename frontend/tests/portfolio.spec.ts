import { test, expect } from '@playwright/test'
import { portfolio, risk } from '../src/lib/portfolio'
import type { StockQuote } from '../src/types/stock'

test('values local P&L at spot and uses dated cross rates for returns', () => {
  const quote = { symbol: 'SAP.DE', latest_price: 100, currency: 'EUR' } as StockQuote
  const p = portfolio([{ symbol: quote.symbol, shares: 2, cost: 90 }], {
    assets: [{ quote, stale: false, closes: {a:100,b:100,c:100,d:200} }],
    base: 'INR', cutoff: 'd', fx: [
      { currency:'INR', rate:90, updated:'d', closes:{a:80,c:88,d:90} },
      { currency:'EUR', rate:.9, updated:'d', closes:{a:.8,b:.8,c:.8,d:.9} },
    ],
  })
  expect(p.total).toBe(20000)
  expect(p.rows[0].gain).toBe(2000)
  expect(p.dates).toEqual(['a','c'])
  expect(p.returns[0]).toBeCloseTo(.1)
})

test('risk uses sample variance, nearest-rank loss and compounded simulations', () => {
  expect(risk(Array(59).fill(0),0,5)).toBeNull()
  const flat = risk(Array(60).fill(.01),0,5)!
  expect(flat.sharpe).toBeNull()
  expect(flat.band.at(-1)?.median).toBeCloseTo(1.01 ** 5)
  const moves = Array.from({length:100}, (_,i) => i%2 ? -.01 : .03)
  const result = risk(moves,0,20)!
  expect(result.var95).toBe(.01)
  expect(result.sharpe).toBeCloseTo(.01 * Math.sqrt(252) / Math.sqrt(.04/99))
  expect(risk(moves,5,20)!.sharpe!).toBeLessThan(result.sharpe!)
  expect(result.band).toEqual(risk(moves,0,20)!.band)
  expect(result.band.at(-1)!.low).toBeLessThan(result.band.at(-1)!.high)
})

test('live portfolio supports three markets, persistence, currency changes and removal', async ({page}) => {
  test.skip(!process.env.LIVE_PORTFOLIO, 'Requires live provider access')
  test.setTimeout(150000)
  await page.goto('/dashboard')
  const box = page.getByRole('region',{name:'Portfolio'})
  const toggle = box.getByRole('button',{name:/Portfolio/})
  await toggle.click()
  for (const [region,symbol] of [['United States','AAPL'],['Europe','SAP.DE'],['India','RELIANCE.NS']]) {
    await page.getByRole('button',{name:region,exact:true}).click()
    await expect(box.locator('form strong')).toHaveText(symbol,{timeout:25000})
    await box.getByLabel('Shares').fill('2.5')
    await box.getByRole('button',{name:'Add holding'}).click()
    await expect(box.getByText('Monte Carlo · 10,000 paths')).toBeVisible({timeout:30000})
  }
  await page.reload()
  await toggle.click()
  await expect(box.locator('tbody tr')).toHaveCount(3,{timeout:25000})
  for (const currency of ['EUR','INR','USD']) {
    await box.getByLabel('Base currency').selectOption(currency)
    await expect(box.getByText('Market value · '+currency)).toBeVisible({timeout:20000})
    await expect(box.locator('.pf-metrics')).not.toContainText(/NaN|—/)
    console.log(await box.locator('.pf-metrics').innerText())
  }
  await box.getByLabel('Horizon').selectOption('60')
  await box.getByRole('button',{name:'Edit SAP.DE'}).click()
  await expect(box.locator('form strong')).toHaveText('SAP.DE')
  await box.getByLabel('Shares').fill('5')
  await box.getByRole('button',{name:'Update holding'}).click()
  await expect(box.locator('tbody tr').nth(1).locator('td').nth(1)).toHaveText('5')
  await page.setViewportSize({width:390,height:844})
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await box.getByRole('button',{name:'Remove SAP.DE'}).click()
  await expect(box.locator('tbody tr')).toHaveCount(2)
})
