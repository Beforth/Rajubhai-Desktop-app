/**
 * The outlet's business day ends at its Closing Hours, not at midnight. The
 * server works out the offset (minutes past midnight, negative for an evening
 * closing) and sends it with the permissions; it is kept here so "today" on
 * this screen means the same day the reports do.
 */
const KEY = 'rajubhai.businessDayOffset'
const DAY_MS = 24 * 60 * 60 * 1000

export function storeBusinessOffset(minutes: number) {
  localStorage.setItem(KEY, String(minutes))
}

export function businessOffsetMs(): number {
  return (Number(localStorage.getItem(KEY)) || 0) * 60_000
}

/** The same rule as the server's: a closing time from noon on ends that same date. */
export function offsetFromClosing(hour: string, minute: string, open24x7: boolean): number {
  if (open24x7) return 0
  const minutes = ((Number(hour) || 0) * 60 + (Number(minute) || 0)) % 1440
  return minutes >= 720 ? minutes - 1440 : minutes
}

/** A Date whose calendar day is the business day `moment` belongs to. */
export function businessDate(moment: number | Date = Date.now()): Date {
  return new Date(new Date(moment).getTime() - businessOffsetMs())
}

/** Milliseconds until this business day ends. */
export function msToNextRollover(): number {
  const now = businessDate()
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  return Math.min(Math.max(next.getTime() - now.getTime(), 0), DAY_MS)
}
