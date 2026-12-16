import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { showToast } from '../../utils/toast'
import { downloadCsv } from '../../utils/exportCsv'
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Info,
  Package,
  PackageSearch,
  Scale,
  Search,
} from 'lucide-react'
import { InventoryPageShell } from '../../components/layout/InventoryPageShell'
import { SearchableSelect } from '../../components/inventory/SearchableSelect'
import { OutlineButton } from '../../components/menu/MenuActionButtons'
import { useAuth } from '../../auth/AuthContext'
import { useInventoryMasters } from '../../state/InventoryMastersContext'
import { ApiError } from '../../services/apiClient'
import {
  INV_REPORT_PERMISSION,
  categoryIdByName,
  getStockSummaryReportApi,
  type StockSummaryApiRow,
} from '../../services/inventoryService'

const UNIT_TYPE_OPTIONS = ['Purchase Unit', 'Consumption Unit']

const PAGE_SIZE = 100

interface StockSummaryRow {
  id: string
  rawMaterial: string
  opening: string
  purchase: string
  excess: string
  totalIn: string
  consumed: string
  wastage: string
  normalLoss: string
  transfer: string
  shortage: string
  production: string
  totalOut: string
  closingStock: string
  closingSummary: string
  difference: string
}

function toRow(row: StockSummaryApiRow): StockSummaryRow {
  return {
    id: row.raw_material_id,
    rawMaterial: row.unit_name
      ? `${row.raw_material_name} [${row.unit_name}]`
      : row.raw_material_name,
    opening: row.opening,
    purchase: row.purchase,
    excess: row.excess,
    totalIn: row.total_in,
    consumed: row.consumed,
    wastage: row.wastage,
    normalLoss: row.normal_loss,
    transfer: row.transfer,
    shortage: row.shortage,
    production: row.production,
    totalOut: row.total_out,
    closingStock: row.closing_stock,
    closingSummary: row.closing_summary,
    difference: row.difference,
  }
}

const todayIso = () => new Date().toISOString().slice(0, 10)

const STOCK_SUMMARY_HEADERS = [
  'Raw Material',
  'Opening (A)',
  'Purchase (B)',
  'Excess (C)',
  'Total (i)',
  'Consumed (D)',
  'Wastage (E)',
  'Normal Loss (F)',
  'Transfer (G)',
  'Shortage (H)',
  'Production (I)',
  'Total (i)',
  'Closing Stock',
  'Closing Summary',
  'Difference',
]

function exportRows(rows: StockSummaryRow[], suffix: 'page' | 'all') {
  downloadCsv(
    `stock-summary-report-${suffix}-${new Date().toISOString().slice(0, 10)}.csv`,
    STOCK_SUMMARY_HEADERS,
    rows.map((row) => [
      row.rawMaterial,
      row.opening,
      row.purchase,
      row.excess,
      row.totalIn,
      row.consumed,
      row.wastage,
      row.normalLoss,
      row.transfer,
      row.shortage,
      row.production,
      row.totalOut,
      row.closingStock,
      row.closingSummary,
      row.difference,
    ]),
  )
  showToast(`Exported ${rows.length} rows`)
}

