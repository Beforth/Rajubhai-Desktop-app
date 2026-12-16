import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react'
import { BillReceipt } from '../components/billing/BillReceipt'
import { KOTPrintTemplate } from '../components/billing/KOTPrintTemplate'
import type { KotTicket } from '../mocks/kotViewData'
import { listOnlineOrdersApi, type OnlineOrder } from '../services/onlineOrderApi'
import { listWebsiteOrdersApi, type WebsiteOrder } from '../services/websiteOrderApi'
import {
  claimAutoPrintApi,
  kotEventToTicket,
  type OrderDto,
} from '../services/orderService'
import { cancelledReceipt } from '../utils/cancelledReceipt'
import { fetchAllItemsCached } from './menuItemsCache'
import { useMenuReference } from './MenuReferenceContext'
import { showToast } from '../utils/toast'

/** An accepted order older than this is not printed by the catch-up (it was long handled). */
const CATCH_UP_WINDOW_MS = 15 * 60 * 1000

type PrintJob =
  | { key: string; kind: 'kot'; ticket: KotTicket; chaat: Set<string> }
  | { key: string; kind: 'bill'; order: OrderDto }

const ACCEPTED_WEBSITE = new Set(['accepted'])
const ACCEPTED_ONLINE = new Set(['accepted', 'auto_accepted'])

function recent(iso: string | null | undefined): boolean {
  const at = iso ? new Date(iso.replace(' ', 'T')).getTime() : NaN
  return Number.isFinite(at) && Date.now() - at <= CATCH_UP_WINDOW_MS
}

/**
 * Prints the bill and the KOT of an online order (Zomato, Swiggy, the food app, the
 * website) the moment it is accepted, wherever it was accepted: the pop-up, the Accept
 * Orders page, another terminal, or the 3-minute auto-accept.
 *
 * The server decides who prints: `claimAutoPrintApi` is true for one screen only, and
 * only while the outlet's auto-print switch is on. Feed rail events to `onRailEvent`
 * and call `catchUp` when the rail connects (an order accepted while no screen was
 * open). Render `element` once, anywhere.
 */
export function useOnlineOrderAutoPrint(outletId: string | null, enabled: boolean) {
  const [queue, setQueue] = useState<PrintJob[]>([])
  const handled = useRef(new Set<string>())
  const { categories } = useMenuReference(['categories'])
  const categoriesRef = useRef(categories)
  categoriesRef.current = categories

  const print = useCallback(
    async (orderId: string) => {
      if (!enabled || !outletId || handled.current.has(orderId)) return
      handled.current.add(orderId)
      try {
        const order = await claimAutoPrintApi(outletId, orderId)
        if (!order) return
        // Items print on their own Chaat slip by menu item; server KOTs carry names only.
        const chaatCategories = new Set(
          categoriesRef.current.filter((c) => /chaat/i.test(c.name)).map((c) => c.id),
        )
        const chaatByName = new Map<string, string>()
        if (chaatCategories.size > 0) {
          const menu = await fetchAllItemsCached(outletId).catch(() => [])
          for (const item of menu) {
            if (item.category_id && chaatCategories.has(item.category_id)) {
              chaatByName.set(item.name.trim().toLowerCase(), item.id)
            }
          }
        }
        const jobs: PrintJob[] = (order.kots ?? [])
          .filter((kot) => kot.status !== 'Cancelled')
          .map((kot) => {
            const ticket = kotEventToTicket(kot)
            ticket.items = ticket.items.map((item) => {
              const itemId = chaatByName.get(item.name.trim().toLowerCase())
              return itemId ? { ...item, itemId } : item
            })
            return {
              key: `kot-${kot.id}`,
              kind: 'kot' as const,
              ticket,
              chaat: new Set(chaatByName.values()),
            }
          })
        jobs.push({ key: `bill-${order.id}`, kind: 'bill', order })
        setQueue((previous) => [...previous, ...jobs])
      } catch (failure) {
        showToast(
          'Could not print the online order',
          failure instanceof Error ? failure.message : 'Reprint it from the orders list.',
          'error',
        )
      }
    },
    [enabled, outletId],
  )

  const onRailEvent = useCallback(
    (event: string, data: unknown) => {
      if (event === 'website_order.updated') {
        const order = data as Partial<WebsiteOrder> | undefined
        if (order?.order_id && order.status && ACCEPTED_WEBSITE.has(order.status)) {
          void print(order.order_id)
        }
      } else if (event === 'online_order.updated') {
        const order = data as { pos_order?: string | null; status?: string } | undefined
        if (order?.pos_order && order.status && ACCEPTED_ONLINE.has(order.status)) {
          void print(order.pos_order)
        }
      }
    },
    [print],
  )

  const catchUp = useCallback(async () => {
    if (!enabled || !outletId) return
    const [website, online] = await Promise.allSettled([
      listWebsiteOrdersApi(outletId, { status: ['accepted'] }),
      listOnlineOrdersApi(outletId, { status: ['accepted', 'auto_accepted'] }),
    ])
    const found: string[] = []
    if (website.status === 'fulfilled') {
      for (const order of website.value.results) {
        if (order.order_id && recent(order.accepted_at)) found.push(order.order_id)
      }
    }
    if (online.status === 'fulfilled') {
      for (const order of online.value.results as OnlineOrder[]) {
        if (order.order_id && recent(order.accepted_at ?? order.received_at)) {
          found.push(order.order_id)
        }
      }
    }
    for (const id of found) await print(id)
  }, [enabled, outletId, print])

  // A different outlet or a sign-out starts over.
  useEffect(() => {
    handled.current = new Set()
    setQueue([])
  }, [outletId])

  const job = queue[0]
  const next = useCallback(() => setQueue((previous) => previous.slice(1)), [])
  let element: ReactElement | null = null
  if (job?.kind === 'kot') {
    element = (
      <KOTPrintTemplate
        key={job.key}
        autoPrint
        ticket={job.ticket}
        separateItemIds={job.chaat}
        separateLabel="CHAAT"
        onClose={next}
      />
    )
  } else if (job?.kind === 'bill') {
    const receipt = cancelledReceipt(job.order)
    element = (
      <BillReceipt
        key={job.key}
        autoPrint
        meta={receipt.meta}
        items={receipt.items}
        charges={receipt.charges}
        paymentMode={receipt.paymentMode}
        onClose={next}
      />
    )
  }

  return { element, onRailEvent, catchUp }
}
