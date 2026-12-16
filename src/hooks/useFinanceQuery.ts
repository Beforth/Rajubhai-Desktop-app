import { useCallback, useEffect, useRef, useState } from 'react'

interface QueryState<T> {
  data: T | null
  loading: boolean
  error: string | null
}

/**
 * Loads data when `key` changes (and on `reload()`), ignoring an answer that
 * arrives after a newer request was made. Pass `null` as the fetcher to wait
 * (for example until the outlet is known). `key` must change whenever the
 * request would; it is what the effect depends on, so build it from the inputs.
 */
export function useFinanceQuery<T>(fetcher: (() => Promise<T>) | null, key: string) {
  const [state, setState] = useState<QueryState<T>>({
    data: null,
    loading: fetcher != null,
    error: null,
  })
  const [attempt, setAttempt] = useState(0)
  const fetcherRef = useRef(fetcher)
  fetcherRef.current = fetcher
  const ready = fetcher != null

  useEffect(() => {
    const load = fetcherRef.current
    if (!load) return
    let active = true
    setState((previous) => ({ ...previous, loading: true, error: null }))
    load().then(
      (data) => {
        if (active) setState({ data, loading: false, error: null })
      },
      (error: unknown) => {
        if (!active) return
        const message = error instanceof Error ? error.message : 'Something went wrong.'
        setState((previous) => ({ ...previous, loading: false, error: message }))
      },
    )
    return () => {
      active = false
    }
  }, [key, ready, attempt])

  const reload = useCallback(() => setAttempt((n) => n + 1), [])
  return { ...state, reload }
}
