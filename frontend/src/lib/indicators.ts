// Seed with the first complete window, then update using only the current close.
function ema(values: (number | null)[], period: number) {
  let total = 0
  let count = 0
  let average = 0
  return values.map(value => {
    if (value === null) return null
    if (count < period) {
      total += value
      count++
      if (count < period) return null
      average = total / period
    } else {
      average += (value - average) * 2 / (period + 1)
    }
    return average
  })
}

export function indicators(closes: number[]) {
  const fast = ema(closes, 12)
  const slow = ema(closes, 26)
  const macd = slow.map((value, i) => value === null ? null : fast[i]! - value)
  const signal = ema(macd, 9)
  const histogram = signal.map((value, i) => value === null ? null : macd[i]! - value)

  let gain = 0
  let loss = 0
  const rsi = closes.map((close, i) => {
    if (i === 0) return null
    const change = close - closes[i - 1]
    if (i <= 14) {
      gain += Math.max(change, 0) / 14
      loss += Math.max(-change, 0) / 14
      if (i < 14) return null
    } else {
      gain = (13 * gain + Math.max(change, 0)) / 14
      loss = (13 * loss + Math.max(-change, 0)) / 14
    }
    return gain + loss === 0 ? 50 : 100 * gain / (gain + loss)
  })
  return { rsi, macd, signal, histogram }
}
