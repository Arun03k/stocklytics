import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.route('https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js', route => route.fulfill({
    contentType: 'application/javascript',
    body: `
      (() => {
        const config = JSON.parse(document.currentScript.textContent);
        document.currentScript.parentElement.style.cssText = 'width: 100%; height: 100%';
        const chart = document.createElement('iframe');
        chart.title = config.symbol;
        chart.dataset.compact = String(config.hide_top_toolbar);
        document.currentScript.previousElementSibling.append(chart);
      })();
    `,
  }))
})

test('the watchlist filters stocks and selects different listings in all three markets', async ({ page }) => {
  await page.goto('/demo')
  await expect(page.getByTitle('NASDAQ:AAPL', { exact: true })).toBeVisible()
  await expect(page.getByText('8 stocks', { exact: true })).toBeVisible()
  await page.getByRole('searchbox', { name: 'Filter stocks' }).fill('microsoft')
  await page.getByRole('button', { name: 'MSFT Microsoft' }).click()
  await expect(page.getByTitle('NASDAQ:MSFT', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Europe' }).click()
  await page.getByRole('button', { name: 'SIE Siemens' }).click()
  await expect(page.getByTitle('XETR:SIE', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /India/ }).click()
  await page.getByRole('button', { name: 'INFY Infosys' }).click()
  await expect(page.getByTitle('BSE:INFY', { exact: true })).toBeVisible()
  await expect(page.getByTitle('XETR:SIE', { exact: true })).toHaveCount(0)
  await page.getByText('Open another ticker', { exact: true }).click()
  await page.getByRole('textbox', { name: 'Ticker' }).fill('ASIANPAINT')
  await page.getByRole('button', { name: 'Open chart' }).click()
  await expect(page.getByTitle('BSE:ASIANPAINT', { exact: true })).toBeVisible()
})

test('the chart and stock picker fit small phones and tablets', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/demo')
  await page.getByRole('button', { name: 'India' }).click()
  await page.getByRole('combobox', { name: 'Stock' }).selectOption('BSE:TCS')
  const chart = page.getByTitle('BSE:TCS', { exact: true })
  await expect(chart).toBeVisible()
  await expect(chart).toHaveAttribute('data-compact', 'true')

  for (const width of [320, 375, 768]) {
    await page.setViewportSize({ width, height: 800 })
    await expect(chart).toHaveAttribute('data-compact', String(width < 520))
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    const box = await chart.boundingBox()
    expect(box).not.toBeNull()
    expect(box!.x + box!.width).toBeLessThanOrEqual(width)
    expect(box!.height).toBeGreaterThanOrEqual(320)
  }
})
