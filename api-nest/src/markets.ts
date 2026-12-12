export const companies = {
  AAPL: { name: 'Apple Inc.', currency: 'USD', market: 'US', exchange: 'Nasdaq', mic: 'XNGS' },
  GOOGL: { name: 'Alphabet Inc.', currency: 'USD', market: 'US', exchange: 'Nasdaq', mic: 'XNGS' },
  MSFT: { name: 'Microsoft Corporation', currency: 'USD', market: 'US', exchange: 'Nasdaq', mic: 'XNGS' },
  TSLA: { name: 'Tesla, Inc.', currency: 'USD', market: 'US', exchange: 'Nasdaq', mic: 'XNGS' },
  AMZN: { name: 'Amazon.com, Inc.', currency: 'USD', market: 'US', exchange: 'Nasdaq', mic: 'XNGS' },
  'SAP.DE': { name: 'SAP SE', currency: 'EUR', market: 'Europe', exchange: 'Xetra', mic: 'XETR' },
  'RELIANCE.NS': { name: 'Reliance Industries Limited', currency: 'INR', market: 'India', exchange: 'NSE', mic: 'XNSE' },
} as const;

export type Symbol = keyof typeof companies;
