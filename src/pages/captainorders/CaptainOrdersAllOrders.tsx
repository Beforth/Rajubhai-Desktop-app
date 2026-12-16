import { useMemo, useState } from 'react'

import { showToast } from '../../utils/toast'
import { useNavigate } from 'react-router-dom'
import { BarChart3, Download, Loader2, Search } from 'lucide-react'
import { useAuth } from '../../auth/AuthContext'
import { BILLING_RIGHT_CODENAME } from '../../auth/routePermissions'
import { billingUrlForOrder } from '../../utils/billingLinks'
import { CaptainOrdersHeader } from '../../components/captainorders/CaptainOrdersHeader'
import { AllOrdersChart } from '../../components/all-orders/AllOrdersChart'
import { AllOrdersTable } from '../../components/all-orders/AllOrdersTable'
import { OrderDetailsDrawer } from '../../components/all-orders/OrderDetailsDrawer'
import { KotDetailsModal } from '../../components/all-orders/KotDetailsModal'
import { EditOrderModal } from '../../components/all-orders/EditOrderModal'
import { ChangePaymentModal } from '../../components/all-orders/ChangePaymentModal'
import { SettleDueModal } from '../../components/all-orders/SettleDueModal'
import { CancelOrderReasonModal } from '../../components/billing/CancelOrderReasonModal'
import { useAllOrdersData } from '../../services/useAllOrdersData'
import { type AllOrderRow } from '../../mocks/allOrdersData'
import { formatINR } from '../../utils/format'
import { useNewOrder } from '../../state/useNewOrder'

const PAGE_SIZE = 10

