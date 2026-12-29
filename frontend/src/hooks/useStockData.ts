import { useEffect, useState } from 'react'
import { fetchData } from '../lib/api'

type Result<T> = { path: string; observedAt: number; data?: T; failed?: boolean }

export function useStockData<T>(path: string | null, interval: number | null = 5000,
  merge?: (fresh: T, previous?: T) => T) {
  const [result, setResult] = useState<Result<T> | null>(null)
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    let pending = false
    async function refresh(resource: string) {
      if (pending || (interval !== null && document.hidden)) return
      pending = true
      try {
        const data = await fetchData<T>(resource, controller.signal)
        const observedAt = Date.now()
        if (!controller.signal.aborted) setResult(previous => ({
          path: resource, observedAt, data: merge ? merge(data, previous?.path === resource ? previous.data : undefined) : data,
        }))
      } catch {
        const observedAt = Date.now()
        if (!controller.signal.aborted) setResult(previous => ({
          path: resource, observedAt, failed: true, data: previous?.path === resource ? previous.data : undefined,
        }))
      } finally {
        pending = false
        if (!controller.signal.aborted && interval !== null && !document.hidden) timer = setTimeout(() => refresh(resource), interval)
      }
    }
    const resume = () => {
      clearTimeout(timer)
      if (!document.hidden) void refresh(path)
    }
    if (interval !== null) document.addEventListener('visibilitychange', resume)
    void refresh(path)
    return () => {
      controller.abort()
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [path, interval, merge])
  return result?.path === path ? result : null
}
