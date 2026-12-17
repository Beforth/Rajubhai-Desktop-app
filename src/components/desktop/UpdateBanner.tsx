import { useEffect, useRef, useState } from 'react'
import { GripVertical } from 'lucide-react'
import type { DesktopUpdate } from '../../types/desktop'
import { showToast } from '../../utils/toast'
import { UpdateProgress } from './UpdateProgress'

type Update = DesktopUpdate
const STEPS = ['Download', 'Install', 'Reopen']
const mb = (bytes?: number) => (bytes ? `${(bytes / 1048576).toFixed(bytes < 10485760 ? 1 : 0)} MB` : '')
type Pos = { x: number; y: number }

const POS_KEY = 'rajubhai.updateBanner.pos'
const readPos = (): Pos | null => {
  try {
    const p = JSON.parse(localStorage.getItem(POS_KEY) ?? 'null') as Pos | null
    return p && Number.isFinite(p.x) && Number.isFinite(p.y) ? p : null
  } catch {
    return null
  }
}
const clamp = (p: Pos, w: number, h: number): Pos => ({
  x: Math.max(0, Math.min(p.x, window.innerWidth - w)),
  y: Math.max(0, Math.min(p.y, window.innerHeight - h)),
})

/**
 * Note for updates. Two kinds: a full app update (restart installs it) and a screens-only update
 * (reload applies it, nothing is reinstalled). The cashier picks the moment, and can drag the note
 * anywhere on screen (the spot is remembered).
 */
