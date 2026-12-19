import { Activity as Pulse } from 'lucide-react'
import { useStockData } from '../hooks/useStockData'
import { signed } from '../lib/api'

type Session = {
  date: string
  change: number
  volumeRatio: number | null
  flagged: boolean
  percentile: number
}
type Detection = { sessions: Session[]; trainingSessions: number; usesVolume: boolean; threshold: number }
type ActivityResult = (Detection | { available: number; required: number }) & { stale: boolean }

function day(date: string) {
  return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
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
