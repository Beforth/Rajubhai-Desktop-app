import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { showToast } from '../../utils/toast'
import { downloadCsv } from '../../utils/downloadFile'
import { ChevronDown, Download, Search, X } from 'lucide-react'
import { InventoryPageShell } from '../../components/layout/InventoryPageShell'
import { SearchableSelect } from '../../components/inventory/SearchableSelect'
import { useAuth } from '../../auth/AuthContext'
import { useInventoryMasters } from '../../state/InventoryMastersContext'
import { ApiError } from '../../services/apiClient'
import {
  INV_REPORT_PERMISSION,
  categoryIdByName,
  listPurchaseSalesReturnReportApi,
  type PurchaseSalesReturnReportRow,
} from '../../services/inventoryService'

const RETURN_TYPE_OPTIONS = ['All', 'Purchase Return', 'Sales Return']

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

function ExportMenu({ onExportReport }: { onExportReport?: () => void }) {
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
        <ul className="absolute right-0 z-40 mt-1.5 min-w-[300px] overflow-hidden rounded-md border border-line bg-card py-1 shadow-lg">
          <li>
            <button
              type="button"
              onClick={() => {
                onExportReport?.()
                setOpen(false)
              }}
              className="w-full px-3 py-2 text-left text-sm text-ink hover:bg-page"
            >
              Export Purchase-Sales Return Report
            </button>
          </li>
        </ul>
      ) : null}
    </div>
  )
}

