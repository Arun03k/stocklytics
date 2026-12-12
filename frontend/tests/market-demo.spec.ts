import { expect, test } from '@playwright/test'

test('the public demo switches between the three TradingView listings', async ({ page }) => {
  await page.route('https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js', route => route.fulfill({
    contentType: 'application/javascript',
    body: `
      (() => {
        const config = JSON.parse(document.currentScript.textContent);
        const chart = document.createElement('iframe');
        chart.title = config.symbol;
        document.currentScript.previousElementSibling.append(chart);
      })();
    `,
  }))

  await page.goto('/demo')
  await expect(page.getByTitle('NASDAQ:AAPL', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /Germany/ }).click()
  await expect(page.getByTitle('XETR:SAP', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /India/ }).click()
  await expect(page.getByTitle('BSE:RELIANCE', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Reliance Industries' })).toBeVisible()
  await expect(page.getByTitle('XETR:SAP', { exact: true })).toHaveCount(0)
})
