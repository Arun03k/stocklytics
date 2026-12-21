import { useEffect, useMemo, useRef, useState } from 'react'
import type { Candle } from '../../types/stock'
import { compact } from '../../lib/api'
import { indicators } from '../../lib/indicators'

export function periodDate(value: string, intraday: boolean) {
  return new Date(value).toLocaleString('en-US', intraday
    ? { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' }
    : { month: 'short', day: 'numeric', timeZone: 'UTC' })
}

type Props = {
  data: Candle[]
  warmup?: Candle[]
  intraday: boolean
  currency: string
  line: boolean
  showRsi: boolean
  showMacd: boolean
}

const positive = 'var(--up)'
const negative = 'var(--down)'
const format = (value: number | null) => value === null ? '—' : value.toFixed(2)
const rsiY = (value: number) => 105 - value * .8

export function PriceChart({ data, warmup, intraday, currency, line, showRsi, showMacd }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(680)
  const [cursor, setCursor] = useState<number | null>(null)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(host.current!)
    return () => observer.disconnect()
  }, [])

  const series = useMemo(() => {
    const all = indicators([...(warmup ?? []), ...data].map(candle => candle.close))
    return {
      rsi: all.rsi.slice(-data.length), macd: all.macd.slice(-data.length),
      signal: all.signal.slice(-data.length), histogram: all.histogram.slice(-data.length),
    }
  }, [data, warmup])
  const index = Math.min(cursor ?? data.length - 1, data.length - 1)
  const current = data[index]
  const last = data[data.length - 1]
  const plot = Math.max(100, width - 72)
  const step = plot / data.length
  const x = (i: number) => (i + .5) * step
  const bar = Math.min(24, Math.max(1, step * .69))
  const low = Math.min(...data.map(c => c.low))
  const high = Math.max(...data.map(c => c.high))
  const padding = (high - low) * .07 || Math.abs(low) * .005 || 1
  const top = high + padding
  const span = top - low + padding
  const priceHeight = width > 500 ? 270 : 220
  const priceY = (price: number) => 10 + (top - price) * priceHeight / span
  const volume = Math.max(1, ...data.map(c => c.volume ?? 0))
  const maxMacd = Math.max(.001, ...[...series.macd, ...series.signal, ...series.histogram].map(n => Math.abs(n ?? 0)))
  const macdY = (value: number) => 66 - 39 * value / maxMacd
  const pricePanel = priceHeight + 66
  const height = pricePanel + (showRsi ? 114 : 0) + (showMacd ? 114 : 0)
  const ticks = Math.min(data.length, Math.max(2, Math.floor(plot / 84)))
  const positions = Array.from({ length: ticks }, (_, i) => Math.round(i * (data.length - 1) / Math.max(1, ticks - 1)))
  const lastColor = last.close >= last.open ? positive : negative

  function trace(values: (number | null)[], scale: (v: number) => number, color: string) {
    const points = values.map((value, i) => value === null ? '' : x(i) + ',' + scale(value)).join(' ')
    return <polyline points={points} fill="none" stroke={color} strokeLinejoin="round" strokeWidth="1.7" />
  }

  return <div ref={host} className="terminal-chart" role="group" aria-label={`Closing price chart in ${currency}`}
    tabIndex={0} onBlur={() => setCursor(null)}
    onKeyDown={event => {
      if (event.key === 'Escape') setCursor(null)
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault()
        setCursor(Math.max(0, Math.min(data.length - 1, index + (event.key === 'ArrowLeft' ? -1 : 1))))
      }
    }}>
    <div className="ohlc">
      <time dateTime={current.timestamp}>{periodDate(current.timestamp, intraday)}{intraday && ' UTC'}</time>
      {(['open', 'high', 'low', 'close'] as const).map(key =>
        <span key={key}>{key[0].toUpperCase()} <b className={current.close >= current.open ? 'gain' : 'loss'}>{format(current[key])}</b></span>)}
      <span>Vol <b>{compact(current.volume)}</b></span>
    </div>
    <svg width="100%" height={height + 28} role="img" aria-label={line ? 'Closing prices' : 'Candlesticks and volume'}
      onPointerLeave={() => setCursor(null)}
      onPointerMove={event => {
        const offset = event.clientX - event.currentTarget.getBoundingClientRect().left
        setCursor(Math.max(0, Math.min(data.length - 1, Math.floor(offset / step))))
      }}>
      {positions.map((i, j) => <g key={i}>
        <line x1={x(i)} x2={x(i)} y2={height} className="gridline" />
        <text x={x(i)} y={height + 18} textAnchor={j === 0 ? 'start' : j === positions.length - 1 ? 'end' : 'middle'}>
          {periodDate(data[i].timestamp, intraday)}
        </text>
      </g>)}
      {[0, 1, 2, 3, 4, 5].map(tick => {
        const value = top - tick * span / 5
        const y = priceY(value)
        return <g key={tick}>
          <line y1={y} y2={y} x2={plot} className="gridline" />
          {Math.abs(y - priceY(last.close)) > 16 && <text x={plot + 7} y={y + 4}>{format(value)}</text>}
        </g>
      })}
      {data.map((c, i) => {
        const color = c.close >= c.open ? positive : negative
        const volumeHeight = (c.volume ?? 0) / volume * 42
        return <g key={c.timestamp} fill={color}>
          {!line && <>
            <line x1={x(i)} x2={x(i)} y1={priceY(c.high)} y2={priceY(c.low)} stroke={color} />
            <rect x={x(i) - bar / 2} width={bar} y={priceY(Math.max(c.open, c.close))}
              height={Math.max(1, Math.abs(priceY(c.open) - priceY(c.close)))} />
          </>}
          <rect x={x(i) - bar / 2} y={pricePanel - 7 - volumeHeight} width={bar} height={volumeHeight} opacity=".42" />
        </g>
      })}
      {line && trace(data.map(c => c.close), priceY, 'var(--accent)')}
      <g transform={`translate(0 ${priceY(last.close)})`}>
        <line x2={plot} stroke={lastColor} strokeDasharray="4 4" opacity=".8" />
        <rect x={plot} y={-10} width={70} height={20} rx={3} fill={lastColor} />
        <text x={plot + 35} y={4} textAnchor="middle" className="last-price">{format(last.close)}</text>
      </g>
      {showRsi && <g transform={`translate(0 ${pricePanel})`} aria-label="RSI 14">
        <line x2={width} className="gridline" />
        <text y={18} className="indicator">RSI (14) <tspan fill="var(--purple)">{format(series.rsi[index])}</tspan></text>
        <rect y={rsiY(70)} width={plot} height={rsiY(30) - rsiY(70)} fill="var(--purple)" opacity=".07" />
        {[70, 30].map(level => <g key={level}>
          <line x2={plot} y1={rsiY(level)} y2={rsiY(level)} stroke="var(--purple)" opacity=".45" strokeDasharray="4 4" />
          <text x={plot + 7} y={rsiY(level) + 4}>{level}</text>
        </g>)}
        {trace(series.rsi, rsiY, 'var(--purple)')}
        {series.rsi.at(-1) === null && <text x={6} y={68}>Needs 15 closes</text>}
      </g>}
      {showMacd && <g transform={`translate(0 ${pricePanel + (showRsi ? 114 : 0)})`} aria-label="MACD 12 26 9">
        <line x2={width} className="gridline" />
        <text y={18} className="indicator">MACD (12, 26, 9)
          <tspan dx={9} fill="var(--blue)">{format(series.macd[index])}</tspan>
          <tspan dx={9} fill="var(--gold)">{width > 430 && 'Signal '}{format(series.signal[index])}</tspan>
          <tspan dx={9} fill={(series.histogram[index] ?? 0) >= 0 ? positive : negative}>{width > 430 && 'Hist '}{format(series.histogram[index])}</tspan>
        </text>
        {[maxMacd, 0, -maxMacd].map(value => <g key={value}>
          <line x2={plot} y1={macdY(value)} y2={macdY(value)} className="gridline" />
          <text x={plot + 7} y={macdY(value) + 4}>{format(value)}</text>
        </g>)}
        {series.histogram.map((n, i) => n !== null &&
          <rect key={i} x={x(i) - bar / 2} y={macdY(Math.max(0, n))} width={bar}
            height={Math.abs(macdY(n) - macdY(0))} opacity=".7" fill={n >= 0 ? positive : negative} />)}
        {trace(series.macd, macdY, 'var(--blue)')}
        {trace(series.signal, macdY, 'var(--gold)')}
        {series.signal.at(-1) === null && <text x={6} y={60}>Signal needs 34 closes</text>}
      </g>}
      {cursor !== null && <g stroke="var(--muted)" strokeDasharray="3 3">
        <line x1={x(index)} x2={x(index)} y2={height} />
        <line x2={plot} y1={priceY(current.close)} y2={priceY(current.close)} />
      </g>}
    </svg>
  </div>
}
