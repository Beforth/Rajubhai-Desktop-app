import { useSyncExternalStore } from 'react'
import { isOnline, onConnectivityChange } from './connectivity'
import { outbox } from './store'

export interface OfflineStatus {
  online: boolean
  pending: number
  failed: number
  syncing: boolean
  /** The saved login expired while offline: sign in again and the upload carries on. */
  needsLogin: boolean
}

let state: OfflineStatus = { online: isOnline(), pending: 0, failed: 0, syncing: false, needsLogin: false }
const listeners = new Set<() => void>()

export function setStatus(patch: Partial<OfflineStatus>): void {
  state = { ...state, ...patch }
  listeners.forEach((listener) => listener())
}

export async function refreshCounts(): Promise<void> {
  const rows = await outbox.list()
  setStatus({
    pending: rows.filter((row) => row.state === 'pending').length,
    failed: rows.filter((row) => row.state === 'failed').length,
  })
}

onConnectivityChange((online) => setStatus({ online }))

export function useOfflineStatus(): OfflineStatus {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => state,
  )
}
