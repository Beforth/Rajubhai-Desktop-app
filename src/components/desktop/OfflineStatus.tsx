import { useEffect, useState } from 'react'
import { CloudOff, RefreshCw, Trash2 } from 'lucide-react'
import { outbox, type OutboxEntry } from '../../offline/store'
import { refreshCounts, useOfflineStatus } from '../../offline/status'
import { probeNow } from '../../offline/connectivity'
import { retryFailed, runSync } from '../../offline/sync'

/**
 * Small badge, bottom-left: shows when the server cannot be reached or bills are waiting to upload.
 * Open it to see what is queued, upload now, retry what the server refused, or discard it.
 */
export function OfflineStatus() {
  const status = useOfflineStatus()
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState<OutboxEntry[]>([])

  useEffect(() => {
    if (!open) return
    void outbox.list().then(setRows)
  }, [open, status.pending, status.failed])

  if (status.online && status.pending === 0 && status.failed === 0 && !status.syncing) return null

  const label = !status.online
    ? `Offline${status.pending ? ` · ${status.pending} waiting` : ''}`
    : status.syncing
      ? 'Uploading…'
      : status.failed
        ? `${status.failed} need attention`
        : `${status.pending} waiting to upload`
  const tone = !status.online ? 'bg-amber-500' : status.failed ? 'bg-red-600' : 'bg-primary'

  return (
    <div className="fixed bottom-3 left-3 z-[80] print:hidden">
      {open ? (
        <div className="mb-2 w-80 rounded-xl border border-line bg-card p-3 shadow-lg">
          <p className="text-sm font-semibold text-ink">
            {status.online ? 'Connected' : 'No connection to the server'}
          </p>
          <p className="mt-0.5 text-xs text-muted">
            {status.online
              ? 'Bills made offline upload by themselves.'
              : 'Billing, KOTs and printing keep working. Everything uploads when the connection is back.'}
          </p>
          {status.needsLogin ? (
            <p className="mt-2 rounded-md bg-amber-50 p-2 text-xs text-amber-800">
              The saved login has expired. Sign in again and the upload carries on.
            </p>
          ) : null}
          <ul className="mt-2 max-h-56 space-y-1 overflow-auto">
            {rows.length === 0 ? <li className="text-xs text-muted">Nothing is waiting.</li> : null}
            {rows.map((row) => (
              <li key={row.id} className="flex items-start gap-2 rounded-md bg-page px-2 py-1.5 text-xs">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-ink">{row.label}</span>
                  {row.state === 'failed' ? <span className="block text-red-600">{row.error}</span> : null}
                </span>
                {row.state === 'failed' ? (
                  <button
                    type="button"
                    aria-label={`Discard ${row.label}`}
                    data-tooltip="Discard"
                    className="text-muted hover:text-red-600"
                    onClick={() => void outbox.remove(row.id).then(refreshCounts)}
                  >
                    <Trash2 size={14} />
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-white"
              onClick={() => void probeNow().then((up) => (up ? runSync() : undefined))}
            >
              <RefreshCw size={13} />
              Upload now
            </button>
            {status.failed ? (
              <button
                type="button"
                className="inline-flex h-8 flex-1 items-center justify-center rounded-lg border border-line px-3 text-xs font-medium text-ink"
                onClick={() => void retryFailed()}
              >
                Retry failed
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-white shadow ${tone}`}
      >
        <CloudOff size={14} />
        {label}
      </button>
    </div>
  )
}
