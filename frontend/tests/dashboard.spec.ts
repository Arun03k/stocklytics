import { expect, test } from '@playwright/test'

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
  expect(errors).toEqual([])
})

test('the watchlist recovers after an API outage', async ({ page }) => {
  await page.route('**/api/v1/stocks/', route => route.abort())
  await page.goto('/')
  const feedAlert = page.getByRole('alert').filter({ hasText: 'Quote feed unavailable' })
  await expect(feedAlert).toBeVisible()
  await page.unroute('**/api/v1/stocks/')
  await expect(page.getByRole('button', { name: /AAPL/ })).toBeVisible({ timeout: 15000 })
  await expect(feedAlert).toHaveCount(0)
})

test('the dashboard fits a phone viewport', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Recent candles' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
})
