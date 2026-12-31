import { kvGet, kvSet } from './store'

/**
 * KOT and bill numbers for billing without a server. While online the app asks the server for
 * a run of numbers nobody else will use (`number-blocks`); offline it prints from that run, and
 * the same numbers are sent when the order uploads, so the printed number is the final one.
 */
interface Run {
  next: number
  end: number
}

interface BillSequence {
  sequenceId: number
  name: string
  sequenceType: string
  orderTypes: unknown
  prefix: string
  suffix: string
  length: number
  runs: Run[]
}

interface Held {
  /** Business day this KOT run belongs to; it changes at the outlet's Closing Hours. */
  period: string
  kots: Run[]
  bills: BillSequence[]
}

interface BlocksResponse {
  period: string
  kot: { start: number; end: number } | null
  bills: Array<{
    sequence_id: number
    name: string
    sequence_type: string
    order_types: unknown
    prefix: string
    suffix: string
    length: number
    start: number
    end: number
  }>
}

const NS = 'numbers'
const WANT_KOTS = 40
const WANT_BILLS = 20
const LOW_KOTS = 15
const LOW_BILLS = 6

const left = (runs: Run[]): number => runs.reduce((sum, run) => sum + (run.end - run.next + 1), 0)

async function load(outletId: string): Promise<Held> {
  return (await kvGet<Held>(NS, outletId)) ?? { period: '', kots: [], bills: [] }
}

/** Top the held numbers up from the server. Call while online; it does nothing harmful offline. */
export async function topUpNumbers(
  outletId: string,
  reserve: (kots: number, bills: number) => Promise<BlocksResponse>,
): Promise<void> {
  const held = await load(outletId)
  const needKots = left(held.kots) < LOW_KOTS
  const needBills = held.bills.length === 0 || held.bills.some((seq) => left(seq.runs) < LOW_BILLS)
  const got = await reserve(needKots ? WANT_KOTS : 0, needBills ? WANT_BILLS : 0)
  // A new business day restarts KOT numbering; numbers held from before it are dropped
  // and fresh ones fetched at once.
  const newDay = got.period !== held.period
  if (newDay) held.kots = []
  held.period = got.period
  const kot = got.kot ?? (newDay ? (await reserve(WANT_KOTS, 0)).kot : null)
  if (kot) held.kots.push({ next: kot.start, end: kot.end })
  for (const row of got.bills) {
    let seq = held.bills.find((entry) => entry.sequenceId === row.sequence_id)
    if (!seq) {
      seq = {
        sequenceId: row.sequence_id,
        name: row.name,
        sequenceType: row.sequence_type,
        orderTypes: row.order_types,
        prefix: row.prefix,
        suffix: row.suffix,
        length: row.length,
        runs: [],
      }
      held.bills.push(seq)
    }
    Object.assign(seq, {
      name: row.name,
      sequenceType: row.sequence_type,
      orderTypes: row.order_types,
      prefix: row.prefix,
      suffix: row.suffix,
      length: row.length,
    })
    seq.runs.push({ next: row.start, end: row.end })
  }
  await kvSet(NS, outletId, held)
}

/** The next KOT number from the held run, or null when none is left (the caller then stops). */
export async function takeKotNo(outletId: string): Promise<number | null> {
  const held = await load(outletId)
  const run = held.kots.find((entry) => entry.next <= entry.end)
  if (!run) return null
  const number = run.next
  run.next += 1
  held.kots = held.kots.filter((entry) => entry.next <= entry.end)
  await kvSet(NS, outletId, held)
  return number
}

/** The sequence the server would pick for this order type (same rule as allocate_invoice_number). */
function pickSequence(held: Held, orderType: string): BillSequence | null {
  let candidates = held.bills
  if (orderType) {
    const exact = candidates.filter(
      (seq) => seq.sequenceType === 'order_type' && JSON.stringify(seq.orderTypes ?? []).toLowerCase().includes(orderType.toLowerCase()),
    )
    if (exact.length) candidates = exact
    else {
      const group = candidates.filter((seq) => seq.sequenceType === 'group')
      if (group.length) candidates = group
    }
  }
  return [...candidates].sort((a, b) => a.name.localeCompare(b.name))[0] ?? null
}

/** The next printed bill number, or null when the outlet has no invoice sequence or the run is used up. */
export async function takeBillNo(outletId: string, orderType: string): Promise<string | null> {
  const held = await load(outletId)
  const seq = pickSequence(held, orderType)
  const run = seq?.runs.find((entry) => entry.next <= entry.end)
  if (!seq || !run) return null
  const number = run.next
  run.next += 1
  seq.runs = seq.runs.filter((entry) => entry.next <= entry.end)
  await kvSet(NS, outletId, held)
  return `${seq.prefix}${String(number).padStart(seq.length || 2, '0')}${seq.suffix}`
}

/** Drop the held KOT numbers. */
export async function forgetKotNumbers(outletId: string): Promise<void> {
  const held = await load(outletId)
  held.kots = []
  await kvSet(NS, outletId, held)
}