export default function PurchaseSalesReturnReport() {
  const { encryptedOutletId, hasPermission } = useAuth()
  const canRead = hasPermission(INV_REPORT_PERMISSION)
  const { categories, loadMasters } = useInventoryMasters()
  const [returnType, setReturnType] = useState('All')
  const [rawMaterial, setRawMaterial] = useState('')
  const [category, setCategory] = useState('All')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [applied, setApplied] = useState({
    search: '',
    category: 'All',
    fromDate: '',
    toDate: '',
  })
  const [rows, setRows] = useState<PurchaseSalesReturnReportRow[]>([])
  const [loading, setLoading] = useState(false)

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
      const data = await listPurchaseSalesReturnReportApi(encryptedOutletId, {
        search: applied.search || undefined,
        categoryId,
        dateFrom: applied.fromDate || undefined,
        dateTo: applied.toDate || undefined,
      })
      setRows(data)
    } catch (err) {
      showToast(
        err instanceof ApiError
          ? err.message
          : 'Unable to load purchase/sales return report',
      )
    } finally {
      setLoading(false)
    }
  }, [encryptedOutletId, canRead, applied, categories])

  useEffect(() => {
    void load()
  }, [load])

  const filtered = useMemo(() => {
    if (returnType === 'Purchase Return') {
      return rows.filter((row) => row.return_type === 'purchase_return')
    }
    if (returnType === 'Sales Return') {
      return rows.filter((row) => row.return_type === 'sales_return')
    }
    return rows
  }, [rows, returnType])

  const typeCounts = useMemo(
    () => ({
      All: rows.length,
      'Purchase Return': rows.filter((r) => r.return_type === 'purchase_return')
        .length,
      'Sales Return': rows.filter((r) => r.return_type === 'sales_return').length,
    }),
    [rows],
  )

  const totalAmount = useMemo(
    () => filtered.reduce((sum, row) => sum + num(row.amount), 0),
    [filtered],
  )

  const rangeLabel =
    applied.fromDate || applied.toDate
      ? `${applied.fromDate || 'Start'} → ${applied.toDate || 'Today'}`
      : 'All dates'

  function handleSearch() {
    setApplied({ search: rawMaterial.trim(), category, fromDate, toDate })
  }

  function handleClear() {
    setReturnType('All')
    setRawMaterial('')
    setCategory('All')
    setFromDate('')
    setToDate('')
    setApplied({ search: '', category: 'All', fromDate: '', toDate: '' })
  }

  return (
    <InventoryPageShell activeItem="other-reports">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-ink">
            Purchase-Sales Return Report
          </h1>
          <p className="mt-0.5 text-sm text-muted">
            Returned stock · {rangeLabel}
          </p>
        </div>
        <ExportMenu
          onExportReport={() => {
            downloadCsv(
              [
                'type',
                'date',
                'document',
                'party',
                'raw_material',
                'qty',
                'unit',
                'amount',
              ],
              filtered.map((row) => [
                row.return_type === 'purchase_return'
                  ? 'Purchase Return'
                  : 'Sales Return',
                row.date,
                row.document_number || '',
                row.party_name || '',
                row.raw_material_name,
                row.qty,
                row.unit_name,
                row.amount,
              ]),
              'purchase-sales-return-report.csv',
            )
            showToast('Exported report')
          }}
        />
      </div>

      {/* Return type tabs */}
      <div
        role="tablist"
        aria-label="Return type"
        className="mb-3 inline-flex rounded-lg border border-line bg-card p-1"
      >
        {RETURN_TYPE_OPTIONS.map((option) => {
          const active = returnType === option
          return (
            <button
              key={option}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setReturnType(option)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors ${
                active
                  ? 'bg-ink text-card'
                  : 'text-muted hover:bg-page hover:text-ink'
              }`}
            >
              {option}
              <span
                className={`rounded-full px-1.5 text-xs tabular-nums ${
                  active ? 'bg-card/20' : 'bg-page'
                }`}
              >
                {typeCounts[option as keyof typeof typeCounts]}
              </span>
            </button>
          )
        })}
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
            max={toDate || undefined}
            aria-label="From date"
            onChange={(event) => setFromDate(event.target.value)}
            className={DATE_INPUT}
          />
          <span className="text-sm text-muted">to</span>
          <input
            type="date"
            value={toDate}
            min={fromDate || undefined}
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

      {!canRead ? (
        <div className="rounded-lg border border-line bg-card px-6 py-14 text-center text-sm text-muted">
          You do not have permission to view inventory reports.
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-line bg-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-page text-xs uppercase tracking-wide text-muted">
                  <th className="px-4 py-2.5 font-semibold">Type</th>
                  <th className="px-3 py-2.5 font-semibold">Date</th>
                  <th className="px-3 py-2.5 font-semibold">Document</th>
                  <th className="px-3 py-2.5 font-semibold">Party</th>
                  <th className="px-3 py-2.5 font-semibold">Raw Material</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Qty</th>
                  <th className="px-4 py-2.5 text-right font-semibold">
                    Amount (₹)
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-3 py-14 text-center text-sm text-muted"
                    >
                      {loading ? 'Loading…' : 'No return records found.'}
                    </td>
                  </tr>
                ) : (
                  filtered.map((row, index) => {
                    const isPurchase = row.return_type === 'purchase_return'
                    return (
                      <tr
                        key={`${row.return_type}-${row.raw_material_id}-${index}`}
                        className="border-b border-line last:border-b-0 hover:bg-page/60"
                      >
                        <td className="px-4 py-2.5">
                          <span
                            className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${
                              isPurchase
                                ? 'bg-primary/10 text-primary'
                                : 'bg-success/10 text-success'
                            }`}
                          >
                            {isPurchase ? 'Purchase Return' : 'Sales Return'}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-ink">
                          {row.date}
                        </td>
                        <td className="px-3 py-2.5">
                          {row.document_number ? (
                            <span className="rounded-md bg-page px-2 py-0.5 text-xs font-medium text-ink">
                              {row.document_number}
                            </span>
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-ink">
                          {row.party_name || (
                            <span className="text-muted">—</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-medium text-ink">
                          {row.raw_material_name}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-ink">
                          {fmtQty(num(row.qty))}{' '}
                          <span className="text-xs text-muted">
                            {row.unit_name}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-ink">
                          {fmtMoney(num(row.amount))}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
              {filtered.length > 0 ? (
                <tfoot>
                  <tr className="border-t border-line bg-page text-sm font-semibold text-ink">
                    <td className="px-4 py-2.5" colSpan={6}>
                      Total · {filtered.length.toLocaleString('en-IN')}{' '}
                      {filtered.length === 1 ? 'return' : 'returns'}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      ₹{fmtMoney(totalAmount)}
                    </td>
                  </tr>
                </tfoot>
              ) : null}
            </table>
          </div>
        </div>
      )}
    </InventoryPageShell>
  )
}
