import Link from 'next/link'
import { Clock3, Moon, Sun } from 'lucide-react'
import { markets } from '../lib/demo-markets'
import { useStockData } from '../hooks/useStockData'
import { signed } from '../lib/api'

type Benchmark = { symbol: string; name: string; stale?: boolean } & (
  { level: null } | { level: number; changePercent: number; asOf: string; closes: number[] }
)

export function mergeIndices(fresh: Benchmark[], previous: Benchmark[] = []) {
  return fresh.map(item => {
    const old = previous.find(p => p.symbol === item.symbol)
    if (!old || old.level === null) return item
    if (item.level === null) return { ...old, stale: true }
    return item.asOf < old.asOf ? { ...old, stale: true } : item
  })
}

function stamp(value: string, india: boolean) {
  return new Date(value).toLocaleString('en-GB', { timeZone: india ? 'Asia/Kolkata' : 'UTC',
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' }) + (india ? ' IST' : ' UTC')
}

function IndexQuote({ item, india, observedAt }: { item: Benchmark; india: boolean; observedAt: number }) {
  if (item.level === null) return <div><strong>{item.name}</strong>Unavailable</div>
  const age = Math.floor((observedAt - Date.parse(item.asOf)) / 60000)
  const min = Math.min(...item.closes)
  const spread = Math.max(...item.closes) - min || 1
  const line = item.closes.map((value, i) =>
    `${i * 120 / (item.closes.length - 1)},${32 - (value - min) / spread * 29}`).join(' ')
  const gradient = 'fill-' + item.symbol.slice(1)
  return <div className={item.changePercent < 0 ? 'loss' : 'gain'}
    title={`Yahoo Finance · ${item.asOf.slice(0, 16).replace('T', ' ')} UTC · 1 month`}>
    <section><strong>{item.name}</strong>
      <span>{item.level.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
      <b>{signed(item.changePercent)}%</b>
      <time dateTime={item.asOf}>{item.stale && 'Cached · '}{stamp(item.asOf, india)}
        {age >= 2 && <span> · {age < 60 ? age + 'm' : age < 1440 ? Math.floor(age/60) + 'h' : Math.floor(age/1440) + 'd'} old</span>}
      </time>
    </section>
    <svg viewBox="0 0 120 38" role="img" aria-label={item.name + ' one-month trend'}>
      <defs><linearGradient id={gradient} x2="0" y2="1">
        <stop stopColor="currentColor" stopOpacity=".25" /><stop offset="1" stopColor="currentColor" stopOpacity="0" />
      </linearGradient></defs>
      <polygon points={`0,38 ${line} 120,38`} fill={`url(#${gradient})`} />
      <polyline points={line} fill="none" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.7" />
    </svg>
  </div>
}

export function MarketHeader({ region, onChange, timestamp, light, toggleTheme }: {
  region: number
  onChange: (region: number) => void
  timestamp?: string
  light: boolean
  toggleTheme: () => void
}) {
  const market = region === 0 ? 'US' : markets[region].label
  const indices = useStockData<Benchmark[]>(`/stocks/indices?market=${market}`, 10_000, mergeIndices)
  const mode = light ? 'dark' : 'light'
  return <header className="mast">
    <div className="wrap mast-inner">
      <Link className="brand" href="/"><span className="mark" aria-hidden="true"><i /><i /><i /></span>Stocklytics</Link>
      <div className="market-switch" role="group" aria-label="Market">
        {markets.map((item, index) => <button key={item.label} type="button"
          aria-pressed={region === index} aria-label={item.label} onClick={() => onChange(index)}>
          {item.label}
        </button>)}
      </div>
      <div className="utilities">
        {timestamp && <time dateTime={timestamp}><Clock3 size={14} /> Quote {stamp(timestamp, market === 'India')}</time>}
        <button type="button" className="theme-toggle" onClick={toggleTheme} aria-label={`Switch to ${mode} mode`} title={`Switch to ${mode} mode`}>
          {light ? <Moon size={18} /> : <Sun size={18} />}
        </button>
      </div>
    </div>
    <div className="index-band">
      <div className="wrap indices" aria-label={market + ' market indices'} role="group">
        {indices?.data?.map(item => <IndexQuote key={item.symbol} item={item} observedAt={indices.observedAt} india={market === 'India'} />)}
        {(!indices || indices.failed) && <p role="status">{indices?.failed ? 'Index refresh unavailable' : 'Loading indices…'}</p>}
      </div>
    </div>
  </header>
}
