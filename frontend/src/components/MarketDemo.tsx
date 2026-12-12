'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

const markets = [
  { region: 'United States', name: 'Apple Inc.', ticker: 'AAPL', exchange: 'Nasdaq', currency: 'USD', symbol: 'NASDAQ:AAPL' },
  { region: 'Germany', name: 'SAP SE', ticker: 'SAP', exchange: 'Xetra', currency: 'EUR', symbol: 'XETR:SAP' },
  { region: 'India', name: 'Reliance Industries', ticker: 'RELIANCE', exchange: 'BSE', currency: 'INR', symbol: 'BSE:RELIANCE' },
] as const

function TradingViewChart({ symbol }: { symbol: string }) {
  const host = useRef<HTMLDivElement>(null)
  const [unavailable, setUnavailable] = useState(false)
  const chartUrl = 'https://www.tradingview.com/symbols/' + symbol.replace(':', '-') + '/'

  useEffect(() => {
    const container = host.current
    if (!container) return
    const widget = document.createElement('div')
    widget.className = 'tradingview-widget-container__widget'
    const script = document.createElement('script')
    script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js'
    script.async = true
    script.textContent = JSON.stringify({
      symbol, autosize: true, interval: 'D', locale: 'en', timezone: 'Etc/UTC',
      theme: 'light', style: '1', hide_side_toolbar: true, allow_symbol_change: false,
      withdateranges: true, backgroundColor: '#ffffff',
    })
    script.addEventListener('error', () => setUnavailable(true), { once: true })
    container.replaceChildren(widget, script)
    return () => container.replaceChildren()
  }, [symbol])

  return <>
    <div ref={host} className="tradingview-widget-container demo-chart" aria-label={`Interactive price chart for ${symbol}`} />
    {unavailable && <p className="notice" role="status">The embedded chart is unavailable. Use the link below to open it in TradingView.</p>}
    <div className="tradingview-widget-copyright demo-credit">
      <a href={chartUrl} target="_blank" rel="noopener nofollow">{symbol} chart by TradingView</a>
    </div>
  </>
}

export function MarketDemo() {
  const [selected, setSelected] = useState(0)
  const market = markets[selected]

  return <>
    <header className="mast"><div className="wrap mast-inner">
      <Link className="brand" href="/"><span className="mark" aria-hidden="true"><i /><i /><i /></span>Stocklytics</Link>
      <span className="feed-tag">U.S. · Germany · India</span>
    </div></header>
    <main className="wrap">
      <div className="intro"><h1>Market overview</h1></div>
      <div className="workspace">
        <aside className="panel watch"><div className="watch-head"><h2>Markets</h2></div>
          <div className="symbols">{markets.map((item, index) =>
            <button type="button" className="symbol" key={item.symbol} aria-pressed={selected === index}
              onClick={() => setSelected(index)}>
              <span><strong>{item.region}</strong><small>{item.name}</small></span>
              <small>{item.exchange}</small>
            </button>
          )}</div>
        </aside>
        <section className="panel detail" aria-label="Selected equity">
          <div className="equity"><div>
            <p className="eyebrow">{market.ticker} · {market.exchange} · {market.currency}</p>
            <h2>{market.name}</h2>
          </div></div>
          <TradingViewChart key={market.symbol} symbol={market.symbol} />
        </section>
      </div>
    </main>
    <footer className="wrap footer">
      <span>Market data may be delayed or end-of-day.</span>
      <a href="https://github.com/Arun03k/stocklytics">Source code on GitHub</a>
    </footer>
  </>
}
