import { useCallback, useEffect, useState } from 'react'
import { Loader2, X } from 'lucide-react'
import { useAuth } from '../../auth/AuthContext'
import { AcceptOrderCard, WebsiteOrderCard } from '../online-orders/AcceptOrderCard'
import {
  acceptOnlineOrderApi,
  listOnlineOrdersApi,
  markFoodReadyApi,
  rejectOnlineOrderApi,
  type OnlineOrder,
  type RejectionReason,
} from '../../services/onlineOrderApi'
import {
  acceptWebsiteOrderApi,
  listWebsiteOrdersApi,
  rejectWebsiteOrderApi,
  WEBSITE_REJECT_REASONS,
  type WebsiteOrder,
} from '../../services/websiteOrderApi'
import { useOnlineOrders } from '../../state/OnlineOrdersContext'
import { showToast } from '../../utils/toast'

const FALLBACK_PREPARATION = 20

type Row =
  | { source: 'wera'; order: OnlineOrder }
  | { source: 'website'; order: WebsiteOrder }

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

/**
 * Answer new Zomato / Swiggy / website / app orders without leaving Billing.
 * Same cards and same accept / reject calls as the Accept Orders page.
 */
export function OnlineOrdersDrawer({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const { encryptedOutletId } = useAuth()
  const { pending, refresh: refreshCounter } = useOnlineOrders()
  const [rows, setRows] = useState<Row[]>([])
  const [reasons, setReasons] = useState<RejectionReason[]>([])
  const [defaultPreparation, setDefaultPreparation] = useState(FALLBACK_PREPARATION)
  const [loading, setLoading] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const [now, setNow] = useState(() => Date.now())

  const refetch = useCallback(() => setReload((n) => n + 1), [])

  // Reload when opened, after an action, and whenever the waiting count changes
  // (a new order arrives, or someone answers it on another screen).
  useEffect(() => {
    if (!open || !encryptedOutletId) return
    let cancelled = false
    setLoading(true)
    Promise.allSettled([
      listOnlineOrdersApi(encryptedOutletId, { status: ['received'] }),
      listWebsiteOrdersApi(encryptedOutletId, { status: ['received'] }),
    ])
      .then(([wera, website]) => {
        if (cancelled) return
        const weraData = wera.status === 'fulfilled' ? wera.value : null
        const webData = website.status === 'fulfilled' ? website.value : null
        if (!weraData && !webData) showToast("Couldn't load online orders")
        setRows(
          [
            ...(weraData?.results ?? []).map((order): Row => ({ source: 'wera', order })),
            ...(webData?.results ?? []).map((order): Row => ({ source: 'website', order })),
          ].sort(
            (a, b) => Date.parse(b.order.received_at) - Date.parse(a.order.received_at),
          ),
        )
        setReasons(weraData?.rejection_reasons ?? [])
        setDefaultPreparation(weraData?.default_preparation_time ?? FALLBACK_PREPARATION)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, encryptedOutletId, reload, pending.length])

  // Countdown on each card.
  useEffect(() => {
    if (!open || rows.length === 0) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [open, rows.length])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  async function answer(order: { id: string }, run: () => Promise<unknown>, done: string, failed: string) {
    setBusyId(order.id)
    try {
      await run()
      showToast(done)
    } catch (failure) {
      showToast(errorText(failure, failed))
    } finally {
      setBusyId(null)
      refetch()
      refreshCounter()
    }
  }

  function handleAccept(row: Row, minutes: number) {
    if (!encryptedOutletId) return
    void answer(
      row.order,
      () =>
        row.source === 'website'
          ? acceptWebsiteOrderApi(encryptedOutletId, row.order.id, minutes)
          : acceptOnlineOrderApi(encryptedOutletId, row.order.id, minutes),
      'Order accepted - kitchen ticket sent',
      'Could not accept the order',
    )
  }

  function handleReject(row: Row, reasonId: number) {
    if (!encryptedOutletId) return
    void answer(
      row.order,
      () =>
        row.source === 'website'
          ? rejectWebsiteOrderApi(encryptedOutletId, row.order.id, reasonId)
          : rejectOnlineOrderApi(encryptedOutletId, row.order.id, reasonId),
      'Order rejected',
      'Could not reject the order',
    )
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[80]">
      <button
        type="button"
        aria-label="Close online orders"
        onClick={onClose}
        className="absolute inset-0 bg-black/40"
      />
      <aside
        role="dialog"
        aria-label="New online orders"
        className="absolute right-0 top-0 flex h-full w-full max-w-[460px] flex-col bg-page shadow-2xl"
      >
        <header className="flex items-center justify-between border-b border-line bg-card px-4 py-3">
          <div>
            <h2 className="text-base font-bold text-ink">New online orders</h2>
            <p className="text-xs text-muted">
              Accept or reject here. Unanswered orders are accepted for you after 3 minutes.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            data-tooltip="Close"
            className="rounded-lg p-1.5 text-muted hover:bg-page hover:text-ink"
          >
            <X size={18} />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
          {loading && rows.length === 0 ? (
            <div className="flex min-h-[200px] items-center justify-center">
              <Loader2 size={22} className="animate-spin text-primary" />
            </div>
          ) : rows.length === 0 ? (
            <div className="flex min-h-[200px] flex-col items-center justify-center rounded-xl border border-dashed border-line bg-card px-6 text-center">
              <p className="text-sm font-semibold text-ink">No new online orders</p>
              <p className="mt-1 text-xs text-muted">
                New orders show up here by themselves.
              </p>
            </div>
          ) : (
            rows.map((row) =>
              row.source === 'website' ? (
                <WebsiteOrderCard
                  key={`website-${row.order.id}`}
                  order={row.order}
                  now={now}
                  defaultPreparation={defaultPreparation}
                  reasons={WEBSITE_REJECT_REASONS}
                  busy={busyId === row.order.id}
                  onAccept={(_order, minutes) => handleAccept(row, minutes)}
                  onReject={(_order, reasonId) => handleReject(row, reasonId)}
                  onOutForDelivery={() => undefined}
                  onDelivered={() => undefined}
                />
              ) : (
                <AcceptOrderCard
                  key={`wera-${row.order.id}`}
                  order={row.order}
                  now={now}
                  defaultPreparation={defaultPreparation}
                  reasons={reasons}
                  busy={busyId === row.order.id}
                  onAccept={(_order, minutes) => handleAccept(row, minutes)}
                  onReject={(_order, reasonId) => handleReject(row, reasonId)}
                  onFoodReady={(order) =>
                    encryptedOutletId &&
                    void answer(
                      order,
                      () => markFoodReadyApi(encryptedOutletId, order.id),
                      'Marked food ready',
                      'Could not mark food ready',
                    )
                  }
                />
              ),
            )
          )}
        </div>
      </aside>
    </div>
  )
}
