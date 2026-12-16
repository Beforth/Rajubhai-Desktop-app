import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { FileText, Search, X } from 'lucide-react'

import { showToast } from '../../utils/toast'
import { downloadCsv } from '../../utils/exportCsv'
import { ExportExcelMenu } from '../../components/all-orders/ExportExcelMenu'
import { PaginationControls } from '../../components/common/PaginationControls'
import { SortableTh } from '../../components/common/SortableTh'
import { ReportsPageShell } from '../../components/layout/ReportsPageShell'
import { useAuth } from '../../auth/AuthContext'
import { useListQuery } from '../../hooks/useListQuery'
import { RowActionButton } from '../../components/menu/MenuActionButtons'
import {
  getServicePaymentFiltersApi,
  getServicePaymentInvoiceApi,
  listServicePaymentsApi,
  type FilterOption,
  type ServicePayment,
  type ServicePaymentInvoice,
  type ServicePaymentKind,
  type ServicePaymentQuery,
  type ServicePaymentTotals,
} from '../../services/servicePaymentService'
import { brand } from '../../theme/brand'

const TABS: Array<{ id: ServicePaymentKind; label: string }> = [
  { id: 'pg', label: 'PG Transactions' },
  { id: 'swiping', label: 'Swiping' },
  { id: 'mdr', label: 'MDR' },
  { id: 'hardware', label: 'Hardware' },
  { id: 'security-deposit', label: 'Security Deposit' },
  { id: 'monthly-invoices', label: 'Monthly Invoices' },
  { id: 'restaurant-ledgers', label: 'Restaurant Ledgers' },
]

const ALL: FilterOption = { value: '', label: 'All' }

const EMPTY_TOTALS: ServicePaymentTotals = {
  count: 0,
  basicAmount: 0,
  cgst: 0,
  sgst: 0,
  igst: 0,
  grossAmount: 0,
}

interface Filters {
  transactionType: string
  category: string
  paymentType: string
  orderId: string
  proformaNo: string
  from: string
  to: string
}

const NO_FILTERS: Filters = {
  transactionType: '',
  category: '',
  paymentType: '',
  orderId: '',
  proformaNo: '',
  from: '',
  to: '',
}

function isoDay(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

const QUICK_RANGES: Array<{ id: string; label: string; range: () => { from: string; to: string } }> = [
  { id: 'all', label: 'All time', range: () => ({ from: '', to: '' }) },
  {
    id: 'month',
    label: 'This month',
    range: () => {
      const now = new Date()
      return { from: isoDay(new Date(now.getFullYear(), now.getMonth(), 1)), to: isoDay(now) }
    },
  },
  {
    id: '3m',
    label: 'Last 3 months',
    range: () => {
      const now = new Date()
      return { from: isoDay(new Date(now.getFullYear(), now.getMonth() - 2, 1)), to: isoDay(now) }
    },
  },
  {
    id: 'year',
    label: 'This year',
    range: () => {
      const now = new Date()
      return { from: isoDay(new Date(now.getFullYear(), 0, 1)), to: isoDay(now) }
    },
  },
]

const selectClass =
  'mt-1 block h-9 w-full min-w-[130px] rounded-md border border-line bg-card px-2.5 text-sm text-ink outline-none focus:border-primary'

function formatAmount(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)
}

