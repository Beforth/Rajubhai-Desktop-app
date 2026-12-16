import { useCallback, useEffect, useState } from 'react'
import { Info, RotateCcw, Search } from 'lucide-react'

import { showToast } from '../../utils/toast'
import { downloadCsv } from '../../utils/exportCsv'
import { useAuth } from '../../auth/AuthContext'
import { ExportExcelMenu } from '../all-orders/ExportExcelMenu'
import { PaginationControls } from '../common/PaginationControls'
import { ReportsPageShell } from '../layout/ReportsPageShell'
import { OutlineButton, PrimaryButton } from '../menu/MenuActionButtons'
import {
  getStoreLogFiltersApi,
  listMoneyLogsApi,
  type MoneyLog,
  type MoneyLogKind,
  type StoreLogFilters,
} from '../../services/storeLogService'
import { brand } from '../../theme/brand'

const ALL_OUTLETS = 'all'

const COPY: Record<MoneyLogKind, { title: string; active: string; noun: string }> = {
  expense: { title: 'Expense Logs', active: 'user-logs-expense', noun: 'expense' },
  withdrawal: { title: 'Withdrawal Logs', active: 'user-logs-withdrawal', noun: 'withdrawal' },
}

const BADGE: Record<MoneyLog['updateType'], string> = {
  created: 'bg-emerald-50 text-emerald-700',
  updated: 'bg-amber-50 text-amber-700',
  deleted: 'bg-red-50 text-red-700',
}

const fieldClass =
  'mt-1 block h-10 w-full rounded-md border border-line bg-card px-3 text-sm text-ink outline-none transition-colors focus:border-primary'

const CSV_HEADERS = [
  'Date & Time',
  'Outlet',
  'For Day',
  'Category',
  'Amount',
  'Previous Amount',
  'Update Type',
  'Remarks',
  'Performed By',
]

function isoToday(): string {
  const d = new Date()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
}

function formatDay(value: string): string {
  const [y, m, d] = value.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function formatAmount(value: number): string {
  return new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)
}

interface Filters {
  outlet: string
  from: string
  to: string
  updateType: string
  search: string
}

function csvRows(list: MoneyLog[]) {
  return list.map((row) => [
    formatDateTime(row.createdAt),
    row.outlet,
    formatDay(row.day),
    row.category,
    row.amount,
    row.previousAmount ?? '',
    row.updateTypeLabel,
    row.remarks,
    row.performedBy,
  ])
}

