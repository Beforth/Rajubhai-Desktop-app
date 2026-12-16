import { API_BASE_URL } from '../config/api'
import { AUTH_TOKEN_KEY, clearAuthStorage } from '../auth/storage'
import { gated } from '../offline/gate'
import { refreshSession } from '../offline/session'

export type ApiEnvelope<T> = {
  success: boolean
  message: string
  data: T
  errors: unknown
}

export class ApiError extends Error {
  status: number
  errors: unknown

  constructor(message: string, status: number, errors: unknown = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.errors = errors
  }
}

type ApiRequestOptions = Omit<RequestInit, 'headers'> & {
  token?: string
  headers?: Record<string, string>
  /** Set once the saved login was renewed and the call is being repeated. */
  renewed?: boolean
}

const isAuthPath = (path: string): boolean => /\/accounts\/(login|token\/refresh)\//.test(path)

/** The login ran out: renew it quietly and say true so the call can be repeated, else sign out. */
async function renewLogin(path: string, options: ApiRequestOptions): Promise<boolean> {
  if (options.renewed || isAuthPath(path) || !options.token) return false
  return refreshSession()
}

/**
 * Terminate the current session and land on the login screen.
 * Called whenever any API responds 401 (expired/invalid credentials).
 */
function handleUnauthorized(): void {
  clearAuthStorage()
  if (window.location.pathname !== '/login') {
    window.location.replace('/login')
  }
}

/**
 * Message for an answer that is not our JSON envelope: a proxy, load balancer or
 * crashed server replied (an HTML "502 Bad Gateway" page, for example). The status
 * says which, so the screen never shows a bare "Unexpected server response".
 */
export function unreadableResponseMessage(status: number): string {
  if (status === 502 || status === 503 || status === 504) {
    return `The server is not responding (${status}). It may be restarting or busy; try again in a moment.`
  }
  if (status === 413) return 'The request was too large for the server (413).'
  if (status === 404) return 'The server could not find this endpoint (404). Check the API URL.'
  if (status >= 500) return `The server hit an error (${status}). Try again, and tell support if it keeps happening.`
  return `Unexpected server response (${status}).`
}

export function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { token, headers, renewed, ...init } = options
  return gated<T>(path, init, (p, i) => rawApiRequest<T>(p, { ...i, token, headers, renewed }))
}

async function rawApiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const { token, headers: extraHeaders, renewed: _renewed, ...init } = options
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(extraHeaders ?? {}),
  }

  if (init.body !== undefined && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json'
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers,
    })
  } catch {
    throw new ApiError(
      'Unable to reach the server. Check that the API is running.',
      0,
    )
  }

  if (response.status === 401) {
    if (await renewLogin(path, options)) {
      return rawApiRequest<T>(path, { ...options, token: localStorage.getItem(AUTH_TOKEN_KEY) ?? undefined, renewed: true })
    }
    handleUnauthorized()
  }

  let envelope: ApiEnvelope<T> | null = null
  try {
    envelope = (await response.json()) as ApiEnvelope<T>
  } catch {
    throw new ApiError(unreadableResponseMessage(response.status), response.status)
  }

  if (!response.ok || !envelope.success) {
    throw new ApiError(
      envelope.message || 'Request failed.',
      response.status,
      envelope.errors,
    )
  }

  return envelope.data
}

/** DRF paginated list response (used by items, commissions, trigger-logs). */
export interface Paginated<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

/**
 * Fetch a DRF paginated list endpoint. These responses are NOT wrapped in the
 * standard envelope — they are `{count, next, previous, results}`.
 */
export function paginatedApiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<Paginated<T>> {
  const { token, headers, renewed, ...init } = options
  return gated<Paginated<T>>(path, init, (p, i) => rawPaginatedApiRequest<T>(p, { ...i, token, headers, renewed }))
}

async function rawPaginatedApiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<Paginated<T>> {
  const { token, headers: extraHeaders, renewed: _renewed, ...init } = options
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(extraHeaders ?? {}),
  }

  if (init.body !== undefined && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json'
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers,
    })
  } catch {
    throw new ApiError(
      'Unable to reach the server. Check that the API is running.',
      0,
    )
  }

  if (response.status === 401) {
    if (await renewLogin(path, options)) {
      return rawPaginatedApiRequest<T>(path, { ...options, token: localStorage.getItem(AUTH_TOKEN_KEY) ?? undefined, renewed: true })
    }
    handleUnauthorized()
  }

  type PaginatedBody = Paginated<T> & { detail?: string }
  let body: PaginatedBody | null = null
  try {
    body = (await response.json()) as PaginatedBody
  } catch {
    throw new ApiError(unreadableResponseMessage(response.status), response.status)
  }

  if (!response.ok || body == null || !Array.isArray(body.results)) {
    throw new ApiError(body?.detail || 'Request failed.', response.status)
  }

  return body
}

type MultipartRequestOptions = Omit<RequestInit, 'headers' | 'body'> & {
  token?: string
  headers?: Record<string, string>
}

/**
 * Send a multipart/form-data request. Content-Type must NOT be set manually:
 * the browser derives the boundary from the FormData body.
 */
export async function multipartApiRequest<T>(
  path: string,
  body: FormData,
  options: MultipartRequestOptions = {},
): Promise<T> {
  const { token, headers: extraHeaders, ...init } = options
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(extraHeaders ?? {}),
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      body,
      headers,
    })
  } catch {
    throw new ApiError(
      'Unable to reach the server. Check that the API is running.',
      0,
    )
  }

  if (response.status === 401) {
    handleUnauthorized()
  }

  let envelope: ApiEnvelope<T> | null = null
  try {
    envelope = (await response.json()) as ApiEnvelope<T>
  } catch {
    throw new ApiError(unreadableResponseMessage(response.status), response.status)
  }

  if (!response.ok || !envelope.success) {
    throw new ApiError(
      envelope.message || 'Request failed.',
      response.status,
      envelope.errors,
    )
  }

  return envelope.data
}
