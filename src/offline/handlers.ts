import { lineChoices, type LineChoices } from '../utils/itemOptions'
import { ApiError } from '../services/apiClient'
import type { DraftBillDto, KotDto, OrderDto, OrderItemDto } from '../services/orderService'
import { newLocalId, readLedger, withLedger, type Ledger } from './ledger'
import { takeBillNo, takeKotNo } from './numbers'
import { cacheKey, kvGet, outbox, type OutboxEntry } from './store'

/**
 * What the billing screens may still do with no server: the calls below are answered here from
 * the local ledger and queued to upload later. Anything else says it needs the internet.
 */
type Body = Record<string, unknown>
type Create = NonNullable<OutboxEntry['creates']>

const money = (value: unknown): string => (Math.round((Number(value) || 0) * 100) / 100).toFixed(2)
const text = (value: unknown): string => (typeof value === 'string' ? value : '')
const nowIso = (): string => new Date().toISOString()

const needsInternet = (): ApiError => new ApiError('This needs an internet connection.', 0)

function itemsOf(raw: unknown): OrderItemDto[] {
  return (Array.isArray(raw) ? (raw as Body[]) : []).map((item) => ({
    name: text(item.name),
    note: text(item.note),
    qty: String(item.qty ?? 1),
    unit_price: money(item.unit_price),
    total_price: money(item.total_price),
    ...lineChoices(item as LineChoices),
  }))
}

function blankOrder(id: string, orderNo: string): OrderDto {
  return {
    id,
    order_no: orderNo,
    bill_no: '',
    parent_order: null,
    order_type: 'dine-in',
    order_type_label: '',
    customer_name: '',
    customer_phone: '',
    customer: null,
    special_note: '',
    payment_type: '',
    my_amount: '0.00',
    tax: '0.00',
    discount: '0.00',
    grand_total: '0.00',
    received_amount: '0.00',
    balance_due: '0.00',
    status: 'saved',
    source: 'billing',
    sub_order_type: '',
    print_count: 0,
    settlement_by: '',
    settlement_counter: '',
    created_at: nowIso(),
    settled_at: null,
    items: [],
  }
}

/** Apply the money, customer and item fields a create / edit / settle request carries. */
function applyFields(order: OrderDto, body: Body): void {
  for (const key of ['order_type', 'order_type_label', 'customer_name', 'customer_phone', 'special_note', 'payment_type', 'source', 'sub_order_type', 'settlement_by', 'settlement_counter'] as const) {
    if (typeof body[key] === 'string') (order as unknown as Body)[key] = body[key]
  }
  for (const key of ['my_amount', 'tax', 'discount', 'grand_total', 'received_amount'] as const) {
    if (body[key] !== undefined) (order as unknown as Body)[key] = money(body[key])
  }
  if (Array.isArray(body.items) && body.items.length > 0) order.items = itemsOf(body.items)
}

function kotFromPayload(payload: Body, localId: string, kotNo: number, orderId: string | null): KotDto {
  const items = (Array.isArray(payload.items) ? payload.items : []) as KotDto['items']
  return {
    id: localId,
    kot_no: kotNo,
    bill_no: '',
    order_id: orderId,
    order_type: (payload.order_type as KotDto['order_type']) ?? 'DINE IN',
    source: (payload.source as KotDto['source']) ?? 'billing',
    table_id: text(payload.table_id),
    table_no: text(payload.table_no),
    guests: Number(payload.guests) || 0,
    customer_name: text(payload.customer_name),
    customer_phone: text(payload.customer_phone),
    item_count: Number(payload.item_count ?? items.length) || 0,
    items,
    status: (payload.status as KotDto['status']) ?? 'Pending',
    reason: '',
    bill_print_date: null,
    complete_duration: '',
    created: nowIso(),
    modified: false,
    billed: false,
  }
}

/** Number the KOT entries of a request from the held run, and name each one for safe retries. */
async function numberKots(outletId: string, raw: unknown): Promise<Array<{ payload: Body; localId: string; kotNo: number }>> {
  const out: Array<{ payload: Body; localId: string; kotNo: number }> = []
  for (const payload of (Array.isArray(raw) ? raw : []) as Body[]) {
    const kotNo = Number(payload.kot_no) || (await takeKotNo(outletId))
    if (!kotNo) {
      throw new ApiError('No KOT numbers are left for offline use. Connect to the internet once to get more.', 0)
    }
    out.push({ payload, localId: newLocalId(), kotNo })
  }
  return out
}

