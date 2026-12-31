import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useChrome } from '../state/ChromeContext'
import { showToast } from '../utils/toast'
import { billingUrlForOrder } from '../utils/billingLinks'
import {
  BarChart3,
  ChevronDown,
  FileDown,
  FileText,
  Globe,
  PiggyBank,
  Plus,
  Search,
  Split,
} from 'lucide-react'
import { AllOrdersChart } from '../components/all-orders/AllOrdersChart'
import { AdvanceOrderModal } from '../components/all-orders/AdvanceOrderModal'
import { AllOrdersTable } from '../components/all-orders/AllOrdersTable'
import { ExportExcelMenu } from '../components/all-orders/ExportExcelMenu'
import { FilterSelect } from '../components/all-orders/FilterSelect'
import { OrderDetailsDrawer } from '../components/all-orders/OrderDetailsDrawer'
import { ChangePaymentModal } from '../components/all-orders/ChangePaymentModal'
import {
  SettleDueModal,
  type SettleDueSavePayload,
} from '../components/all-orders/SettleDueModal'
import { EditOrderModal } from '../components/all-orders/EditOrderModal'
import { CancelOrderReasonModal } from '../components/billing/CancelOrderReasonModal'
import { KotDetailsModal } from '../components/all-orders/KotDetailsModal'
import { CheckboxMultiSelect } from '../components/all-orders/OrderTypeMultiSelect'
import { DateTimeField } from '../components/common/DateTimeField'
import { ActionCenterDrawer } from '../components/layout/ActionCenterDrawer'
import { NotificationsDrawer } from '../components/layout/NotificationsDrawer'
import { Sidebar } from '../components/layout/Sidebar'
import { SupportAgentDrawer } from '../components/layout/SupportAgentDrawer'
import { TopBar } from '../components/layout/TopBar'
import { ActionDropdown } from '../components/menu/MenuActionButtons'
import {
  type AllOrderRow,
  type OrdersChartPoint,
} from '../mocks/allOrdersData'
import {
  cancelOrderApi,
  changePaymentApi,
  collectDueApi,
  dailySummaryApi,
  listAdvanceOrdersApi,
  listOrdersApi,
  reprintOrderApi,
  toAllOrderRow,
  type AdvanceOrderDto,
  type DailySummaryPoint,
  type OrderDto,
  type OrderEventData,
} from '../services/orderService'
import { subscribeToRail } from '../services/liveRailClient'
import { useAuth } from '../auth/AuthContext'
import { useSubOrderTypes } from '../services/useSubOrderTypes'
import { brand } from '../theme/brand'
import { formatDayMonth, formatINR, formatNumber } from '../utils/format'
import { downloadCsv } from '../utils/exportCsv'
import { businessDate } from '../utils/businessDay'

type OrdersTab = 'order' | 'advance'

const PAGE_SIZE = 10

const ORDER_TYPE_OPTIONS = [
  { value: 'PARCEL', label: 'PARCEL' },
  { value: 'DINE IN', label: 'DINE IN' },
  { value: 'DELIVERY', label: 'DELIVERY' },
  { value: 'PICK UP', label: 'PICK UP' },
]


const PAYMENT_TYPE_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'not-paid', label: 'Not Paid' },
  { value: 'cash', label: 'Cash' },
  { value: 'card', label: 'Card' },
  { value: 'due-payment', label: 'Due Payment' },
  { value: 'other', label: 'Other' },
  { value: 'wallet', label: 'Wallet' },
]

const ORDER_STATUS_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'saved', label: 'Saved' },
  { value: 'printed', label: 'Printed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'saved-printed', label: 'Saved + Printed' },
  { value: 'complimentary', label: 'Complimentary' },
  { value: 'sales-return', label: 'Sales Return' },
]

const OTHER_STATUS_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'discount', label: 'Discount > 0' },
  { value: 'tax', label: 'Tax > 0' },
  { value: 'bill-updated', label: 'Bill Updated' },
  { value: 'bill-reprinted', label: 'Bill Reprinted' },
]

const GSTIN_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'with', label: 'With GSTIN' },
  { value: 'without', label: 'Without GSTIN' },
]

function atStartOfDay(date: Date): Date {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    0,
    0,
    0,
    0,
  )
}

function atEndOfDay(date: Date): Date {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    23,
    59,
    59,
    0,
  )
}

function filterInputClass() {
  return 'mt-1 h-9 w-full rounded-lg border border-line bg-card px-2.5 text-sm text-ink outline-none focus:border-primary'
}

function toLocalIsoDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function toChartPoints(points: DailySummaryPoint[]): OrdersChartPoint[] {
  return points.map((point) => ({
    label: formatDayMonth(new Date(`${point.date}T00:00:00`)),
    value: Number(point.total ?? 0),
  }))
}

