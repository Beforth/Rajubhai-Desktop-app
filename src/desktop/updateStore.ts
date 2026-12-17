import { useSyncExternalStore } from 'react'

// "An update is waiting" (found or downloaded, not installed yet). The update window sets it;
// the header's cloud icon shows a dot while it is true.
let pending = false
const listeners = new Set<() => void>()

export function setUpdatePending(value: boolean) {
  if (pending === value) return
  pending = value
  listeners.forEach((l) => l())
}

export const useUpdatePending = () =>
  useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => pending,
  )
