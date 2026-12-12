import type { Metadata } from 'next'
import { MarketDemo } from '../../src/components/MarketDemo'

export const metadata: Metadata = {
  title: 'Stocklytics | Global equity demo',
  description: 'Browse 24 stocks across the United States, Germany and India with interactive TradingView charts.',
}

export default function Demo() {
  return <MarketDemo />
}