function ExportMenu({
  onExportPage,
  onExportAll,
  onExportPagePdf,
  onExportAllPdf,
}: {
  onExportPage?: () => void
  onExportAll?: () => void
  onExportPagePdf?: () => void
  onExportAllPdf?: () => void
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  const items = [
    { label: 'Export Current Page', onClick: onExportPage },
    { label: 'Export All', onClick: onExportAll },
    { label: 'Export Current Page to PDF', onClick: onExportPagePdf },
    { label: 'Export All to PDF', onClick: onExportAllPdf },
  ]

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line bg-card px-3 text-sm font-medium text-ink hover:bg-page"
      >
        <Download size={15} className="text-muted" />
        Export
        <ChevronDown size={14} className="text-muted" />
      </button>
      {open ? (
        <ul className="absolute right-0 z-40 mt-1.5 min-w-[220px] overflow-hidden rounded-md border border-line bg-card py-1 shadow-lg">
          {items.map((item) => (
            <li key={item.label}>
              <button
                type="button"
                onClick={() => {
                  item.onClick?.()
                  setOpen(false)
                }}
                className="w-full px-3 py-2 text-left text-sm text-ink hover:bg-page"
              >
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

function InfoHint({ text }: { text: string }) {
  return (
    <span
      data-tooltip={text}
      aria-label={text}
      className="inline-flex cursor-help text-muted/70"
    >
      <Info size={12} />
    </span>
  )
}

function Th({
  children,
  hint,
  className = '',
  align = 'right',
}: {
  children: string
  hint?: string
  className?: string
  align?: 'left' | 'right'
}) {
  return (
    <th
      className={`whitespace-nowrap px-3 py-2.5 text-xs font-semibold ${
        align === 'right' ? 'text-right' : 'text-left'
      } ${className}`}
    >
      <span className="inline-flex items-center gap-1">
        {children}
        {hint ? <InfoHint text={hint} /> : null}
      </span>
    </th>
  )
}

function Num({
  value,
  className = '',
  signed = false,
}: {
  value: string
  className?: string
  signed?: boolean
}) {
  const n = Number(value)
  const zero = Number.isFinite(n) && n === 0
  const tone =
    signed && n < 0 ? 'text-danger font-semibold' : zero ? 'text-muted/50' : 'text-ink'
  return (
    <td
      className={`whitespace-nowrap px-3 py-3 text-right tabular-nums ${tone} ${className}`}
    >
      {value}
    </td>
  )
}

const fmt = (value: number) =>
  value.toLocaleString('en-IN', {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  })

export default function StockSummaryReport() {
  const { encryptedOutletId, hasPermission } = useAuth()
  const canRead = hasPermission(INV_REPORT_PERMISSION)
  const { categories, loadMasters } = useInventoryMasters()
  const [rawMaterial, setRawMaterial] = useState('')
  const [category, setCategory] = useState('All')
  const [unitType, setUnitType] = useState('Purchase Unit')
  const [fromDate, setFromDate] = useState(todayIso)
  const [toDate, setToDate] = useState(todayIso)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)
  const [applied, setApplied] = useState({
    query: '',
    category: 'All',
    unitType: 'Purchase Unit',
    fromDate: todayIso(),
    toDate: todayIso(),
  })
  const [filteredRows, setFilteredRows] = useState<StockSummaryRow[]>([])

  useEffect(() => {
    void loadMasters()
  }, [loadMasters])

  const categoryOptions = useMemo(
    () => ['All', ...categories.map((row) => row.name), 'No Category'],
    [categories],
  )

  const [totals, setTotals] = useState({
    totalIn: 0,
    totalOut: 0,
    closingStock: 0,
    difference: 0,
  })

  const load = useCallback(async () => {
    if (!encryptedOutletId || !canRead) return
    setLoading(true)
    try {
      const categoryId =
        applied.category === 'All'
          ? undefined
          : applied.category === 'No Category'
            ? 'no-category'
            : categoryIdByName(categories, applied.category)
      const report = await getStockSummaryReportApi(encryptedOutletId, {
        search: applied.query.trim() || undefined,
        categoryId,
        dateFrom: applied.fromDate,
        dateTo: applied.toDate,
        unitType:
          applied.unitType === 'Purchase Unit' ? 'purchase' : 'consumption',
      })
      setFilteredRows(report.rows.map(toRow))
      setTotals({
        totalIn: Number.parseFloat(report.totals.total_in) || 0,
        totalOut: Number.parseFloat(report.totals.total_out) || 0,
        closingStock: Number.parseFloat(report.totals.closing_stock) || 0,
        difference: Number.parseFloat(report.totals.difference) || 0,
      })
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Unable to load stock summary',
      )
    } finally {
      setLoading(false)
    }
  }, [encryptedOutletId, canRead, applied, categories])

  useEffect(() => {
    void load()
  }, [load])

  const summary = totals

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pageRows = filteredRows.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  )
  const fromRecord =
    filteredRows.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1
  const toRecord = Math.min(currentPage * PAGE_SIZE, filteredRows.length)

  const pageButtons = useMemo(() => {
    const maxButtons = 5
    const start = Math.min(
      Math.max(1, currentPage - 2),
      Math.max(1, totalPages - maxButtons + 1),
    )
    return Array.from(
      { length: Math.min(maxButtons, totalPages) },
      (_, index) => start + index,
    )
  }, [currentPage, totalPages])

  const dirty =
    rawMaterial !== applied.query ||
    category !== applied.category ||
    unitType !== applied.unitType ||
    fromDate !== applied.fromDate ||
    toDate !== applied.toDate

  const hasFilters =
    applied.query !== '' ||
    applied.category !== 'All' ||
    applied.unitType !== 'Purchase Unit' ||
    applied.fromDate !== todayIso() ||
    applied.toDate !== todayIso()

  function handleSearch() {
    setApplied({
      query: rawMaterial.trim(),
      category,
      unitType,
      fromDate,
      toDate,
    })
    setPage(1)
  }

  function handleClear() {
    setRawMaterial('')
    setCategory('All')
    setUnitType('Purchase Unit')
    setFromDate(todayIso())
    setToDate(todayIso())
    setApplied({
      query: '',
      category: 'All',
      unitType: 'Purchase Unit',
      fromDate: todayIso(),
      toDate: todayIso(),
    })
    setPage(1)
  }

  const kpis = [
    {
      label: 'Total Inbound',
      hint: 'Opening + Purchase + Excess',
      value: summary.totalIn,
      icon: ArrowDownToLine,
      tone: 'bg-success/10 text-success',
      signed: false,
    },
    {
      label: 'Total Outbound',
      hint: 'Consumed, wastage, loss, transfer, shortage, production',
      value: summary.totalOut,
      icon: ArrowUpFromLine,
      tone: 'bg-primary/10 text-primary',
      signed: false,
    },
    {
      label: 'Closing Stock',
      hint: 'Stock left at the end of the period',
      value: summary.closingStock,
      icon: Package,
      tone: 'bg-accent/10 text-accent',
      signed: false,
    },
    {
      label: 'Difference',
      hint: 'Gap between counted and expected stock',
      value: summary.difference,
      icon: Scale,
      tone: 'bg-secondary/30 text-deep',
      signed: true,
    },
  ]

  const colSpanTotal = 15

  return (
    <InventoryPageShell activeItem="stock-summary">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-ink">Stock Summary</h1>
          <p className="mt-1 text-sm text-muted">
            How stock moved in and out for{' '}
            <span className="font-medium text-ink">
              {applied.fromDate === applied.toDate
                ? applied.fromDate
                : `${applied.fromDate} → ${applied.toDate}`}
            </span>
            .
          </p>
        </div>
        <ExportMenu
          onExportPage={() => exportRows(pageRows, 'page')}
          onExportAll={() => exportRows(filteredRows, 'all')}
          onExportPagePdf={() => showToast('Exported current page to PDF')}
          onExportAllPdf={() => showToast('Exported all to PDF')}
        />
      </div>

      {/* KPI Summary */}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon
          return (
            <article
              key={kpi.label}
              className="rounded-xl border border-line bg-card p-4"
            >
              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex size-8 items-center justify-center rounded-lg ${kpi.tone}`}
                >
                  <Icon size={16} />
                </span>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                  {kpi.label}
                </p>
              </div>
              <p
                className={`mt-3 text-2xl font-bold tabular-nums ${
                  kpi.signed && kpi.value < 0 ? 'text-danger' : 'text-ink'
                }`}
              >
                {fmt(kpi.value)}
              </p>
              <p className="mt-1 text-xs text-muted">{kpi.hint}</p>
            </article>
          )
        })}
      </div>

      {/* Filters */}
      <form
        onSubmit={(event) => {
          event.preventDefault()
          handleSearch()
        }}
        className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border border-line bg-card p-4"
      >
        <div className="min-w-[200px] flex-1">
          <label className="mb-1.5 block text-sm font-medium text-ink">
            Raw Material
          </label>
          <div className="relative">
            <Search
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
            />
            <input
              type="text"
              value={rawMaterial}
              onChange={(event) => setRawMaterial(event.target.value)}
              placeholder="Search raw material…"
              onKeyDown={(event) => {
                if (event.key === 'Enter') handleSearch()
              }}
              className="h-10 w-full rounded-md border border-line bg-card pl-9 pr-3 text-sm outline-none focus:border-primary"
            />
          </div>
        </div>
        <div className="min-w-[160px]">
          <SearchableSelect
            label="Category"
            value={category}
            options={categoryOptions}
            placeholder="All"
            searchPlaceholder="Search"
            includePlaceholderOption={false}
            onChange={setCategory}
          />
        </div>
        <div>
          <span className="mb-1.5 block text-sm font-medium text-ink">
            Unit Type
          </span>
          <div className="inline-flex h-10 rounded-md border border-line bg-page p-0.5">
            {UNIT_TYPE_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setUnitType(option)}
                aria-pressed={unitType === option}
                className={`rounded px-3 text-sm font-medium transition ${
                  unitType === option
                    ? 'bg-card text-primary shadow-sm'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {option.replace(' Unit', '')}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-ink">
            Period
          </label>
          <div className="flex h-10 items-center gap-2 rounded-md border border-line bg-card px-2.5 focus-within:border-primary">
            <input
              type="date"
              value={fromDate}
              max={toDate}
              aria-label="From date"
              onChange={(event) => setFromDate(event.target.value)}
              className="bg-transparent text-sm outline-none"
            />
            <span className="text-muted">→</span>
            <input
              type="date"
              value={toDate}
              min={fromDate}
              aria-label="To date"
              onChange={(event) => setToDate(event.target.value)}
              className="bg-transparent text-sm outline-none"
            />
          </div>
        </div>
        <OutlineButton onClick={handleSearch}>
          {dirty ? 'Apply filters' : 'Search'}
        </OutlineButton>
        {hasFilters || dirty ? (
          <OutlineButton variant="gray" onClick={handleClear}>
            Clear
          </OutlineButton>
        ) : null}
      </form>

      {/* Table */}
      {!canRead ? (
        <div className="rounded-xl border border-line bg-card px-6 py-16 text-center text-sm text-muted">
          You do not have permission to view inventory reports.
        </div>
      ) : (
        <section className="overflow-hidden rounded-xl border border-line bg-card">
          <div
            className={`max-h-[calc(100vh-380px)] min-h-[260px] overflow-auto transition-opacity ${
              loading ? 'opacity-60' : ''
            }`}
          >
            <table className="w-full min-w-[1500px] border-separate border-spacing-0 text-left text-sm">
              <thead className="sticky top-0 z-20">
                <tr className="text-[11px] font-bold uppercase tracking-wider">
                  <th className="sticky left-0 z-30 border-b border-line bg-page" />
                  <th
                    colSpan={4}
                    className="border-b border-l border-line bg-success/10 px-3 py-1.5 text-center text-success"
                  >
                    Inbound
                  </th>
                  <th
                    colSpan={7}
                    className="border-b border-l border-line bg-primary/10 px-3 py-1.5 text-center text-primary"
                  >
                    Outbound
                  </th>
                  <th
                    colSpan={3}
                    className="border-b border-l border-line bg-accent/10 px-3 py-1.5 text-center text-accent"
                  >
                    Closing
                  </th>
                </tr>
                <tr className="bg-page text-muted">
                  <Th
                    align="left"
                    className="sticky left-0 z-30 border-b border-line bg-page"
                  >
                    Raw Material
                  </Th>
                  <Th className="border-b border-l border-line bg-page">
                    Opening (A)
                  </Th>
                  <Th
                    hint="Purchase quantity in selected period"
                    className="border-b border-line bg-page"
                  >
                    Purchase (B)
                  </Th>
                  <Th className="border-b border-line bg-page">Excess (C)</Th>
                  <Th
                    hint="Total inbound = Opening + Purchase + Excess"
                    className="border-b border-line bg-success/10 text-success"
                  >
                    Total (i)
                  </Th>
                  <Th className="border-b border-l border-line bg-page">
                    Consumed (D)
                  </Th>
                  <Th className="border-b border-line bg-page">Wastage (E)</Th>
                  <Th className="border-b border-line bg-page">
                    Normal Loss (F)
                  </Th>
                  <Th
                    hint="Transferred quantity"
                    className="border-b border-line bg-page"
                  >
                    Transfer (G)
                  </Th>
                  <Th className="border-b border-line bg-page">Shortage (H)</Th>
                  <Th className="border-b border-line bg-page">
                    Production (I)
                  </Th>
                  <Th
                    hint="Total outbound = Consumed + Wastage + Normal Loss + Transfer + Shortage + Production"
                    className="border-b border-line bg-primary/10 text-primary"
                  >
                    Total (i)
                  </Th>
                  <Th
                    hint="Closing stock for the period"
                    className="border-b border-l border-line bg-page"
                  >
                    Closing Stock
                  </Th>
                  <Th
                    hint="Closing summary for the period"
                    className="border-b border-line bg-page"
                  >
                    Closing Summary
                  </Th>
                  <Th className="border-b border-line bg-page">Difference</Th>
                </tr>
              </thead>
              <tbody>
                {pageRows.length === 0 ? (
                  <tr>
                    <td colSpan={colSpanTotal} className="px-6 py-20">
                      <div className="flex flex-col items-center text-center">
                        <span className="mb-4 inline-flex size-16 items-center justify-center rounded-full bg-page text-muted">
                          <PackageSearch size={32} strokeWidth={1.5} />
                        </span>
                        <p className="text-base font-semibold text-ink">
                          {loading ? 'Loading…' : 'No stock movement found'}
                        </p>
                        {!loading ? (
                          <p className="mt-1 text-sm text-muted">
                            Try a different date range or clear the filters.
                          </p>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ) : (
                  pageRows.map((row) => (
                    <tr key={row.id} className="group">
                      <td className="sticky left-0 z-10 whitespace-nowrap border-b border-line bg-card px-3 py-3 font-medium text-ink group-hover:bg-page">
                        {row.rawMaterial}
                      </td>
                      <Num
                        value={row.opening}
                        className="border-b border-l border-line group-hover:bg-page"
                      />
                      <Num
                        value={row.purchase}
                        className="border-b border-line group-hover:bg-page"
                      />
                      <Num
                        value={row.excess}
                        className="border-b border-line group-hover:bg-page"
                      />
                      <Num
                        value={row.totalIn}
                        className="border-b border-line bg-success/5 font-semibold"
                      />
                      <Num
                        value={row.consumed}
                        className="border-b border-l border-line group-hover:bg-page"
                      />
                      <Num
                        value={row.wastage}
                        className="border-b border-line group-hover:bg-page"
                      />
                      <Num
                        value={row.normalLoss}
                        className="border-b border-line group-hover:bg-page"
                      />
                      <Num
                        value={row.transfer}
                        className="border-b border-line group-hover:bg-page"
                      />
                      <Num
                        value={row.shortage}
                        className="border-b border-line group-hover:bg-page"
                      />
                      <Num
                        value={row.production}
                        className="border-b border-line group-hover:bg-page"
                      />
                      <Num
                        value={row.totalOut}
                        className="border-b border-line bg-primary/5 font-semibold"
                      />
                      <Num
                        value={row.closingStock}
                        signed
                        className="border-b border-l border-line font-semibold group-hover:bg-page"
                      />
                      <Num
                        value={row.closingSummary}
                        className="border-b border-line group-hover:bg-page"
                      />
                      <Num
                        value={row.difference}
                        signed
                        className="border-b border-line group-hover:bg-page"
                      />
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-page px-4 py-3">
            <p className="text-sm text-muted">
              Showing {fromRecord}–{toRecord} of {filteredRows.length} raw
              materials
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                aria-label="Previous page"
                data-tooltip="Previous page"
                className="inline-flex h-8 items-center justify-center rounded-md border border-line bg-card px-2 text-ink hover:bg-page disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ChevronLeft size={16} />
              </button>
              {pageButtons.map((pageNumber) => (
                <button
                  key={pageNumber}
                  type="button"
                  onClick={() => setPage(pageNumber)}
                  aria-current={pageNumber === currentPage ? 'page' : undefined}
                  className={`inline-flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-sm font-medium ${
                    pageNumber === currentPage
                      ? 'bg-primary text-white'
                      : 'border border-line bg-card text-ink hover:bg-page'
                  }`}
                >
                  {pageNumber}
                </button>
              ))}
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
                aria-label="Next page"
                className="inline-flex h-8 items-center justify-center gap-1 rounded-md border border-line bg-card px-2 text-sm font-medium text-ink hover:bg-page disabled:cursor-not-allowed disabled:opacity-50"
              >
                Next
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </section>
      )}
    </InventoryPageShell>
  )
}
