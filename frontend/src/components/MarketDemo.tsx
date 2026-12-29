'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { markets, type Listing } from '../lib/demo-markets'

function TradingViewChart({ symbol }: { symbol: string }) {
  const host = useRef<HTMLDivElement>(null)
  const [unavailable, setUnavailable] = useState(false)
  const chartUrl = 'https://www.tradingview.com/symbols/' + symbol.replace(':', '-') + '/'

  useEffect(() => {
    const container = host.current
    if (!container) return
    let compact: boolean | undefined

    function renderChart() {
      if (!container) return
      const narrow = container.clientWidth < 520
      if (compact === narrow) return
      compact = narrow

      const widget = document.createElement('div')
      widget.className = 'tradingview-widget-container__widget'
      const script = document.createElement('script')
      script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js'
      script.async = true
      script.textContent = JSON.stringify({
        symbol, autosize: true, interval: 'D', locale: 'en', timezone: 'Etc/UTC',
        theme: 'light', style: '1', hide_side_toolbar: true, allow_symbol_change: false,
        hide_top_toolbar: narrow, withdateranges: !narrow, backgroundColor: '#ffffff',
      })
      script.addEventListener('error', () => {
        if (script.isConnected) setUnavailable(true)
      }, { once: true })
      script.addEventListener('load', () => {
        if (script.isConnected) setUnavailable(false)
      }, { once: true })
      container.replaceChildren(widget, script)
    }

    renderChart()
    const observer = new ResizeObserver(renderChart)
    observer.observe(container)
    return () => {
      observer.disconnect()
      container.replaceChildren()
    }
  }, [symbol])

  return <>
    <div className="demo-chart" aria-label={`Interactive price chart for ${symbol}`}>
      <div ref={host} className="tradingview-widget-container" />
    </div>
    {unavailable && <p className="notice" role="status">The embedded chart is unavailable. Use the link below to open it in TradingView.</p>}
    <div className="tradingview-widget-copyright demo-credit">
      <a href={chartUrl} target="_blank" rel="noopener nofollow">{symbol} chart by TradingView</a>
    </div>
  </>
}

export function MarketDemo() {
  const [region, setRegion] = useState(0)
  const [listing, select] = useState<Listing>(markets[0].listings[0])
  const [search, setSearch] = useState('')
  const market = markets[region]
  const [lookupTicker, setLookupTicker] = useState('')
  const [lookupVenue, setLookupVenue] = useState(markets[0].exchange)
  const exchange = listing.exchange ?? market.exchange
  const exchangeLabel = exchange === 'XETR' ? 'Xetra' : exchange
  const symbol = exchange + ':' + listing.ticker
  const query = search.trim().toLowerCase()
  const matches = market.listings.filter(item => `${item.ticker} ${item.name}`.toLowerCase().includes(query))

  return <>
    <header className="mast demo-mast"><div className="wrap mast-inner">
      <Link className="brand" href="/"><span className="mark" aria-hidden="true"><i /><i /><i /></span>Stocklytics</Link>
      <span className="feed-tag">U.S. · Europe · India</span>
    </div></header>
    <main className="wrap demo-main">
      <div className="intro"><h1>Market overview</h1></div>
      <div className="workspace demo-workspace">
        <aside className="panel watch demo-watch">
          <div className="watch-head"><h2>Watchlist</h2><span className="count">{market.listings.length} stocks</span></div>
          <div className="demo-markets" role="group" aria-label="Market">{markets.map((item, index) =>
            <button type="button" key={item.label} aria-label={item.label} aria-pressed={region === index}
              onClick={() => {
                if (region === index) return
                setRegion(index)
                select(item.listings[0])
                setSearch('')
                setLookupTicker('')
                setLookupVenue(item.exchange)
              }}>
              {item.shortLabel}
            </button>
          )}</div>
          <div className="demo-list">
            <input type="search" aria-label="Filter stocks" placeholder="Filter by ticker or company"
              value={search} onChange={event => setSearch(event.target.value)} />
            {matches.map(item =>
              <button type="button" className="symbol" key={item.ticker} aria-pressed={symbol === (item.exchange ?? market.exchange) + ':' + item.ticker}
                onClick={() => select(item)}>
                <span><strong>{item.ticker}</strong><small>{item.name}</small></span>
              </button>
            )}
            {matches.length === 0 && <p className="empty" role="status">No stocks match your search.</p>}
          </div>
          <label className="demo-picker">
            <span>Stock</span>
            <select value={symbol} onChange={event => {
              const featured = market.listings.find(item => (item.exchange ?? market.exchange) + ':' + item.ticker === event.target.value)
              if (featured) select(featured)
            }}>
              {!market.listings.some(item => (item.exchange ?? market.exchange) + ':' + item.ticker === symbol) &&
                <option value={symbol}>{listing.ticker} · {exchangeLabel}</option>}
              {market.listings.map(item => <option value={(item.exchange ?? market.exchange) + ':' + item.ticker} key={item.ticker}>{item.ticker} · {item.name}</option>)}
            </select>
          </label>
          <details className="demo-lookup">
            <summary>Open another ticker</summary>
            <form onSubmit={event => {
              event.preventDefault()
              const ticker = lookupTicker.trim().toUpperCase()
              if (!/^[A-Z0-9][A-Z0-9._-]{0,24}$/.test(ticker)) return
              const featured = market.listings.find(item => item.ticker === ticker && (item.exchange ?? market.exchange) === lookupVenue)
              select(featured ?? { ticker, name: ticker, exchange: lookupVenue })
            }}>
              <label>Exchange
                <select value={lookupVenue} onChange={event => setLookupVenue(event.target.value)}>
                  {market.venues.map(venue => <option key={venue}>{venue}</option>)}
                </select>
              </label>
              <label>Ticker
                <input required value={lookupTicker} onChange={event => setLookupTicker(event.target.value)}
                  maxLength={25} pattern={'[A-Za-z0-9][A-Za-z0-9._\\-]{0,24}'} placeholder="Ticker symbol" />
              </label>
              <button type="submit">Open chart</button>
            </form>
            <p>Chart availability depends on the exchange and TradingView.</p>
          </details>
        </aside>
        <section className="panel detail" aria-label="Selected equity">
          <div className="equity"><div>
            <p className="eyebrow">{listing.ticker} · {exchangeLabel} · {market.currency}</p>
            <h2>{listing.name}</h2>
          </div></div>
          <TradingViewChart key={symbol} symbol={symbol} />
        </section>
      </div>
    </main>
    <footer className="wrap footer">
      <span>© 2026 Arun Kumar</span>
      <span>Market data may be delayed or end-of-day.</span>
      <a href="https://github.com/Arun03k/stocklytics">Source code on GitHub</a>
    </footer>
  </>
}
