export interface StockQuote {
  symbol: string
  company_name: string
  latest_price: number
  change: number
  change_percent: number
  volume: number
  avg_volume: number
  market_cap: number
  last_updated: string
}

export interface Candle {
  timestamp: string
  open: number
  high: number
  low: number
  close: number
  volume: number
}

export interface StockHistory {
  symbol: string
  timeframe: string
  data: Candle[]
}
