import { useEffect, useRef, useState } from 'react'
import { ArrowUp, ArrowUpRight, ChartNoAxesCombined, Newspaper, Radar, Wallet, MessagesSquare } from 'lucide-react'
import { holdings, plan, research, type Answer, type Topic } from '../lib/assistant'
import { money, signed } from '../lib/api'
import type { StockQuote } from '../types/stock'
import { readPositions } from './Portfolio'

type Turn = { question: string; answers: Answer[] }
const prompts = [
  [ChartNoAxesCombined, 'What is the five-session risk?'],
  [Newspaper, 'Summarize the latest news'],
  [Radar, 'Any unusual activity?'],
  [Wallet, 'Review my portfolio in USD'],
] as const

export function Assistant({ stock, quotes, choose }: {
  stock?: StockQuote; quotes: StockQuote[]; choose: (symbol: string) => void
}) {
  const [draft, setDraft] = useState('')
  const [turns, setTurns] = useState<Turn[]>([])
  const [pending, setPending] = useState('')
  const request = useRef<AbortController | null>(null)
  const previous = useRef<Topic | undefined>(undefined)
  const log = useRef<HTMLDivElement>(null)
  useEffect(() => () => request.current?.abort(), [])
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [pending, turns])

  async function ask(input: string) {
    const question = input.trim()
    if (!question || request.current) return
    const action = plan(question, stock, quotes, previous.current)
    const controller = new AbortController()
    request.current = controller
    setPending(question)
    setDraft('')
    const timeout = setTimeout(() => controller.abort(), 45000)
    const unavailable = (title: string) => ({ title, body: 'Data unavailable. Please try again shortly.' })
    let answers: Answer[]
    if ('help' in action) answers = [{ title: 'Research help', body: action.help }]
    else if ('base' in action) {
      previous.current = undefined
      answers = [await holdings(readPositions(), action.base, controller.signal)
        .catch(() => unavailable('Portfolio'))]
    }
    else {
      previous.current = action.topic
      if (action.listings.length === 1) choose(action.listings[0].symbol)
      answers = await Promise.all(action.listings.map(q =>
        research(action.topic, q, controller.signal).catch(() => unavailable(q.symbol))))
    }
    clearTimeout(timeout)
    if (request.current !== controller) return
    request.current = null
    setTurns(prev => [...prev.slice(-19), { question, answers }])
    setPending('')
  }

  return <div className="assistant">
    <section className="panel chat" aria-label="Market research">
      <div className="chat-head"><strong><MessagesSquare size={17}/> Research chat</strong>
        <button type="button" disabled={!turns.length && !pending && !draft} onClick={() => {
          request.current?.abort()
          request.current = null
          previous.current = undefined
          setPending('')
          setTurns([])
          setDraft('')
        }}>Clear chat</button>
      </div>
      <div role="log" aria-label="Conversation" ref={log} className="chat-log">
        {!turns.length && !pending && <div className="chat-intro">
          <h3>What would you like to explore?</h3>
          <p>Ask about {stock?.symbol ?? 'a watchlist stock'}, compare two tickers or review your saved holdings.</p>
          <div className="chat-prompts">{prompts.map(([Icon, text]) =>
            <button type="button" key={text} onClick={() => ask(text)}><Icon size={17}/>{text}</button>)}</div>
        </div>}
        {turns.map(({question, answers}, i) => <div key={i}>
          <div className="chat-question">{question}</div>
          {answers.map(a => <div className="chat-answer" key={a.title}>
            <strong>{a.title}</strong><p>{a.body}</p>
            {a.links?.map(link => <a key={link.url} href={link.url} target={link.url.startsWith('#') ? undefined : '_blank'}
              rel="noopener noreferrer">{link.title} ↗</a>)}
            {a.source && <small>{a.source}</small>}
          </div>)}
        </div>)}
        {pending && <><div className="chat-question">{pending}</div><p>Checking data…</p></>}
      </div>
      <form onSubmit={e => { e.preventDefault(); void ask(draft) }}>
        <input aria-label="Ask about stocks" maxLength={300} autoComplete="off"
          placeholder="Ask about a stock or your portfolio…" value={draft} onChange={e => setDraft(e.target.value)}/>
        <button aria-label="Send question" disabled={!draft.trim() || !!pending}><ArrowUp size={19}/></button>
      </form>
      <small>Questions stay in this tab. Prices may be delayed. Research only.</small>
    </section>
    <aside className="panel">
      <span className="eyebrow">Selected listing</span>
      {stock ? <><h3>{stock.symbol} · {stock.exchange}</h3><p>{stock.company_name}</p>
        <strong>{money(stock.latest_price, stock.currency)} <span className={stock.change_percent < 0 ? 'loss' : 'gain'}>{signed(stock.change_percent)}%</span></strong>
        <small>{stock.source} · {stock.last_updated.slice(0,16).replace('T',' ')} UTC</small>
      </> : <p>Waiting for quote data…</p>}
      <hr/>
      <span className="eyebrow">Try asking</span>
      {['Show the latest price', 'Compare AAPL and SAP.DE risk', 'Any unusual activity?', 'Show news sentiment', 'My portfolio in INR'].map(q =>
        <button type="button" disabled={!!pending} key={q} onClick={() => ask(q)}>{q}<ArrowUpRight size={14}/></button>)}
      <p>Use a watchlist ticker to change the selected listing. Follow-ups use the selection above.</p>
    </aside>
  </div>
}
