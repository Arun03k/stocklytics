import { useMemo, useState, useSyncExternalStore } from 'react'
import { Wallet, ChevronDown } from 'lucide-react'
import { Area, AreaChart, ResponsiveContainer, XAxis, YAxis } from 'recharts'
import { useStockData } from '../hooks/useStockData'
import { money } from '../lib/api'
import { portfolio, risk, type Position, type Prices } from '../lib/portfolio'
import type { StockQuote } from '../types/stock'

const key = 'stocklytics-portfolio-v1'
function subscribe(update: () => void) {
  window.addEventListener('storage', update)
  return () => window.removeEventListener('storage', update)
}
function read() {
  try { return localStorage.getItem(key) } catch { return null }
}
function parse(raw: string | null): Position[] {
  try {
    const data = JSON.parse(raw ?? '[]')
    if (Array.isArray(data) && data.length <= 20 && data.every(p =>
      typeof p.symbol === 'string' && /^[A-Z0-9.-]+$/.test(p.symbol) &&
      Number.isFinite(p.shares) && p.shares > 0 && Number.isFinite(p.cost) && p.cost >= 0)) return data
  } catch { return [] }
  return []
}

export function readPositions() {
  return parse(read())
}

export function Portfolio({ stock, select, standalone = false }: { stock?: StockQuote; select: (symbol: string) => void; standalone?: boolean }) {
  const saved = useSyncExternalStore(subscribe, read, () => null)
  const [temporary, setTemporary] = useState<Position[]>()
  const book = useMemo(() => temporary ?? parse(saved), [temporary, saved])
  const [base, setBase] = useState('USD')
  const [open, setOpen] = useState(false)
  const current = book.find(p => p.symbol === stock?.symbol)
  const request = useStockData<Prices>((open || standalone) && book.length ?
    '/stocks/portfolio?base=' + base + '&symbols=' + book.map(p => encodeURIComponent(p.symbol)).join(',') : null, 60000)
  function save(next: Position[]) {
    try {
      localStorage.setItem(key, JSON.stringify(next))
      setTemporary(undefined)
      window.dispatchEvent(new Event('storage'))
    } catch { setTemporary(next) }
  }
  function remove(symbol: string) { save(book.filter(p => p.symbol !== symbol)) }
  return <section className="panel pf" aria-label="Portfolio">
    {!standalone && <button className="pf-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
      <Wallet size={17}/>Portfolio <span>{book.length} holdings</span><ChevronDown size={16}/>
    </button>}
    {(open || standalone) && <div className="pf-body">
      <p>Virtual holdings · Saved in this browser. Select a stock in Markets or switch markets to add it here.</p>
      {temporary && <p role="alert">Storage unavailable. Changes last only until reload.</p>}
      <div className="pf-flex">
        {stock && <form className="pf-flex" key={stock.symbol + ':' + (current?.shares ?? '') + ':' + current?.cost}
          onSubmit={event => {
            event.preventDefault()
            const data = new FormData(event.currentTarget)
            const item = { symbol: stock.symbol, shares: Number(data.get('shares')), cost: Number(data.get('cost')) }
            save(current ? book.map(p => p === current ? item : p) : [...book, item])
          }}>
          <strong>{stock.symbol}</strong>
          <label>Shares<input required name="shares" type="number" step="any" min="0.000001" max="1000000000" defaultValue={current?.shares ?? 1}/></label>
          <label>Avg cost ({stock.currency})<input required name="cost" type="number" step="any" min="0" max="1000000000" defaultValue={current?.cost ?? stock.latest_price}/></label>
          <button disabled={!current && book.length >= 20}>{current ? 'Update holding' : book.length >= 20 ? '20 holding limit' : 'Add holding'}</button>
        </form>}
        <label>Base currency<select value={base} onChange={e => setBase(e.target.value)}>
          {['USD','EUR','INR'].map(c => <option key={c}>{c}</option>)}
        </select></label>
      </div>
      {book.length > 0 && !request && <p role="status">Loading prices and exchange rates…</p>}
      {request?.failed && <p className="notice" role="alert">Refresh failed. {request.data ? 'Showing previous values.' : 'Totals unavailable until all prices and FX rates load.'} Retrying automatically.</p>}
      {request?.data ? <Analysis book={book} prices={request.data} remove={remove} select={select}/> :
        book.map(p => <button key={p.symbol} onClick={() => remove(p.symbol)}>Remove {p.symbol}</button>)}
    </div>}
  </section>
}

