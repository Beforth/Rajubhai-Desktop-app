import { useCallback, useEffect, useMemo, useState } from 'react'

import { showToast } from '../../utils/toast'
import { downloadCsv } from '../../utils/downloadFile'
import { Download, PackageSearch, Search, X } from 'lucide-react'
import { InventoryPageShell } from '../../components/layout/InventoryPageShell'
import { SearchableSelect } from '../../components/inventory/SearchableSelect'
import { useAuth } from '../../auth/AuthContext'
import { useInventoryMasters } from '../../state/InventoryMastersContext'
import { ApiError } from '../../services/apiClient'
import {
  INV_REPORT_PERMISSION,
  categoryIdByName,
  listCurrentStockReportApi,
  type CurrentStockRow,
} from '../../services/inventoryService'

type StockLevel = CurrentStockRow['stock_level']
type LevelFilter = 'all' | StockLevel

const LEVEL_META: Record<
  StockLevel,
  { label: string; badge: string; dot: string; bar: string; card: string }
> = {
  ok: {
    label: 'Healthy',
    badge: 'bg-green-50 text-green-700 ring-green-200',
    dot: 'bg-green-500',
    bar: 'bg-green-500',
    card: 'text-green-700',
  },
  at_par: {
    label: 'At par',
    badge: 'bg-amber-50 text-amber-700 ring-amber-200',
    dot: 'bg-amber-500',
    bar: 'bg-amber-500',
    card: 'text-amber-700',
  },
  minimum: {
    label: 'Minimum',
    badge: 'bg-orange-50 text-orange-700 ring-orange-200',
    dot: 'bg-orange-500',
    bar: 'bg-orange-500',
    card: 'text-orange-700',
  },
  negative: {
    label: 'Negative',
    badge: 'bg-red-50 text-red-700 ring-red-200',
    dot: 'bg-red-500',
    bar: 'bg-red-500',
    card: 'text-red-700',
  },
}

const LEVEL_ORDER: StockLevel[] = ['negative', 'minimum', 'at_par', 'ok']

