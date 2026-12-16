import { AUTH_USER_KEY } from '../auth/storage'

/** The encrypted on-disk store (Electron only). Outside the desktop app everything is a no-op. */
const disk = () => window.desktop?.offline

export const offlineSupported = (): boolean => Boolean(disk())

export async function kvGet<T>(ns: string, key: string): Promise<T | null> {
  const store = disk()
  return store ? ((await store.get(ns, key)) as T | null) : null
}

export async function kvSet(ns: string, key: string, value: unknown): Promise<void> {
  await disk()?.set(ns, key, value)
}

export async function kvDel(ns: string, key: string): Promise<void> {
  await disk()?.del(ns, key)
}

/** Who is signed in; cached answers never leak between two people sharing the computer. */
export function userScope(): string {
  try {
    const user = JSON.parse(localStorage.getItem(AUTH_USER_KEY) ?? 'null') as { id?: string | number } | null
    return String(user?.id ?? 'anon')
  } catch {
    return 'anon'
  }
}

export const cacheKey = (path: string): string => `${userScope()}|${path}`

export interface OutboxEntry {
  id: number
  at: number
  method: 'POST' | 'PATCH' | 'DELETE'
  path: string
  body?: unknown
  /** What the cashier did, for the pending list ("Order OFF-3", "KOT 12"…). */
  label: string
  state: 'pending' | 'failed'
  tries: number
  error?: string
  /** Local ids this entry creates (so a later entry can point at the server's ids). */
  creates?: Array<{ local: string; kind: 'order' | 'kot' | 'draft'; kotNo?: number }>
}

export const outbox = {
  add: async (entry: Omit<OutboxEntry, 'id' | 'at' | 'state' | 'tries'>): Promise<void> => {
    await disk()?.outboxAdd({ ...entry, state: 'pending', tries: 0 })
  },
  list: async (): Promise<OutboxEntry[]> => ((await disk()?.outboxList()) ?? []) as unknown as OutboxEntry[],
  update: async (id: number, patch: Partial<OutboxEntry>): Promise<void> => {
    await disk()?.outboxUpdate(id, patch as Record<string, unknown>)
  },
  remove: async (id: number): Promise<void> => {
    await disk()?.outboxRemove(id)
  },
}
