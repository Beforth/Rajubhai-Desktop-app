import { lineChoices, type LineChoices } from '../utils/itemOptions'
import type { KotTicket } from '../mocks/kotViewData'
import type { TaxBreakdownLine } from '../utils/taxEngine'
import {
  clearTableSession,
  getTableSession,
  upsertTableSession,
} from '../utils/tableStatusStore'
import { isServerBackedKotId } from '../utils/kotListStore'
import { showToast } from '../utils/toast'
import {
  adoptOrderKotsApi,
  cancelOrderApi,
  createOrderApi,
  getKotApi,
  getOrderApi,
  updateKotApi,
  settleOrderApi,
  updateOrderApi,
  type CreateKotPayload,
  type OrderDto,
  type OrderItemPayload,
  type OrderType,
  type KotDto,
  type KotItemDto,
  type StockWarning,
} from './orderService'

export interface KotOrderItems {
  /** Order line items (full-replaced on create / each edit). */
  items: OrderItemPayload[]
  my_amount: number
  tax: number
  tax_breakdown: TaxBreakdownLine[]
  round_off: number
  discount: number
  grand_total: number
}

/** Tax totals supplied by the caller (priced by the shared tax engine).
 *  Omit for a tax-free cart. */
export interface KotTaxTotals {
  tax: number
  taxBreakdown: TaxBreakdownLine[]
  /** The forward-only slice added on top of `my_amount`. */
  addedToTotal: number
  roundOff?: number
}

/** Build order line-items + money totals for one or more KOT tickets
 *  (the union of every ticket on the table — the running bill).
 *
 *  Tax is *not* invented here: this function used to apply a hardcoded 5% that
 *  never matched the bill panel, which left phantom dues. The caller passes the
 *  engine-priced totals so the running order, the printed bill and the money
 *  step all agree. */
export function kotItemsForOrder(
  tickets: KotTicket[],
  tax?: KotTaxTotals,
): KotOrderItems {
  const itemMap = new Map<string, OrderItemPayload>()
  for (const ticket of tickets) {
    for (const item of ticket.items) {
      const key = `${item.itemId ?? ''}|${item.name}|${item.price}|${item.note ?? ''}`
      const existing = itemMap.get(key)
      if (existing) {
        existing.qty += item.qty
        existing.total_price = Math.round(existing.qty * item.price * 100) / 100
      } else {
        itemMap.set(key, {
          name: item.name,
          ...lineChoices(item),
          note: item.note,
          qty: item.qty,
          unit_price: item.price,
          total_price: Math.round(item.price * item.qty * 100) / 100,
        })
      }
    }
  }
  const items = [...itemMap.values()]
  const myAmount = Math.round(
    items.reduce((sum, i) => sum + (i.total_price ?? 0), 0) * 100,
  ) / 100
  const taxTotal = tax?.tax ?? 0
  const roundOff = tax?.roundOff ?? 0
  const grandTotal =
    Math.round((myAmount + (tax?.addedToTotal ?? 0) + roundOff) * 100) / 100
  return {
    items,
    my_amount: myAmount,
    tax: taxTotal,
    tax_breakdown: tax?.taxBreakdown ?? [],
    round_off: roundOff,
    discount: 0,
    grand_total: grandTotal,
  }
}

/** The newest KOT in an order echo (order.kots is ordered `-created`). */
export function newestKotOf(order: OrderDto | undefined): KotDto | null {
  const kots = order?.kots ?? []
  return kots.length > 0 ? kots[0] : null
}

export interface SendKotResult {
  ticket: KotTicket
  orderId: string | null
  /** Raw materials the ticket could not fully cover (it was still sent). */
  stockWarnings: StockWarning[]
}

/** Tell the cashier which raw materials ran short. Never blocks the ticket. */
export function notifyStockWarnings(warnings: StockWarning[] | undefined): void {
  if (!warnings || warnings.length === 0) return
  const lines = warnings.map((row) => {
    if (row.message) return row.message
    const short = Number(row.short_by)
    const amount = Number.isFinite(short) ? String(Number(short.toFixed(3))) : row.short_by
    return `${row.raw_material} short by ${amount} ${row.unit}`
  })
  showToast('Low stock', lines.join(' · '), 'warning')
}

/**
 * Send a kitchen ticket through the KOT→order flow (M4): the first KOT of a
 * table creates a saved order carrying the KOT; later KOTs append to that
 * same order. Callers pass the accumulated bill (every KOT ticket on the
 * table) so the order stays in sync with the running table total. Returns
 * the server-stamped ticket plus the order id.
 */
