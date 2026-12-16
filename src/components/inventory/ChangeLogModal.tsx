import { useCallback, useEffect, useId } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

import { useAuth } from '../../auth/AuthContext'
import { listInventoryChangeLogsApi } from '../../services/inventoryService'
import { useReport } from '../../utils/useReport'
import { ReportTable } from './ReportTable'

interface ChangeLogModalProps {
  kind: 'raw-materials' | 'recipes'
  /** The record whose history is shown; null keeps the panel closed. */
  record: { id: string; name: string } | null
  onClose: () => void
}

const describe = (values: Record<string, string>) =>
  Object.entries(values)
    .map(([field, value]) => `${field}: ${value || '—'}`)
    .join('; ') || '—'

export function ChangeLogModal({ kind, record, onClose }: ChangeLogModalProps) {
  const titleId = useId()
  const { encryptedOutletId } = useAuth()
  const open = Boolean(record)
  const id = record?.id
  const load = useCallback(
    () =>
      id && encryptedOutletId
        ? listInventoryChangeLogsApi(encryptedOutletId, kind, id)
        : null,
    [id, kind, encryptedOutletId],
  )
  const { data, loading } = useReport(load)

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previous
    }
  }, [open, onClose])

  if (!record) return null

  return createPortal(
    <div className="fixed inset-0 z-50">
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 cursor-pointer bg-ink/40"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="absolute inset-y-0 right-0 flex w-full max-w-3xl flex-col shadow-2xl [background-color:var(--color-card)]"
      >
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-line px-5">
          <h2 id={titleId} className="text-base font-semibold text-ink">
            Modification Log — {record.name}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            data-tooltip="Close"
            className="rounded-md p-1.5 text-muted hover:bg-page hover:text-ink"
          >
            <X size={18} />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-auto p-4">
          <ReportTable
            headers={[
              'Date And Time',
              'Before Modification',
              'After Modification',
              'User Details',
            ]}
            rows={(data?.results ?? []).map((log) => [
              new Date(log.created_at).toLocaleString(),
              describe(log.before),
              describe(log.after),
              `${log.user_name} (IP ${log.ip_address || '—'})`,
            ])}
            emptyText={loading ? 'Loading…' : 'No Record Found'}
          />
          {data && data.count > data.results.length ? (
            <p className="mt-3 text-xs text-muted">
              Showing the latest {data.results.length} of {data.count} changes.
            </p>
          ) : null}
        </div>
      </aside>
    </div>,
    document.body,
  )
}
