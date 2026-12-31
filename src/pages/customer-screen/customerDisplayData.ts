import type { KotTicket } from '../../mocks/kotViewData'
import { isKotFullyReady } from '../../utils/kotPrepStore'

export type DisplayStatus = 'preparing' | 'ready'

/** A Ready token leaves the board this long after it turned Ready. */
export const READY_MS = 5 * 60 * 1000
const READY_SINCE_KEY = 'pos-eble-board-ready-since'

export interface DisplayTicket {
  id: string
  tokenNo: string
  customerName: string
  status: DisplayStatus
  createdAt: number
  readyAt?: number
}

export function messageForStatus(status: DisplayStatus) {
  return status === 'ready' ? 'Your order is ready' : 'Your food is preparing'
}

/** Two-digit token (10–99), never 01 / 02. */
export function randomDisplayToken(used: Iterable<number | string>): number {
  const taken = new Set(
    [...used].map((value) => Number(value)).filter((n) => Number.isFinite(n)),
  )
  const pool: number[] = []
  for (let n = 10; n <= 99; n += 1) {
    if (!taken.has(n)) pool.push(n)
  }
  if (pool.length === 0) return 10 + Math.floor(Math.random() * 90)
  return pool[Math.floor(Math.random() * pool.length)]
}

export function toDisplayTicket(ticket: KotTicket): DisplayTicket {
  const name = ticket.customerName?.trim()
  const token =
    ticket.displayToken != null
      ? String(ticket.displayToken)
      : String(ticket.kotNo)
  return {
    id: ticket.id,
    tokenNo: token,
    customerName: name || `Table ${ticket.tableNo}`,
    status: isKotFullyReady(ticket) ? 'ready' : 'preparing',
    createdAt: ticket.createdAt,
  }
}

export function sortDisplayTickets(tickets: DisplayTicket[]): DisplayTicket[] {
  return [...tickets].sort((a, b) => {
    if (a.status !== b.status) return a.status === 'ready' ? -1 : 1
    return a.createdAt - b.createdAt
  })
}

/**
 * A KOT carries no "ready at" time, so the board notes when it first saw each
 * ticket Ready. Stored, so a reload does not restart the countdown.
 */
export function withReadyTimes(tickets: DisplayTicket[]): DisplayTicket[] {
  let seen: Record<string, number> = {}
  try {
    seen = JSON.parse(localStorage.getItem(READY_SINCE_KEY) ?? '{}')
  } catch {
    // unreadable: start again
  }
  const next: Record<string, number> = {}
  const stamped = tickets.map((ticket) => {
    if (ticket.status !== 'ready') return ticket
    next[ticket.id] = seen[ticket.id] ?? Date.now()
    return { ...ticket, readyAt: next[ticket.id] }
  })
  localStorage.setItem(READY_SINCE_KEY, JSON.stringify(next))
  return stamped
}
