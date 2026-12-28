import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { CloudOff, RefreshCw, Trash2 } from 'lucide-react'
import { outbox, type OutboxEntry } from '../../offline/store'
import { refreshCounts, useOfflineStatus } from '../../offline/status'
import { probeNow } from '../../offline/connectivity'
import { retryFailed, runSync } from '../../offline/sync'
import { clamp, readPos, type Pos } from '../../desktop/floatingPos'

const POS_KEY = 'rajubhai.offlineBadge.pos'

/**
 * Small badge, bottom-left until dragged elsewhere: shows when the server cannot be reached or bills
 * are waiting to upload. Open it to see what is queued, upload now, retry what the server refused, or
 * discard it.
 */
export function OfflineStatus() {
  const status = useOfflineStatus()
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState<OutboxEntry[]>([])
  const [pos, setPos] = useState<Pos | null>(() => readPos(POS_KEY))
  const box = useRef<HTMLDivElement>(null)
  const drag = useRef<{ startX: number; startY: number; dx: number; dy: number; moved: boolean } | null>(null)

  useEffect(() => {
    if (!open) return
    void outbox.list().then(setRows)
  }, [open, status.pending, status.failed])

  useEffect(() => {
    if (pos) localStorage.setItem(POS_KEY, JSON.stringify(pos))
  }, [pos])

  const label = !status.online
    ? `Offline${status.pending ? ` · ${status.pending} waiting` : ''}`
    : status.syncing
      ? 'Uploading…'
      : status.failed
        ? `${status.failed} need attention`
        : `${status.pending} waiting to upload`
  const tone = !status.online ? 'bg-amber-500' : status.failed ? 'bg-red-600' : 'bg-primary'

  // A smaller window or a longer label must not leave the badge off-screen.
  useLayoutEffect(() => {
    const keep = () => {
      const el = box.current
      if (el) setPos((p) => p && clamp(p, el.offsetWidth, el.offsetHeight))
    }
    keep()
    window.addEventListener('resize', keep)
    return () => window.removeEventListener('resize', keep)
  }, [label])

  function onPointerDown(e: PointerEvent<HTMLButtonElement>) {
    if (e.button !== 0 || !box.current) return
    const rect = box.current.getBoundingClientRect()
    drag.current = { startX: e.clientX, startY: e.clientY, dx: e.clientX - rect.left, dy: e.clientY - rect.top, moved: false }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  function onPointerMove(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current
    const el = box.current
    if (!d || !el || !e.currentTarget.hasPointerCapture(e.pointerId)) return
    // A few pixels of shake is still a click, not a drag.
    if (!d.moved && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 5) return
    d.moved = true
    setPos(clamp({ x: e.clientX - d.dx, y: e.clientY - d.dy }, el.offsetWidth, el.offsetHeight))
  }

  function onClick() {
    const dragged = drag.current?.moved
    drag.current = null
    if (!dragged) setOpen((value) => !value)
  }

  if (status.online && status.pending === 0 && status.failed === 0 && !status.syncing) return null

  // The panel opens towards the middle of the window, wherever the badge sits.
  const below = !!pos && pos.y < window.innerHeight / 2
  const fromRight = !!pos && pos.x > window.innerWidth / 2

  return (
    <div
      ref={box}
      className="fixed z-[80] print:hidden"
      style={pos ? { left: pos.x, top: pos.y } : { left: 12, bottom: 12 }}
    >
      {open ? (
        <div
          className={`absolute w-80 rounded-xl border border-line bg-card p-3 shadow-lg ${below ? 'top-full mt-2' : 'bottom-full mb-2'} ${fromRight ? 'right-0' : 'left-0'}`}
        >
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
        onClick={onClick}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        className={`flex h-8 cursor-grab touch-none select-none items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-semibold text-white shadow active:cursor-grabbing ${tone}`}
      >
        <CloudOff size={14} />
        {label}
      </button>
    </div>
  )
}
