import Link from 'next/link'
import { markets } from '../lib/demo-markets'

export function MarketHeader({ region, onChange, timestamp }: {
  region: number
  onChange: (region: number) => void
  timestamp?: string
}) {
  return <header className="mast">
    <div className="wrap mast-inner">
      <Link className="brand" href="/"><span className="mark" aria-hidden="true"><i /><i /><i /></span>Stocklytics</Link>
      <div className="market-switch" role="group" aria-label="Market">
        {markets.map((item, index) => <button key={item.label} type="button"
          aria-pressed={region === index} aria-label={item.label} onClick={() => onChange(index)}>
          {item.shortLabel}
        </button>)}
      </div>
    </div>
    <div className="wrap intro">
      <div>
        <p className="eyebrow">{markets[region].label} · Equities</p>
        <h1>Market overview</h1>
      </div>
      <div className="skyline" aria-hidden="true">
        {Array.from({ length: 14 }, (_, index) => <i key={index} />)}
      </div>
      {timestamp && <p className="asof">Latest quote<br /><time dateTime={timestamp}>
        {new Date(timestamp).toISOString().slice(0, 16).replace('T', ' ')} UTC</time></p>}
    </div>
  </header>
}