function emptyChart(days: number): OrdersChartPoint[] {
  return Array.from({ length: days }, (_, index) => ({
    label: formatDayMonth(
      new Date(new Date().getTime() - (days - 1 - index) * 86_400_000),
    ),
    value: 0,
  }))
}

export default function AllOrders() {
  const { encryptedOutletId, token } = useAuth()
  const navigate = useNavigate()
  const { collapsed, toggleCollapsed } = useChrome()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [supportOpen, setSupportOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [actionCenterOpen, setActionCenterOpen] = useState(false)
  const [tab, setTab] = useState<OrdersTab>('order')
  const [chartOpen, setChartOpen] = useState(true)
  const [moreFilters, setMoreFilters] = useState(false)
  const [page, setPage] = useState(1)
  const tableCardRef = useRef<HTMLDivElement>(null)
  const pageMounted = useRef(false)
  // Keep the table (and its pager) in view after a page change.
  useEffect(() => {
    if (!pageMounted.current) {
      pageMounted.current = true
      return
    }
    tableCardRef.current?.scrollIntoView({ block: 'start' })
  }, [page])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [orderTypes, setOrderTypes] = useState<string[]>([])
  const [orderId, setOrderId] = useState('')
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [subOrderTypes, setSubOrderTypes] = useState<string[]>([])
  const subOrderTypeOptions = useSubOrderTypes().map((row) => ({
    value: row.name,
    label: row.name,
  }))
  const [paymentType, setPaymentType] = useState('all')
  const [orderStatus, setOrderStatus] = useState('all')
  const [otherStatus, setOtherStatus] = useState('all')
  const [grandTotalOp, setGrandTotalOp] = useState('=')
  const [grandTotalValue, setGrandTotalValue] = useState('')
  const [gstin, setGstin] = useState('all')
  const [searched, setSearched] = useState(true)
  const [advanceSearched, setAdvanceSearched] = useState(false)
  const [itemGroup, setItemGroup] = useState('addons')
  const [detailsOrder, setDetailsOrder] = useState<AllOrderRow | null>(null)
  const [kotOrder, setKotOrder] = useState<AllOrderRow | null>(null)
  const [editOrder, setEditOrder] = useState<AllOrderRow | null>(null)
  const [cancelTarget, setCancelTarget] = useState<AllOrderRow | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [paymentOrder, setPaymentOrder] = useState<AllOrderRow | null>(null)
  const [dueOrder, setDueOrder] = useState<AllOrderRow | null>(null)
  const [orders, setOrders] = useState<AllOrderRow[]>([])
  const [chartOrders, setChartOrders] = useState<OrdersChartPoint[]>([])
  const [chartAdvance, setChartAdvance] = useState<OrdersChartPoint[]>([])
  const [advanceOrders, setAdvanceOrders] = useState<AdvanceOrderDto[]>([])
  const [advanceLoading, setAdvanceLoading] = useState(false)
  const [advanceModalOpen, setAdvanceModalOpen] = useState(false)

  const [startDate, setStartDate] = useState(() => atStartOfDay(businessDate()))
  const [endDate, setEndDate] = useState(() => atEndOfDay(businessDate()))
  const [advanceDate, setAdvanceDate] = useState(() => atStartOfDay(new Date()))

  useEffect(() => {
    if (!encryptedOutletId) return
    let cancelled = false
    const fetchAllPages = async (): Promise<OrderDto[]> => {
      const first = await listOrdersApi(encryptedOutletId, {
        page: 1,
        page_size: 100,
      })
      const all: OrderDto[] = [...first.results]
      const totalPages = Math.max(1, Math.ceil(first.count / 100))
      for (let page = 2; page <= totalPages; page += 1) {
        if (cancelled) return all
        const next = await listOrdersApi(encryptedOutletId, {
          page,
          page_size: 100,
        })
        all.push(...next.results)
      }
      return all
    }
    fetchAllPages()
      .then((dtos) => {
        if (cancelled) return
        setOrders(dtos.map(toAllOrderRow))
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          showToast(
            error instanceof Error ? error.message : 'Failed to load orders',
          )
        }
      })
    return () => {
      cancelled = true
    }
  }, [encryptedOutletId])

  useEffect(() => {
    if (!encryptedOutletId) return
    let cancelled = false
    Promise.all([
      dailySummaryApi(encryptedOutletId, { days: 15, resource: 'orders' }),
      dailySummaryApi(encryptedOutletId, { days: 15, resource: 'advance' }),
    ])
      .then(([ordersResult, advanceResult]) => {
        if (cancelled) return
        setChartOrders(toChartPoints(ordersResult.results))
        setChartAdvance(toChartPoints(advanceResult.results))
      })
      .catch(() => {
        if (cancelled) return
        setChartOrders(emptyChart(15))
        setChartAdvance(emptyChart(15))
      })
    return () => {
      cancelled = true
    }
  }, [encryptedOutletId])

  useEffect(() => {
    if (!encryptedOutletId || !token) return
    return subscribeToRail({
      outletId: encryptedOutletId,
      token,
      onEvent: (event, data) => {
        if (event === 'order.created') {
          setOrders((prev) => [toAllOrderRow(data as OrderEventData), ...prev])
          return
        }
        if (
          event === 'order.settle' ||
          event === 'order.printed' ||
          event === 'order.modified'
        ) {
          const row = toAllOrderRow(data as OrderEventData)
          setOrders((prev) => upsertOrder(prev, row))
          return
        }
        if (event === 'order.cancelled') {
          const payload = data as OrderEventData
          setOrders((prev) =>
            prev.map((row) =>
              row.id === payload.id
                ? { ...row, status: 'Cancelled' as const }
                : row,
            ),
          )
        }
      },
    })
  }, [encryptedOutletId, token])

  function upsertOrder(prev: AllOrderRow[], row: AllOrderRow): AllOrderRow[] {
    const exists = prev.some((order) => order.id === row.id)
    if (!exists) return [row, ...prev]
    return prev.map((order) => (order.id === row.id ? row : order))
  }

  const closeOtherDrawers = () => {
    setSupportOpen(false)
    setNotificationsOpen(false)
    setActionCenterOpen(false)
  }

  const filteredOrders = useMemo(() => {
    if (!searched) return []
    return orders.filter((row) => {
      const typeOk =
        orderTypes.length === 0 || orderTypes.includes(row.orderType)
      const subOk =
        subOrderTypes.length === 0 ||
        subOrderTypes.some(
          (name) => name.toLowerCase() === (row.subOrderType ?? '').toLowerCase(),
        )
      const idOk =
        !orderId.trim() ||
        row.orderNo.includes(orderId.trim()) ||
        row.items.toLowerCase().includes(orderId.trim().toLowerCase())
      const nameOk =
        !customerName.trim() ||
        row.customerName
          .toLowerCase()
          .includes(customerName.trim().toLowerCase())
      const paymentOk =
        paymentType === 'all' ||
        (paymentType === 'not-paid'
          ? !row.payment.trim()
          : row.payment.toLowerCase().includes(paymentType.toLowerCase()))
      const statusOk =
        orderStatus === 'all' ||
        row.status.toLowerCase() === orderStatus.toLowerCase()

      let totalOk = true
      if (grandTotalValue.trim()) {
        const amount = Number(grandTotalValue)
        if (Number.isFinite(amount)) {
          if (grandTotalOp === '=') totalOk = row.grandTotal === amount
          else if (grandTotalOp === '>') totalOk = row.grandTotal > amount
          else if (grandTotalOp === '<') totalOk = row.grandTotal < amount
          else if (grandTotalOp === '>=') totalOk = row.grandTotal >= amount
          else if (grandTotalOp === '<=') totalOk = row.grandTotal <= amount
        }
      }

      return typeOk && subOk && idOk && nameOk && paymentOk && statusOk && totalOk
    })
  }, [
    orders,
    orderTypes,
    subOrderTypes,
    orderId,
    customerName,
    paymentType,
    orderStatus,
    grandTotalOp,
    grandTotalValue,
    searched,
  ])

  function resetFilters() {
    setOrderTypes([])
    setOrderId('')
    setCustomerName('')
    setCustomerPhone('')
    setSubOrderTypes([])
    setPaymentType('all')
    setOrderStatus('all')
    setOtherStatus('all')
    setGrandTotalOp('=')
    setGrandTotalValue('')
    setGstin('all')
    setStartDate(atStartOfDay(businessDate()))
    setEndDate(atEndOfDay(businessDate()))
    setAdvanceDate(atStartOfDay(new Date()))
    setSearched(true)
    setPage(1)
    showToast('Filters cleared')
  }

  const grandTotal = orders.reduce((sum, row) => sum + row.grandTotal, 0)

  const advanceCumulative = useMemo<Array<{ name: string; quantity: number }>>(
    () => {
      const map = new Map<string, number>()
      for (const adv of advanceOrders) {
        for (const item of adv.items ?? []) {
          const qty = Number(item.qty)
          if (!item.name) continue
          map.set(item.name, (map.get(item.name) ?? 0) + (Number.isFinite(qty) && qty > 0 ? qty : 0))
        }
      }
      return [...map.entries()]
        .map(([name, quantity]) => ({ name, quantity }))
        .sort((a, b) => b.quantity - a.quantity)
    },
    [advanceOrders],
  )

  const totalRecords = filteredOrders.length
  const totalPages = Math.max(1, Math.ceil(totalRecords / PAGE_SIZE))
  // 3-page window, plus the last page (or the first, when on the last page); null = gap.
  const pageButtons = (() => {
    const start = Math.min(Math.max(1, page - 1), Math.max(1, totalPages - 2))
    const win = Array.from(
      { length: Math.min(3, totalPages) },
      (_, i) => start + i,
    )
    const out: (number | null)[] = [...win]
    const end = win[win.length - 1]
    if (end < totalPages) {
      if (end + 1 < totalPages) out.push(null)
      out.push(totalPages)
    } else if (page === totalPages && start > 1) {
      if (start > 2) out.unshift(null)
      out.unshift(1)
    }
    return out
  })()
  const pageRows = filteredOrders.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE,
  )

  function toggleRow(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleAll() {
    setSelected((prev) => {
      if (pageRows.every((row) => prev.has(row.id))) {
        const next = new Set(prev)
        pageRows.forEach((row) => next.delete(row.id))
        return next
      }
      const next = new Set(prev)
      pageRows.forEach((row) => next.add(row.id))
      return next
    })
  }


  function selectedRows(): AllOrderRow[] {
    return orders.filter((row) => selected.has(row.id))
  }

  function withSelection(fn: (rows: AllOrderRow[]) => void) {
    const rows = selectedRows()
    if (rows.length === 0) {
      showToast('Select at least one order')
      return
    }
    fn(rows)
  }

  async function cancelSelected() {
    withSelection(async (rows) => {
      if (!encryptedOutletId) return
      const results = await Promise.allSettled(
        rows.map((row) => cancelOrderApi(encryptedOutletId, row.id)),
      )
      const done = results.filter((r) => r.status === 'fulfilled').length
      const ids = new Set(rows.map((row) => row.id))
      setOrders((prev) =>
        prev.map((row) =>
          ids.has(row.id) ? { ...row, status: 'Cancelled' as const } : row,
        ),
      )
      setSelected(new Set())
      if (results.some((r) => r.status === 'rejected')) {
        showToast(`Cancelled ${done} of ${rows.length} — some failed`)
      } else {
        showToast(`Cancelled ${done} order${done === 1 ? '' : 's'}`)
      }
    })
  }

  async function reprintSelected() {
    withSelection(async (rows) => {
      if (!encryptedOutletId) return
      showToast(
        `Printing bill for ${rows.length} order${rows.length === 1 ? '' : 's'}`,
      )
      const results = await Promise.allSettled(
        rows.map((row) => reprintOrderApi(encryptedOutletId, row.id)),
      )
      const fulfilled = results.filter(
        (r): r is PromiseFulfilledResult<OrderDto> => r.status === 'fulfilled',
      )
      const byId = new Map(fulfilled.map((r) => [r.value.id, r.value]))
      setOrders((prev) =>
        prev.map((row) => {
          const dto = byId.get(row.id)
          return dto ? toAllOrderRow(dto) : row
        }),
      )
      setSelected(new Set())
      const failed = results.length - fulfilled.length
      if (failed > 0) {
        showToast(`${failed} order${failed === 1 ? '' : 's'} failed to reprint`)
      }
    })
  }

  async function saveChangePayment(
    orderId: string,
    payment: string,
    reason: string,
  ) {
    if (!encryptedOutletId) return
    try {
      const updated = await changePaymentApi(encryptedOutletId, orderId, {
        payment_type: payment,
        reason,
      })
      setOrders((prev) =>
        prev.map((row) => (row.id === orderId ? toAllOrderRow(updated) : row)),
      )
      setPaymentOrder(null)
      showToast('Payment type updated')
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Failed to update payment type',
      )
    }
  }

  async function saveDueCollect(
    orderId: string,
    payload: SettleDueSavePayload,
  ) {
    if (!encryptedOutletId) return
    try {
      const updated = await collectDueApi(encryptedOutletId, orderId, payload)
      setOrders((prev) =>
        prev.map((row) => (row.id === orderId ? toAllOrderRow(updated) : row)),
      )
      setDueOrder(null)
      showToast('Due amount collected')
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Failed to collect due amount',
      )
    }
  }

  function exportOrders(rows: AllOrderRow[], suffix: string) {
    downloadCsv(
      `all-orders-${suffix}-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Order No.',
        'Order Type',
        'Customer Name',
        'Assign To',
        'Items',
        'My Amount',
        'Tax',
        'Discount',
        'Grand Total',
        'Payment',
        'Status',
        'Created',
      ],
      rows.map((row) => [
        row.orderNo,
        row.orderType,
        row.customerName,
        row.assignTo,
        row.items,
        row.myAmount,
        row.tax,
        row.discount,
        row.grandTotal,
        row.payment,
        row.status,
        row.created,
      ]),
    )
    showToast(`Exported ${rows.length} order${rows.length === 1 ? '' : 's'}`)
  }

  async function handleAdvanceSearch() {
    if (!encryptedOutletId) return
    setAdvanceLoading(true)
    try {
      const rows = await listAdvanceOrdersApi(
        encryptedOutletId,
        toLocalIsoDate(advanceDate),
      )
      setAdvanceOrders(rows)
      setAdvanceSearched(true)
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Failed to load advance orders',
      )
      setAdvanceSearched(false)
    } finally {
      setAdvanceLoading(false)
    }
  }

  function handleAdvanceReset() {
    setAdvanceOrders([])
    setAdvanceSearched(false)
    setAdvanceDate(atStartOfDay(new Date()))
    setItemGroup('addons')
  }

  function exportAdvance() {
    downloadCsv(
      `advance-orders-${toLocalIsoDate(advanceDate)}.csv`,
      ['Item Name', 'Quantity'],
      advanceCumulative.map((row) => [row.name, row.quantity]),
    )
    showToast(
      `Exported ${advanceCumulative.length} cumulated item${advanceCumulative.length === 1 ? '' : 's'}`,
    )
  }

  return (
    <div className="min-h-screen bg-page">
      <Sidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onToggleCollapse={toggleCollapsed}
        onCloseMobile={() => setMobileOpen(false)}
        activeItem="all-orders"
      />

      <SupportAgentDrawer
        open={supportOpen}
        onClose={() => setSupportOpen(false)}
      />
      <NotificationsDrawer
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
      />
      <ActionCenterDrawer
        open={actionCenterOpen}
        onClose={() => setActionCenterOpen(false)}
      />
      <OrderDetailsDrawer
        open={detailsOrder !== null}
        order={detailsOrder}
        onClose={() => setDetailsOrder(null)}
      />
      <KotDetailsModal
        open={kotOrder !== null}
        order={kotOrder}
        onClose={() => setKotOrder(null)}
      />
      <CancelOrderReasonModal
        open={Boolean(cancelTarget)}
        orderNo={cancelTarget?.orderNo ?? ''}
        loading={cancelling}
        onClose={() => setCancelTarget(null)}
        onConfirm={async (reason) => {
          if (!cancelTarget || !encryptedOutletId) return
          setCancelling(true)
          try {
            const updated = await cancelOrderApi(encryptedOutletId, cancelTarget.id, reason)
            setOrders((prev) =>
              prev.map((row) => (row.id === cancelTarget.id ? toAllOrderRow(updated) : row)),
            )
            showToast('Order cancelled')
          } catch (error) {
            showToast(error instanceof Error ? error.message : 'Failed to cancel order')
          } finally {
            setCancelling(false)
            setCancelTarget(null)
          }
        }}
      />

      <EditOrderModal
        open={editOrder !== null}
        order={editOrder}
        onClose={() => setEditOrder(null)}
      />
      <ChangePaymentModal
        open={paymentOrder !== null}
        order={paymentOrder}
        onClose={() => setPaymentOrder(null)}
        onSave={saveChangePayment}
      />
      <SettleDueModal
        open={dueOrder !== null}
        order={dueOrder}
        onClose={() => setDueOrder(null)}
        onSave={saveDueCollect}
      />

      <div
        className={`transition-all duration-300 ${collapsed ? 'lg:pl-[76px]' : 'lg:pl-[264px]'}`}
      >
        <TopBar
          onMenuClick={() => setMobileOpen(true)}
          onSupportClick={() => {
            closeOtherDrawers()
            setSupportOpen(true)
          }}
          onNotificationsClick={() => {
            closeOtherDrawers()
            setNotificationsOpen(true)
          }}
          outletName={brand.outletName}
        />

        <main className="px-4 py-4 sm:px-5">
          {/* Header */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 sm:gap-4">
              <h1 className="text-lg font-bold text-ink sm:text-xl">
                All Orders
              </h1>

              <div className="inline-flex rounded-lg border border-line bg-card p-0.5">
                {(
                  [
                    { value: 'order', label: 'Order' },
                    { value: 'advance', label: 'Advance Order' },
                  ] as const
                ).map((option) => {
                  const active = tab === option.value
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setTab(option.value)}
                      className={`h-8 rounded-md px-3 text-sm font-semibold transition-colors ${
                        active
                          ? 'bg-primary text-white'
                          : 'text-muted hover:text-ink'
                      }`}
                    >
                      {option.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm text-muted">
                Grand Total :{' '}
                <span className="font-bold text-ink tabular-nums">
                  {tab === 'order'
                    ? formatINR(grandTotal, 2)
                    : formatINR(0, 2)}
                </span>
              </p>

              {tab === 'order' ? (
                <>
                  <button
                    type="button"
                    aria-expanded={chartOpen}
                    onClick={() => setChartOpen((prev) => !prev)}
                    className="inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-card px-3 text-sm font-medium text-ink hover:bg-page"
                  >
                    <BarChart3 size={14} className="text-primary" />
                    Last 15 Days Orders
                    <ChevronDown
                      size={14}
                      className={`text-muted transition-transform duration-200 ${
                        chartOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  <ActionDropdown
                    options={[
                      {
                        label: 'Print',
                        onClick: () =>
                          withSelection((rows) =>
                            showToast(`Printing ${rows.length} order${rows.length === 1 ? '' : 's'}`),
                          ),
                      },
                      {
                        label: 'Print KOT',
                        onClick: () =>
                          withSelection((rows) =>
                            showToast(`Printing KOT for ${rows.length} order${rows.length === 1 ? '' : 's'}`),
                          ),
                      },
                      {
                        label: 'Print Bill',
                        onClick: reprintSelected,
                      },
                      {
                        label: 'Send eBill',
                        onClick: () =>
                          withSelection((rows) =>
                            showToast(`eBill sent for ${rows.length} order${rows.length === 1 ? '' : 's'}`),
                          ),
                      },
                      {
                        label: 'Change Payment Type',
                        onClick: () =>
                          withSelection((rows) => {
                            if (rows.length !== 1) {
                              showToast('Select one order to change payment type')
                              return
                            }
                            setPaymentOrder(rows[0])
                          }),
                      },
                      {
                        label: 'Assign Delivery Boy',
                        onClick: () =>
                          withSelection((rows) =>
                            showToast(
                              `Assign delivery boy for ${rows.length} order${rows.length === 1 ? '' : 's'}`,
                            ),
                          ),
                      },
                      {
                        label: 'Complimentary',
                        onClick: () =>
                          withSelection((rows) => {
                            showToast(
                              `${rows.length} order${rows.length === 1 ? '' : 's'} marked complimentary`,
                            )
                            setSelected(new Set())
                          }),
                      },
                      {
                        label: 'Cancel Order',
                        danger: true,
                        onClick: cancelSelected,
                      },
                    ]}
                  />
                </>
              ) : (
                <>
                  <button
                    type="button"
                    aria-expanded={chartOpen}
                    onClick={() => setChartOpen((prev) => !prev)}
                    className="inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-card px-3 text-sm font-medium text-ink hover:bg-page"
                  >
                    <BarChart3 size={14} className="text-primary" />
                    Last 15 Days Orders
                    <ChevronDown
                      size={14}
                      className={`text-muted transition-transform duration-200 ${
                        chartOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    className="inline-flex h-9 items-center rounded-lg border border-line bg-card px-3 text-sm font-medium text-ink"
                  >
                    Cumulative Items
                  </button>
                </>
              )}

              <ExportExcelMenu
                onExportPage={() => exportOrders(pageRows, 'page')}
                onExportAll={() => exportOrders(filteredOrders, 'all')}
              />
            </div>
          </div>

          {/* Chart — toggled by Last 15 Days Orders */}
          <div
            className={`grid transition-[grid-template-rows] duration-300 ease-in-out ${
              chartOpen ? 'mb-4 grid-rows-[1fr]' : 'mb-0 grid-rows-[0fr]'
            }`}
          >
            <div className="overflow-hidden">
              <AllOrdersChart
                series={
                  tab === 'order'
                    ? chartOrders
                    : chartAdvance
                }
              />
            </div>
          </div>

          {tab === 'order' ? (
            <>
              {/* Filters */}
              <div className="mb-4 space-y-2 rounded-xl border border-line bg-card p-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                <div className="flex flex-wrap items-end gap-2">
                  <DateTimeField
                    label="Start Date"
                    value={startDate}
                    onChange={setStartDate}
                    defaultTime={{ hours: 0, minutes: 0, seconds: 0 }}
                  />
                  <DateTimeField
                    label="End Date"
                    value={endDate}
                    onChange={setEndDate}
                    defaultTime={{ hours: 23, minutes: 59, seconds: 59 }}
                  />
                  <CheckboxMultiSelect
                    label="All Order Type"
                    options={ORDER_TYPE_OPTIONS}
                    value={orderTypes}
                    onChange={setOrderTypes}
                  />
                  <label className="min-w-[140px] flex-1 text-xs text-muted">
                    Order ID
                    <input
                      value={orderId}
                      onChange={(e) => setOrderId(e.target.value)}
                      className={filterInputClass()}
                    />
                  </label>
                  {moreFilters ? (
                    <label className="min-w-[140px] flex-1 text-xs text-muted">
                      Customer Name
                      <input
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className={filterInputClass()}
                      />
                    </label>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setMoreFilters(true)}
                        className="h-9 rounded-lg border border-line px-3 text-sm font-medium text-ink hover:bg-page"
                      >
                        More Filters
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSearched(true)
                          setPage(1)
                        }}
                        className="h-9 rounded-lg border border-primary bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover"
                      >
                        Search
                      </button>
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="h-9 rounded-lg border border-line px-4 text-sm font-medium text-ink hover:bg-page"
                      >
                        Clear Filter
                      </button>
                    </>
                  )}
                </div>

                {moreFilters && (
                  <>
                    <div className="flex flex-wrap items-end gap-2">
                      <label className="min-w-[140px] flex-1 text-xs text-muted">
                        Customer Phone
                        <input
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value)}
                          className={filterInputClass()}
                        />
                      </label>
                      <CheckboxMultiSelect
                        label="Sub Order Type"
                        options={subOrderTypeOptions}
                        value={subOrderTypes}
                        onChange={setSubOrderTypes}
                      />
                      <FilterSelect
                        label="All Payment Type"
                        value={paymentType}
                        onChange={setPaymentType}
                        options={PAYMENT_TYPE_OPTIONS}
                      />
                      <FilterSelect
                        label="Order Status"
                        value={orderStatus}
                        onChange={setOrderStatus}
                        options={ORDER_STATUS_OPTIONS}
                      />
                      <FilterSelect
                        label="Other Status"
                        value={otherStatus}
                        onChange={setOtherStatus}
                        options={OTHER_STATUS_OPTIONS}
                      />
                    </div>

                    <div className="flex flex-wrap items-end gap-2">
                      <div className="min-w-[180px] flex-1">
                        <p className="text-xs text-muted">Grand Total</p>
                        <div className="mt-1 flex items-center gap-2">
                          <FilterSelect
                            value={grandTotalOp}
                            onChange={setGrandTotalOp}
                            options={[
                              { value: '=', label: '=' },
                              { value: '>', label: '>' },
                              { value: '<', label: '<' },
                              { value: '>=', label: '>=' },
                              { value: '<=', label: '<=' },
                            ]}
                            className="min-w-[4.75rem] flex-none"
                          />
                          <input
                            value={grandTotalValue}
                            onChange={(e) => setGrandTotalValue(e.target.value)}
                            placeholder="Amount"
                            className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-card px-2.5 text-sm text-ink outline-none focus:border-primary"
                          />
                        </div>
                      </div>
                      <FilterSelect
                        label="GSTIN"
                        value={gstin}
                        onChange={setGstin}
                        options={GSTIN_OPTIONS}
                      />
                      <button
                        type="button"
                        onClick={() => setMoreFilters(false)}
                        className="h-9 rounded-lg border border-line px-3 text-sm font-medium text-ink hover:bg-page"
                      >
                        Less Filters
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSearched(true)
                          setPage(1)
                        }}
                        className="h-9 rounded-lg border border-primary bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover"
                      >
                        Search
                      </button>
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="h-9 rounded-lg border border-line px-4 text-sm font-medium text-ink hover:bg-page"
                      >
                        Clear Filter
                      </button>
                    </div>
                  </>
                )}
              </div>

              <div ref={tableCardRef} className="relative scroll-mt-2 overflow-hidden rounded-xl border border-line bg-card shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                <div className="overflow-x-auto pb-14">
                  <AllOrdersTable
                    rows={pageRows}
                    selected={selected}
                    onToggle={toggleRow}
                    onToggleAll={toggleAll}
                    onView={setDetailsOrder}
                    onViewKot={setKotOrder}
                    onEdit={setEditOrder}
                    onChangePayment={setPaymentOrder}
                    onSettleDue={setDueOrder}
                    onCancel={setCancelTarget}
                    onOpenInBilling={(row) => navigate(billingUrlForOrder(row.id))}
                  />
                </div>

                {totalRecords > 0 && (
                  <div className="absolute inset-x-0 bottom-0 z-10 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line bg-page/95 px-3 py-2 text-xs text-muted backdrop-blur-sm">
                    <p className="shrink-0 text-ink">
                      Showing {(page - 1) * PAGE_SIZE + 1} to{' '}
                      {Math.min(page * PAGE_SIZE, totalRecords)} of{' '}
                      {formatNumber(totalRecords)} records
                    </p>

                    <div className="flex items-center gap-1">
                      {pageButtons.map((n, i) =>
                        n === null ? (
                          <span key={`gap-${i}`} className="px-1 text-muted">
                            …
                          </span>
                        ) : (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setPage(n)}
                            className={`flex h-8 min-w-8 items-center justify-center rounded border bg-card px-2.5 text-sm font-medium text-ink ${
                              page === n
                                ? 'border-primary'
                                : 'border-line hover:border-muted'
                            }`}
                          >
                            {n}
                          </button>
                        ),
                      )}
                      <button
                        type="button"
                        disabled={page >= totalPages}
                        onClick={() =>
                          setPage((p) => Math.min(totalPages, p + 1))
                        }
                        className="flex h-8 items-center justify-center rounded border border-line bg-card px-3 text-sm font-medium text-ink hover:border-muted disabled:opacity-40"
                      >
                        Next
                      </button>
                      <button
                        type="button"
                        disabled={page >= totalPages}
                        onClick={() => setPage(totalPages)}
                        className="flex h-8 items-center justify-center rounded border border-line bg-card px-3 text-sm font-medium text-ink hover:border-muted disabled:opacity-40"
                      >
                        Last
                      </button>
                    </div>

                    <div className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="flex items-center gap-1.5">
                        <PiggyBank size={13} /> Settlement Amount
                      </span>
                      <span className="flex items-center gap-1.5">
                        <FileText size={13} /> Updated After Save & Print
                      </span>
                      <span className="flex items-center gap-1.5">
                        <Globe size={13} /> Online Order
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="flex size-4 items-center justify-center rounded-full bg-secondary text-[10px] font-bold text-deep">
                          A
                        </span>
                        Advance Order
                      </span>
                      <span className="flex items-center gap-1.5">
                        <Split size={13} /> Split Bill
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              {/* Advance filters */}
              <div className="mb-4 flex flex-wrap items-end gap-2 rounded-xl border border-line bg-card p-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                <DateTimeField
                  label="Select Date"
                  value={advanceDate}
                  onChange={setAdvanceDate}
                  defaultTime={{ hours: 0, minutes: 0, seconds: 0 }}
                  className="max-w-[240px] flex-none"
                />
                <label className="min-w-[200px] text-xs text-muted">
                  Display Item Group On
                  <select
                    value={itemGroup}
                    onChange={(e) => setItemGroup(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-line bg-card px-2.5 text-sm text-ink outline-none"
                  >
                    <option value="addons">Items with addons</option>
                    <option value="plain">Items without addons</option>
                    <option value="category">By category</option>
                  </select>
                </label>
                <button
                  type="button"
                  onClick={handleAdvanceSearch}
                  className="h-9 rounded-lg border border-primary px-4 text-sm font-semibold text-primary hover:bg-primary/5"
                >
                  Search
                </button>
                <button
                  type="button"
                  onClick={handleAdvanceReset}
                  className="h-9 rounded-lg border border-line px-4 text-sm font-medium text-ink hover:bg-page"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => setAdvanceModalOpen(true)}
                  className="inline-flex h-9 items-center gap-2 rounded-lg border border-primary bg-primary px-3 text-sm font-semibold text-white hover:bg-primary-hover"
                >
                  <Plus size={14} />
                  New Advance Order
                </button>
                <button
                  type="button"
                  onClick={exportAdvance}
                  className="inline-flex h-9 items-center gap-2 rounded-lg border border-line px-3 text-sm font-medium text-ink hover:bg-page"
                >
                  <FileDown size={14} className="text-primary" />
                  Export
                </button>
              </div>

              {advanceSearched ? (
                <div className="rounded-xl border border-line bg-card shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                  <div className="border-b border-line bg-primary/5 px-4 py-2 text-sm text-primary">
                    Cumulative Items : {formatDayMonth(advanceDate)}
                    {advanceLoading ? (
                      <span className="ml-2 text-xs font-medium text-muted">
                        Loading…
                      </span>
                    ) : (
                      <span className="ml-2 text-xs font-medium text-muted">
                        {advanceOrders.length} advance order
                        {advanceOrders.length === 1 ? '' : 's'}
                      </span>
                    )}
                  </div>
                  {advanceCumulative.length === 0 ? (
                    <p className="px-4 py-10 text-center text-sm text-muted">
                      No items booked for this date.
                    </p>
                  ) : (
                    <table className="w-full border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-line">
                          <th className="px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-muted">
                            Item Name
                          </th>
                          <th className="px-4 py-2.5 text-right text-xs font-semibold uppercase tracking-wide text-muted">
                            Quantity
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {advanceCumulative.map((item) => (
                          <tr
                            key={item.name}
                            className="border-b border-line last:border-0"
                          >
                            <td className="px-4 py-2.5 text-ink">{item.name}</td>
                            <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-ink">
                              {item.quantity}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              ) : (
                <div className="flex min-h-[280px] flex-col items-center justify-center rounded-xl border border-line bg-card px-6 py-16 text-center">
                  <span className="mb-4 flex size-16 items-center justify-center rounded-full bg-page text-muted">
                    <Search size={28} />
                  </span>
                  <p className="text-base font-semibold text-ink">
                    {advanceLoading ? 'Loading advance orders…' : 'No Results Found'}
                  </p>
                  <p className="mt-1 text-sm text-muted">
                    {advanceLoading
                      ? 'Fetching bookings for this date.'
                      : 'Pick a date and hit Search to see cumulative items.'}
                  </p>
                </div>
              )}
            </>
          )}
        </main>
      </div>
      <AdvanceOrderModal
        open={advanceModalOpen}
        outletId={encryptedOutletId}
        defaultDate={advanceDate}
        onClose={() => setAdvanceModalOpen(false)}
        onCreated={handleAdvanceSearch}
      />
    </div>
  )
}