const withKots = (order: OrderDto, ledger: Ledger): OrderDto => ({
  ...order,
  kots: Object.values(ledger.kots)
    .filter((kot) => kot.order_id === order.id)
    .sort((a, b) => b.kot_no - a.kot_no),
})

/** An order the server already knows (made while online, edited now): its cached copy, if any. */
async function knownOrder(outletId: string, id: string, ledger: Ledger): Promise<OrderDto> {
  if (ledger.orders[id]) return ledger.orders[id]
  const cached = await kvGet<OrderDto>('cache', cacheKey(`/api/v1/orders/${outletId}/orders/${id}/`))
  const order = cached ?? blankOrder(id, '')
  ledger.orders[id] = order
  return order
}

const entry = (method: OutboxEntry['method'], path: string, body: unknown, label: string, creates?: Create): Omit<OutboxEntry, 'id' | 'at' | 'state' | 'tries'> => ({
  method,
  path,
  body,
  label,
  ...(creates ? { creates } : {}),
})

type Handler = (args: { outletId: string; path: string; body: Body; id: string }) => Promise<unknown>

async function createOrder({ outletId, path, body }: { outletId: string; path: string; body: Body }) {
  const kots = await numberKots(outletId, body.kots)
  const result = await withLedger(outletId, (ledger) => {
    ledger.seq += 1
    const id = newLocalId()
    const order = blankOrder(id, `OFF-${ledger.seq}`)
    applyFields(order, body)
    ledger.orders[id] = order
    for (const kot of kots) ledger.kots[kot.localId] = kotFromPayload(kot.payload, kot.localId, kot.kotNo, id)
    return { id, order: withKots(order, ledger) }
  })
  const replay = {
    ...body,
    client_ref: text(body.client_ref) || result.id,
    kots: kots.map((kot) => ({ ...kot.payload, kot_no: kot.kotNo, client_ref: text(kot.payload.client_ref) || kot.localId })),
  }
  await outbox.add(
    entry('POST', path, replay, `Order ${result.order.order_no}`, [
      { local: result.id, kind: 'order' },
      ...kots.map((kot) => ({ local: kot.localId, kind: 'kot' as const, kotNo: kot.kotNo })),
    ]),
  )
  return result.order
}

/** What to queue instead of the generic PATCH, for the actions that have their own URL. */
type QueueAs = { method: OutboxEntry['method']; body: unknown; word: string }

async function patchOrder({ outletId, path, body, id, queueAs }: { outletId: string; path: string; body: Body; id: string; queueAs?: QueueAs }) {
  const kots = await numberKots(outletId, body.kots)
  const order = await withLedger(outletId, async (ledger) => {
    const current = await knownOrder(outletId, id, ledger)
    applyFields(current, body)
    switch (body.action) {
      case 'settle':
        current.status = 'paid'
        current.settled_at = nowIso()
        current.balance_due = money(Math.max(0, Number(current.grand_total) - Number(current.received_amount)))
        break
      case 'cancel':
        current.status = 'cancelled'
        break
      case 'reprint':
        current.print_count += 1
        if (current.status === 'saved') current.status = 'printed'
        break
      case 'adopt_kots':
        for (const kotId of (Array.isArray(body.kot_ids) ? body.kot_ids : []) as string[]) {
          if (ledger.kots[kotId]) ledger.kots[kotId].order_id = id
        }
        break
    }
    for (const kot of kots) ledger.kots[kot.localId] = kotFromPayload(kot.payload, kot.localId, kot.kotNo, id)
    return withKots(current, ledger)
  })
  const replay = {
    ...body,
    ...(kots.length ? { kots: kots.map((kot) => ({ ...kot.payload, kot_no: kot.kotNo, client_ref: text(kot.payload.client_ref) || kot.localId })) } : {}),
  }
  await outbox.add(
    entry(
      queueAs?.method ?? 'PATCH',
      path,
      queueAs ? queueAs.body : replay,
      `Order ${order.order_no || ''} ${queueAs?.word ?? (text(body.action) || 'edit')}`.trim(),
      kots.length ? kots.map((kot) => ({ local: kot.localId, kind: 'kot' as const, kotNo: kot.kotNo })) : undefined,
    ),
  )
  return order
}

