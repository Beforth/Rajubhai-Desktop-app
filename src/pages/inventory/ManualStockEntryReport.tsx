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
  listAllManualStockEntryReportApi,
  type ManualStockEntryReportRow,
} from '../../services/inventoryService'

const todayIso = () => new Date().toISOString().slice(0, 10)
// Default window: the last 90 days.
const defaultFromIso = () =>
  new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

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

function ExportMenu({
  onExportPage,
  onExportAll,
}: {
  onExportPage?: () => void
  onExportAll?: () => void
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
                onExportPage?.()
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
                onExportAll?.()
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

export default function ManualStockEntryReport() {
  const { encryptedOutletId, hasPermission } = useAuth()
  const canRead = hasPermission(INV_REPORT_PERMISSION)
  const { categories, loadMasters } = useInventoryMasters()
  const [startDate, setStartDate] = useState(defaultFromIso)
  const [endDate, setEndDate] = useState(todayIso)
  const [rawMaterial, setRawMaterial] = useState('')
  const [category, setCategory] = useState('All')
  const [applied, setApplied] = useState({
    startDate: defaultFromIso(),
    endDate: todayIso(),
    query: '',
    category: 'All',
  })
  const [rows, setRows] = useState<ManualStockEntryReportRow[]>([])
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
      setRows(
        await listAllManualStockEntryReportApi(encryptedOutletId, {
          search: applied.query.trim() || undefined,
          categoryId,
          dateFrom: applied.startDate,
          dateTo: applied.endDate,
        }),
      )
    } catch (err) {
      showToast(
        err instanceof ApiError
          ? err.message
          : 'Unable to load manual adjustments',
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

  const totalValue = useMemo(
    () => rows.reduce((sum, row) => sum + num(row.value), 0),
    [rows],
  )

  const rangeLabel =
    applied.startDate === applied.endDate
      ? applied.startDate
      : `${applied.startDate} → ${applied.endDate}`

  function handleSearch() {
    setApplied({ startDate, endDate, query: rawMaterial, category })
    setPage(1)
  }

  function handleClear() {
    setStartDate(defaultFromIso())
    setEndDate(todayIso())
    setRawMaterial('')
    setCategory('All')
    setApplied({
      startDate: defaultFromIso(),
      endDate: todayIso(),
      query: '',
      category: 'All',
    })
    setPage(1)
  }

  function exportRows(list: ManualStockEntryReportRow[], suffix: 'page' | 'all') {
    downloadCsv(
      `manual-stock-entry-${suffix}-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Date',
        'Raw Material',
        'Unit',
        'Category',
        'Adjustment Type',
        'Qty',
        'Value (₹)',
        'Reason',
      ],
      list.map((row) => [
        row.stock_date,
        row.raw_material_name,
        row.unit_name,
        row.category_name,
        row.kind_label,
        row.qty,
        row.value,
        row.reason,
      ]),
    )
    showToast(`Exported ${list.length} rows`)
  }

  return (
    <InventoryPageShell activeItem="other-reports">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-ink">Manual Adjustment List</h1>
          <p className="mt-0.5 text-sm text-muted">
            Manual stock adjustments · {rangeLabel}
          </p>
        </div>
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
            value={startDate}
            max={endDate}
            aria-label="Start date"
            onChange={(event) => setStartDate(event.target.value)}
            className={DATE_INPUT}
          />
          <span className="text-sm text-muted">to</span>
          <input
            type="date"
            value={endDate}
            min={startDate}
            aria-label="End date"
            onChange={(event) => setEndDate(event.target.value)}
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

      <div className="overflow-hidden rounded-lg border border-line bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-page text-xs uppercase tracking-wide text-muted">
                <th className="px-4 py-2.5 font-semibold">Date</th>
                <th className="px-3 py-2.5 font-semibold">Raw Material</th>
                <th className="px-3 py-2.5 font-semibold">Type</th>
                <th className="px-3 py-2.5 text-right font-semibold">Qty</th>
                <th className="px-3 py-2.5 text-right font-semibold">
                  Value (₹)
                </th>
                <th className="px-4 py-2.5 font-semibold">Reason</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-14 text-center text-sm text-muted">
                    {loading
                      ? 'Loading report…'
                      : 'No manual adjustments found for these filters.'}
                  </td>
                </tr>
              ) : (
                pageRows.map((row) => {
                  const qty = num(row.qty)
                  const value = num(row.value)
                  return (
                    <tr
                      key={`${row.entry_id}-${row.raw_material_id}`}
                      className="border-b border-line last:border-b-0 hover:bg-page/60"
                    >
                      <td className="whitespace-nowrap px-4 py-2.5 text-ink">
                        {row.stock_date}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-ink">
                          {row.raw_material_name}
                        </div>
                        <div className="text-xs text-muted">
                          {row.category_name || 'No category'}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="inline-block whitespace-nowrap rounded-full bg-page px-2 py-0.5 text-xs font-semibold text-ink">
                          {row.kind_label}
                        </span>
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-medium tabular-nums ${
                          qty < 0 ? 'text-danger' : 'text-ink'
                        }`}
                      >
                        {fmtQty(qty)}{' '}
                        <span className="text-xs font-normal text-muted">
                          {row.unit_name}
                        </span>
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-semibold tabular-nums ${
                          value < 0 ? 'text-danger' : 'text-ink'
                        }`}
                      >
                        {fmtMoney(value)}
                      </td>
                      <td className="max-w-[260px] px-4 py-2.5 text-muted">
                        {row.reason || '-'}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
            {rows.length > 0 ? (
              <tfoot>
                <tr className="border-t border-line bg-page text-sm font-semibold text-ink">
                  <td className="px-4 py-2.5" colSpan={4}>
                    Total · {rows.length.toLocaleString('en-IN')}{' '}
                    {rows.length === 1 ? 'adjustment' : 'adjustments'}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    ₹{fmtMoney(totalValue)}
                  </td>
                  <td />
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
