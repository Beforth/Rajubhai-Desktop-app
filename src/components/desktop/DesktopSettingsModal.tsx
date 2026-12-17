import { useEffect, useId, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import type { DesktopPrinter, PrintJob } from '../../types/desktop'
import { showToast } from '../../utils/toast'

const JOBS: Array<{ job: PrintJob; label: string; hint: string }> = [
  { job: 'bill', label: 'Bill printer', hint: 'Customer bills and receipts' },
  { job: 'kot', label: 'KOT printer', hint: 'Kitchen order tickets' },
  { job: 'report', label: 'Report printer', hint: 'Day end, expenses and other reports' },
]

const primaryBtn =
  'inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-50'
const plainBtn =
  'inline-flex h-9 items-center rounded-lg border border-line bg-card px-3 text-sm font-medium text-ink hover:bg-page disabled:opacity-50'
const field =
  'mt-1 h-10 w-full rounded-lg border border-line bg-card px-3 text-sm text-ink outline-none focus:border-primary'

/**
 * Desktop app only. `server` (Operations → Server Address, Super Admin only) edits the POS server address; `printers`
 * (Operations → Bill / KOT Print) picks which Windows printer prints each job.
 */
export function DesktopSettingsModal({
  mode,
  onClose,
}: {
  mode: 'server' | 'printers'
  onClose: () => void
}) {
  const desktop = window.desktop
  const titleId = useId()
  const [apiUrl, setApiUrl] = useState('')
  const [printers, setPrinters] = useState<DesktopPrinter[]>([])
  const [chosen, setChosen] = useState<Record<PrintJob, string>>({ bill: '', kot: '', report: '' })
  const [shift, setShift] = useState(0)
  const [loaded, setLoaded] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    if (!desktop) return
    void Promise.all([desktop.getSettings(), desktop.listPrinters()]).then(([settings, list]) => {
      setApiUrl(settings.apiUrl)
      setChosen(settings.printers)
      setShift(settings.leftShiftMm)
      setPrinters(list)
      setLoaded(true)
    })
  }, [desktop])

  if (!desktop) return null

  async function save() {
    if (!desktop) return
    setSaving(true)
    try {
      const previous = (await desktop.getSettings()).apiUrl
      let url = previous
      if (mode === 'server') {
        url = apiUrl.trim()
        if (!/^https?:\/\/\S+$/i.test(url)) {
          showToast('Enter the server address, for example http://192.168.1.10:8000')
          return
        }
      }
      const saved = await desktop.saveSettings(
        mode === 'server' ? { apiUrl: url } : { printers: chosen, leftShiftMm: shift },
      )
      showToast('Settings saved')
      // A new server address is read once at start-up, so reload to use it.
      if (saved.apiUrl !== previous) window.location.reload()
      else onClose()
    } finally {
      setSaving(false)
    }
  }

  async function test(job: PrintJob) {
    if (!desktop) return
    // Save the choice first so the test uses the printer shown on screen.
    await desktop.saveSettings({ printers: chosen })
    const result = await desktop.testPrint(job)
    if (result.ok) showToast('Test page sent to the printer')
    else showToast('Could not print', result.reason || 'Check the printer is on and installed', 'error')
  }

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="max-h-full w-full max-w-lg overflow-y-auto rounded-xl bg-card p-5 shadow-xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 id={titleId} className="text-base font-bold text-ink">
            {mode === 'server' ? 'Server address' : 'Desktop printing'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            data-tooltip="Close"
            className="inline-flex size-8 items-center justify-center rounded-lg text-muted hover:bg-page hover:text-ink"
          >
            <X size={16} />
          </button>
        </div>

        {mode === 'server' ? (
        <label className="block text-xs font-medium text-muted">
          POS server address
          <input
            value={apiUrl}
            onChange={(e) => setApiUrl(e.target.value)}
            placeholder="http://192.168.1.10:8000"
            className={field}
          />
        </label>
        ) : (
        <>
        <p className="mb-2 text-xs text-muted">
          Bills and KOTs print straight to these printers with no print window. Leave a job on
          “Windows default” to use the default printer.
        </p>
        <div className="space-y-3">
          {JOBS.map(({ job, label, hint }) => (
            <div key={job}>
              <div className="text-xs font-medium text-muted">
                {label} <span className="font-normal">· {hint}</span>
              </div>
              <div className="mt-1 flex gap-2">
                <select
                  value={chosen[job]}
                  onChange={(e) => setChosen((c) => ({ ...c, [job]: e.target.value }))}
                  disabled={!loaded}
                  aria-label={label}
                  className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-card px-3 text-sm text-ink outline-none focus:border-primary"
                >
                  <option value="">Windows default</option>
                  {printers.map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.displayName || p.name}
                    </option>
                  ))}
                </select>
                <button type="button" onClick={() => void test(job)} className={plainBtn}>
                  Test print
                </button>
              </div>
            </div>
          ))}
        </div>
        <label className="mt-4 block text-xs font-medium text-muted">
          Move bill and KOT print left (mm)
          <span className="font-normal"> · raise it if there is too much blank space on the left</span>
          <input
            type="number"
            min={0}
            max={30}
            step={1}
            inputMode="numeric"
            value={shift}
            onChange={(e) => setShift(Math.min(30, Math.max(0, Number(e.target.value) || 0)))}
            className={field}
          />
        </label>
        </>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className={plainBtn}>
            Cancel
          </button>
          <button type="button" onClick={() => void save()} disabled={saving} className={primaryBtn}>
            Save
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