export async function sendKotForOrder(options: {
  outletId: string
  tableId: string
  ticket: KotTicket
  payload: CreateKotPayload
  orderType: OrderType
  orderTypeLabel: string
  /** Optional sub order type name (Management > Sub Order Type). */
  subOrderType?: string
  /** Every KOT ticket on the table (including this new one). */
  allTableTickets: KotTicket[]
  /** Engine-priced tax for the running table bill. */
  tax?: KotTaxTotals
}): Promise<SendKotResult> {
  const { outletId, tableId, ticket, payload, orderType, orderTypeLabel, subOrderType } =
    options
  const session = getTableSession(tableId)
  const orderId = session?.orderId ?? null
  const kotPayload = payload
  const bill = kotItemsForOrder(options.allTableTickets, options.tax)

  if (orderId) {
    const order = await updateOrderApi(outletId, orderId, {
      action: 'edit',
      ...bill,
      ...(subOrderType ? { sub_order_type: subOrderType } : {}),
      kots: [kotPayload],
    })
    const newest = newestKotOf(order)
    return {
      ticket: newest
        ? { ...ticket, id: newest.id, kotNo: newest.kot_no }
        : { ...ticket, id: order.id, kotNo: ticket.kotNo },
      orderId: order.id,
      stockWarnings: newest?.stock_warnings ?? [],
    }
  }

  const order = await createOrderApi(outletId, {
    order_type: orderType,
    order_type_label: orderTypeLabel,
    sub_order_type: subOrderType || undefined,
    customer_name: ticket.customerName?.trim() || '',
    source: ticket.source === 'captain' ? 'captain' : 'billing',
    ...bill,
    kots: [kotPayload],
  })
  const newest = newestKotOf(order)
  upsertTableSession(tableId, {
    tableNo: ticket.tableNo,
    persons: ticket.persons,
    startedAt: ticket.createdAt,
    amount: bill.my_amount,
    orderId: order.id,
  })
  return {
    ticket: newest
      ? { ...ticket, id: newest.id, kotNo: newest.kot_no }
      : { ...ticket, id: order.id, kotNo: ticket.kotNo },
    orderId: order.id,
    stockWarnings: newest?.stock_warnings ?? [],
  }
}

/**
 * Take a sent line off its KOT on the server, and off that KOT's bill. Removing it
 * only on screen left the food on the kitchen board and in Live Orders.
 *
 * Throws when the KOT could not be changed. `stale-bill`: the KOT changed but the
 * bill did not. `bill-cancelled`: nothing was left on the bill.
 */
export async function removeSentItem(options: {
  outletId: string
  /** The ticket as it was, the line still on it. */
  ticket: KotTicket
  itemIndex: number
  orderId: string | null
  /** Every ticket still on that bill, the removed line already gone. */
  billTickets: KotTicket[]
  tax?: KotTaxTotals
  reason: string
}): Promise<'done' | 'stale-bill' | 'bill-cancelled'> {
  const { outletId, ticket, itemIndex, orderId, billTickets, tax, reason } = options
  const { name } = ticket.items[itemIndex]
  if (isServerBackedKotId(ticket.id)) {
    // Edit the server's own rows: the screen's copy drops item_id, which stock needs.
    const rows = (await getKotApi(outletId, ticket.id)).items ?? []
    const sameName = (row?: KotItemDto) => (row?.name ?? row?.item_name) === name
    const at = sameName(rows[itemIndex]) ? itemIndex : rows.findIndex(sameName)
    if (at >= 0) {
      const rest = rows.filter((_, index) => index !== at)
      await updateKotApi(
        outletId,
        ticket.id,
        rest.length > 0
          ? { items: rest, item_count: rest.length, reason }
          : { status: 'Cancelled', reason },
      )
    }
  }
  if (!orderId) return 'done'
  try {
    if (billTickets.length > 0) {
      await updateOrderApi(outletId, orderId, {
        action: 'edit',
        ...kotItemsForOrder(billTickets, tax),
      })
      return 'done'
    }
    // A bill cannot be saved with no lines, so an emptied one is cancelled.
    const order = await getOrderApi(outletId, orderId)
    if (order.status === 'paid' || order.items.some((item) => item.name !== name)) {
      return 'stale-bill'
    }
    await cancelOrderApi(outletId, orderId, reason)
    if (ticket.tableId !== 'no-table') clearTableSession(ticket.tableId)
    return 'bill-cancelled'
  } catch {
    return 'stale-bill'
  }
}

type BillLine = LineChoices & { name: string; qty: number }

/** A line as the bill and a ticket both name it. Notes are left out: editing one removes nothing. */
const billLineKey = (row: LineChoices & { name?: string; item_name?: string }) =>
  JSON.stringify([
    row.name ?? row.item_name,
    row.variation ?? '',
    (row.addons ?? []).map((addon) => addon.name),
  ])

function addQty(totals: Map<string, number>, key: string, qty: number): void {
  totals.set(key, (totals.get(key) ?? 0) + qty)
}

/**
 * Bring a reopened bill's kitchen tickets into line with its cart: what was taken
 * off the cart comes off the tickets, newest first. Returns the cart lines the
 * kitchen has not had, so the next KOT does not cook the rest again.
 */
