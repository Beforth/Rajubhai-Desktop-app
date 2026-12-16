import { useEffect, useState } from 'react'
import { Loader2, X } from 'lucide-react'
import { useAuth } from '../../auth/AuthContext'
import type { AllOrderRow } from '../../mocks/allOrdersData'
import { listKotsApi, type KotDto } from '../../services/orderService'
import { addDays, formatDayMonth } from '../../utils/format'
import { Badge } from '../common/Badge'

interface KotDetailsModalProps {
  open: boolean
  order: AllOrderRow | null
  onClose: () => void
}

const KOT_PAGE_SIZE = 100
const KOT_MAX_PAGES = 10

function isoDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function kotCreated(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return `${formatDayMonth(date)} ${date.toLocaleTimeString('en-GB', { hour12: false })}`
}

function kotItemsText(kot: KotDto): string {
  return (kot.items ?? [])
    .map((item) => {
      const name = item.name ?? item.item_name ?? ''
      const qty = item.qty ?? item.quantity
      return qty ? `${name} × ${qty}` : name
    })
    .filter(Boolean)
    .join(', ')
}

/** The kitchen tickets that were sent for this order, as the server has them. */
function useOrderKots(open: boolean, order: AllOrderRow | null) {
  const { encryptedOutletId } = useAuth()
  const [kots, setKots] = useState<KotDto[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open || !order || !encryptedOutletId) return
    let cancelled = false
    setLoading(true)
    setError('')
    setKots([])
    void (async () => {
      try {
        // The KOT list has no order filter, so read the days around the order
        // (a KOT is created with its order) and keep the tickets that belong to it.
        const created = new Date(order.createdAt ?? Date.now())
        const found: KotDto[] = []
        for (let page = 1; page <= KOT_MAX_PAGES; page += 1) {
          const result = await listKotsApi(encryptedOutletId, {
            from: isoDay(addDays(created, -1)),
            to: isoDay(addDays(created, 1)),
            page,
            page_size: KOT_PAGE_SIZE,
          })
          found.push(...result.results.filter((kot) => kot.order_id === order.id))
          if (page * result.page_size >= result.count) break
        }
        if (!cancelled) setKots(found.sort((x, y) => x.kot_no - y.kot_no))
      } catch (failure) {
        if (!cancelled) {
          setError(failure instanceof Error ? failure.message : 'Could not load KOTs')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [open, order, encryptedOutletId])

  return { kots, loading, error }
}

export function KotDetailsModal({ open, order, onClose }: KotDetailsModalProps) {
  const { kots, loading, error } = useOrderKots(open, order)
  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  useEffect(() => {
    if (!open) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [open])

  if (!open || !order) return null

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close KOT details"
        onClick={onClose}
        className="absolute inset-0 bg-black/45"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={`KOT Details Order No ${order.orderNo}`}
        className="relative z-10 flex max-h-[min(90vh,640px)] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-line bg-card shadow-2xl"
      >
        <header className="flex shrink-0 items-center justify-between border-b border-line px-5 py-3.5">
          <h2 className="text-base font-bold text-ink">
            KOT Details [Order No :- {order.orderNo}]
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            data-tooltip="Close"
            className="rounded-lg p-1.5 text-muted transition-colors hover:bg-page hover:text-ink"
          >
            <X size={18} />
          </button>
        </header>

        <div className="flex-1 overflow-auto p-5">
          {loading ? (
            <div className="flex min-h-[120px] items-center justify-center">
              <Loader2 size={22} className="animate-spin text-primary" />
            </div>
          ) : error ? (
            <p className="rounded-lg border border-line px-4 py-6 text-center text-sm text-primary">
              {error}
            </p>
          ) : kots.length === 0 ? (
            <p className="rounded-lg border border-dashed border-line px-4 py-6 text-center text-sm text-muted">
              No kitchen tickets were sent for this order.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-line">
              <table className="w-full min-w-[640px] border-collapse text-sm">
                <thead>
                  <tr className="bg-primary/5 text-left text-[11px] font-semibold uppercase tracking-wide text-muted">
                    <th className="px-3 py-2.5">KOT No</th>
                    <th className="px-3 py-2.5 text-center">No. Of Items</th>
                    <th className="px-3 py-2.5">Items</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Created</th>
                    <th className="px-3 py-2.5">Information</th>
                  </tr>
                </thead>
                <tbody>
                  {kots.map((kot) => (
                    <tr key={kot.id} className="border-t border-line align-top">
                      <td className="px-3 py-3 font-semibold tabular-nums text-ink">
                        {kot.kot_no}
                      </td>
                      <td className="px-3 py-3 text-center tabular-nums text-ink">
                        {kot.item_count}
                      </td>
                      <td className="px-3 py-3 text-ink">{kotItemsText(kot)}</td>
                      <td className="px-3 py-3">
                        <Badge
                          variant={kot.status === 'Cancelled' ? 'primary' : 'neutral'}
                          size="sm"
                        >
                          {kot.status}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-muted">
                        {kotCreated(kot.created)}
                      </td>
                      <td className="px-3 py-3 text-muted">
                        {kot.reason || kot.note || '--'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
