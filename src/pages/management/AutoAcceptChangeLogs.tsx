import { useCallback, useEffect, useState } from 'react'
import { Info, RotateCcw, Search } from 'lucide-react'

import { showToast } from '../../utils/toast'
import { downloadCsv } from '../../utils/exportCsv'
import { useAuth } from '../../auth/AuthContext'
import { ExportExcelMenu } from '../../components/all-orders/ExportExcelMenu'
import { PaginationControls } from '../../components/common/PaginationControls'
import { ReportsPageShell } from '../../components/layout/ReportsPageShell'
import { OutlineButton, PrimaryButton } from '../../components/menu/MenuActionButtons'
import {
  getStoreLogFiltersApi,
  listAutoAcceptLogsApi,
  type AutoAcceptLog,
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

const CSV_HEADERS = ['Date & Time', 'Outlet', 'Platform', 'Setting', 'Auto Accept Status', 'Performed By']

interface Filters {
  outlet: string
  from: string
  to: string
  status: string
  search: string
}

function csvRows(list: AutoAcceptLog[]) {
  return list.map((row) => [
    formatDateTime(row.createdAt),
    row.outlet,
    row.platform,
    row.label,
    row.statusLabel,
    row.performedBy,
  ])
}

export default function AutoAcceptChangeLogs() {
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
    status: '',
    search: '',
  }))
  const [applied, setApplied] = useState<Filters>(filters)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)
  const [rows, setRows] = useState<AutoAcceptLog[]>([])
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
      const data = await listAutoAcceptLogsApi({ ...applied, page, pageSize })
      setRows(data.rows)
      setCount(data.count)
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to load auto accept logs')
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
      status: '',
      search: '',
    }
    setFilters(fresh)
    setApplied(fresh)
    setPage(1)
    showToast('Filters reset')
  }

  function exportPage() {
    downloadCsv(
      `auto-accept-change-logs-page-${new Date().toISOString().slice(0, 10)}.csv`,
      CSV_HEADERS,
      csvRows(rows),
    )
    showToast(`Exported ${rows.length} rows`)
  }

  async function exportAll() {
    try {
      const all: AutoAcceptLog[] = []
      for (let next = 1; next <= 50; next += 1) {
        const data = await listAutoAcceptLogsApi({ ...applied, page: next, pageSize: 100 })
        all.push(...data.rows)
        if (all.length >= data.count) break
      }
      downloadCsv(
        `auto-accept-change-logs-all-${new Date().toISOString().slice(0, 10)}.csv`,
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
      title="Auto Accept Change Logs"
      activeItem="user-logs-auto-accept-change"
      actions={<ExportExcelMenu onExportPage={exportPage} onExportAll={() => void exportAll()} />}
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2.5 rounded-lg border border-amber-200 bg-[#fffbeb] p-3.5 text-sm text-[#854d0e] shadow-xs">
          <Info size={18} className="shrink-0 text-amber-600" />
          <span className="font-medium">
            Shows changes to the auto-accept settings (KOT print and bill print after auto-accept).
            Only changes made after this log was switched on appear here.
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
              Auto Accept Status
              <select
                value={filters.status}
                onChange={(event) => set({ status: event.target.value })}
                className={fieldClass}
              >
                <option value="">Enabled or Disabled</option>
                {options.auto_accept_statuses.map((option) => (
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
                placeholder="Setting or person"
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
            <table className="w-full min-w-[760px] text-left text-sm text-ink">
              <thead className="border-b border-line bg-page text-xs font-semibold uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-4 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Outlet</th>
                  <th className="px-4 py-3">Platform</th>
                  <th className="px-4 py-3">Setting</th>
                  <th className="px-4 py-3">Auto Accept Status</th>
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
                        No auto-accept settings were changed for these filters.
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
                      <td className="px-4 py-3 font-medium text-ink">{log.platform}</td>
                      <td className="px-4 py-3 text-ink">{log.label}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            log.status === 'enabled'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-red-50 text-red-700'
                          }`}
                        >
                          {log.statusLabel}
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
