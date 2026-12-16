import { ApiError } from '../services/apiClient'
import { isOnline, setOnline } from './connectivity'
import { answerWriteOffline, mergeLocalIntoList, readLocal } from './handlers'
import { resolveIds } from './idmap'
import { refreshCounts } from './status'
import { cacheKey, kvGet, kvSet, offlineSupported } from './store'

/**
 * Sits in front of every API call in the desktop app. Reads: network first, and the last good
 * answer when the server cannot be reached. Writes: sent normally; when the server cannot be
 * reached the offline handlers answer instead and queue the call for the sync.
 */
const MAX_CACHED_CHARS = 3_000_000
const SKIP = /\/accounts\/(login|token\/refresh)\//

type Raw<T> = (path: string, init: RequestInit) => Promise<T>

export const isNetworkError = (error: unknown): boolean => error instanceof ApiError && error.status === 0

/** New orders and KOTs carry their own reference, so an upload that is retried is not made twice. */
function withClientRefs(path: string, method: string, body: string | undefined): string | undefined {
  if (method !== 'POST' || !body || !/\/orders\/[^/]+\/(orders|kots)\/$/.test(path.split('?')[0])) return body
  try {
    const data = JSON.parse(body) as Record<string, unknown>
    data.client_ref ??= crypto.randomUUID().replace(/-/g, '')
    if (Array.isArray(data.kots)) {
      data.kots = data.kots.map((kot) => ({ ...(kot as object), client_ref: (kot as { client_ref?: string }).client_ref ?? crypto.randomUUID().replace(/-/g, '') }))
    }
    return JSON.stringify(data)
  } catch {
    return body
  }
}

async function fromCache<T>(path: string, reason: unknown): Promise<T> {
  const cached = await kvGet<T>('cache', cacheKey(path))
  if (cached !== null) return (await mergeLocalIntoList(path, cached)) as T
  throw reason instanceof ApiError && reason.status === 0
    ? new ApiError('You are offline and this screen has not been opened on this computer before.', 0)
    : reason
}

export async function gated<T>(path: string, init: RequestInit, raw: Raw<T>): Promise<T> {
  if (!offlineSupported() || SKIP.test(path)) return raw(path, init)
  const method = (init.method ?? 'GET').toUpperCase()
  const url = resolveIds(path)
  let body = typeof init.body === 'string' ? resolveIds(init.body) : (init.body ?? undefined)
  if (typeof body === 'string') body = withClientRefs(url, method, body)
  const options: RequestInit = { ...init, ...(body !== undefined ? { body } : {}) }
  options.signal ??= AbortSignal.timeout(method === 'GET' ? 20_000 : 15_000)

  if (method === 'GET') {
    if (url.includes('local:')) {
      const local = await readLocal(url)
      if (local !== undefined) return local as T
    }
    if (!isOnline()) return fromCache<T>(url, new ApiError('offline', 0))
    try {
      const data = await raw(url, options)
      setOnline(true)
      if (JSON.stringify(data ?? null).length < MAX_CACHED_CHARS) void kvSet('cache', cacheKey(url), data)
      return data
    } catch (error) {
      if (!isNetworkError(error)) throw error
      setOnline(false)
      return fromCache<T>(url, error)
    }
  }

  const answer = async (): Promise<T> => {
    const parsed = typeof body === 'string' ? (JSON.parse(body) as Record<string, unknown>) : {}
    const result = (await answerWriteOffline(method, url, parsed)) as T
    void refreshCounts()
    return result
  }
  if (!isOnline()) return answer()
  try {
    const data = await raw(url, options)
    setOnline(true)
    return data
  } catch (error) {
    if (!isNetworkError(error)) throw error
    setOnline(false)
    return answer()
  }
}
