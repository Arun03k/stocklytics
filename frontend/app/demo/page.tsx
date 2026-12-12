import type { Metadata } from 'next'
import { MarketDemo } from '../../src/components/MarketDemo'

export const metadata: Metadata = {
  title: 'Stocklytics | Global equity demo',
  description: 'Explore Apple, SAP and Reliance on an interactive three-market dashboard.',
}

export default function Demo() {
  return <MarketDemo />
}
