import { startConnectivity, onConnectivityChange, isOnline } from './connectivity'
import { loadIdMap } from './idmap'
import { offlineSupported } from './store'
import { refreshCounts } from './status'
import { refreshNumbers, runSync } from './sync'

const TOP_UP_EVERY_MS = 5 * 60_000
const RETRY_EVERY_MS = 30_000

/** Start offline billing (desktop app only): watch the connection, upload on reconnect, hold numbers. */
export function startOffline(): void {
  if (!offlineSupported()) return
  void loadIdMap().then(async () => {
    await refreshCounts()
    startConnectivity()
    if (isOnline()) void runSync().then(refreshNumbers)
  })
  onConnectivityChange((online) => {
    if (online) void runSync().then(refreshNumbers)
  })
  window.setInterval(() => {
    if (isOnline()) void refreshNumbers()
  }, TOP_UP_EVERY_MS)
  // Picks up after a sign-in that came late, or a server that was busy for a moment.
  window.setInterval(() => {
    if (isOnline()) void runSync()
  }, RETRY_EVERY_MS)
}
