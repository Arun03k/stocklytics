import { Activity as Pulse, Newspaper } from 'lucide-react'
import { useStockData } from '../hooks/useStockData'
import { signed } from '../lib/api'

const tones = ['positive', 'neutral', 'negative'] as const
type Tone = typeof tones[number]
type Headline = {
  title: string
  source: string
  url: string
  publishedAt: string
  label: Tone
  confidence: number
}
export type Sentiment = { articles: Headline[]; counts: Record<Tone, number>; fetchedAt: string }
type Session = {
  date: string
  change: number
  volumeRatio: number | null
  flagged: boolean
  percentile: number
}
type Detection = { sessions: Session[]; trainingSessions: number; usesVolume: boolean; threshold: number }
export type ActivityResult = (Detection | { available: number; required: number }) & { stale: boolean }

function day(date: string) {
  return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}

function Headlines({ items }: { items: Headline[] }) {
  return <ul>{items.map(article => <li key={article.url}>
    <div className="story-source">
      <span>{article.source} · <time dateTime={article.publishedAt}>{day(article.publishedAt)}</time></span>
      <span className={article.label} title="FinBERT confidence">{article.label} {Math.round(article.confidence * 100)}%</span>
    </div>
    <a href={article.url} target="_blank" rel="noopener noreferrer">{article.title} ↗</a>
  </li>)}</ul>
}

export function News({ symbol }: { symbol: string }) {
  const request = useStockData<Sentiment>(`/stocks/${encodeURIComponent(symbol)}/sentiment`, 600_000)
  const data = request?.data
  const articles = data?.articles ?? []
  return <section className="panel news" aria-label="News sentiment">
    <h2><Newspaper size={16} /> News sentiment</h2>
    <p>FinBERT · {symbol} · Last 7 days</p>
    {!request && <p role="status">Analyzing headlines…</p>}
    {request?.failed && <p className="notice" role="status">News refresh failed. Retrying automatically.</p>}
    {data && (articles.length === 0 ? <p>No recent matching English headlines.</p> : <>
      <div className="distribution" aria-hidden="true">{tones.map(tone =>
        <span key={tone} className={tone} style={{ width: data.counts[tone] / articles.length * 100 + '%' }} />)}</div>
      <div className="counts">{tones.map(tone =>
        <span key={tone} className={tone}>{data.counts[tone]} {tone}</span>)}</div>
      <Headlines items={articles.slice(0, 3)} />
      {articles.length > 3 && <details>
        <summary>More headlines ({articles.length - 3})</summary>
        <Headlines items={articles.slice(3)} />
      </details>}
      <p className="news-note">Percentages show model confidence in each headline’s tone. Google News · Checked {data.fetchedAt.slice(11, 16)} UTC</p>
    </>)}
  </section>
}

function Sessions({ data }: { data: Detection }) {
  const flagged = data.sessions.filter(item => item.flagged)
  const latest = data.sessions[0]
  return <>
    <div className="activity-title">
      <h2><Pulse size={16} /> Unusual activity</h2>
      <span>{flagged.length} flagged · {data.sessions.length} sessions through {day(latest.date)}</span>
    </div>
    <div className="activity-strip" aria-label="Anomaly scores from oldest to newest">
      {[...data.sessions].reverse().map(item => <span key={item.date} className={item.flagged ? 'flag' : ''}
        title={day(item.date) + ' · ' + item.percentile + ' percentile'}
        style={{ height: Math.max(10, item.percentile) + '%' }} />)}
    </div>
    {flagged.length === 0 && <p>No session exceeded the alert threshold.</p>}
    <ul>{(flagged.length ? flagged : [latest]).map(item => <li key={item.date}>
      <strong>{day(item.date)}</strong>
      <span className={item.change < 0 ? 'loss' : 'gain'}>{signed(item.change)}%</span>
      {data.usesVolume && <span>{item.volumeRatio?.toFixed(2)}× volume</span>}
      <span>{item.percentile.toFixed(1)} percentile</span>
    </li>)}</ul>
    <details>
      <summary>How alerts work</summary>
      <p>Isolation Forest compares daily log returns{data.usesVolume ? ' and volume relative to the prior 20-session median' : ' alone because volume data is incomplete'} with {data.trainingSessions} earlier sessions.
        Scores above the {data.threshold}th percentile of training scores are flagged. The chart runs from oldest to newest.</p>
    </details>
  </>
}

export function Activity({ symbol }: { symbol: string }) {
  const request = useStockData<ActivityResult>(`/stocks/${encodeURIComponent(symbol)}/anomalies`, 300_000)
  const data = request?.data
  return <section className="panel activity" aria-label="Unusual activity">
    {!request && <p role="status">Checking for unusual activity…</p>}
    {request?.failed && <p className="notice" role="status">Activity refresh failed. Retrying automatically.</p>}
    {data?.stale && <p className="notice">Activity uses cached market data.</p>}
    {data && ('required' in data
      ? <p>Activity detection needs {data.required} completed sessions. This listing has {data.available}.</p>
      : <Sessions data={data} />)}
  </section>
}
