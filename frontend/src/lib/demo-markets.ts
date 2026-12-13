export type Listing = { ticker: string; name: string; exchange?: string }

type Market = {
  label: string
  shortLabel: string
  exchange: string
  venues: string[]
  currency: string
  listings: Listing[]
}

export const markets: Market[] = [
  {
    label: 'United States', shortLabel: 'U.S.', exchange: 'NASDAQ', currency: 'USD', venues: ['NASDAQ', 'NYSE', 'AMEX'],
    listings: [
      { ticker: 'AAPL', name: 'Apple Inc.' },
      { ticker: 'MSFT', name: 'Microsoft' },
      { ticker: 'NVDA', name: 'NVIDIA' },
      { ticker: 'AMZN', name: 'Amazon' },
      { ticker: 'GOOGL', name: 'Alphabet' },
      { ticker: 'META', name: 'Meta Platforms' },
      { ticker: 'TSLA', name: 'Tesla' },
      { ticker: 'JPM', name: 'JPMorgan Chase', exchange: 'NYSE' },
    ],
  },
  {
    label: 'Europe', shortLabel: 'Europe', exchange: 'XETR', currency: 'EUR', venues: ['XETR', 'FWB', 'GETTEX', 'BME', 'MIL'],
    listings: [
      { ticker: 'SAP', name: 'SAP SE' },
      { ticker: 'SIE', name: 'Siemens' },
      { ticker: 'ALV', name: 'Allianz' },
      { ticker: 'BMW', name: 'BMW' },
      { ticker: 'DTE', name: 'Deutsche Telekom' },
      { ticker: 'ADS', name: 'Adidas' },
      { ticker: 'BAS', name: 'BASF' },
      { ticker: 'MBG', name: 'Mercedes-Benz Group' },
    ],
  },
  {
    label: 'India', shortLabel: 'India', exchange: 'BSE', currency: 'INR', venues: ['BSE'],
    listings: [
      { ticker: 'RELIANCE', name: 'Reliance Industries' },
      { ticker: 'TCS', name: 'Tata Consultancy Services' },
      { ticker: 'INFY', name: 'Infosys' },
      { ticker: 'HDFCBANK', name: 'HDFC Bank' },
      { ticker: 'ICICIBANK', name: 'ICICI Bank' },
      { ticker: 'SBIN', name: 'State Bank of India' },
      { ticker: 'ITC', name: 'ITC Limited' },
      { ticker: 'BHARTIARTL', name: 'Bharti Airtel' },
    ],
  },
]
