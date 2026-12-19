export interface StockQuote {
  symbol: string
  company_name: string
  currency: string
  market: 'US' | 'Europe' | 'India'
  exchange: string
  source: 'Yahoo Finance' | 'Twelve Data'
  latest_price: number
  change: number
  change_percent: number
  volume: number | null
  avg_volume: number | null
  market_cap: number | null
  last_updated: string
}

export interface Candle {
  timestamp: string
  open: number
  high: number
  low: number
  close: number
  volume: number | null
}

export interface StockHistory {
  symbol: string
  timeframe: string
  data: Candle[]
  warmup?: Candle[]
  stale?: boolean
  fetched_at?: string
}