const settleOrder: Handler = ({ outletId, path, body, id }) =>
  patchOrder({ outletId, path, id, body: { ...body, action: 'settle' }, queueAs: { method: 'POST', body, word: 'settled' } })

const cancelOrder: Handler = ({ outletId, path, body, id }) =>
  patchOrder({ outletId, path, id, body: { ...body, action: 'cancel' }, queueAs: { method: 'POST', body, word: 'cancelled' } })

const reprintOrder: Handler = ({ outletId, path, id }) =>
  patchOrder({ outletId, path, id, body: { action: 'reprint' }, queueAs: { method: 'POST', body: {}, word: 'reprinted' } })

const allocateBill: Handler = async ({ outletId, path, body, id }) => {
  const order = await withLedger(outletId, async (ledger) => {
    const current = await knownOrder(outletId, id, ledger)
    if (!current.bill_no) {
      const orderType = text(body.order_type) || current.order_type
      current.bill_no = (await takeBillNo(outletId, orderType)) ?? ''
    }
    return withKots(current, ledger)
  })
  await outbox.add(
    entry('POST', path, { ...body, order_type: text(body.order_type) || order.order_type, ...(order.bill_no ? { bill_no: order.bill_no } : {}) }, `Bill ${order.bill_no || order.order_no}`),
  )
  return order
}

async function createKot({ outletId, path, body }: { outletId: string; path: string; body: Body }) {
  const [kot] = await numberKots(outletId, [body])
  const dto = await withLedger(outletId, (ledger) => {
    ledger.kots[kot.localId] = kotFromPayload(kot.payload, kot.localId, kot.kotNo, null)
    return ledger.kots[kot.localId]
  })
  await outbox.add(
    entry('POST', path, { ...body, kot_no: kot.kotNo, client_ref: text(body.client_ref) || kot.localId }, `KOT ${kot.kotNo}`, [{ local: kot.localId, kind: 'kot', kotNo: kot.kotNo }]),
  )
  return dto
}

const patchKot: Handler = async ({ outletId, path, body, id }) => {
  const dto = await withLedger(outletId, async (ledger) => {
    const current =
      ledger.kots[id] ?? (await kvGet<KotDto>('cache', cacheKey(`/api/v1/orders/${outletId}/kots/${id}/`))) ?? kotFromPayload({}, id, 0, null)
    Object.assign(current, body, { modified: true })
    ledger.kots[id] = current
    return current
  })
  await outbox.add(entry('PATCH', path, body, `KOT ${dto.kot_no || ''} update`.trim()))
  return dto
}

const kotUsedInBill: Handler = async ({ outletId, path, id }) => {
  const dto = await withLedger(outletId, (ledger) => {
    const current = ledger.kots[id] ?? kotFromPayload({}, id, 0, null)
    current.status = 'Used In Bill'
    current.billed = true
    ledger.kots[id] = current
    return current
  })
  await outbox.add(entry('POST', path, {}, `KOT ${dto.kot_no || ''} billed`.trim()))
  return dto
}

const deleteKot: Handler = async ({ outletId, path, id }) => {
  await withLedger(outletId, (ledger) => {
    delete ledger.kots[id]
  })
  await outbox.add(entry('DELETE', path, undefined, 'KOT removed'))
  return null
}

async function createDraft({ outletId, path, body }: { outletId: string; path: string; body: Body }) {
  const id = newLocalId()
  const dto: DraftBillDto = {
    id,
    client_key: text(body.client_key),
    table_id: text(body.table_id),
    table_no: text(body.table_no),
    guests: Number(body.guests) || 0,
    order_type: (body.order_type as DraftBillDto['order_type']) ?? 'dine-in',
    lines: Array.isArray(body.lines) ? body.lines : [],
    order_note: text(body.order_note),
    customer: (body.customer as Record<string, unknown>) ?? {},
    consumed_at: null,
    consumed_kot_no: null,
    created_at: nowIso(),
    updated_at: nowIso(),
  }
  await withLedger(outletId, (ledger) => {
    ledger.drafts[id] = dto
  })
  await outbox.add(entry('POST', path, body, 'Held bill', [{ local: id, kind: 'draft' }]))
  return dto
}

const patchDraft: Handler = async ({ outletId, path, body, id }) => {
  const dto = await withLedger(outletId, (ledger) => {
    const current = ledger.drafts[id]
    if (current) Object.assign(current, body, { updated_at: nowIso() })
    return current ?? null
  })
  await outbox.add(entry('PATCH', path, body, 'Held bill update'))
  return dto
}