/** `2026-07-08` → `8 Jul 2026`. */
function formatDay(value: string | null): string {
  if (!value) return '—'
  const [y, m, d] = value.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function capitalise(value: string): string {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : ''
}

const STATUS_STYLE: Record<ServicePayment['status'], string> = {
  paid: 'bg-emerald-50 text-emerald-700',
  pending: 'bg-amber-50 text-amber-700',
  failed: 'bg-red-50 text-red-700',
}

function StatCard({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <div className="rounded-xl border border-line bg-card px-4 py-3">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className={`mt-1 truncate text-2xl font-bold tabular-nums ${tone ?? 'text-ink'}`}>{value}</p>
      {sub ? <p className="mt-0.5 truncate text-xs text-muted">{sub}</p> : null}
    </div>
  )
}

export default function ServicePaymentHistory() {
  const { encryptedOutletId } = useAuth()
  const [activeTab, setActiveTab] = useState<ServicePaymentKind>('pg')
  const [filters, setFilters] = useState<Filters>(NO_FILTERS)
  const [applied, setApplied] = useState<Filters>(NO_FILTERS)
  const [quick, setQuick] = useState('all')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)
  const [rows, setRows] = useState<ServicePayment[]>([])
  const [count, setCount] = useState(0)
  const [totals, setTotals] = useState<ServicePaymentTotals>(EMPTY_TOTALS)
  const [loading, setLoading] = useState(false)
  const [options, setOptions] = useState<{
    transactionTypes: FilterOption[]
    categories: FilterOption[]
    paymentTypes: FilterOption[]
  }>({ transactionTypes: [], categories: [], paymentTypes: [] })
  const [invoice, setInvoice] = useState<ServicePaymentInvoice | null>(null)

  useEffect(() => {
    if (!encryptedOutletId) return
    getServicePaymentFiltersApi(encryptedOutletId)
      .then(setOptions)
      .catch(() => undefined)
  }, [encryptedOutletId])

  // Filters apply as they change; typing waits a moment so every key is not a request.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setApplied(filters)
      setPage(1)
    }, 350)
    return () => window.clearTimeout(timer)
  }, [filters])

  const query = useCallback(
    (kind: ServicePaymentKind, f: Filters): ServicePaymentQuery => ({
      kind,
      transactionType: f.transactionType,
      category: f.category,
      paymentType: f.paymentType,
      orderId: f.orderId,
      proformaNo: f.proformaNo,
      from: f.from,
      to: f.to,
    }),
    [],
  )

  const load = useCallback(async () => {
    if (!encryptedOutletId) return
    setLoading(true)
    try {
      const data = await listServicePaymentsApi(encryptedOutletId, {
        ...query(activeTab, applied),
        page,
        pageSize,
      })
      setRows(data.rows)
      setCount(data.count)
      setTotals(data.totals)
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to load payments')
    } finally {
      setLoading(false)
    }
  }, [encryptedOutletId, activeTab, applied, page, pageSize, query])

  useEffect(() => {
    void load()
  }, [load])

  const { sortKey, sortDir, toggleSort, visible } = useListQuery(
    rows,
    (row) => [
      row.proformaNo,
      row.serviceOpted,
      row.orderId,
      row.proformaDate,
      row.paidOn ?? '',
      row.basicAmount,
      row.grossAmount,
      row.statusLabel,
    ],
    (row, key) => {
      if (key === 'proforma') return row.proformaDate
      if (key === 'service') return row.serviceOpted
      if (key === 'order') return row.orderId
      if (key === 'paidOn') return row.paidOn ?? ''
      if (key === 'basicAmount') return row.basicAmount
      if (key === 'tax') return row.cgst + row.sgst + row.igst
      if (key === 'grossAmount') return row.grossAmount
      if (key === 'status') return row.statusLabel
      return row.proformaDate
    },
  )

  const taxTotal = totals.cgst + totals.sgst + totals.igst
  const activeFilters = useMemo(
    () =>
      Object.entries(filters).some(([, value]) => value !== '') ||
      quick !== 'all',
    [filters, quick],
  )

  const CSV_HEADERS = [
    'Restaurant [GSTIN]',
    'Proforma No.',
    'Service Opted',
    'Order ID',
    'Proforma Date',
    'Paid On',
    'Basic Amount',
    'CGST Tax',
    'SGST Tax',
    'IGST Tax',
    'Gross Amount',
    'Status',
    'Invoice Generated (Yes/No)',
  ]

  function csvRows(list: ServicePayment[]) {
    return list.map((row) => [
      `${row.restaurant} [${row.gstin}]`,
      row.proformaNo,
      row.serviceOpted,
      row.orderId,
      formatDay(row.proformaDate),
      formatDay(row.paidOn),
      row.basicAmount,
      row.cgst,
      row.sgst,
      row.igst,
      row.grossAmount,
      row.statusLabel,
      row.invoiceGenerated ? 'Yes' : 'No',
    ])
  }

  function exportPage() {
    downloadCsv(
      `service-payment-history-page-${new Date().toISOString().slice(0, 10)}.csv`,
      CSV_HEADERS,
      csvRows(visible),
    )
    showToast(`Exported ${visible.length} rows`)
  }

  async function exportAll() {
    if (!encryptedOutletId) return
    try {
      const all: ServicePayment[] = []
      for (let next = 1; next <= 50; next += 1) {
        const data = await listServicePaymentsApi(encryptedOutletId, {
          ...query(activeTab, applied),
          page: next,
          pageSize: 100,
        })
        all.push(...data.rows)
        if (all.length >= data.count) break
      }
      downloadCsv(
        `service-payment-history-all-${new Date().toISOString().slice(0, 10)}.csv`,
        CSV_HEADERS,
        csvRows(all),
      )
      showToast(`Exported ${all.length} rows`)
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to export')
    }
  }

  function clearFilters() {
    setFilters(NO_FILTERS)
    setQuick('all')
  }

  function pickQuick(id: string) {
    const preset = QUICK_RANGES.find((item) => item.id === id)
    if (!preset) return
    setQuick(id)
    setFilters((prev) => ({ ...prev, ...preset.range() }))
  }

  async function openInvoice(row: ServicePayment) {
    if (!encryptedOutletId) return
    try {
      setInvoice(await getServicePaymentInvoiceApi(encryptedOutletId, row.id))
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to load invoice')
    }
  }

  const set = (patch: Partial<Filters>) => setFilters((prev) => ({ ...prev, ...patch }))
  const currentTab = TABS.find((tab) => tab.id === activeTab)

  return (
    <ReportsPageShell
      title="Payment History"
      activeItem="acct-service-payment-history"
      actions={<ExportExcelMenu onExportPage={exportPage} onExportAll={() => void exportAll()} />}
    >
      <div className="mb-4 flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map((tab) => {
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id)
                setPage(1)
              }}
              className={`shrink-0 px-3 py-2.5 text-sm transition-colors ${
                active
                  ? 'border-b-2 border-primary font-semibold text-primary'
                  : 'border-b-2 border-transparent text-muted hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          )
        })}
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={`Total paid (${brand.currency})`}
          value={formatAmount(totals.grossAmount)}
          sub="gross, incl. tax"
          tone="text-primary"
        />
        <StatCard label={`Basic amount (${brand.currency})`} value={formatAmount(totals.basicAmount)} />
        <StatCard
          label={`Tax (${brand.currency})`}
          value={formatAmount(taxTotal)}
          sub={`CGST ${formatAmount(totals.cgst)} · SGST ${formatAmount(totals.sgst)} · IGST ${formatAmount(totals.igst)}`}
        />
        <StatCard label="Payments" value={String(totals.count)} sub={currentTab?.label} />
      </div>

      <div className="mb-4 space-y-3 rounded-xl border border-line bg-card p-4">
        <div className="flex flex-wrap items-center gap-2">
          {QUICK_RANGES.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => pickQuick(item.id)}
              className={`h-8 rounded-full border px-3 text-sm transition-colors ${
                quick === item.id
                  ? 'border-primary bg-primary/10 font-semibold text-primary'
                  : 'border-line bg-card text-ink hover:bg-page'
              }`}
            >
              {item.label}
            </button>
          ))}
          {activeFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="ml-auto inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
            >
              <X size={14} />
              Clear filters
            </button>
          ) : null}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
          <label className="text-xs text-muted">
            Proforma No.
            <div className="relative mt-1">
              <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
              <input
                type="text"
                value={filters.proformaNo}
                onChange={(event) => set({ proformaNo: event.target.value })}
                className="block h-9 w-full rounded-md border border-line bg-card pl-8 pr-2.5 text-sm text-ink outline-none focus:border-primary"
              />
            </div>
          </label>
          <label className="text-xs text-muted">
            Order ID
            <div className="relative mt-1">
              <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
              <input
                type="text"
                value={filters.orderId}
                onChange={(event) => set({ orderId: event.target.value })}
                className="block h-9 w-full rounded-md border border-line bg-card pl-8 pr-2.5 text-sm text-ink outline-none focus:border-primary"
              />
            </div>
          </label>
          <label className="text-xs text-muted">
            Transaction type
            <select
              value={filters.transactionType}
              onChange={(event) => set({ transactionType: event.target.value })}
              className={selectClass}
            >
              {[ALL, ...options.transactionTypes].map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-muted">
            Service type
            <select
              value={filters.category}
              onChange={(event) => set({ category: event.target.value })}
              className={selectClass}
            >
              {[ALL, ...options.categories].map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-muted">
            Payment type
            <select
              value={filters.paymentType}
              onChange={(event) => set({ paymentType: event.target.value })}
              className={selectClass}
            >
              {[ALL, ...options.paymentTypes].map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs text-muted">
              From
              <input
                type="date"
                value={filters.from}
                max={filters.to || undefined}
                onChange={(event) => {
                  setQuick('')
                  set({ from: event.target.value })
                }}
                className={selectClass}
              />
            </label>
            <label className="text-xs text-muted">
              To
              <input
                type="date"
                value={filters.to}
                min={filters.from || undefined}
                onChange={(event) => {
                  setQuick('')
                  set({ to: event.target.value })
                }}
                className={selectClass}
              />
            </label>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="border-b border-line bg-page text-xs font-semibold uppercase tracking-wide text-muted">
              <tr>
                <SortableTh columnKey="proforma" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="px-4 py-3">
                  Proforma
                </SortableTh>
                <SortableTh columnKey="service" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="px-4 py-3">
                  Service
                </SortableTh>
                <SortableTh columnKey="order" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="px-4 py-3">
                  Order / Payment
                </SortableTh>
                <SortableTh columnKey="paidOn" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="px-4 py-3">
                  Paid on
                </SortableTh>
                <SortableTh columnKey="basicAmount" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} align="right" className="px-4 py-3">
                  Basic ({brand.currency})
                </SortableTh>
                <SortableTh columnKey="tax" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} align="right" className="px-4 py-3">
                  Tax ({brand.currency})
                </SortableTh>
                <SortableTh columnKey="grossAmount" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} align="right" className="px-4 py-3">
                  Gross ({brand.currency})
                </SortableTh>
                <SortableTh columnKey="status" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="px-4 py-3">
                  Status
                </SortableTh>
                <th className="px-4 py-3 text-center">Invoice</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-16 text-center text-sm text-muted">
                    Loading…
                  </td>
                </tr>
              ) : visible.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-16 text-center">
                    <span className="mx-auto mb-3 flex size-14 items-center justify-center rounded-full bg-page">
                      <FileText size={26} strokeWidth={1.5} className="text-muted/60" />
                    </span>
                    <p className="text-sm font-semibold text-ink">No payments found</p>
                    <p className="mt-1 text-xs text-muted">
                      {activeFilters
                        ? 'Try clearing the filters.'
                        : `There are no ${currentTab?.label ?? ''} payments on record yet.`}
                    </p>
                  </td>
                </tr>
              ) : (
                visible.map((row) => {
                  const tax = row.cgst + row.sgst + row.igst
                  const tags = [capitalise(row.transactionType), capitalise(row.category)].filter(Boolean)
                  return (
                    <tr key={row.id} className="border-b border-line last:border-0 hover:bg-page/40">
                      <td className="px-4 py-3">
                        <p className="font-medium text-ink">{row.proformaNo || '—'}</p>
                        <p className="text-xs text-muted">{formatDay(row.proformaDate)}</p>
                      </td>
                      <td className="max-w-[260px] px-4 py-3">
                        <p className="text-ink">{row.serviceOpted}</p>
                        {tags.length > 0 ? (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {tags.map((tag) => (
                              <span
                                key={tag}
                                className="rounded bg-page px-1.5 py-0.5 text-[11px] font-medium text-muted"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-ink">{row.orderId || '—'}</p>
                        {row.paymentTypeLabel ? (
                          <p className="text-xs text-muted">{row.paymentTypeLabel}</p>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-ink">{formatDay(row.paidOn)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-ink">{formatAmount(row.basicAmount)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-ink">{formatAmount(tax)}</td>
                      <td className="px-4 py-3 text-right tabular-nums font-semibold text-ink">
                        {formatAmount(row.grossAmount)}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex rounded-md px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[row.status]}`}>
                          {row.statusLabel}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col items-center gap-1">
                          <RowActionButton boxed label="View invoice" onClick={() => void openInvoice(row)}>
                            <FileText size={15} strokeWidth={1.75} />
                          </RowActionButton>
                          <span className={`text-[11px] ${row.invoiceGenerated ? 'text-success' : 'text-muted'}`}>
                            {row.invoiceGenerated ? 'Generated' : 'Not yet'}
                          </span>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
        <PaginationControls
          totalRecords={count}
          currentPage={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size)
            setPage(1)
          }}
        />
      </div>

      {invoice
        ? createPortal(
            <div
              className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) setInvoice(null)
              }}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Invoice"
                className="w-full max-w-md overflow-hidden rounded-xl border border-line bg-card shadow-2xl"
              >
                <header className="flex items-start justify-between border-b border-line px-4 py-3">
                  <div>
                    <h2 className="text-sm font-bold text-ink">
                      Invoice {invoice.invoiceNo || invoice.proformaNo || ''}
                    </h2>
                    <p className="text-xs text-muted">
                      {invoice.restaurant}
                      {invoice.gstin ? ` · ${invoice.gstin}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInvoice(null)}
                    aria-label="Close"
                    data-tooltip="Close"
                    className="rounded-lg p-1.5 text-muted hover:bg-page hover:text-ink"
                  >
                    <X size={18} />
                  </button>
                </header>
                <div className="space-y-4 px-4 py-4 text-sm">
                  <div>
                    <p className="font-medium text-ink">{invoice.serviceOpted}</p>
                    <p className="mt-1 text-xs text-muted">
                      Proforma {invoice.proformaNo || '—'} · {formatDay(invoice.proformaDate)}
                    </p>
                    <p className="text-xs text-muted">
                      Paid {formatDay(invoice.paidOn)}
                      {invoice.paymentTypeLabel ? ` via ${invoice.paymentTypeLabel}` : ''}
                    </p>
                    <span
                      className={`mt-2 inline-flex rounded-md px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[invoice.status]}`}
                    >
                      {invoice.statusLabel}
                    </span>
                  </div>
                  <ul className="divide-y divide-line rounded-lg border border-line">
                    {invoice.lines.map((line) => (
                      <li key={line.label} className="flex justify-between px-3 py-2 text-ink">
                        <span>{line.label}</span>
                        <span className="tabular-nums">
                          {brand.currency} {formatAmount(line.amount)}
                        </span>
                      </li>
                    ))}
                    <li className="flex justify-between bg-page px-3 py-2.5 font-semibold text-ink">
                      <span>Gross amount</span>
                      <span className="tabular-nums">
                        {brand.currency} {formatAmount(invoice.grossAmount)}
                      </span>
                    </li>
                  </ul>
                  {!invoice.invoiceGenerated ? (
                    <p className="text-xs text-muted">The invoice has not been generated yet.</p>
                  ) : null}
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </ReportsPageShell>
  )
}
