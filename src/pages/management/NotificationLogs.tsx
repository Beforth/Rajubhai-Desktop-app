import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCheck, ExternalLink, Search } from 'lucide-react'

import { useAuth } from '../../auth/AuthContext'
import { ReportsPageShell } from '../../components/layout/ReportsPageShell'
import { PaginationControls } from '../../components/common/PaginationControls'
import { OutlineButton } from '../../components/menu/MenuActionButtons'
import { RowActionButton } from '../../components/menu/MenuActionButtons'
import {
  listNotificationsApi,
  type AppNotification,
  type NotificationKind,
} from '../../services/notificationService'
import { useNotifications } from '../../state/NotificationsContext'
import { showToast } from '../../utils/toast'

const KIND_LABEL: Record<NotificationKind, string> = {
  order: 'Order',
  inventory: 'Inventory',
  payment: 'Payment',
  alert: 'Alert',
}

const SEVERITY_STYLE: Record<AppNotification['severity'], string> = {
  info: 'bg-primary/10 text-primary',
  warning: 'bg-amber-50 text-amber-700',
  danger: 'bg-red-50 text-red-700',
}

const fieldClass =
  'h-9 rounded-md border border-line bg-card px-3 text-sm text-ink outline-none focus:border-primary'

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

/** Every notification of the outlet (the server keeps 30 days), newest first. */
async function loadAll(outletId: string): Promise<AppNotification[]> {
  const all: AppNotification[] = []
  for (let page = 1; page <= 10; page += 1) {
    const data = await listNotificationsApi(outletId, { page, pageSize: 100 })
    all.push(...data.results)
    if (!data.has_next) break
  }
  return all
}

export default function NotificationLogs() {
  const navigate = useNavigate()
  const { encryptedOutletId } = useAuth()
  const { markRead, markAllRead, unreadCount } = useNotifications()
  const [rows, setRows] = useState<AppNotification[]>([])
  const [loading, setLoading] = useState(false)
  const [kind, setKind] = useState('')
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)

  const load = useCallback(async () => {
    if (!encryptedOutletId) return
    setLoading(true)
    try {
      setRows(await loadAll(encryptedOutletId))
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to load notifications')
    } finally {
      setLoading(false)
    }
  }, [encryptedOutletId])

  useEffect(() => {
    void load()
  }, [load])

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return rows.filter((row) => {
      if (kind && row.kind !== kind) return false
      if (status === 'unread' && row.read) return false
      if (status === 'read' && !row.read) return false
      return (
        !needle ||
        row.title.toLowerCase().includes(needle) ||
        row.body.toLowerCase().includes(needle)
      )
    })
  }, [rows, kind, status, search])

  const currentPage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const pageRows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  function open(row: AppNotification) {
    if (!row.read) {
      markRead(row.id)
      setRows((prev) => prev.map((item) => (item.id === row.id ? { ...item, read: true } : item)))
    }
    if (row.link) navigate(row.link)
  }

  function handleMarkAll() {
    markAllRead()
    setRows((prev) => prev.map((item) => ({ ...item, read: true })))
  }

  return (
    <ReportsPageShell
      title="Notifications"
      activeItem="user-logs-notification"
      actions={
        <OutlineButton onClick={handleMarkAll}>
          <CheckCheck size={15} />
          Mark all read{unreadCount > 0 ? ` (${unreadCount})` : ''}
        </OutlineButton>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-card p-4">
          <label className="text-xs font-semibold text-muted">
            Type
            <select
              value={kind}
              onChange={(event) => {
                setKind(event.target.value)
                setPage(1)
              }}
              className={`${fieldClass} mt-1 block min-w-[150px]`}
            >
              <option value="">All types</option>
              {Object.entries(KIND_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-muted">
            Status
            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value)
                setPage(1)
              }}
              className={`${fieldClass} mt-1 block min-w-[150px]`}
            >
              <option value="">Read and unread</option>
              <option value="unread">Unread</option>
              <option value="read">Read</option>
            </select>
          </label>
          <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
            <Search
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
            />
            <input
              type="text"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setPage(1)
              }}
              placeholder="Search notifications"
              aria-label="Search notifications"
              className={`${fieldClass} w-full pl-9`}
            />
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-line bg-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm text-ink">
              <thead className="border-b border-line bg-page text-xs font-semibold uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-4 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Notification</th>
                  <th className="px-4 py-3">Message</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Open</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-16 text-center text-sm text-muted">
                      Loading…
                    </td>
                  </tr>
                ) : pageRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-16 text-center">
                      <span className="mx-auto mb-3 flex size-14 items-center justify-center rounded-full bg-page text-muted/60">
                        <Search size={28} strokeWidth={1.5} />
                      </span>
                      <p className="text-base font-bold text-ink">No Results Found.</p>
                      <p className="mt-1 text-xs text-muted">
                        {rows.length === 0
                          ? 'There are no notifications for this outlet yet.'
                          : 'No notification matches these filters.'}
                      </p>
                    </td>
                  </tr>
                ) : (
                  pageRows.map((row) => (
                    <tr
                      key={row.id}
                      className={`transition-colors hover:bg-page/50 ${row.read ? '' : 'bg-primary/5'}`}
                    >
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-ink">
                        {formatDateTime(row.created_at)}
                      </td>
                      <td className={`px-4 py-3 ${row.read ? 'text-ink' : 'font-semibold text-ink'}`}>
                        {row.title}
                      </td>
                      <td className="px-4 py-3 text-muted">{row.body || '—'}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${SEVERITY_STYLE[row.severity]}`}
                        >
                          {KIND_LABEL[row.kind]}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-muted">{row.read ? 'Read' : 'Unread'}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end">
                          {row.link ? (
                            <RowActionButton label="Open" onClick={() => open(row)}>
                              <ExternalLink size={16} />
                            </RowActionButton>
                          ) : !row.read ? (
                            <button
                              type="button"
                              onClick={() => open(row)}
                              className="text-xs font-medium text-primary hover:underline"
                            >
                              Mark read
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <PaginationControls
            totalRecords={filtered.length}
            currentPage={currentPage}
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
