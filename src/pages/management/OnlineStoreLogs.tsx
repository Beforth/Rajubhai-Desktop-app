import { useCallback, useEffect, useState } from 'react'
import { Info, RotateCcw, Search, Sparkles } from 'lucide-react'

import { showToast } from '../../utils/toast'
import { downloadCsv } from '../../utils/exportCsv'
import { useAuth } from '../../auth/AuthContext'
import { ExportExcelMenu } from '../../components/all-orders/ExportExcelMenu'
import { PaginationControls } from '../../components/common/PaginationControls'
import { ReportsPageShell } from '../../components/layout/ReportsPageShell'
import { OutlineButton, PrimaryButton } from '../../components/menu/MenuActionButtons'
import { PiPredictiveDrawer } from '../../components/management/PiPredictiveDrawer'
import {
  getStoreLogFiltersApi,
  listStoreLogsApi,
  type StoreLog,
  type StoreLogFilters,
} from '../../services/storeLogService'

const ALL_OUTLETS = 'all'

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

const STATUS_STYLE: Record<StoreLog['status'], string> = {
  success: 'text-success',
  pending: 'text-amber-600',
  failed: 'text-red-600',
}

const fieldClass =
  'mt-1 block h-10 w-full rounded-md border border-line bg-card px-3 text-sm text-ink outline-none transition-colors focus:border-primary'

interface Filters {
  outlet: string
  from: string
  to: string
  platform: string
  status: string
  search: string
}

export default function OnlineStoreLogs() {
  const { encryptedOutletId } = useAuth()
  const [options, setOptions] = useState<StoreLogFilters>({
    outlets: [],
    platforms: [],
    statuses: [],
    item_platforms: [],
    item_actions: [],
    auto_accept_statuses: [],
  })
  const [filters, setFilters] = useState<Filters>(() => ({
    outlet: encryptedOutletId ?? ALL_OUTLETS,
    from: isoToday(),
    to: isoToday(),
    platform: '',
    status: '',
    search: '',
  }))
  const [applied, setApplied] = useState<Filters>(filters)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)
  const [rows, setRows] = useState<StoreLog[]>([])
  const [count, setCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [piDrawerOpen, setPiDrawerOpen] = useState(false)

  useEffect(() => {
    getStoreLogFiltersApi()
      .then(setOptions)
      .catch(() => undefined)
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await listStoreLogsApi({ ...applied, page, pageSize })
      setRows(data.rows)
      setCount(data.count)
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to load store logs')
    } finally {
      setLoading(false)
    }
  }, [applied, page, pageSize])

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
      platform: '',
      status: '',
      search: '',
    }
    setFilters(fresh)
    setApplied(fresh)
    setPage(1)
    showToast('Filters reset')
  }

  async function exportAll() {
    try {
      const all: StoreLog[] = []
      for (let next = 1; next <= 50; next += 1) {
        const data = await listStoreLogsApi({ ...applied, page: next, pageSize: 100 })
        all.push(...data.rows)
        if (all.length >= data.count) break
      }
      downloadCsv(
        `online-store-logs-${new Date().toISOString().slice(0, 10)}.csv`,
        ['Date & Time', 'Outlet', 'Platform', 'Action', 'Details', 'Performed By', 'Status'],
        all.map((row) => [
          formatDateTime(row.createdAt),
          row.outlet,
          row.platformLabel,
          row.action,
          row.detail,
          row.performedBy,
          row.statusLabel,
        ]),
      )
      showToast(`Exported ${all.length} rows`)
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to export')
    }
  }

  function exportPage() {
    downloadCsv(
      `online-store-logs-page-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Date & Time', 'Outlet', 'Platform', 'Action', 'Details', 'Performed By', 'Status'],
      rows.map((row) => [
        formatDateTime(row.createdAt),
        row.outlet,
        row.platformLabel,
        row.action,
        row.detail,
        row.performedBy,
        row.statusLabel,
      ]),
    )
    showToast(`Exported ${rows.length} rows`)
  }

  return (
    <ReportsPageShell
      title="Online Store Logs"
      activeItem="user-logs-online-store"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <ExportExcelMenu onExportPage={exportPage} onExportAll={() => void exportAll()} />
          <PrimaryButton onClick={() => setPiDrawerOpen(true)}>
            <Sparkles size={15} />
            Pi
          </PrimaryButton>
        </div>
      }
    >
      <PiPredictiveDrawer open={piDrawerOpen} onClose={() => setPiDrawerOpen(false)} />

      <div className="space-y-4">
        <div className="flex items-center gap-2.5 rounded-lg border border-amber-200 bg-[#fffbeb] p-3.5 text-sm text-[#854d0e] shadow-xs">
          <Info size={18} className="shrink-0 text-amber-600" />
          <span className="font-medium">
            Only actions taken after this log was switched on appear here. When all outlets are
            selected, the date filter works by day.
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
              Platform
              <select
                value={filters.platform}
                onChange={(event) => set({ platform: event.target.value })}
                className={fieldClass}
              >
                <option value="">All platforms</option>
                {options.platforms.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-semibold text-muted">
              Status
              <select
                value={filters.status}
                onChange={(event) => set({ status: event.target.value })}
                className={fieldClass}
              >
                <option value="">All statuses</option>
                {options.statuses.map((option) => (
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
                placeholder="Action, details or person"
                className={fieldClass}
              />
            </label>
            <div className="flex items-end gap-2">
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
            <table className="w-full min-w-[820px] text-left text-sm text-ink">
              <thead className="border-b border-line bg-page text-xs font-semibold uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-4 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Outlet</th>
                  <th className="px-4 py-3">Platform</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Performed By</th>
                  <th className="px-4 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-16 text-center text-sm text-muted">
                      Loading…
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-16 text-center">
                      <span className="mx-auto mb-3 flex size-14 items-center justify-center rounded-full bg-page text-muted/60">
                        <Search size={28} strokeWidth={1.5} />
                      </span>
                      <p className="text-base font-bold text-ink">No Results Found.</p>
                      <p className="mt-1 text-xs text-muted">
                        No store actions were logged for these filters.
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
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                          {log.platformLabel}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-ink">{log.action}</p>
                        {log.detail ? <p className="text-xs text-muted">{log.detail}</p> : null}
                      </td>
                      <td className="px-4 py-3 text-muted">{log.performedBy || '—'}</td>
                      <td className={`px-4 py-3 text-right font-medium ${STATUS_STYLE[log.status]}`}>
                        {log.statusLabel}
                      </td>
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
