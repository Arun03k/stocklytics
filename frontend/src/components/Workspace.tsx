import { useState, useSyncExternalStore } from 'react'
import { LayoutGrid, ChartCandlestick, Wallet, BrainCircuit, ListFilter, History, MessagesSquare, ChartNoAxesCombined, Settings, Hammer } from 'lucide-react'
import type { StockQuote } from '../types/stock'
import { money, signed } from '../lib/api'
import { Activity, News } from './MarketInsights'
import { LiveRisk } from './RiskOutlook'
import { Assistant } from './Assistant'

const pages = [
  ['overview','Overview',LayoutGrid], ['markets','Markets',ChartCandlestick],
  ['portfolio','Portfolio',Wallet], ['insights','AI Insights',BrainCircuit],
  ['screener','Stock Screener',ListFilter], ['backtesting','Backtesting',History],
  ['assistant','AI Assistant',MessagesSquare], ['performance','Model Performance',ChartNoAxesCombined],
  ['settings','Settings',Settings],
] as const

const planned: Record<string,string> = {
  screener: 'Filter stocks by volatility, RSI, trading volume and news sentiment.',
  backtesting: 'Build trading strategies and compare returns, drawdowns and transaction costs. Forecast backtests are available in Model Performance.',
}

function listen(update: () => void) {
  window.addEventListener('hashchange', update)
  return () => window.removeEventListener('hashchange', update)
}
export function useWorkspace() {
  const hash = useSyncExternalStore(listen, () => location.hash.slice(1), () => 'markets')
  return pages.find(([id]) => id === hash)?.[0] ?? 'markets'
}

export function Navigation({ active }: {active: string}) {
  const [expanded,setExpanded] = useState(false)
  return <nav className="work-nav" aria-label="Dashboard">
    <button aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>Sections · {pages.find(p => p[0] === active)?.[1]} ▾</button>
    <div data-open={expanded}>{pages.map(([id,label,Icon]) =>
      <a key={id} href={'#'+id} aria-current={active === id ? 'page' : undefined}
        onClick={() => setExpanded(false)}><Icon size={15}/>{label}{planned[id] && <i title="Work in progress"/>}</a>)}</div>
  </nav>
}

export function Workspace({ active, quotes, stock, choose, light, toggle }: {
  active:string; quotes:StockQuote[]; stock?:StockQuote; choose:(s:string)=>void; light:boolean; toggle:()=>void
}) {
  const title = pages.find(p => p[0] === active)?.[1]
  const movers = [...quotes].sort((a,b) => b.change_percent - a.change_percent)
  return <section className="work-page">
    <div className="work-title"><h2>{title}</h2>
      {['portfolio','insights','performance','assistant'].includes(active) && <select aria-label="Selected listing"
        value={stock?.symbol ?? ''} onChange={e => choose(e.target.value)}>
        {stock && !quotes.some(q=>q.symbol===stock.symbol) && <option>{stock.symbol}</option>}
        {quotes.map(q=><option key={q.symbol} value={q.symbol}>{q.symbol} · {q.company_name}</option>)}
      </select>}
    </div>
    {active==='assistant' && <Assistant stock={stock} quotes={quotes} choose={choose}/>}
    {active==='overview' && <><p>Watchlist movers · Select a listing to open its chart</p>
      <div className="work-grid">{['US','Europe','India'].map(region=>{
        const list=movers.filter(q=>q.market===region)
        const up=list.filter(q=>q.change>0).length
        const down=list.filter(q=>q.change<0).length
        return <article className="panel" key={region}><h2>{region} · {list.length}</h2>
          <p><span className="gain">{up} up</span> · <span className="loss">{down} down</span> · {list.length-up-down} flat</p>
          {list.map(q=><a href="#markets" key={q.symbol} onClick={()=>choose(q.symbol)}>
            <strong>{q.symbol}</strong><span>{money(q.latest_price,q.currency)}</span>
            <b className={q.change<0?'loss':'gain'}>{signed(q.change_percent)}%</b></a>)}</article>
      })}</div></>}
    {planned[active] && <article className="panel work-next"><Hammer size={24}/><h2>Work in progress</h2>
      <p>{planned[active]}</p><a href={active==='backtesting'?'#performance':'#markets'}>{active==='backtesting'?'View model performance':'Return to markets'} →</a></article>}
    {active==='settings' && <article className="panel"><h2>Appearance</h2><p>Theme preferences are saved in this browser.</p>
      <button onClick={toggle}>Use {light?'dark':'light'} theme</button>
      <h2>Market data</h2><p>Indices refresh every 10 seconds and the watchlist every 15 seconds while this tab is visible. Quotes can be delayed by the provider. India uses IST, other markets show UTC.</p></article>}
    {['insights','performance'].includes(active) && (stock ?
      <div className={active==='insights'?'work-grid':'work-performance'}>
        <LiveRisk symbol={stock.symbol} expanded={active==='performance'}/>
        {active==='insights' && <><Activity symbol={stock.symbol}/><News symbol={stock.symbol}/></>}
        {active==='performance' && <p>Historical forecast errors for {stock.symbol}. Live prediction tracking and drift monitoring are in progress.</p>}
      </div> : <p>Waiting for a listing…</p>)}
  </section>
}
