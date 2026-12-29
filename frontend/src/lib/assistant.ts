import type { StockQuote } from '../types/stock'
import type { RiskResult } from '../components/RiskOutlook'
import type { ActivityResult, Sentiment } from '../components/MarketInsights'
import { fetchData, money, signed } from './api'
import { portfolio, risk, type Position, type Prices } from './portfolio'

export type Answer = {
  title: string
  body: string
  source?: string
  links?: { title: string; url: string }[]
}

const topics = {
  risk: /\b(risk|risky|riskier|forecast|volatility|volatile|backtest|accuracy|model|mae|outlook)\b/i,
  sentiment: /\b(news|sentiment|headlines?|finbert|stories|coverage)\b/i,
  anomalies: /\b(anomal\w*|unusual|spikes?|outliers?|abnormal|flags?|flagged)\b/i,
  quote: /\b(price|prices|quote|worth|trading|change|doing|volume|compare|vs|today|performance)\b/i,
}
export type Topic = keyof typeof topics
type Plan = { topic: Topic; listings: StockQuote[] } | { base: string } | { help: string }

const questionWords = new Set((
  'five 5-day five-session 5-session day days session sessions next past week any the a an and or of what s is was ' +
  'are has been there do does this that my our for in on about how much can you i it its me stock listing company ' +
  'share shares selected current latest recent now activity signal signals detected please show give tell summarize ' +
  'explain check review get same level summary daily last market data annualized mean absolute error estimate ' +
  'expected high low like look today over from during with price action more up down changed moves moving ' +
  'did see have we seen could would trend analysis model forecasted compare performance versus'
).split(' '))

export function plan(question: string, selected: StockQuote | undefined, quotes: StockQuote[], previous?: Topic): Plan {
  if (/\b(buy|sell|recommend\w*|should i|target price|price prediction)\b/i.test(question))
    return { help: 'I can show volatility, prices and news. I can’t recommend trades or predict a target price.' }
  if (/\b(portfolio|holdings?|positions?|sharpe|var|allocation|exposure)\b/i.test(question))
    return { base: question.match(/\b(USD|EUR|INR)\b/i)?.[0].toUpperCase() ?? 'USD' }

  const listings = new Set<StockQuote>()
  const pool = selected ? [selected, ...quotes.filter(q => q.symbol !== selected.symbol)] : quotes
  const words = question.match(/[\w-]+(?:\.[\w-]+)*/g) ?? []
  for (const token of words) {
    const upper = token.toUpperCase()
    const matches = pool.filter(q => q.symbol === upper || q.symbol.split('.')[0] === upper ||
      (token.length >= 4 && q.company_name.split(' ')[0].toUpperCase() === upper))
    if (matches.length > 1) return { help: 'Several listings match ' + token + '. Select the full ticker above.' }
    if (matches.length) listings.add(matches[0])
    else if ((/^[A-Z]{2,10}(?:\.[A-Z]+)?$/.test(token) || token.includes('.') || question.includes('$' + token)) &&
      !Object.values(topics).some(pattern => pattern.test(token)) &&
      !/^(AI|US|INR|EUR|USD|SHOW|ME|WHAT|IS|THE|FOR|AND|HOW|MY|ANY|LATEST|ABOUT|ITS|ON|IN)$/.test(token))
      return { help: token + ' is outside the current watchlist. Find the listing in Markets first.' }
  }
  if (listings.size > 2 || (/\b(compare|vs|versus)\b/i.test(question) && listings.size !== 2))
    return { help: 'Include two watchlist tickers to compare, for example “Compare AAPL and SAP.DE risk”.' }
  const followUp = /\b(what about|how about|same for|and for)\b/i.test(question)
  const topic = (Object.keys(topics) as Topic[]).find(key => topics[key].test(question)) ??
    (followUp ? previous : undefined)
  // Never silently substitute the selected stock for an unfamiliar subject.
  if (!listings.size && topic) {
    const unknown = words.find(word => !Object.values(topics).some(pattern => pattern.test(word)) &&
      !/^\d+$/.test(word) && !questionWords.has(word.toLowerCase()))
    if (unknown) return { help: 'I couldn’t match “' + unknown + '”. Use a watchlist ticker or choose a suggested question.' }
  }
  if (!topic && !listings.size) return { help: 'Try a question about price, volatility, unusual activity, news or your saved portfolio.' }
  if (!listings.size && selected) listings.add(selected)
  if (!listings.size) return { help: 'Select a listing once quotes have loaded.' }
  return { topic: topic ?? 'quote', listings: [...listings] }
}

