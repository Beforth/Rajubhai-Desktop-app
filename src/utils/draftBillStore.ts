import type { CartLine, CustomerDetails, OrderType, PaymentMethod } from '../components/billing/BillPanel'
import type { DraftBillDto, DraftBillPayload } from '../services/orderService'
import { businessDate } from './businessDay'

export interface DraftBill {
  id: string
  createdAt: number
  updatedAt: number
  tableId: string
  tableNo: string
  guests: number
  orderType: OrderType
  payment: PaymentMethod
  lines: CartLine[]
  orderNote: string
  customer: CustomerDetails
  /** The number told to the customer; bills held before tokens have none. */
  tokenNo?: number
}

interface DraftPayloadSource {
  tokenNo?: number
  tableId: string
  tableNo: string
  guests: number
  orderType: OrderType
  payment: PaymentMethod
  lines: CartLine[]
  orderNote: string
  customer: CustomerDetails
}

function toTimestamp(value: string): number {
  const ms = Date.parse(value)
  return Number.isNaN(ms) ? Date.now() : ms
}

export function toDraftBill(dto: DraftBillDto): DraftBill {
  const raw = (dto.customer ?? {}) as Partial<CustomerDetails> & { holdToken?: unknown }
  return {
    id: dto.id,
    createdAt: toTimestamp(dto.created_at),
    updatedAt: toTimestamp(dto.updated_at),
    tableId: dto.table_id ?? '',
    tableNo: dto.table_no ?? '',
    guests: dto.guests ?? 0,
    orderType: dto.order_type,
    payment: 'cash',
    lines: Array.isArray(dto.lines) ? (dto.lines as CartLine[]) : [],
    tokenNo: Number(raw.holdToken) || undefined,
    orderNote: dto.order_note ?? '',
    customer: {
      mobile: typeof raw.mobile === 'string' ? raw.mobile : '',
      name: typeof raw.name === 'string' ? raw.name : '',
      address: typeof raw.address === 'string' ? raw.address : '',
      locality: typeof raw.locality === 'string' ? raw.locality : '',
      gstNo: typeof raw.gstNo === 'string' ? raw.gstNo : '',
    },
  }
}

export function toDraftBillPayload(source: DraftPayloadSource): DraftBillPayload {
  return {
    table_id: source.tableId,
    table_no: source.tableNo,
    guests: source.guests,
    order_type: source.orderType === 'other' ? 'pick-up' : source.orderType,
    lines: source.lines as unknown[],
    order_note: source.orderNote,
    // The token rides in the customer snapshot, which the server stores as is.
    customer: { ...source.customer, holdToken: source.tokenNo } as Record<string, unknown>,
  }
}

const TOKEN_KEY = 'rajubhai.billing.holdToken'

/** Next hold token: starts again each day, and never repeats one still on hold. */
export function nextHoldToken(held: DraftBill[]): number {
  const today = businessDate().toDateString()
  const [day, last] = (localStorage.getItem(TOKEN_KEY) ?? '').split('|')
  const next =
    1 + Math.max(day === today ? Number(last) || 0 : 0, ...held.map((draft) => draft.tokenNo ?? 0))
  localStorage.setItem(TOKEN_KEY, `${today}|${next}`)
  return next
}

/** Held-list search. A short number means a token; anything else matches the text. */
export function draftMatches(draft: DraftBill, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  if (/^\d{1,3}$/.test(q)) return String(draft.tokenNo) === q
  return [
    draft.tokenNo ? `token ${draft.tokenNo}` : '',
    draft.customer.name,
    draft.customer.mobile,
    `table ${draft.tableNo}`,
    draft.orderType,
    ...draft.lines.map((line) => line.name),
  ].some((value) => value?.toLowerCase().includes(q))
}

export function draftItemCount(draft: DraftBill): number {
  return draft.lines.reduce((sum, line) => sum + line.qty, 0)
}

export function draftAmount(draft: DraftBill): number {
  return draft.lines.reduce((sum, line) => sum + line.price * line.qty, 0)
}