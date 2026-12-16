import { kvGet, kvSet } from './store'
import type { DraftBillDto, KotDto, OrderDto } from '../services/orderService'

/**
 * Orders, KOTs and drafts made while the server was out of reach. They live here, on disk, until
 * the sync has uploaded them; the billing screens read them like any server answer.
 */
export interface Ledger {
  orders: Record<string, OrderDto>
  kots: Record<string, KotDto>
  drafts: Record<string, DraftBillDto>
  /** Counter for the "OFF-n" order labels shown until the server gives the real order number. */
  seq: number
}

const NS = 'ledger'
const EMPTY = (): Ledger => ({ orders: {}, kots: {}, drafts: {}, seq: 0 })

// One change at a time: two billing calls overlapping must not overwrite each other.
let chain: Promise<unknown> = Promise.resolve()

export function withLedger<T>(outletId: string, change: (ledger: Ledger) => T | Promise<T>): Promise<T> {
  const run = chain.then(async () => {
    const ledger = (await kvGet<Ledger>(NS, outletId)) ?? EMPTY()
    const result = await change(ledger)
    await kvSet(NS, outletId, ledger)
    return result
  })
  chain = run.catch(() => undefined)
  return run
}

export const readLedger = async (outletId: string): Promise<Ledger> => (await kvGet<Ledger>(NS, outletId)) ?? EMPTY()

export const newLocalId = (): string => `local:${crypto.randomUUID().replace(/-/g, '')}`
export const isLocalId = (id: string): boolean => id.startsWith('local:')
