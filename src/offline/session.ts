import { API_BASE_URL } from '../config/api'
import { AUTH_REFRESH_KEY, AUTH_TOKEN_KEY } from '../auth/storage'

/** Trade the saved refresh token for a new access token (they last 2 hours; refresh lasts a day). */
let inflight: Promise<boolean> | null = null

export function refreshSession(): Promise<boolean> {
  inflight ??= (async () => {
    const refresh = localStorage.getItem(AUTH_REFRESH_KEY)
    if (!refresh) return false
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/accounts/token/refresh/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ refresh }),
        signal: AbortSignal.timeout(15_000),
      })
      if (!res.ok) return false
      const body = (await res.json()) as { data?: { access?: string; refresh?: string } }
      if (!body.data?.access) return false
      localStorage.setItem(AUTH_TOKEN_KEY, body.data.access)
      if (body.data.refresh) localStorage.setItem(AUTH_REFRESH_KEY, body.data.refresh)
      return true
    } catch {
      return false
    } finally {
      window.setTimeout(() => {
        inflight = null
      }, 0)
    }
  })()
  return inflight
}