function timestamp(date: string) {
  return date.slice(0, 16).replace('T', ' ') + ' UTC'
}

export async function research(topic: Topic, stock: StockQuote, signal: AbortSignal): Promise<Answer> {
  const title = stock.symbol
  const path = '/stocks/' + encodeURIComponent(title)
  if (topic === 'quote') {
    const q = await fetchData<StockQuote>(path, signal)
    return { title, body: `${q.company_name} last traded at ${money(q.latest_price, q.currency)} (${signed(q.change_percent)}%). Volume: ${q.volume?.toLocaleString('en-US') ?? 'unavailable'}.`,
      source: q.source + ' · ' + timestamp(q.last_updated) }
  }
  if (topic === 'sentiment') {
    const { articles, counts, fetchedAt } = await fetchData<Sentiment>(path + '/sentiment', signal)
    return { title, body: articles.length
      ? `FinBERT classified ${articles.length} headlines over the past week. ${counts.positive} positive, ${counts.neutral} neutral and ${counts.negative} negative.`
      : 'No matching English headlines in the past seven days.',
      source: 'Google News · Checked ' + timestamp(fetchedAt),
      links: articles.filter(a => /^https:\/\//i.test(a.url)).slice(0, 3).map(a => ({
        title: `${a.title} · ${a.source} · ${a.publishedAt.slice(0, 10)} · ${a.label}`, url: a.url,
      })) }
  }
  const data = await fetchData<RiskResult | ActivityResult>(path + '/' + topic, signal)
  if ('required' in data) return { title, body: `Insufficient history. Found ${data.available} of ${data.required} required sessions.` }
  const cached = data.stale ? ' · Cached prices' : ''
  if ('forecast' in data) return { title,
    body: `Annualized volatility is forecast at ${data.forecast.toFixed(2)}% over the next five sessions, versus ${data.recent.toFixed(2)}% over the last 20. This estimates swing size in either direction. Backtest mean absolute error was ${data.mae.toFixed(2)} percentage points versus ${data.baselineMae.toFixed(2)} for the baseline.`,
    source: data.model + ' · ' + data.asOf + cached }
  const flags = data.sessions.filter(s => s.flagged)
  const latest = flags[0]
  return { title, body: `${flags.length} of the last ${data.sessions.length} sessions were flagged.` +
    (latest ? ` Most recent: ${latest.date}, ${signed(latest.change)}% price change${latest.volumeRatio == null ? '' : ', ' + latest.volumeRatio.toFixed(1) + '× volume'}.` : ''),
    source: 'Isolation Forest · Through ' + data.sessions[0].date + cached }
}

export async function holdings(book: Position[], base: string, signal: AbortSignal): Promise<Answer> {
  const title = 'Portfolio · ' + base
  if (!book.length) return { title, body: 'Add a holding in Portfolio to see your exposure and risk.', links: [{title:'Open Portfolio', url:'#portfolio'}] }
  const prices = await fetchData<Prices>('/stocks/portfolio?base=' + base + '&symbols=' +
    book.map(p => encodeURIComponent(p.symbol)).join(','), signal)
  const { rows, total, dates, returns } = portfolio(book, prices)
  if (rows.length !== book.length || !Number.isFinite(total) || total <= 0) throw Error('Incomplete prices')
  const largest = rows.sort((a,b) => b.value - a.value)[0]
  const stats = risk(returns, 0, 1)
  const gain = rows.reduce((sum, r) => sum + r.gain, 0)
  return { title, body: `Value ${money(total, base)}. Unrealized P&L at current FX: ${money(gain, base)}. Largest position: ${largest.symbol} (${(100 * largest.value / total).toFixed(1)}%). ` +
    (stats ? `Historical one-day 95% VaR: ${money(stats.var95 * total, base)}. Annualized Sharpe ratio at a 0% risk-free rate: ${stats.sharpe?.toFixed(2) ?? 'undefined'}. Losses can exceed VaR.` : 'Risk needs 60 common daily returns.'),
    source: 'Saved holdings · ' + rows.map(r => r.symbol + ' ' + timestamp(r.quote.last_updated)).join(' · ') +
      (stats ? ' · Returns through ' + dates.at(-1) : '') + (prices.assets.some(a => a.stale) ? ' · Cached history' : '') }
}