const deleteDraft: Handler = async ({ outletId, path, id }) => {
  await withLedger(outletId, (ledger) => {
    delete ledger.drafts[id]
  })
  await outbox.add(entry('DELETE', path, undefined, 'Held bill removed'))
  return null
}

const ORDERS = /^\/api\/v1\/orders\/([^/]+)\/(.*)$/

/** Answer a write from the ledger. Throws "needs internet" for anything not supported offline. */
export async function answerWriteOffline(method: string, path: string, body: Body): Promise<unknown> {
  const match = ORDERS.exec(path.split('?')[0])
  if (!match) throw needsInternet()
  const [, outletId, rest] = match
  const at = (pattern: RegExp) => pattern.exec(rest)
  let m: RegExpExecArray | null
  if (method === 'POST' && rest === 'orders/') return createOrder({ outletId, path, body })
  if (method === 'POST' && rest === 'kots/') return createKot({ outletId, path, body })
  if (method === 'POST' && rest === 'drafts/') return createDraft({ outletId, path, body })
  if ((m = at(/^orders\/([^/]+)\/$/)) && method === 'PATCH') return patchOrder({ outletId, path, body, id: m[1] })
  if ((m = at(/^orders\/([^/]+)\/settle\/$/)) && method === 'POST') return settleOrder({ outletId, path, body, id: m[1] })
  if ((m = at(/^orders\/([^/]+)\/cancel\/$/)) && method === 'POST') return cancelOrder({ outletId, path, body, id: m[1] })
  if ((m = at(/^orders\/([^/]+)\/reprint\/$/)) && method === 'POST') return reprintOrder({ outletId, path, body, id: m[1] })
  if ((m = at(/^orders\/([^/]+)\/bill-no\/$/)) && method === 'POST') return allocateBill({ outletId, path, body, id: m[1] })
  if ((m = at(/^kots\/([^/]+)\/$/)) && method === 'PATCH') return patchKot({ outletId, path, body, id: m[1] })
  if ((m = at(/^kots\/([^/]+)\/$/)) && method === 'DELETE') return deleteKot({ outletId, path, body, id: m[1] })
  if ((m = at(/^kots\/([^/]+)\/used-in-bill\/$/)) && method === 'POST') return kotUsedInBill({ outletId, path, body, id: m[1] })
  if ((m = at(/^drafts\/([^/]+)\/$/)) && method === 'PATCH') return patchDraft({ outletId, path, body, id: m[1] })
  if ((m = at(/^drafts\/([^/]+)\/$/)) && method === 'DELETE') return deleteDraft({ outletId, path, body, id: m[1] })
  throw needsInternet()
}

/** A read of something made offline (an order, KOT or draft the server has not seen yet). */
export async function readLocal(path: string): Promise<unknown | undefined> {
  const match = ORDERS.exec(path.split('?')[0])
  if (!match) return undefined
  const [, outletId, rest] = match
  const ledger = await readLedger(outletId)
  let m: RegExpExecArray | null
  if ((m = /^orders\/([^/]+)\/$/.exec(rest)) && ledger.orders[m[1]]) return withKots(ledger.orders[m[1]], ledger)
  if ((m = /^kots\/([^/]+)\/$/.exec(rest)) && ledger.kots[m[1]]) return ledger.kots[m[1]]
  return undefined
}

/** Cached lists with the offline-made entries folded in, so a stale list never hides them. */
export async function mergeLocalIntoList(path: string, cached: unknown): Promise<unknown> {
  const match = ORDERS.exec(path.split('?')[0])
  if (!match) return cached
  const [, outletId, rest] = match
  const ledger = await readLedger(outletId)
  if (rest === 'drafts/' && Array.isArray(cached)) {
    return [...Object.values(ledger.drafts).filter((draft) => !draft.consumed_at), ...(cached as DraftBillDto[])]
  }
  if (rest === 'kots/' && cached && typeof cached === 'object' && Array.isArray((cached as { results?: unknown }).results)) {
    const page = cached as { results: KotDto[]; count: number }
    const local = Object.values(ledger.kots).filter((kot) => kot.status !== 'Used In Bill' && kot.status !== 'Cancelled')
    return { ...page, results: [...local, ...page.results], count: page.count + local.length }
  }
  return cached
}
