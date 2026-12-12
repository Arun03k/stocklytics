import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Candle } from '../../types/stock'
import { money } from '../../lib/api'

export function periodDate(value: string, intraday: boolean) {
  return new Date(value).toLocaleString('en-US', intraday
    ? { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' }
    : { month: 'short', day: 'numeric', timeZone: 'UTC' })
}

export function PriceChart({ data, intraday, currency }: { data: Candle[]; intraday: boolean; currency: string }) {
  return <div className="chart" role="group" aria-label={`Closing price chart in ${currency}`}>
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <AreaChart data={data} margin={{ top: 12, right: 12, bottom: 0, left: 0 }}>
        <defs><linearGradient id="tint" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#239478" stopOpacity={0.28} />
          <stop offset="100%" stopColor="#239478" stopOpacity={0.015} />
        </linearGradient></defs>
        <CartesianGrid stroke="#dee5df" strokeDasharray="3 5" vertical={false} />
        <XAxis dataKey="timestamp" tickFormatter={date => periodDate(date, intraday)}
          minTickGap={32} tickMargin={10} tickLine={false} axisLine={false} />
        <YAxis domain={['auto', 'auto']} tickFormatter={n => money(n, currency)}
          width={76} tickLine={false} axisLine={false} />
        <Tooltip formatter={value => [money(Number(value), currency), 'Close']}
          labelFormatter={value => periodDate(String(value), intraday) + (intraday ? ' UTC' : '')} />
        <Area dataKey="close" type="linear" stroke="#09755e" fill="url(#tint)"
          strokeWidth={2.5} isAnimationActive={false} />
      </AreaChart>
    </ResponsiveContainer>
  </div>
}
