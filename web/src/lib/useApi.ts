import { useCallback, useEffect, useState } from 'react'
import { api, ApiError } from './api'

/** Load JSON from the API; `reload()` after a change. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [loading, setLoading] = useState(Boolean(path))
  const reload = useCallback(async () => {
    if (!path) return
    setLoading(true)
    try {
      setData(await api<T>(path))
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError(0, 'NETWORK', 'Cannot reach the server. Check your internet.'))
    } finally {
      setLoading(false)
    }
  }, [path])
  useEffect(() => { void reload() }, [reload])
  return { data, error, loading, reload }
}
