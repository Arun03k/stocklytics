import { useEffect, useState } from 'react'
import { fetchData } from '../lib/api'

type Result<T> = { path: string; data?: T; failed?: boolean }

export function useStockData<T>(path: string | null, interval: number | null = 5000) {
  const [result, setResult] = useState<Result<T> | null>(null)
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    async function refresh(resource: string) {
      try {
        const data = await fetchData<T>(resource, controller.signal)
        if (!controller.signal.aborted) setResult({ path: resource, data })
      } catch {
        if (!controller.signal.aborted) setResult(previous => ({
          path: resource, failed: true, data: previous?.path === resource ? previous.data : undefined,
        }))
      } finally {
        if (!controller.signal.aborted && interval !== null) timer = setTimeout(() => refresh(resource), interval)
      }
    }
    void refresh(path)
    return () => { controller.abort(); clearTimeout(timer) }
  }, [path, interval])
  return result?.path === path ? result : null
}
