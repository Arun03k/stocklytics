'use client'

import { useState } from 'react'
import Link from 'next/link'
import { PriceChart, periodDate } from '../../src/components/ui/PriceChart'
import { useStockData } from '../../src/hooks/useStockData'
import { compact, money, signed } from '../../src/lib/api'
import type { StockHistory, StockQuote } from '../../src/types/stock'

const ranges = ['1d', '1w', '1m', '3m'] as const

export default function Dashboard() {
  const [search, setSearch] = useState('')
  const [symbol, selectSymbol] = useState('')
  const [range, setRange] = useState<typeof ranges[number]>('1m')
  const feed = useStockData<StockQuote[]>('/stocks/', 60_000)
  const quotes = feed?.data ?? []
  const stock = quotes.find(q => q.symbol === symbol) ?? quotes[0]
  const history = useStockData<StockHistory>(stock ? `/stocks/${stock.symbol}/history?timeframe=${range}` : null, 60_000)
  const candles = history?.data?.data ?? []
  const source = stock?.source
  const providerUrl = source === 'Twelve Data' ? 'https://twelvedata.com/' : 'https://finance.yahoo.com/'
  const query = search.trim().toLowerCase()
  const matches = quotes.filter(q => [q.symbol, q.company_name, q.market, q.exchange].join(' ').toLowerCase().includes(query))
  const intraday = range === '1d'

  return <>
    <header className="mast"><div className="wrap mast-inner">
      <Link className="brand" href="/"><span className="mark" aria-hidden="true"><i /><i /><i /></span>Stocklytics</Link>
      <span className="feed-tag">U.S. · Europe · India</span>
    </div></header>
    <main className="wrap">
      <div className="intro"><div><p className="eyebrow">Equity dashboard</p><h1>Market overview</h1></div>
        {stock && <p className="asof">Latest quote<br /><time dateTime={stock.last_updated}>
          {new Date(stock.last_updated).toISOString().slice(0, 16).replace('T', ' ')} UTC</time></p>}
      </div>
      {feed?.failed && <p className="notice" role="alert">Quote feed unavailable. {stock ? 'Showing the last received prices.' : 'Check that the API is running.'} Retrying automatically.</p>}
      <div className="workspace">
        <aside className="panel watch"><div className="watch-head"><h2>Watchlist</h2><span className="count">{quotes.length}</span></div>
          <input type="search" aria-label="Filter watchlist" placeholder="Filter symbol, company or market" value={search} onChange={e => setSearch(e.target.value)} />
          <div className="symbols">{matches.map(item => <button key={item.symbol} type="button" className="symbol"
            aria-pressed={stock?.symbol === item.symbol} onClick={() => selectSymbol(item.symbol)}>
            <span><strong>{item.symbol}</strong><small>{item.company_name} · {item.exchange}</small></span>
            <span className="numbers"><strong>{money(item.latest_price, item.currency)}</strong>
              <small className={item.change < 0 ? 'loss' : 'gain'}>{signed(item.change_percent)}%</small></span>
          </button>)}</div>
          {!matches.length && <p className="empty">{quotes.length ? 'No matching symbols.' : feed?.failed ? 'Waiting for quotes…' : 'Loading watchlist…'}</p>}
        </aside>
        <section className="panel detail" aria-label="Selected equity">
          {stock ? <>
            <div className="equity"><div><p className="eyebrow">{stock.symbol} · {stock.exchange} · {stock.currency}</p><h2>{stock.company_name}</h2></div>
              <div className="numbers"><strong className="price">{money(stock.latest_price, stock.currency)}</strong>
                <span className={stock.change < 0 ? 'loss' : 'gain'}>{signed(stock.change)} ({signed(stock.change_percent)}%) vs. previous close</span></div>
            </div>
            <div className="chart-heading"><h3>Price history</h3><div className="ranges" role="group" aria-label="Chart range">
              {ranges.map(r => <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}>{r.toUpperCase()}</button>)}
            </div></div>
            {history?.failed && <p role="alert" className="notice">Price history unavailable. Retrying automatically.</p>}
            {candles.length ? <PriceChart data={candles} intraday={intraday} currency={stock.currency} /> : <p className="chart empty">{history?.failed ? 'Waiting for history…' : 'Loading price history…'}</p>}
            <dl className="stats">{[['Session volume', compact(stock.volume)], ...(stock.avg_volume === null ? [] : [['Avg. daily volume', compact(stock.avg_volume)]]), ...(stock.market_cap === null ? [] : [['Market cap', stock.currency + ' ' + compact(stock.market_cap)]])].map(([label, value]) =>
              <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
          </> : <p className="empty">{feed?.failed ? 'Waiting for the feed to reconnect…' : 'Loading equity details…'}</p>}
        </section>
      </div>
      {stock && candles.length > 0 && <section className="panel ledger"><div className="ledger-title"><h2>Recent candles</h2>
        <span>{stock.symbol} · {intraday ? 'Hourly · UTC' : 'Daily · Exchange dates'}</span></div>
        <div className="table-scroll"><table><thead><tr>{['Period', 'Open', 'High', 'Low', 'Close', 'Volume'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{candles.slice(-5).reverse().map(c => <tr key={c.timestamp}><th scope="row">{periodDate(c.timestamp, intraday)}</th>
            {[c.open, c.high, c.low, c.close].map((n, i) => <td key={i}>{money(n, stock.currency)}</td>)}<td>{compact(c.volume)}</td></tr>)}</tbody>
        </table></div>
      </section>}
    </main>
    <footer className="wrap footer"><strong>Stocklytics</strong>{source && <a href={providerUrl}>Market data by {source}</a>}</footer>
  </>
}
