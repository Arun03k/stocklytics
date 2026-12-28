import type { StockQuote } from '../types/stock'

export type Position = { symbol: string; shares: number; cost: number }
type Series = { closes: Record<string, number> }
export type Prices = {
  assets: (Series & { quote: StockQuote; stale: boolean })[]
  fx: (Series & { currency: string; rate: number; updated: string })[]
  base: string
  cutoff: string
}

// Reprice every session in the reporting currency before computing returns.
export function portfolio(book: Position[], prices: Prices) {
  const { assets, fx, base, cutoff } = prices
  function rate(from: string, date?: string) {
    if (from === base) return 1
    function perDollar(currency: string) {
      if (currency === 'USD') return 1
      const series = fx.find(f => f.currency === currency)
      return (date ? series?.closes[date] : series?.rate) ?? NaN
    }
    return perDollar(base) / perDollar(from)
  }
  const rows = assets.map(({ quote }) => {
    const p = book.find(item => item.symbol === quote.symbol)!
    const conversion = rate(quote.currency)
    return { ...p, quote, conversion, value: p.shares * quote.latest_price * conversion,
      gain: p.shares * (quote.latest_price - p.cost) * conversion }
  })
  const total = rows.reduce((sum, r) => sum + r.value, 0)
  // Use common dates only. Never backfill missing FX with today's rate.
  const dates = Object.keys(assets[0].closes).filter(d => d < cutoff &&
    assets.every(a => a.closes[d] > 0) && fx.every(f => f.closes[d] > 0)).sort()
  const returns = dates.slice(1).map((date, i) => assets.reduce((sum, asset, j) => {
    const close = (d: string) => asset.closes[d] * rate(asset.quote.currency, d)
    return sum + rows[j].value / total * (close(date) / close(dates[i]) - 1)
  }, 0))
  return { rows, total, dates, returns }
}

export function risk(returns: number[], annualRate: number, days: number) {
  if (returns.length < 60) return null
  const n = returns.length
  const mean = returns.reduce((a, b) => a + b, 0) / n
  const deviation = Math.sqrt(returns.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1))
  const excess = mean - Math.expm1(Math.log1p(annualRate / 100) / 252)
  const sharpe = deviation > 1e-12 ? Math.sqrt(252) * excess / deviation : null
  const var95 = Math.max(0, -[...returns].sort((a,b) => a-b)[Math.ceil(n * .05) - 1])
  // Seeded bootstrap of whole portfolio returns preserves same-day cross-asset moves.
  let seed = 42
  const paths = new Float64Array(10000).fill(1)
  const band = [{ day: 0, low: 1, median: 1, high: 1 }]
  for (let day = 1; day <= days; day++) {
    for (let j = 0; j < paths.length; j++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      paths[j] *= 1 + returns[Math.floor(seed / 4294967296 * n)]
    }
    if (day % Math.ceil(days / 10) === 0 || day === days) {
      const sorted = paths.slice().sort()
      band.push({ day, low: sorted[499], median: sorted[4999], high: sorted[9499] })
    }
  }
  return { sharpe, var95, volatility: deviation * Math.sqrt(252), band }
}
