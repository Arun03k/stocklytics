'use client'

import { useState, useSyncExternalStore } from 'react'
import { Bookmark, ChartCandlestick, ChartLine, Plus, Search } from 'lucide-react'
import { MarketHeader } from '../../src/components/MarketHeader'
import { Portfolio } from '../../src/components/Portfolio'
import { Navigation, Workspace, useWorkspace } from '../../src/components/Workspace'
import './workspace.css'
import { LiveRisk } from '../../src/components/RiskOutlook'
import { Activity, News } from '../../src/components/MarketInsights'
import './dashboard.css'
import './portfolio.css'
import './assistant.css'
import { PriceChart, periodDate } from '../../src/components/ui/PriceChart'
import { useStockData } from '../../src/hooks/useStockData'
import { compact, money, signed } from '../../src/lib/api'
import type { StockHistory, StockQuote } from '../../src/types/stock'

const regions = ['US', 'Europe', 'India'] as const
const ranges = ['1d', '1w', '1m', '3m', '6m', 'y'] as const

function subscribeTheme(update: () => void) {
  window.addEventListener('storage', update)
  return () => window.removeEventListener('storage', update)
}

function savedTheme() {
  try { return localStorage.getItem('stocklytics-theme') === 'light' }
  catch { return false }
}
type Listing = Pick<StockQuote, 'symbol' | 'company_name' | 'exchange'>