function StockBar({ row }: { row: CurrentStockRow }) {
  const qty = Number(row.stock_qty)
  const par = Number(row.at_par_stock)
  if (!row.at_par_stock || !Number.isFinite(par) || par <= 0) return null
  const pct = Math.max(0, Math.min(100, (qty / par) * 100))
  return (
    <div
      className="mt-1.5 h-1.5 w-28 overflow-hidden rounded-full bg-line"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      aria-label={`${row.raw_material_name} stock versus at-par level`}
    >
      <div
        className={`h-full rounded-full ${LEVEL_META[row.stock_level].bar}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  )
}

export default function CurrentStockReport() {
  const { encryptedOutletId, hasPermission } = useAuth()
  const canRead = hasPermission(INV_REPORT_PERMISSION)
  const { categories, loadMasters } = useInventoryMasters()
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [category, setCategory] = useState('All')
  const [level, setLevel] = useState<LevelFilter>('all')
  const [rows, setRows] = useState<CurrentStockRow[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    void loadMasters()
  }, [loadMasters])

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 300)
    return () => window.clearTimeout(timer)
  }, [search])

  const categoryOptions = useMemo(
    () => ['All', ...categories.map((row) => row.name), 'No Category'],
    [categories],
  )

  const load = useCallback(async () => {
    if (!encryptedOutletId || !canRead) return
    setLoading(true)
    try {
      const categoryId =
        category === 'All'
          ? undefined
          : category === 'No Category'
            ? 'no-category'
            : categoryIdByName(categories, category)
      setRows(
        await listCurrentStockReportApi(encryptedOutletId, {
          search: debouncedSearch || undefined,
          categoryId,
        }),
      )
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Unable to load current stock',
      )
    } finally {
      setLoading(false)
    }
  }, [encryptedOutletId, canRead, debouncedSearch, category, categories])

  useEffect(() => {
    void load()
  }, [load])

  const counts = useMemo(() => {
    const result: Record<StockLevel, number> = {
      ok: 0,
      at_par: 0,
      minimum: 0,
      negative: 0,
    }
    for (const row of rows) result[row.stock_level] += 1
    return result
  }, [rows])

  const visibleRows = useMemo(
    () => (level === 'all' ? rows : rows.filter((row) => row.stock_level === level)),
    [rows, level],
  )

  const hasFilters = search !== '' || category !== 'All' || level !== 'all'

  function clearFilters() {
    setSearch('')
    setDebouncedSearch('')
    setCategory('All')
    setLevel('all')
  }

  function exportCsv() {
    downloadCsv(
      [
        'Raw Material',
        'Category',
        'Unit',
        'Current Stock Qty',
        'Min Stock',
        'At-par Stock',
        'Stock Level',
      ],
      visibleRows.map((row) => [
        row.raw_material_name,
        row.category_name,
        row.consumption_unit_name,
        row.stock_qty,
        row.min_stock,
        row.at_par_stock,
        LEVEL_META[row.stock_level].label,
      ]),
      `current-stock-${new Date().toISOString().slice(0, 10)}.csv`,
    )
    showToast(`Exported ${visibleRows.length} rows`)
  }

  const chips: { id: LevelFilter; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: rows.length },
    ...LEVEL_ORDER.map((id) => ({
      id: id as LevelFilter,
      label: LEVEL_META[id].label,
      count: counts[id],
    })),
  ]

  return (
    <InventoryPageShell activeItem="current-stock">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-ink">Current Stock</h1>
          <p className="mt-1 text-sm text-muted">
            Live quantity of every raw material at this outlet.
          </p>
        </div>
        <button
          type="button"
          disabled={visibleRows.length === 0}
          onClick={exportCsv}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line bg-card px-3 text-sm font-medium text-ink hover:bg-page disabled:opacity-50"
        >
          <Download size={15} className="text-muted" />
          Export CSV
        </button>
      </div>

      {canRead ? (
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {LEVEL_ORDER.map((id) => {
            const meta = LEVEL_META[id]
            const active = level === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => setLevel(active ? 'all' : id)}
                aria-pressed={active}
                className={`rounded-xl border bg-card p-4 text-left transition hover:shadow-sm ${
                  active ? 'border-primary ring-1 ring-primary' : 'border-line'
                }`}
              >
                <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted">
                  <span className={`size-2 rounded-full ${meta.dot}`} />
                  {meta.label}
                </span>
                <span className={`mt-2 block text-2xl font-bold ${meta.card}`}>
                  {counts[id]}
                </span>
                <span className="text-xs text-muted">
                  {counts[id] === 1 ? 'raw material' : 'raw materials'}
                </span>
              </button>
            )
          })}
        </div>
      ) : null}

      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-card p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
          />
          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search raw material…"
            aria-label="Search raw material"
            className="h-10 w-full rounded-md border border-line bg-card pl-9 pr-3 text-sm outline-none focus:border-primary"
          />
        </div>
        <div className="w-full sm:w-56">
          <SearchableSelect
            label=""
            value={category}
            options={categoryOptions}
            placeholder="All categories"
            searchPlaceholder="Search"
            includePlaceholderOption={false}
            onChange={setCategory}
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {chips.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setLevel(chip.id)}
              aria-pressed={level === chip.id}
              className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition ${
                level === chip.id
                  ? 'border-primary bg-primary text-white'
                  : 'border-line bg-card text-ink hover:bg-page'
              }`}
            >
              {chip.label}
              <span
                className={`rounded-full px-1.5 text-[11px] ${
                  level === chip.id ? 'bg-white/25' : 'bg-page text-muted'
                }`}
              >
                {chip.count}
              </span>
            </button>
          ))}
        </div>
        {hasFilters ? (
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-primary hover:bg-page"
          >
            <X size={14} />
            Clear
          </button>
        ) : null}
      </div>

      {!canRead ? (
        <div className="rounded-xl border border-line bg-card px-6 py-16 text-center text-sm text-muted">
          You do not have permission to view inventory reports.
        </div>
      ) : loading && rows.length === 0 ? (
        <div className="overflow-hidden rounded-xl border border-line bg-card">
          {Array.from({ length: 6 }).map((_, index) => (
            <div
              key={index}
              className="flex items-center gap-4 border-b border-line px-4 py-4 last:border-b-0"
            >
              <div className="h-4 w-1/4 animate-pulse rounded bg-line" />
              <div className="h-4 w-1/6 animate-pulse rounded bg-line" />
              <div className="ml-auto h-4 w-20 animate-pulse rounded bg-line" />
            </div>
          ))}
        </div>
      ) : visibleRows.length === 0 ? (
        <div className="flex min-h-[320px] flex-col items-center justify-center rounded-xl border border-line bg-card px-6 py-16 text-center">
          <span className="mb-4 inline-flex size-16 items-center justify-center rounded-full bg-page text-muted">
            <PackageSearch size={32} strokeWidth={1.5} />
          </span>
          <p className="text-base font-semibold text-ink">No stock found</p>
          <p className="mt-1 text-sm text-muted">
            {hasFilters
              ? 'Try a different search or clear the filters.'
              : 'Raw materials will appear here once they are added.'}
          </p>
        </div>
      ) : (
        <div
          className={`overflow-hidden rounded-xl border border-line bg-card transition-opacity ${
            loading ? 'opacity-60' : ''
          }`}
        >
          <div className="max-h-[calc(100vh-420px)] min-h-[240px] overflow-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="sticky top-0 z-10 border-b border-line bg-page text-xs font-semibold uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-4 py-3">Raw Material</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Current Stock</th>
                  <th className="px-4 py-3 text-right">Min</th>
                  <th className="px-4 py-3 text-right">At par</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((row) => {
                  const meta = LEVEL_META[row.stock_level]
                  const negative = Number(row.stock_qty) < 0
                  return (
                    <tr
                      key={row.raw_material_id}
                      className="border-b border-line transition-colors last:border-b-0 hover:bg-page/60"
                    >
                      <td className="px-4 py-3 font-medium text-ink">
                        {row.raw_material_name}
                      </td>
                      <td className="px-4 py-3 text-muted">
                        {row.category_name || '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span
                          className={`font-semibold tabular-nums ${
                            negative ? 'text-danger' : 'text-ink'
                          }`}
                        >
                          {row.stock_qty}
                        </span>{' '}
                        <span className="text-xs text-muted">
                          {row.consumption_unit_name}
                        </span>
                        <div className="flex justify-end">
                          <StockBar row={row} />
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-muted">
                        {row.min_stock ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-muted">
                        {row.at_par_stock ?? '—'}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${meta.badge}`}
                        >
                          <span className={`size-1.5 rounded-full ${meta.dot}`} />
                          {meta.label}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="border-t border-line bg-page px-4 py-2.5 text-xs text-muted">
            Showing {visibleRows.length} of {rows.length} raw materials
          </div>
        </div>
      )}
    </InventoryPageShell>
  )
}
