import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { showToast } from '../../utils/toast'
import { downloadCsv } from '../../utils/exportCsv'
import { ChevronDown, Download, Search, X } from 'lucide-react'
import { InventoryPageShell } from '../../components/layout/InventoryPageShell'
import { SearchableSelect } from '../../components/inventory/SearchableSelect'
import { PaginationControls } from '../../components/common/PaginationControls'
import { useAuth } from '../../auth/AuthContext'
import { useInventoryMasters } from '../../state/InventoryMastersContext'
import { ApiError } from '../../services/apiClient'
import {
  INV_REPORT_PERMISSION,
  categoryIdByName,
  getOpeningClosingReportApi,
  type OpeningClosingRow,
} from '../../services/inventoryService'

const todayIso = () => new Date().toISOString().slice(0, 10)

const num = (value: string) => {
  const n = parseFloat(value)
  return Number.isFinite(n) ? n : 0
}
const fmtQty = (value: number) =>
  value.toLocaleString('en-IN', { maximumFractionDigits: 3 })
const fmtMoney = (value: number) =>
  value.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })

const DATE_INPUT =
  'h-9 rounded-md border border-line bg-card px-2 text-sm text-ink outline-none focus:border-primary'

/** Closing vs opening value, shown as a coloured pill. */
function ChangePill({ opening, closing }: { opening: number; closing: number }) {
  const diff = closing - opening
  if (Math.abs(diff) < 0.005) {
    return (
      <span className="rounded-full bg-page px-2 py-0.5 text-xs font-medium text-muted">
        No change
      </span>
    )
  }
  const up = diff > 0
  const pct = opening > 0 ? ` (${Math.abs((diff / opening) * 100).toFixed(1)}%)` : ''
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${
        up ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger'
      }`}
    >
      {up ? '▲' : '▼'} ₹{fmtMoney(Math.abs(diff))}
      {pct}
    </span>
  )
}

function ExportMenu({
  onExportPage,
  onExportAll,
}: {
  onExportPage: () => void
  onExportAll: () => void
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

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-3 text-sm font-medium text-white hover:bg-primary-hover"
      >
        <Download size={15} />
        Export
        <ChevronDown size={14} />
      </button>
      {open ? (
        <ul className="absolute right-0 z-40 mt-1.5 min-w-[180px] overflow-hidden rounded-md border border-line bg-card py-1 shadow-lg">
          <li>
            <button
              type="button"
              onClick={() => {
                onExportPage()
                setOpen(false)
              }}
              className="w-full px-3 py-2 text-left text-sm text-ink hover:bg-page"
            >
              Export Current Page
            </button>
          </li>
          <li>
            <button
              type="button"
              onClick={() => {
                onExportAll()
                setOpen(false)
              }}
              className="w-full px-3 py-2 text-left text-sm text-ink hover:bg-page"
            >
              Export All
            </button>
          </li>
        </ul>
      ) : null}
    </div>
  )
}

export default function OpeningClosingStockReport() {
  const { encryptedOutletId, hasPermission } = useAuth()
  const canRead = hasPermission(INV_REPORT_PERMISSION)
  const { categories, loadMasters } = useInventoryMasters()
  const [rawMaterial, setRawMaterial] = useState('')
  const [category, setCategory] = useState('All')
  const [fromDate, setFromDate] = useState(todayIso)
  const [toDate, setToDate] = useState(todayIso)
  const [applied, setApplied] = useState({
    query: '',
    category: 'All',
    fromDate: todayIso(),
    toDate: todayIso(),
  })
  const [rows, setRows] = useState<OpeningClosingRow[]>([])
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  useEffect(() => {
    void loadMasters()
  }, [loadMasters])

  const categoryOptions = useMemo(
    () => ['All', ...categories.map((row) => row.name), 'No Category'],
    [categories],
  )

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
      const report = await getOpeningClosingReportApi(encryptedOutletId, {
        search: applied.query.trim() || undefined,
        categoryId,
        dateFrom: applied.fromDate,
        dateTo: applied.toDate,
      })
      setRows(report.rows)
    } catch (err) {
      showToast(
        err instanceof ApiError
          ? err.message
          : 'Unable to load opening/closing report',
      )
    } finally {
      setLoading(false)
    }
  }, [encryptedOutletId, canRead, applied, categories])

  useEffect(() => {
    void load()
  }, [load])

  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize))
  const activePage = Math.min(page, totalPages)
  const pageRows = rows.slice((activePage - 1) * pageSize, activePage * pageSize)

  const totals = useMemo(() => {
    let opening = 0
    let closing = 0
    for (const row of rows) {
      opening += num(row.opening_value)
      closing += num(row.closing_value)
    }
    return { opening, closing }
  }, [rows])

  function handleSearch() {
    setApplied({ query: rawMaterial, category, fromDate, toDate })
    setPage(1)
  }

  function handleClear() {
    setRawMaterial('')
    setCategory('All')
    setFromDate(todayIso())
    setToDate(todayIso())
    setApplied({
      query: '',
      category: 'All',
      fromDate: todayIso(),
      toDate: todayIso(),
    })
    setPage(1)
  }

  function exportRows(list: OpeningClosingRow[], suffix: 'page' | 'all') {
    downloadCsv(
      `opening-closing-stock-${suffix}-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Raw Material',
        'Unit',
        'Opening Stock Qty',
        'Opening Stock Value (₹)',
        'Avg Purchase Price (₹)',
        'Closing Stock Qty',
        'Closing Stock Value (₹)',
      ],
      list.map((row) => [
        row.raw_material_name,
        row.unit_name,
        row.opening_qty,
        row.opening_value,
        row.avg_price,
        row.closing_qty,
        row.closing_value,
      ]),
    )
    showToast(`Exported ${list.length} rows`)
  }

  return (
    <InventoryPageShell activeItem="other-reports">
      {/* Title + one-line toolbar */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-bold text-ink">
          Opening - Closing Stock Report
        </h1>
        <ExportMenu
          onExportPage={() => exportRows(pageRows, 'page')}
          onExportAll={() => exportRows(rows, 'all')}
        />
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-line bg-card p-2">
        <div className="relative min-w-[200px] flex-1">
          <Search
            size={15}
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted"
          />
          <input
            type="text"
            value={rawMaterial}
            placeholder="Search raw material…"
            onChange={(event) => setRawMaterial(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') handleSearch()
            }}
            className="h-9 w-full rounded-md border border-line bg-card pl-8 pr-2 text-sm text-ink outline-none focus:border-primary"
          />
        </div>
        <div className="w-[190px]">
          <SearchableSelect
            label=""
            value={category}
            options={categoryOptions}
            placeholder="All"
            searchPlaceholder="Search"
            includePlaceholderOption={false}
            onChange={setCategory}
          />
        </div>
        <div className="flex items-center gap-1.5">
          <input
            type="date"
            value={fromDate}
            max={toDate}
            aria-label="From date"
            onChange={(event) => setFromDate(event.target.value)}
            className={DATE_INPUT}
          />
          <span className="text-sm text-muted">to</span>
          <input
            type="date"
            value={toDate}
            min={fromDate}
            aria-label="To date"
            onChange={(event) => setToDate(event.target.value)}
            className={DATE_INPUT}
          />
        </div>
        <button
          type="button"
          onClick={handleSearch}
          className="h-9 rounded-md bg-ink px-4 text-sm font-medium text-card hover:opacity-90"
        >
          Apply
        </button>
        <button
          type="button"
          onClick={handleClear}
          className="inline-flex h-9 items-center gap-1 rounded-md px-2.5 text-sm font-medium text-muted hover:bg-page hover:text-ink"
        >
          <X size={14} />
          Reset
        </button>
      </div>

      {/* Report table */}
      <div className="overflow-hidden rounded-lg border border-line bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-page text-xs uppercase tracking-wide text-muted">
                <th className="px-4 py-2.5 font-semibold">Raw Material</th>
                <th className="px-3 py-2.5 text-right font-semibold">Opening</th>
                <th className="px-3 py-2.5 text-right font-semibold">
                  Avg Price
                </th>
                <th className="px-3 py-2.5 text-right font-semibold">Closing</th>
                <th className="px-4 py-2.5 text-right font-semibold">
                  Value Change
                </th>
              </tr>
            </thead>
            <tbody>
              {pageRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-14 text-center">
                    <span className="text-sm text-muted">
                      {loading
                        ? 'Loading report…'
                        : 'No stock records found for these filters.'}
                    </span>
                  </td>
                </tr>
              ) : (
                pageRows.map((row) => (
                  <tr
                    key={row.raw_material_id}
                    className="border-b border-line last:border-b-0 hover:bg-page/60"
                  >
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-ink">
                        {row.raw_material_name}
                      </div>
                      <div className="text-xs text-muted">{row.unit_name}</div>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      <div className="text-ink">
                        {fmtQty(num(row.opening_qty))}{' '}
                        <span className="text-xs text-muted">
                          {row.unit_name}
                        </span>
                      </div>
                      <div className="text-xs text-muted">
                        ₹{fmtMoney(num(row.opening_value))}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-ink">
                      ₹{fmtMoney(num(row.avg_price))}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      <div className="font-semibold text-ink">
                        {fmtQty(num(row.closing_qty))}{' '}
                        <span className="text-xs font-normal text-muted">
                          {row.unit_name}
                        </span>
                      </div>
                      <div className="text-xs text-muted">
                        ₹{fmtMoney(num(row.closing_value))}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <ChangePill
                        opening={num(row.opening_value)}
                        closing={num(row.closing_value)}
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {rows.length > 0 ? (
              <tfoot>
                <tr className="border-t border-line bg-page text-sm font-semibold text-ink">
                  <td className="px-4 py-2.5">
                    Total · {rows.length.toLocaleString('en-IN')} items
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    ₹{fmtMoney(totals.opening)}
                  </td>
                  <td />
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    ₹{fmtMoney(totals.closing)}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <ChangePill
                      opening={totals.opening}
                      closing={totals.closing}
                    />
                  </td>
                </tr>
              </tfoot>
            ) : null}
          </table>
        </div>
        <PaginationControls
          totalRecords={rows.length}
          currentPage={activePage}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </div>
    </InventoryPageShell>
  )
}