export async function syncKitchenWithBill<T extends BillLine>(
  outletId: string,
  options: {
    /** Every ticket on the order, newest first (as an order echo lists them). */
    kots: KotDto[]
    /** The cart as the bill was opened. */
    opened: BillLine[]
    cart: T[]
    /** Lines already on the bill through KOT tickets shown on screen. */
    billed?: BillLine[]
  },
): Promise<T[]> {
  const { kots, opened, cart, billed = [] } = options
  const removed = new Map<string, number>()
  for (const line of opened) addQty(removed, billLineKey(line), line.qty)
  for (const line of cart) addQty(removed, billLineKey(line), -line.qty)

  const onTickets = new Map<string, number>()
  for (const kot of kots) {
    if (kot.status === 'Cancelled') continue
    let changed = false
    const rows = kot.items.flatMap((row) => {
      const key = billLineKey(row)
      const had = Number(row.qty ?? row.quantity ?? 1)
      const take = Math.max(0, Math.min(had, removed.get(key) ?? 0))
      addQty(removed, key, -take)
      addQty(onTickets, key, had - take)
      if (take === 0) return [row]
      changed = true
      const qty = had - take
      return qty > 0 ? [{ ...row, qty, total_price: (row.unit_price ?? 0) * qty }] : []
    })
    if (!changed) continue
    const reason = 'Removed from the bill'
    await updateKotApi(
      outletId,
      kot.id,
      rows.length > 0
        ? { items: rows, item_count: rows.length, reason }
        : { status: 'Cancelled', reason },
    )
  }

  for (const line of billed) addQty(onTickets, billLineKey(line), -line.qty)
  return cart.flatMap((line) => {
    const key = billLineKey(line)
    const had = Math.max(0, Math.min(line.qty, onTickets.get(key) ?? 0))
    addQty(onTickets, key, -had)
    return line.qty > had ? [{ ...line, qty: line.qty - had }] : []
  })
}

export interface SettleKotOrderOptions {
  outletId: string
  /** Existing order id to close; when null a fresh order is created+settled. */
  orderId: string | null
  orderType: OrderType
  orderTypeLabel: string
  /** Optional sub order type name (Management > Sub Order Type). */
  subOrderType?: string
  /** The full table bill (all KOT tickets) used to run the money totals. */
  tickets: KotTicket[]
  /** Engine-priced tax for the table bill; omit for a tax-free cart. */
  tax?: KotTaxTotals
  paymentLabel: string
  customerName: string
  customerPhone: string
  settlementBy?: string
  /** Tip given on the settle screen; saved with the order, not added to the bill. */
  tip?: number
  /** Optional amount override (scan/settle input); defaults to computed total. */
  grandTotal?: number
}

/**
 * Close the table for payment (M4): if the table already owns an order
 * (created by its first KOT) settle that order; otherwise fall back to the
 * legacy path — create a fresh paid order (counter / no-table sales).
 */
export async function settleKotOrder(options: SettleKotOrderOptions): Promise<void> {
  const {
    outletId,
    orderId,
    orderType,
    orderTypeLabel,
    subOrderType,
    tickets,
    paymentLabel,
    customerName,
    customerPhone,
    settlementBy,
    tip,
    grandTotal,
  } = options
  const bill = kotItemsForOrder(tickets, options.tax)
  const money = {
    payment_type: paymentLabel,
    // The settle screen collects the customer's name and mobile when a due is
    // taken; they must ride on the settle so the backend can file the debt
    // under a Customer (a due with no phone is invisible on the dues screen).
    customer_name: customerName.trim(),
    customer_phone: customerPhone.trim(),
    my_amount: bill.my_amount,
    tax: bill.tax,
    tax_breakdown: bill.tax_breakdown,
    round_off: bill.round_off,
    discount: bill.discount,
    // grand_total is always the tax-inclusive bill; received_amount is the
    // tendered cash, which may be lower (the backend books the rest as due).
    // Overriding only received_amount was the phantom-due bug — the earlier
    // version pushed the *total* here and left a synthetic cash difference.
    grand_total: bill.grand_total,
    received_amount: grandTotal ?? bill.grand_total,
    settlement_by: settlementBy || undefined,
    tip: tip && tip > 0 ? tip : undefined,
  }

  if (orderId) {
    await updateOrderApi(outletId, orderId, {
      action: 'settle',
      ...money,
      items: bill.items,
    })
  } else {
    const order = await createOrderApi(outletId, {
      order_type: orderType,
      order_type_label: orderTypeLabel,
      sub_order_type: subOrderType || undefined,
      customer_name: customerName.trim(),
      customer_phone: customerPhone.trim(),
      payment_type: paymentLabel,
      source: tickets[0]?.source === 'captain' ? 'captain' : 'billing',
      ...bill,
      items: bill.items,
    })
    // Attach the tickets this bill is built from before paying, so the settle
    // can retire them server-side. Local-only tickets (id ``kot-…``) skipped —
    // they were never persisted, so there is nothing to close.
    const ticketIds = tickets
      .map((t) => t.id)
      .filter((id) => !id.startsWith('kot-'))
    if (ticketIds.length > 0) {
      await adoptOrderKotsApi(outletId, order.id, ticketIds)
    }
    await settleOrderApi(outletId, order.id, money)
  }
}