type Props = { book: Position[]; prices: Prices; remove: (s: string) => void; select: (s: string) => void }
function Analysis({ book, prices, remove, select }: Props) {
  const [days, setDays] = useState(20)
  const [rate, setRate] = useState('0')
  const { rows, total, dates, returns } = useMemo(() => portfolio(book, prices), [book, prices])
  const valid = rate !== '' && Number(rate) >= -10 && Number(rate) <= 100
  const stats = useMemo(() => risk(returns, valid ? Number(rate) : 0, days), [returns, rate, valid, days])
  const cash = (n: number) => money(n, prices.base)
  const gain = rows.reduce((s, r) => s + r.gain, 0)
  const end = stats?.band.at(-1)
  return <>
    <div className="pf-metrics">
      <div>Market value · {prices.base}<b>{cash(total)}</b></div>
      <div>Unrealized P&amp;L · current FX<b className={gain < 0 ? 'loss' : 'gain'}>{cash(gain)}</b></div>
      <div>Annual volatility<b>{stats ? (100 * stats.volatility).toFixed(2) + '%' : '—'}</b></div>
      <div>Sharpe ratio<b>{valid ? stats?.sharpe?.toFixed(2) ?? '—' : '—'}</b></div>
      <div>1-day VaR · 95%<b>{stats ? cash(stats.var95 * total) : '—'}</b></div>
    </div>
    <div className="table-scroll"><table><thead><tr>{['Holding','Shares','Avg cost','Latest','Weight','Value','P&L',''].map(h => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{rows.map(r => <tr key={r.symbol}>
        <td><button onClick={() => select(r.symbol)} aria-label={'Edit ' + r.symbol}>{r.symbol}</button></td>
        <td>{r.shares}</td><td>{money(r.cost, r.quote.currency)}</td><td>{money(r.quote.latest_price, r.quote.currency)}</td>
        <td>{(100*r.value/total).toFixed(1)}%</td><td>{cash(r.value)}</td>
        <td className={r.gain < 0 ? 'loss' : 'gain'}>{cash(r.gain)}</td>
        <td><button aria-label={'Remove ' + r.symbol} onClick={() => remove(r.symbol)}>Remove</button></td>
      </tr>)}</tbody></table></div>
    <p>Click a ticker to edit. Oldest quote (UTC) {rows.map(r => r.quote.last_updated).sort()[0].slice(0,16).replace('T',' ')}
      {prices.fx.map(f => <span key={f.currency}> · USD/{f.currency} {f.rate.toFixed(5)} ({f.updated.slice(0,10)})</span>)}</p>
    {prices.assets.some(a => a.stale) && <p className="notice">Risk estimates use cached history.</p>}
    {stats && end ? <div className="pf-sim">
      <div><h2>Monte Carlo · 10,000 paths</h2>
        <p>Projected change (%) · Median and 5th–95th percentile range</p>
        <ResponsiveContainer width="100%" height={180}>
          <AreaChart data={stats.band.map(p => ({day:p.day, range:[(p.low-1)*100,(p.high-1)*100], middle:(p.median-1)*100}))}>
            <XAxis type="number" dataKey="day" domain={[0,days]} unit="d" fontSize={11}/>
            <YAxis width={48} unit="%" fontSize={11}/>
            <Area dataKey="range" stroke="none" fill="var(--accent)" fillOpacity={0.2} isAnimationActive={false}/>
            <Area dataKey="middle" stroke="var(--accent)" strokeWidth={2} fill="none" isAnimationActive={false}/>
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div><div className="pf-flex">
        <label>Horizon<select value={days} onChange={e => setDays(Number(e.target.value))}>
          {[5,20,60].map(d => <option key={d} value={d}>{d} sessions</option>)}</select></label>
        <label>Risk-free % / year<input type="number" min="-10" max="100" step="any" value={rate} onChange={e => setRate(e.target.value)}/></label>
      </div>
      {!valid && <p>Enter a rate from −10 to 100.</p>}
      <p>Median ending value</p><strong>{cash(end.median * total)}</strong>
      <p>5th–95th percentile · {cash(end.low * total)} – {cash(end.high * total)}</p>
      <p>{returns.length} common returns through {dates.at(-1)}</p></div>
    </div> : <p>Risk analytics need 60 common returns. Available {returns.length}.</p>}
    <details><summary>Assumptions and limitations</summary>
      <p>Current weights rebalanced each common trading date, using one year of closes and historical FX. Holidays can create multi-day gaps. Sharpe uses daily excess returns and sample deviation, annualized over 252 sessions. Historical VaR uses the fifth percentile loss threshold. Simulations independently resample past portfolio returns. Losses can exceed the estimates.</p>
      <p>Prices may be delayed. P&amp;L converts local price gains at current FX and excludes currency gains on principal, dividends, fees and taxes. No trades are placed.</p>
    </details>
  </>
}