/** The Expense Logs / Withdrawal Logs screen: who created, edited or deleted which line. */
export function MoneyLogsView({ kind }: { kind: MoneyLogKind }) {
  const copy = COPY[kind]
  const { encryptedOutletId } = useAuth()
  const [options, setOptions] = useState<StoreLogFilters>({
    outlets: [],
    platforms: [],
    statuses: [],
    item_platforms: [],
    item_actions: [],
    auto_accept_statuses: [],
    update_types: [],
  })
  const [filters, setFilters] = useState<Filters>(() => ({
    outlet: encryptedOutletId ?? ALL_OUTLETS,
    from: isoToday(),
    to: isoToday(),
    updateType: '',
    search: '',
  }))
  const [applied, setApplied] = useState<Filters>(filters)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)
  const [rows, setRows] = useState<MoneyLog[]>([])
  const [count, setCount] = useState(0)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    getStoreLogFiltersApi()
      .then(setOptions)
      .catch(() => undefined)
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await listMoneyLogsApi(kind, { ...applied, page, pageSize })
      setRows(data.rows)
      setCount(data.count)
    } catch (error) {
      showToast(error instanceof Error ? error.message : `Failed to load ${copy.noun} logs`)
    } finally {
      setLoading(false)
    }
  }, [kind, applied, page, pageSize, copy.noun])

  useEffect(() => {
    void load()
  }, [load])

  const set = (patch: Partial<Filters>) => setFilters((prev) => ({ ...prev, ...patch }))

  function handleSearch() {
    setApplied(filters)
    setPage(1)
  }

  function handleReset() {
    const fresh: Filters = {
      outlet: encryptedOutletId ?? ALL_OUTLETS,
      from: isoToday(),
      to: isoToday(),
      updateType: '',
      search: '',
    }
    setFilters(fresh)
    setApplied(fresh)
    setPage(1)
    showToast('Filters reset')
  }

  function exportPage() {
    downloadCsv(`${kind}-logs-page-${new Date().toISOString().slice(0, 10)}.csv`, CSV_HEADERS, csvRows(rows))
    showToast(`Exported ${rows.length} rows`)
  }

  async function exportAll() {
    try {
      const all: MoneyLog[] = []
      for (let next = 1; next <= 50; next += 1) {
        const data = await listMoneyLogsApi(kind, { ...applied, page: next, pageSize: 100 })
        all.push(...data.rows)
        if (all.length >= data.count) break
      }
      downloadCsv(`${kind}-logs-all-${new Date().toISOString().slice(0, 10)}.csv`, CSV_HEADERS, csvRows(all))
      showToast(`Exported ${all.length} rows`)
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to export')
    }
  }

  return (
    <ReportsPageShell
      title={copy.title}
      activeItem={copy.active}
      actions={<ExportExcelMenu onExportPage={exportPage} onExportAll={() => void exportAll()} />}
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2.5 rounded-lg border border-amber-200 bg-[#fffbeb] p-3.5 text-sm text-[#854d0e] shadow-xs">
          <Info size={18} className="shrink-0 text-amber-600" />
          <span className="font-medium">
            Shows every {copy.noun} that was added, edited or removed, and who did it. The dates are when
            the change was made; &ldquo;For day&rdquo; is the day the {copy.noun} belongs to. Only changes
            made after this log was switched on appear here.
          </span>
        </div>

        <div className="rounded-xl border border-line bg-card p-4 sm:p-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-xs font-semibold text-muted">
              Outlet
              <select
                value={filters.outlet}
                onChange={(event) => set({ outlet: event.target.value })}
                className={fieldClass}
              >
                <option value={ALL_OUTLETS}>All outlets</option>
                {options.outlets.map((outlet) => (
                  <option key={outlet.id} value={outlet.id}>
                    {outlet.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-semibold text-muted">
              From date
              <input
                type="date"
                value={filters.from}
                max={filters.to || undefined}
                onChange={(event) => set({ from: event.target.value })}
                className={fieldClass}
              />
            </label>
            <label className="text-xs font-semibold text-muted">
              To date
              <input
                type="date"
                value={filters.to}
                min={filters.from || undefined}
                onChange={(event) => set({ to: event.target.value })}
                className={fieldClass}
              />
            </label>
            <label className="text-xs font-semibold text-muted">
              Update type
              <select
                value={filters.updateType}
                onChange={(event) => set({ updateType: event.target.value })}
                className={fieldClass}
              >
                <option value="">All</option>
                {(options.update_types ?? []).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-semibold text-muted sm:col-span-2">
              Search
              <input
                type="text"
                value={filters.search}
                onChange={(event) => set({ search: event.target.value })}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') handleSearch()
                }}
                placeholder="Category, remarks or person"
                className={fieldClass}
              />
            </label>
            <div className="flex items-end gap-2 sm:col-span-2">
              <PrimaryButton onClick={handleSearch}>
                <Search size={15} />
                Search
              </PrimaryButton>
              <OutlineButton variant="gray" onClick={handleReset}>
                <RotateCcw size={15} />
                Reset
              </OutlineButton>
            </div>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-line bg-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm text-ink">
              <thead className="border-b border-line bg-page text-xs font-semibold uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-4 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Outlet</th>
                  <th className="px-4 py-3">For Day</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Amount ({brand.currency})</th>
                  <th className="px-4 py-3">Update Type</th>
                  <th className="px-4 py-3">Remarks</th>
                  <th className="px-4 py-3">Performed By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-16 text-center text-sm text-muted">
                      Loading…
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-16 text-center">
                      <span className="mx-auto mb-3 flex size-14 items-center justify-center rounded-full bg-page text-muted/60">
                        <Search size={28} strokeWidth={1.5} />
                      </span>
                      <p className="text-base font-bold text-ink">No Results Found.</p>
                      <p className="mt-1 text-xs text-muted">
                        No {copy.noun} changes were logged for these filters.
                      </p>
                    </td>
                  </tr>
                ) : (
                  rows.map((log) => (
                    <tr key={log.id} className="transition-colors hover:bg-page/50">
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-ink">
                        {formatDateTime(log.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-muted">{log.outlet}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-ink">{formatDay(log.day)}</td>
                      <td className="px-4 py-3 font-medium text-ink">{log.category}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-ink">
                        {formatAmount(log.amount)}
                        {log.previousAmount !== null ? (
                          <p className="text-xs text-muted">was {formatAmount(log.previousAmount)}</p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-md px-2 py-0.5 text-xs font-semibold ${BADGE[log.updateType]}`}
                        >
                          {log.updateTypeLabel}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-muted">{log.remarks || '—'}</td>
                      <td className="px-4 py-3 text-muted">{log.performedBy || '—'}</td>
                    </tr>
                  ))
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
      </div>
    </ReportsPageShell>
  )
}