export function UpdateBanner() {
  const [app, setApp] = useState<Update | null>(null)
  const [ui, setUi] = useState<Update | null>(null)
  const [hidden, setHidden] = useState(false)
  // Blocking window: opened by the Check for updates button, or by Restart now.
  const [modal, setModal] = useState(false)
  const [installing, setInstalling] = useState(false)
  const [pos, setPos] = useState<Pos | null>(readPos)
  const box = useRef<HTMLDivElement>(null)

  const modalRef = useRef(false)
  useEffect(() => {
    modalRef.current = modal
  }, [modal])
  const seen = useRef(new Set<string>())
  const installRef = useRef<() => void>(() => {})

  // Tell the cashier once when an update is found and once when it is ready (not while the update window is already open).
  function announce(u: Update) {
    const key = `${u.kind ?? 'app'}:${u.state}:${u.version}`
    if (!u.version || seen.current.has(key) || modalRef.current) return
    seen.current.add(key)
    const isUi = u.kind === 'ui'
    if (u.state === 'downloading') {
      showToast(isUi ? `New screens ${u.version} found` : `Update ${u.version} found`, 'Downloading in the background.', 'info')
      return
    }
    showToast(
      isUi ? `New screens ${u.version} are ready` : `Update ${u.version} is ready`,
      isUi ? 'Reload to see the changes.' : 'Restarting takes a few seconds, then log in again.',
      'success',
      undefined,
      undefined,
      {
        sticky: true,
        actions: [
          {
            label: isUi ? 'Reload now' : 'Restart now',
            onClick: () => {
              if (isUi) void window.desktop?.applyUiUpdate()
              else window.dispatchEvent(new Event('desktop:update-install'))
            },
          },
          { label: 'Later', secondary: true },
        ],
      },
    )
  }

  useEffect(
    () =>
      window.desktop?.onUpdate((u) => {
        if (u.open) {
          setModal(true) // a Windows notification was clicked
          return
        }
        announce(u)
        if (u.kind === 'ui') setUi(u)
        else setApp(u)
      }),
    // announce only reads refs, so the first copy is fine
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  useEffect(() => {
    const open = () => setModal(true)
    const go = () => installRef.current()
    window.addEventListener('desktop:update-modal', open)
    window.addEventListener('desktop:update-install', go)
    return () => {
      window.removeEventListener('desktop:update-modal', open)
      window.removeEventListener('desktop:update-install', go)
    }
  }, [])

  // Replace the files and reopen. The window is already blocking, so give it a moment to paint first.
  function install() {
    setModal(true)
    setInstalling(true)
    setTimeout(() => void window.desktop?.installUpdate(), 600)
  }

  useEffect(() => {
    installRef.current = install
  })

  // A smaller window must not leave the note off-screen.
  useEffect(() => {
    const keep = () => setPos((p) => (p && box.current ? clamp(p, box.current.offsetWidth, box.current.offsetHeight) : p))
    window.addEventListener('resize', keep)
    return () => window.removeEventListener('resize', keep)
  }, [])

  function startDrag(e: React.PointerEvent) {
    if (!box.current || (e.target as HTMLElement).closest('button')) return
    const rect = box.current.getBoundingClientRect()
    const dx = e.clientX - rect.left
    const dy = e.clientY - rect.top
    let last: Pos = { x: rect.left, y: rect.top }
    const move = (ev: PointerEvent) => {
      last = clamp({ x: ev.clientX - dx, y: ev.clientY - dy }, rect.width, rect.height)
      setPos(last)
    }
    const stop = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', stop)
      localStorage.setItem(POS_KEY, JSON.stringify(last))
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop)
    e.preventDefault()
  }

  // A full update wins: restarting installs it and brings the newest screens with it.
  if (modal && app) {
    const downloading = app.state === 'downloading' && !installing
    const total = app.total || app.size
    const detail = downloading
      ? app.transferred && app.total
        ? `${mb(app.transferred)} of ${mb(app.total)}${app.speed ? ` · ${mb(app.speed)}/s` : ''}${
            app.size && app.total < app.size * 0.9 ? ` (only the changed parts of the ${mb(app.size)} installer)` : ''
          }`
        : total
          ? `Update size: ${mb(total)}`
          : ''
      : app.size
        ? `Update size: ${mb(app.size)}`
        : ''
    return (
      <UpdateProgress
        name="Rajubhai Billing"
        version={app.version}
        steps={STEPS}
        step={installing ? 1 : downloading ? 0 : 1}
        value={downloading ? (app.percent ?? 0) : installing ? null : 100}
        message={
          installing
            ? 'Installing files, the app will reopen by itself'
            : downloading
              ? 'Downloading the update'
              : `Update ${app.version ?? ''} is downloaded and ready`
        }
        detail={detail}
      >
        {!downloading && !installing ? (
          <>
            <button type="button" onClick={() => setModal(false)} className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink hover:bg-page">
              Later
            </button>
            <button type="button" autoFocus onClick={install} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white">
              Restart now
            </button>
          </>
        ) : null}
      </UpdateProgress>
    )
  }

  const update = app ?? ui
  if (!update || (hidden && update.state === 'ready')) return null
  const isUi = update.kind === 'ui' && !app
  return (
    <div
      ref={box}
      onPointerDown={startDrag}
      style={pos ? { left: pos.x, top: pos.y } : { right: 12, bottom: 12 }}
      className="fixed z-[80] flex cursor-grab touch-none select-none items-center gap-2 rounded-xl border border-line bg-card py-2 pl-1.5 pr-3 text-sm shadow-lg active:cursor-grabbing print:hidden"
    >
      <GripVertical size={16} className="shrink-0 text-muted" aria-hidden />
      {update.state === 'downloading' ? (
        <div className="w-56">
          <div className="flex justify-between text-ink">
            <span>Downloading update{update.version ? ` ${update.version}` : ''}</span>
            <span className="font-semibold">{update.percent ?? 0}%</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-page">
            <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${update.percent ?? 0}%` }} />
          </div>
        </div>
      ) : (
        <>
          <span className="text-ink">
            {isUi ? `New screens ${update.version} are ready.` : `Update ${update.version} is ready.`}
          </span>
          <button
            type="button"
            onClick={() => (isUi ? void window.desktop?.applyUiUpdate() : install())}
            className="cursor-pointer rounded-lg bg-primary px-3 py-1 font-semibold text-white"
          >
            {isUi ? 'Reload now' : 'Restart now'}
          </button>
          <button type="button" onClick={() => setHidden(true)} className="cursor-pointer text-muted">
            Later
          </button>
        </>
      )}
    </div>
  )
}
