import { API_BASE_URL } from '../config/api'

/**
 * Whether the POS server can be reached. `navigator.onLine` only says a network cable or
 * Wi-Fi exists, so the real signal is the requests themselves: a failed one flips this to
 * offline and a probe that gets any answer flips it back.
 */
type Listener = (online: boolean) => void

const PROBE_EVERY_MS = 8_000
const PROBE_TIMEOUT_MS = 5_000

let online = typeof navigator === 'undefined' ? true : navigator.onLine
let probeTimer: number | undefined
const listeners = new Set<Listener>()

export const isOnline = (): boolean => online

export function setOnline(next: boolean): void {
  if (next === online) return
  online = next
  listeners.forEach((listener) => listener(next))
  if (next) stopProbing()
  else startProbing()
}

export function onConnectivityChange(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

async function reachable(timeoutMs: number): Promise<boolean> {
  try {
    await fetch(`${API_BASE_URL}/api/v1/shop/outlets/`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    })
    return true // any answer, even an error page, means the server is there
  } catch {
    return false
  }
}

export async function probeNow(timeoutMs = PROBE_TIMEOUT_MS): Promise<boolean> {
  const up = await reachable(timeoutMs)
  setOnline(up)
  return up
}

function startProbing(): void {
  if (probeTimer !== undefined) return
  probeTimer = window.setInterval(() => void probeNow(), PROBE_EVERY_MS)
}

function stopProbing(): void {
  if (probeTimer === undefined) return
  window.clearInterval(probeTimer)
  probeTimer = undefined
}

export function startConnectivity(): void {
  window.addEventListener('online', () => void probeNow())
  window.addEventListener('offline', () => setOnline(false))
  if (!online) startProbing()
  else void probeNow()
}
