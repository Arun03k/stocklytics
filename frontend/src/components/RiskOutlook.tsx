import { Gauge } from 'lucide-react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useStockData } from '../hooks/useStockData'

type Outlook = {
  asOf: string
  forecast: number
  recent: number
  model: string
  mae: number
  baselineMae: number
  validation: Record<string, number>
  backtest: { end: string; prediction: number; actual: number }[]
  stale?: boolean
}

export type RiskResult = Outlook | { required: number; available: number }

export function LiveRisk({ symbol, expanded = false }: { symbol: string; expanded?: boolean }) {
  const request = useStockData<RiskResult>(`/stocks/${encodeURIComponent(symbol)}/risk`, 300_000)
  const data = request?.data
  return <section className="panel risk" aria-label="Risk Outlook">
    <div className="risk-title">
      <h2><Gauge size={17} /> Risk Outlook</h2>
      {data && 'asOf' in data && <span>As of {data.asOf}</span>}
    </div>
    {request?.failed && <p role="status" className="notice">Forecast refresh failed. Retrying automatically.</p>}
    {!request && <p role="status">Evaluating forecasts…</p>}
    {data && ('required' in data
      ? <p>Backtesting needs {data.required} daily closes. This listing has {data.available}.</p>
      : <Results data={data} expanded={expanded} />)}
  </section>
}

function Results({ data, expanded }: { data: Outlook; expanded: boolean }) {
  const { forecast, recent, backtest, model, validation, mae, baselineMae } = data
  return <>
    {data.stale && <p className="notice">Based on cached prices. The market feed is unavailable.</p>}
    <div className="risk-grid">
      <div>
        <p>Next 5 sessions</p>
        <strong className="forecast">{forecast.toFixed(2)}%</strong>
        <p>Annualized volatility</p>
        <p className="trailing">Past 20 sessions <b>{recent.toFixed(2)}%</b></p>
      </div>
      <div className="risk-plot">
        <div className="legend"><span>Forecast</span><span>Realized</span></div>
        <ResponsiveContainer width="100%" height={114} minWidth={0}>
          <LineChart data={backtest} margin={{ right: 12, top: 8 }}>
            <CartesianGrid vertical={false} stroke="var(--rule)" strokeDasharray="3 4" />
            <XAxis dataKey="end" tickFormatter={date => date.slice(5)} minTickGap={30} tickLine={false} axisLine={false} />
            <YAxis width={48} unit="%" tickLine={false} axisLine={false} />
            <Tooltip contentStyle={{ backgroundColor: 'var(--surface)', borderColor: 'var(--rule)' }} formatter={value => Number(value).toFixed(2) + '%'} labelFormatter={end => 'Through ' + end} />
            <Line dataKey="actual" name="Realized" stroke="#8491a5" strokeWidth={1.7} dot={false} isAnimationActive={false} />
            <Line dataKey="prediction" name="Forecast" stroke="var(--accent)" strokeWidth={2.5} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
    <details className="backtest" open={expanded}>
      <summary>Backtest · {model} · {mae.toFixed(2)} pp MAE</summary>
      <p>Across {backtest.length} non-overlapping five-session periods ending {backtest[0].end} to {backtest.at(-1)?.end},
        the mean absolute error was <b>{mae.toFixed(2)}</b> percentage points versus <b>{baselineMae.toFixed(2)}</b> for the trailing 20-session baseline. Lower is better.</p>
      <h3>Model selection</h3>
      <p>The lowest error on an earlier {backtest.length} periods determined the model for this test. Each model trains only on past outcomes.</p>
      <dl>{Object.entries(validation).sort((a, b) => a[1] - b[1]).map(([name, error]) =>
        <div key={name}><dt>{name}</dt><dd>{error.toFixed(3)} pp</dd></div>)}</dl>
      <p>Volatility measures the size of price swings in either direction. All figures use daily log returns scaled to 252 sessions a year.</p>
    </details>
  </>
}
