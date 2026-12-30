import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Loader2, X } from 'lucide-react'
import { useAuth } from '../../auth/AuthContext'
import { ApiError } from '../../services/apiClient'
import { importModifiersApi, type ModifierImportResult } from '../../services/menuService'
import { showToast } from '../../utils/toast'
import { invalidateMenuItems } from '../../state/menuItemsCache'

interface ImportModifiersModalProps {
  onClose: () => void
  onSaved: () => void
  initialItems?: File | null
}

type RowAction = ModifierImportResult['items'][number]['action']

/** Problems first, then what changes. */
const ORDER: RowAction[] = ['error', 'create', 'replace', 'update', 'unchanged']

const BADGE: Record<RowAction, { label: string; className: string }> = {
  error: { label: 'Skipped', className: 'bg-danger/10 text-danger' },
  create: { label: 'New item', className: 'bg-primary/10 text-primary' },
  replace: { label: 'Replaces', className: 'bg-danger/10 text-danger' },
  update: { label: 'Update', className: 'bg-page text-ink' },
  unchanged: { label: 'No change', className: 'bg-page text-muted' },
}

function errorText(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Import failed'
  const fields = error.errors && typeof error.errors === 'object' ? Object.values(error.errors).flat() : []
  return fields.length ? fields.join(' ') : error.message
}

/** Add-on groups and item variations / add-ons from CSV: preview, then import. */
export function ImportModifiersModal({ onClose, onSaved, initialItems = null }: ImportModifiersModalProps) {
  const { encryptedOutletId } = useAuth()
  const [addons, setAddons] = useState<File | null>(null)
  const [items, setItems] = useState<File | null>(initialItems)
  const [preview, setPreview] = useState<ModifierImportResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [busy, onClose])

  async function run(dryRun: boolean) {
    if (!encryptedOutletId) return
    setBusy(true)
    setError('')
    try {
      const result = await importModifiersApi(encryptedOutletId, { addons, items }, dryRun)
      if (dryRun) {
        setPreview(result)
        return
      }
      // Billing and the menu screens must not keep the old lists.
      invalidateMenuItems(encryptedOutletId)
      showToast('Add-ons and variations imported')
      onSaved()
      onClose()
    } catch (caught) {
      setError(errorText(caught))
    } finally {
      setBusy(false)
    }
  }

  function filePicker(label: string, hint: string, onPick: (file: File | null) => void) {
    return (
      <label className="block text-sm font-semibold text-ink">
        {label}
        <span className="mt-0.5 block text-xs font-normal text-muted">{hint}</span>
        <input
          type="file"
          accept=".csv,.xlsx"
          disabled={busy}
          onChange={(event) => {
            onPick(event.target.files?.[0] ?? null)
            // A preview only stands for the files it was made from.
            setPreview(null)
            setError('')
          }}
          className="mt-2 block w-full text-sm font-normal text-muted file:mr-3 file:cursor-pointer file:rounded-md file:border file:border-line file:bg-card file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-ink"
        />
      </label>
    )
  }

  const summary = preview?.summary

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close"
        disabled={busy}
        className="absolute inset-0 cursor-pointer bg-ink/40"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-modifiers-title"
        className="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-line bg-card shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 id="import-modifiers-title" className="text-base font-semibold text-ink">
            Import add-ons &amp; variations
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close"
            data-tooltip="Close"
            className="inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-page hover:text-ink"
          >
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-auto px-5 py-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {filePicker('Add-ons file', 'One row per add-on (.csv or .xlsx)', setAddons)}
            {filePicker(
              'Items file',
              initialItems && items === initialItems
                ? `Selected: ${initialItems.name}`
                : 'One row per item, with its variations (.csv or .xlsx)',
              setItems,
            )}
          </div>

          {error ? <p className="rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p> : null}

          {preview && summary ? (
            <>
              <div className="rounded-lg border border-line bg-page px-4 py-3 text-sm text-ink">
                <p>
                  Items: <strong>{summary.items_created}</strong> new,{' '}
                  <strong>{summary.items_updated}</strong> updated, {summary.items_unchanged} unchanged,{' '}
                  {summary.items_failed} skipped
                </p>
                {summary.items_replaced > 0 ? (
                  <p className="mt-1 font-medium text-danger">
                    {summary.items_replaced} separate items will be removed and replaced by one item each.
                  </p>
                ) : null}
                <p className="mt-1">
                  Add-on groups: {summary.groups_created} new, {summary.groups_updated} updated · Add-ons:{' '}
                  {summary.addons_created} new, {summary.addons_updated} updated · Variations:{' '}
                  {summary.variations_created} new
                </p>
                {summary.items_created > 0 ? (
                  <p className="mt-1 text-xs text-muted">
                    Check the new items: a name spelled differently from yours is added as a second item.
                  </p>
                ) : null}
              </div>

              {preview.errors.map((message) => (
                <p key={message} className="text-xs text-danger">
                  {message}
                </p>
              ))}

              {preview.items.length > 0 ? (
                <ul className="divide-y divide-line rounded-lg border border-line">
                  {[...preview.items]
                    .sort((a, b) => ORDER.indexOf(a.action) - ORDER.indexOf(b.action))
                    .map((row, index) => (
                      <li key={`${row.name}-${index}`} className="flex items-start gap-3 px-3 py-2">
                        <span
                          className={`shrink-0 rounded px-2 py-0.5 text-[11px] font-semibold ${BADGE[row.action].className}`}
                        >
                          {BADGE[row.action].label}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-medium text-ink">{row.name}</span>
                          <span className="block text-xs text-muted">{row.message ?? row.detail}</span>
                        </span>
                      </li>
                    ))}
                </ul>
              ) : null}
            </>
          ) : null}
        </div>

        <div className="flex justify-end gap-2 border-t border-line px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="h-9 rounded-lg border border-line bg-card px-4 text-sm font-medium text-ink hover:border-primary"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy || (!addons && !items)}
            onClick={() => void run(!preview)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-50"
          >
            {busy ? <Loader2 size={14} className="animate-spin" /> : null}
            {preview ? 'Import' : 'Preview'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