export default function CaptainOrdersAllOrders() {
  const navigate = useNavigate()
  const { startNewOrder } = useNewOrder()
  const { encryptedOutletId, token, hasPermission } = useAuth()
  // A Captain reaches this board on `kot_kot_management_read` (the backend opens
  // GET order-list for it) but holds no billing right, so the billing-gated
  // money and edits stay hidden. Per-order amounts on each row are part of the
  // ticket they manage and are always shown.
  const canBill = hasPermission(BILLING_RIGHT_CODENAME)
  const {
    orders,
    chartSeries,
    grandTotal,
    loading,
    saveChangePayment,
    saveDueCollect,
    cancelOrder,
  } =
    useAllOrdersData(encryptedOutletId, token, { includeRevenue: canBill })
  const [billNo, setBillNo] = useState('')
  const [cancelTarget, setCancelTarget] = useState<AllOrderRow | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [chartOpen, setChartOpen] = useState(false)

  const [draftType, setDraftType] = useState('')
  const [draftSearch, setDraftSearch] = useState('')
  const [appliedType, setAppliedType] = useState('')
  const [appliedSearch, setAppliedSearch] = useState('')

  const [viewOrder, setViewOrder] = useState<AllOrderRow | null>(null)
  const [viewKotOrder, setViewKotOrder] = useState<AllOrderRow | null>(null)
  const [editOrder, setEditOrder] = useState<AllOrderRow | null>(null)
  const [changePaymentOrder, setChangePaymentOrder] = useState<AllOrderRow | null>(null)
  const [dueOrder, setDueOrder] = useState<AllOrderRow | null>(null)


  const filtered = useMemo(() => {
    let result = orders
    if (appliedType) {
      result = result.filter((o) => o.orderType === appliedType)
    }
    if (appliedSearch.trim()) {
      const q = appliedSearch.trim().toLowerCase()
      result = result.filter(
        (o) =>
          o.orderNo.toLowerCase().includes(q) ||
          o.items.toLowerCase().includes(q),
      )
    }
    return result
  }, [orders, appliedType, appliedSearch])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pageRows = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  )

  function handleSearch() {
    setAppliedType(draftType)
    setAppliedSearch(draftSearch)
    setPage(1)
  }

  function handleShowAll() {
    setDraftType('')
    setDraftSearch('')
    setAppliedType('')
    setAppliedSearch('')
    setPage(1)
    showToast('Filters cleared')
  }

  function handleToggleAll() {
    if (selected.size === pageRows.length) {
      setSelected(new Set())
    } else {
      setSelected(new Set(pageRows.map((r) => r.id)))
    }
  }

  function handleToggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function handleExport() {
    const header = 'Order No,Type,Customer,Items,Amount,Tax,Discount,Grand Total,Payment,Status,Date'
    const lines = [
      header,
      ...filtered.map(
        (r) =>
          `${r.orderNo},${r.orderType},"${r.customerName}","${r.items}",${r.myAmount},${r.tax},${r.discount},${r.grandTotal},${r.payment},${r.status},"${r.created}"`,
      ),
    ]
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'all-orders.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-page">
      <CaptainOrdersHeader
        billNo={billNo}
        onBillNoChange={setBillNo}
        onNewOrder={() => startNewOrder({ captain: true })}
        onViewKot={() => navigate('/captain-orders?kot=1')}
      />


      <OrderDetailsDrawer
        open={Boolean(viewOrder)}
        order={viewOrder}
        onClose={() => setViewOrder(null)}
      />
      <KotDetailsModal
        open={Boolean(viewKotOrder)}
        order={viewKotOrder}
        onClose={() => setViewKotOrder(null)}
      />
      {canBill && (
        <EditOrderModal
          open={Boolean(editOrder)}
          order={editOrder}
          onClose={() => setEditOrder(null)}
        />
      )}
      {canBill && (
        <ChangePaymentModal
          open={Boolean(changePaymentOrder)}
          order={changePaymentOrder}
          onClose={() => setChangePaymentOrder(null)}
          onSave={saveChangePayment}
        />
      )}
      {canBill && (
        <SettleDueModal
          open={Boolean(dueOrder)}
          order={dueOrder}
          onClose={() => setDueOrder(null)}
          onSave={saveDueCollect}
        />
      )}

      <main className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h1 className="text-lg font-bold text-ink">All Orders</h1>
            {canBill && (
              <span className="rounded-lg bg-accent/10 px-2.5 py-1 text-xs font-bold text-accent">
                {loading ? '—' : formatINR(grandTotal)}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {canBill && (
              <button
                type="button"
                onClick={() => setChartOpen((o) => !o)}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium ${
                  chartOpen
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-line bg-card text-ink hover:bg-page'
                }`}
              >
                <BarChart3 size={14} />
                Last 15 Days
              </button>
            )}
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-card px-3 text-sm font-medium text-ink hover:bg-page"
            >
              <Download size={14} className="text-muted" />
              Export
            </button>
          </div>
        </div>

        {canBill && chartOpen ? (
          <div className="mb-4 rounded-xl border border-line bg-card p-4">
            <AllOrdersChart series={chartSeries} />
          </div>
        ) : null}

        <div className="mb-4 rounded-xl border border-line bg-card p-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-xs text-muted">
              Order Type
              <select
                value={draftType}
                onChange={(e) => setDraftType(e.target.value)}
                className="h-9 rounded-lg border border-line bg-page px-2 text-sm text-ink outline-none focus:border-primary"
              >
                <option value="">All Types</option>
                <option value="DINE IN">Dine In</option>
                <option value="PARCEL">Parcel</option>
                <option value="DELIVERY">Delivery</option>
                <option value="PICK UP">Pick Up</option>
              </select>
            </label>
            <div className="relative flex-1 min-w-[200px]">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <input
                type="text"
                value={draftSearch}
                onChange={(e) => setDraftSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                placeholder="Search order ID or items..."
                className="h-9 w-full rounded-lg border border-line bg-page pl-9 pr-3 text-sm text-ink outline-none placeholder:text-muted focus:border-primary"
              />
            </div>
            <button
              type="button"
              onClick={handleSearch}
              className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover"
            >
              Search
            </button>
            <button
              type="button"
              onClick={handleShowAll}
              className="inline-flex h-9 items-center rounded-lg border border-line bg-card px-4 text-sm font-medium text-ink hover:bg-page"
            >
              Clear Filter
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 rounded-xl border border-line bg-card px-4 py-12 text-sm text-muted">
            <Loader2 size={16} className="animate-spin" />
            Loading orders…
          </div>
        ) : (
        <div className="rounded-xl border border-line bg-card">
          <div className="overflow-x-auto">
            <AllOrdersTable
              rows={pageRows}
              selected={selected}
              onToggle={handleToggle}
              onToggleAll={handleToggleAll}
              onView={setViewOrder}
              onViewKot={setViewKotOrder}
              onEdit={canBill ? setEditOrder : undefined}
              onChangePayment={canBill ? setChangePaymentOrder : undefined}
              onSettleDue={canBill ? setDueOrder : undefined}
              onCancel={canBill ? setCancelTarget : undefined}
              onOpenInBilling={
                canBill
                  ? (row) => navigate(billingUrlForOrder(row.id, '/captain-orders'))
                  : undefined
              }
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-2.5">
            <span className="text-xs text-muted">
              Showing {(safePage - 1) * PAGE_SIZE + 1} to{' '}
              {Math.min(safePage * PAGE_SIZE, filtered.length)} of{' '}
              {filtered.length} records
            </span>
            <div className="flex items-center gap-1">
              {Array.from({ length: Math.min(totalPages, 3) }, (_, i) => i + 1)
                .filter((n) => {
                  if (totalPages <= 3) return true
                  if (safePage <= 2) return n <= 3
                  if (safePage >= totalPages - 1) return n >= totalPages - 2
                  return Math.abs(n - safePage) <= 1
                })
                .map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setPage(n)}
                    className={`h-8 min-w-[32px] rounded-lg px-2 text-xs font-medium ${
                      n === safePage
                        ? 'bg-primary text-white'
                        : 'border border-line bg-card text-ink hover:bg-page'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="h-8 rounded-lg border border-line bg-card px-3 text-xs font-medium text-ink hover:bg-page disabled:opacity-40"
              >
                Next
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage(totalPages)}
                className="h-8 rounded-lg border border-line bg-card px-3 text-xs font-medium text-ink hover:bg-page disabled:opacity-40"
              >
                Last
              </button>
            </div>
          </div>
        </div>
        )}
      </main>

      <CancelOrderReasonModal
        open={Boolean(cancelTarget)}
        orderNo={cancelTarget?.orderNo ?? ''}
        loading={cancelling}
        onClose={() => setCancelTarget(null)}
        onConfirm={async (reason) => {
          if (!cancelTarget) return
          setCancelling(true)
          await cancelOrder(cancelTarget.id, reason)
          setCancelling(false)
          setCancelTarget(null)
        }}
      />
    </div>
  )
}