export default function Dashboard() {
  const active = useWorkspace()
  const persistedLight = useSyncExternalStore(subscribeTheme, savedTheme, () => false)
  const [override, setOverride] = useState<boolean>()
  const light = override ?? persistedLight
  const [line, setLine] = useState(false)
  const [showRsi, setShowRsi] = useState(true)
  const [showMacd, setShowMacd] = useState(true)
  const [search, setSearch] = useState('')
  const [symbol, selectSymbol] = useState('')
  const [selectedRegion, setSelectedRegion] = useState(0)
  const [range, setRange] = useState<typeof ranges[number]>('3m')
  const [lookup, setLookup] = useState('')
  const [submitted, setSubmitted] = useState('')
  const feed = useStockData<StockQuote[]>('/stocks/', 15_000)
  const quotes = feed?.data ?? []
  const savedStock = quotes.find(q => q.symbol === symbol)
  const alternate = useStockData<StockQuote>(symbol && !savedStock ? `/stocks/${encodeURIComponent(symbol)}` : null, 15_000)
  const results = useStockData<Listing[]>(submitted ? `/stocks/search?q=${encodeURIComponent(submitted)}` : null, null)
  const stock = symbol ? savedStock ?? alternate?.data : quotes[0]
  const history = useStockData<StockHistory>(stock && active === 'markets' ? `/stocks/${encodeURIComponent(stock.symbol)}/history?timeframe=${range}&warmup=true` : null, 60_000)
  const candles = history?.data?.data ?? []
  const source = stock?.source
  const providerUrl = source === 'Twelve Data' ? 'https://twelvedata.com/' : 'https://finance.yahoo.com/'
  const query = search.trim().toLowerCase()
  const market = stock?.market ?? regions[selectedRegion]
  const region = regions.indexOf(market)
  const watchlist = query ? quotes : quotes.filter(q => q.market === market)
  const matches = watchlist.filter(q => [q.symbol, q.company_name, q.market, q.exchange].join(' ').toLowerCase().includes(query))
  const intraday = range === '1d'

  function toggleTheme() {
      try {
        localStorage.setItem('stocklytics-theme', light ? 'dark' : 'light')
        window.dispatchEvent(new Event('storage'))
      } catch { setOverride(!light) }
  }
  function choose(s: string) { selectSymbol(s); setSearch('') }
  return <div className="market" data-market={region} data-theme={light ? 'light' : 'dark'}>
    <MarketHeader light={light} toggleTheme={toggleTheme} region={region} timestamp={stock?.last_updated} onChange={index => {
      setSelectedRegion(index)
      const first = quotes.find(q => q.market === regions[index])
      selectSymbol(first?.symbol ?? ['AAPL', 'SAP.DE', 'RELIANCE.NS'][index])
      setSearch('')
      setLookup('')
      setSubmitted('')
    }} />
    <main className="wrap">
      <h1 className="visually-hidden">Market overview</h1>
      <Navigation active={active}/>
      {active !== 'markets' && <Workspace active={active} stock={stock} quotes={quotes} choose={choose} light={light} toggle={toggleTheme}/>}
      {(active === 'markets' || active === 'portfolio') && <Portfolio standalone={active === 'portfolio'} stock={stock} select={choose}/>}
      {feed?.failed && <p className="notice" role="alert">Quote feed unavailable. {stock ? 'Showing the last received prices.' : 'Check that the API is running.'} Retrying automatically.</p>}
      {active === 'markets' && <><div className="workspace">
        <div className="sidebar">
          <aside className="panel watch"><div className="watch-head"><h2><Bookmark size={16} /> Watchlist</h2><span className="count">{matches.length}</span></div>
            <label className="watch-search"><Search size={15} />
              <input type="search" aria-label="Filter watchlist" placeholder="Search stocks" value={search} onChange={e => setSearch(e.target.value)} />
            </label>
            <div className="symbols">{matches.map(item => <button key={item.symbol} type="button" className="symbol"
              aria-pressed={stock?.symbol === item.symbol} onClick={() => selectSymbol(item.symbol)}>
              <span><strong>{item.symbol}</strong><small>{item.company_name}</small></span>
              <span className="numbers"><strong>{money(item.latest_price, item.currency)}</strong>
                <small className={item.change < 0 ? 'loss' : 'gain'}>{signed(item.change_percent)}%</small></span>
            </button>)}</div>
            {!matches.length && <p className="empty">{quotes.length ? 'No matching symbols.' : feed?.failed ? 'Waiting for quotes…' : 'Loading watchlist…'}</p>}
            <details className="demo-lookup stock-lookup">
              <summary><Plus size={15} />Find more stocks</summary>
              <form onSubmit={event => {
                event.preventDefault()
                if (lookup.trim().length >= 2) setSubmitted(lookup.trim())
              }}>
                <label>Ticker or company
                  <input type="search" value={lookup} onChange={event => setLookup(event.target.value)} minLength={2} maxLength={80} required />
                </label>
                <button type="submit">Search market listings</button>
                <button type="button" disabled={!/^[A-Z0-9][A-Z0-9-]{0,19}(\.[A-Z]{1,3})?$/.test(lookup.trim().toUpperCase())}
                  onClick={() => selectSymbol(lookup.trim().toUpperCase())}>Open ticker</button>
              </form>
              {submitted && <div>
                {results?.data?.map(item => <button key={item.symbol} className="symbol" type="button"
                  aria-pressed={symbol === item.symbol} onClick={() => selectSymbol(item.symbol)}>
                  <span><strong>{item.symbol}</strong><small>{item.company_name} · {item.exchange}</small></span>
                </button>)}
                {!results && <p role="status">Searching…</p>}
                {results?.failed && <p role="status">Market lookup is unavailable.</p>}
                {results?.data?.length === 0 && <p role="status">No supported listings found.</p>}
              </div>}
            </details>
          </aside>
          {stock && <Activity key={stock.symbol} symbol={stock.symbol} />}
        </div>
        <div className="analysis">
          <section className="panel detail" aria-label="Selected equity">
            {stock ? <>
              <div className="equity">
                <div><h2>{stock.company_name}</h2><p className="eyebrow">{stock.symbol} · {stock.exchange} · {stock.currency}</p></div>
                <div className="numbers"><strong className="price">{money(stock.latest_price, stock.currency)}</strong>
                  <span className={stock.change < 0 ? 'loss' : 'gain'} title="Change vs. previous close">{signed(stock.change)} ({signed(stock.change_percent)}%)</span>
                </div>
              </div>
              <div className="chart-heading">
                <div className="ranges" role="group" aria-label="Chart range">
                  {ranges.map(r => <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}>{r === 'y' ? '1Y' : r.toUpperCase()}</button>)}
                </div>
                <div className="tools" role="group" aria-label="Chart type and indicators">
                  <button type="button" title="Candlestick chart" aria-label="Candlestick chart" aria-pressed={!line} onClick={() => setLine(false)}><ChartCandlestick size={17} /></button>
                  <button type="button" title="Line chart" aria-label="Line chart" aria-pressed={line} onClick={() => setLine(true)}><ChartLine size={17} /></button>
                  <button type="button" aria-pressed={showRsi} onClick={() => setShowRsi(!showRsi)}>RSI</button>
                  <button type="button" aria-pressed={showMacd} onClick={() => setShowMacd(!showMacd)}>MACD</button>
                </div>
              </div>
              {history?.failed && <p role="alert" className="notice">Price history unavailable. Retrying automatically.</p>}
              {history?.data?.stale && <p role="status" className="notice">Showing the last stored history while the provider is unavailable.</p>}
              {candles.length ? <PriceChart key={stock.symbol + range} data={candles} warmup={history?.data?.warmup}
                line={line} showRsi={showRsi} showMacd={showMacd} intraday={intraday} currency={stock.currency} /> : <p className="chart empty">{history?.failed ? 'Waiting for history…' : 'Loading price history…'}</p>}
              <dl className="stats">{[['Session volume', compact(stock.volume)], ...(stock.avg_volume === null ? [] : [['Avg. daily volume', compact(stock.avg_volume)]]), ...(stock.market_cap === null ? [] : [['Market cap', stock.currency + ' ' + compact(stock.market_cap)]])].map(([label, value]) =>
                <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
            </> : <p className="empty">{alternate?.failed ? `Quote unavailable for ${symbol}.` : feed?.failed ? 'Waiting for the feed to reconnect…' : 'Loading equity details…'}</p>}
          </section>
        </div>
        <div className="insights">
          {stock && <LiveRisk key={'risk-' + stock.symbol} symbol={stock.symbol} />}
          {stock && <News key={stock.symbol} symbol={stock.symbol} />}
        </div>
      </div>
      {stock && candles.length > 0 && <section className="panel ledger"><div className="ledger-title"><h2>Recent candles</h2>
        <span>{stock.symbol} · {intraday ? 'Hourly · UTC' : 'Daily · Exchange dates'}</span></div>
        <div className="table-scroll"><table><thead><tr>{['Period', 'Open', 'High', 'Low', 'Close', 'Volume'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{candles.slice(-5).reverse().map(c => <tr key={c.timestamp}><th scope="row">{periodDate(c.timestamp, intraday)}</th>
            {[c.open, c.high, c.low, c.close].map((n, i) => <td key={i}>{money(n, stock.currency)}</td>)}<td>{compact(c.volume)}</td></tr>)}</tbody>
        </table></div>
      </section>}
      </>}
    </main>
    <footer className="wrap footer">
      <span>© 2026 Arun Kumar</span>
      <span>Indices by Yahoo Finance · Quotes may be delayed</span>
      {source && <a href={providerUrl}>Market data by {source}</a>}
    </footer>
  </div>
}
