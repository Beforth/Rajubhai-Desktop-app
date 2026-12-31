import { API_BASE_URL } from '../config/api'
import { AUTH_ENCRYPTED_OUTLET_KEY, AUTH_TOKEN_KEY } from '../auth/storage'
import { apiRequest } from '../services/apiClient'
import { syncKotStoreFromServer } from '../utils/kotStoreSync'
import { removeKotTicket } from '../utils/tableStatusStore'
import { showToast } from '../utils/toast'
import { isOnline, setOnline } from './connectivity'
import { hasLocalIds, rememberId, resolveIds } from './idmap'
import { withLedger } from './ledger'
import { topUpNumbers } from './numbers'
import { refreshSession } from './session'
import { outbox, type OutboxEntry } from './store'
import { refreshCounts, setStatus } from './status'

type Sent =
  | { kind: 'ok'; data: unknown }
  | { kind: 'network' }
  | { kind: 'auth' }
  | { kind: 'busy'; message: string }
  | { kind: 'rejected'; message: string }

async function send(method: string, path: string, body: string | undefined, retried = false): Promise<Sent> {
  let res: Response
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        Authorization: `Bearer ${localStorage.getItem(AUTH_TOKEN_KEY) ?? ''}`,
      },
      ...(body !== undefined ? { body } : {}),
      signal: AbortSignal.timeout(30_000),
    })
  } catch {
    return { kind: 'network' }
  }
  if (res.status === 401) {
    if (!retried && (await refreshSession())) return send(method, path, body, true)
    return { kind: 'auth' }
  }
  let envelope: { success?: boolean; message?: string; data?: unknown; errors?: unknown } | null = null
  try {
    envelope = await res.json()
  } catch {
    // not our JSON (a proxy error page)
  }
  if (res.ok && envelope?.success !== false) return { kind: 'ok', data: envelope?.data }
  const message = envelope?.message || `The server refused this (${res.status}).`
  return res.status >= 500 || res.status === 429 ? { kind: 'busy', message } : { kind: 'rejected', message }
}

interface Created {
  id?: string
  kot_no?: number
  kots?: Array<{ id: string; kot_no: number }>
}

/** Remember which server id each offline-made thing became, and drop the local copies. */
async function learnIds(entry: OutboxEntry, data: unknown, outletId: string): Promise<void> {
  const got = (data ?? {}) as Created
  for (const made of entry.creates ?? []) {
    let server: string | undefined
    if (made.kind === 'kot') {
      server = got.kots?.find((kot) => kot.kot_no === made.kotNo)?.id ?? (got.kot_no === made.kotNo ? got.id : undefined)
    } else {
      server = got.id
    }
    if (!server) continue
    await rememberId(made.local, server)
    removeKotTicket(made.local)
    await withLedger(outletId, (ledger) => {
      delete ledger.orders[made.local]
      delete ledger.kots[made.local]
      delete ledger.drafts[made.local]
    })
  }
}

const outletOf = (path: string): string => /^\/api\/v1\/orders\/([^/]+)\//.exec(path)?.[1] ?? ''

let running = false

/** Tell the server when an offline bill or ticket was really made, so it counts for that day. */
function stamped(entry: OutboxEntry): unknown {
  const body = entry.body as Record<string, unknown> | undefined
  if (!body) return body
  const madeAt = new Date(entry.at).toISOString()
  const created = entry.method === 'POST' && /^\/api\/v1\/orders\/[^/]+\/(orders|kots)\/$/.test(entry.path)
  return {
    ...body,
    ...(Array.isArray(body.kots) ? { kots: body.kots.map((kot: object) => ({ ...kot, made_at: madeAt })) } : {}),
    ...(created ? { made_at: madeAt } : {}),
  }
}

/** Upload everything queued while offline, oldest first. Safe to call any time. */
export async function runSync(): Promise<void> {
  if (running || !isOnline()) return
  running = true
  setStatus({ syncing: true })
  let uploaded = 0
  let outletId = localStorage.getItem(AUTH_ENCRYPTED_OUTLET_KEY) ?? ''
  try {
    for (const entry of await outbox.list()) {
      if (entry.state === 'failed') continue
      const path = resolveIds(entry.path)
      const body = entry.body === undefined ? undefined : resolveIds(JSON.stringify(stamped(entry)))
      if (hasLocalIds(path) || (body && hasLocalIds(body))) {
        await outbox.update(entry.id, { state: 'failed', error: 'It belongs to an order that could not be uploaded.' })
        continue
      }
      const sent = await send(entry.method, path, body)
      if (sent.kind === 'network') {
        setOnline(false)
        break
      }
      if (sent.kind === 'auth') {
        setStatus({ needsLogin: true })
        break
      }
      if (sent.kind === 'busy') {
        await outbox.update(entry.id, { tries: entry.tries + 1, error: sent.message })
        break
      }
      if (sent.kind === 'rejected') {
        await outbox.update(entry.id, { state: 'failed', error: sent.message })
        continue
      }
      outletId = outletOf(path) || outletId
      await learnIds(entry, sent.data, outletId)
      await outbox.remove(entry.id)
      uploaded += 1
      setStatus({ needsLogin: false })
    }
  } finally {
    running = false
    setStatus({ syncing: false })
    await refreshCounts()
  }
  if (uploaded > 0) {
    if (outletId) void syncKotStoreFromServer(outletId)
    showToast(`${uploaded} offline ${uploaded === 1 ? 'entry' : 'entries'} uploaded`)
  }
}

/** Ask the server for numbers to use offline (only worth doing while it is reachable). */
export async function refreshNumbers(): Promise<void> {
  const outletId = localStorage.getItem(AUTH_ENCRYPTED_OUTLET_KEY)
  if (!outletId || !isOnline() || !localStorage.getItem(AUTH_TOKEN_KEY)) return
  try {
    await topUpNumbers(outletId, (kots, bills) =>
      apiRequest(`/api/v1/orders/${outletId}/number-blocks/`, {
        method: 'POST',
        body: JSON.stringify({ kots, bills }),
        token: localStorage.getItem(AUTH_TOKEN_KEY) ?? undefined,
      }),
    )
  } catch {
    // Not a problem now: the next top-up tries again.
  }
}

export async function retryFailed(): Promise<void> {
  for (const entry of await outbox.list()) {
    if (entry.state === 'failed') await outbox.update(entry.id, { state: 'pending', error: '' })
  }
  await refreshCounts()
  await runSync()
}
