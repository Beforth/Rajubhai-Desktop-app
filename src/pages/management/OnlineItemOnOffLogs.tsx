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
  listItemLogsApi,
  type ItemLog,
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

const fieldClass =
  'mt-1 block h-10 w-full rounded-md border border-line bg-card px-3 text-sm text-ink outline-none transition-colors focus:border-primary'

const CSV_HEADERS = ['Date & Time', 'Outlet', 'Item Code', 'Item Name', 'Platform', 'Action', 'Performed By']

interface Filters {
  outlet: string
  from: string
  to: string
  platform: string
  action: string
  search: string
}

function csvRows(list: ItemLog[]) {
  return list.map((row) => [
    formatDateTime(row.createdAt),
    row.outlet,
    row.itemCode,
    row.itemName,
    row.platformLabel,
    row.actionLabel,
    row.performedBy,
  ])
}

export default function OnlineItemOnOffLogs() {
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
    action: '',
    search: '',
  }))
  const [applied, setApplied] = useState<Filters>(filters)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)
  const [rows, setRows] = useState<ItemLog[]>([])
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
      const data = await listItemLogsApi({ ...applied, page, pageSize })
      setRows(data.rows)
      setCount(data.count)
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to load item logs')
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
      action: '',
      search: '',
    }
    setFilters(fresh)
    setApplied(fresh)
    setPage(1)
    showToast('Filters reset')
  }

  function exportPage() {
    downloadCsv(
      `online-item-on-off-logs-page-${new Date().toISOString().slice(0, 10)}.csv`,
      CSV_HEADERS,
      csvRows(rows),
    )
    showToast(`Exported ${rows.length} rows`)
  }

  async function exportAll() {
    try {
      const all: ItemLog[] = []
      for (let next = 1; next <= 50; next += 1) {
        const data = await listItemLogsApi({ ...applied, page: next, pageSize: 100 })
        all.push(...data.rows)
        if (all.length >= data.count) break
      }
      downloadCsv(
        `online-item-on-off-logs-all-${new Date().toISOString().slice(0, 10)}.csv`,
        CSV_HEADERS,
        csvRows(all),
      )
      showToast(`Exported ${all.length} rows`)
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to export')
    }
  }

  return (
    <ReportsPageShell
      title="Online Item On/Off Logs"
      activeItem="user-logs-online-item-on-off"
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
            Shows items switched on or off for Swiggy and Zomato. Only changes made after this log was
            switched on appear here. When all outlets are selected, the date filter works by day.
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
                {options.item_platforms.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-semibold text-muted">
              Action
              <select
                value={filters.action}
                onChange={(event) => set({ action: event.target.value })}
                className={fieldClass}
              >
                <option value="">Turned ON or OFF</option>
                {options.item_actions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-semibold text-muted sm:col-span-2">
              Item
              <input
                type="text"
                value={filters.search}
                onChange={(event) => set({ search: event.target.value })}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') handleSearch()
                }}
                placeholder="Item name or code"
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
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3">Platform</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Performed By</th>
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
                        No items were switched on or off for these filters.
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
                        <p className="font-medium text-ink">{log.itemName}</p>
                        {log.itemCode ? <p className="text-xs text-muted">{log.itemCode}</p> : null}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                          {log.platformLabel}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-md px-2 py-0.5 text-xs font-semibold ${
                            log.action === 'on'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-red-50 text-red-700'
                          }`}
                        >
                          {log.actionLabel}
                        </span>
                      </td>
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
