import { useEffect, useState } from 'react'

import { ApiError } from '../services/apiClient'
import { showToast } from './toast'

/** Loads a report; reloads whenever `load` changes (memoise it with the filters). */
export function useReport<T>(load: () => Promise<T> | null) {
  const [state, setState] = useState<{ data: T | null; loading: boolean }>({
    data: null,
    loading: false,
  })

  useEffect(() => {
    const request = load()
    if (!request) return
    let cancelled = false
    setState({ data: null, loading: true })
    request
      .then((data) => {
        if (!cancelled) setState({ data, loading: false })
      })
      .catch((err) => {
        if (cancelled) return
        setState({ data: null, loading: false })
        showToast(
          err instanceof ApiError ? err.message : 'Unable to load report',
        )
      })
    return () => {
      cancelled = true
    }
  }, [load])

  return state
}
