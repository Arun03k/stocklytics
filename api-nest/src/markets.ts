export const benchmarks = {
  US: [
    { symbol: '^GSPC', name: 'S&P 500', currency: 'USD' },
    { symbol: '^IXIC', name: 'Nasdaq Composite', currency: 'USD' },
    { symbol: '^DJI', name: 'Dow Jones', currency: 'USD' },
  ],
  Europe: [
    { symbol: '^GDAXI', name: 'DAX', currency: 'EUR' },
    { symbol: '^FTSE', name: 'FTSE 100', currency: 'GBP' },
    { symbol: '^FCHI', name: 'CAC 40', currency: 'EUR' },
  ],
  India: [
    { symbol: '^NSEI', name: 'Nifty 50', currency: 'INR' },
    { symbol: '^BSESN', name: 'Sensex', currency: 'INR' },
    { symbol: '^NSEBANK', name: 'Nifty Bank', currency: 'INR' },
  ],
};

export const companies = {
  AAPL: { name: 'Apple Inc.', currency: 'USD', market: 'US', exchange: 'Nasdaq', mic: 'XNGS' },
  GOOGL: { name: 'Alphabet Inc.', currency: 'USD', market: 'US', exchange: 'Nasdaq', mic: 'XNGS' },
  MSFT: { name: 'Microsoft Corporation', currency: 'USD', market: 'US', exchange: 'Nasdaq', mic: 'XNGS' },
  TSLA: { name: 'Tesla, Inc.', currency: 'USD', market: 'US', exchange: 'Nasdaq', mic: 'XNGS' },
  AMZN: { name: 'Amazon.com, Inc.', currency: 'USD', market: 'US', exchange: 'Nasdaq', mic: 'XNGS' },
  'SAP.DE': { name: 'SAP SE', currency: 'EUR', market: 'Europe', exchange: 'Xetra', mic: 'XETR' },
  'SIE.DE': { name: 'Siemens AG', currency: 'EUR', market: 'Europe', exchange: 'Xetra', mic: 'XETR' },
  'ALV.DE': { name: 'Allianz SE', currency: 'EUR', market: 'Europe', exchange: 'Xetra', mic: 'XETR' },
  'RELIANCE.NS': { name: 'Reliance Industries Limited', currency: 'INR', market: 'India', exchange: 'NSE', mic: 'XNSE' },
  'TCS.NS': { name: 'Tata Consultancy Services', currency: 'INR', market: 'India', exchange: 'NSE', mic: 'XNSE' },
  'INFY.NS': { name: 'Infosys Limited', currency: 'INR', market: 'India', exchange: 'NSE', mic: 'XNSE' },
} as const;

type Venue = { currency: string; market: string; exchange: string; mic?: string };
const us: Venue = { currency: 'USD', market: 'US', exchange: 'US' };
const venues: Record<string, Venue> = {
  DE: { currency: 'EUR', market: 'Europe', exchange: 'Xetra', mic: 'XETR' },
  F: { currency: 'EUR', market: 'Europe', exchange: 'Frankfurt', mic: 'XFRA' },
  PA: { currency: 'EUR', market: 'Europe', exchange: 'Euronext Paris', mic: 'XPAR' },
  AS: { currency: 'EUR', market: 'Europe', exchange: 'Euronext Amsterdam', mic: 'XAMS' },
  MI: { currency: 'EUR', market: 'Europe', exchange: 'Milan', mic: 'XMIL' },
  MC: { currency: 'EUR', market: 'Europe', exchange: 'Madrid', mic: 'XMAD' },
  BR: { currency: 'EUR', market: 'Europe', exchange: 'Euronext Brussels', mic: 'XBRU' },
  LS: { currency: 'EUR', market: 'Europe', exchange: 'Euronext Lisbon', mic: 'XLIS' },
  HE: { currency: 'EUR', market: 'Europe', exchange: 'Nasdaq Helsinki', mic: 'XHEL' },
  VI: { currency: 'EUR', market: 'Europe', exchange: 'Vienna', mic: 'XWBO' },
  SW: { currency: 'CHF', market: 'Europe', exchange: 'SIX Swiss Exchange', mic: 'XSWX' },
  ST: { currency: 'SEK', market: 'Europe', exchange: 'Nasdaq Stockholm', mic: 'XSTO' },
  CO: { currency: 'DKK', market: 'Europe', exchange: 'Nasdaq Copenhagen', mic: 'XCSE' },
  OL: { currency: 'NOK', market: 'Europe', exchange: 'Euronext Oslo', mic: 'XOSL' },
  NS: { currency: 'INR', market: 'India', exchange: 'NSE', mic: 'XNSE' },
  BO: { currency: 'INR', market: 'India', exchange: 'BSE', mic: 'XBOM' },
};

export function listing(symbol: string) {
  if (Object.hasOwn(companies, symbol)) return companies[symbol as keyof typeof companies];
  if (!/^[A-Z0-9][A-Z0-9-]{0,19}(\.[A-Z]{1,3})?$/.test(symbol)) return undefined;
  const suffix = symbol.split('.')[1];
  const venue = suffix ? (Object.hasOwn(venues, suffix) ? venues[suffix] : undefined) : us;
  return venue && { ...venue, name: symbol };
}
