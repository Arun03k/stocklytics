const base = process.env.NEXT_PUBLIC_VERCEL_ENV ? '' : process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

export async function fetchData<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(`${base}/api/v1${path}`, { signal, cache: 'no-store' })
  if (!response.ok) throw new Error(`The API returned HTTP ${response.status}.`)
  return response.json()
}

export const money = (value: number, currency: string) => value.toLocaleString('en-US', {
  style: 'currency', currency, minimumFractionDigits: 2,
})
export const compact = (value: number | null) => value === null ? '—' : Intl.NumberFormat('en-US', {
  notation: 'compact', maximumFractionDigits: 1,
}).format(value)
export const signed = (value: number) => (value > 0 ? '+' : '') + value.toFixed(2)
