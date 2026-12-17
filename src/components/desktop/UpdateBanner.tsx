import { useEffect, useRef, useState } from 'react'
import { GripVertical } from 'lucide-react'
import type { DesktopUpdate } from '../../types/desktop'
import { showToast } from '../../utils/toast'
import { UpdateProgress } from './UpdateProgress'

type Update = DesktopUpdate
const STEPS = ['fetch', 'apply', 'reopen']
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
/** Moves toward `target` at a visible pace (2% per 40 ms), so a tiny download still shows the bar filling. */
function useEased(target: number) {
  const [shown, setShown] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setShown((p) => (p < target ? Math.min(target, p + 2) : p)), 40)
    return () => clearInterval(t)
  }, [target])
  return shown
}

type Demo = { pct: number; phase: 'download' | 'ready' | 'apply' }
const demoDelay = (d: Demo) => (d.phase === 'apply' ? 2500 : 70)

export function UpdateBanner() {
  const [app, setApp] = useState<Update | null>(null)
  const [ui, setUi] = useState<Update | null>(null)
  const [hidden, setHidden] = useState(false)
  // Blocking window: opened by the Check for updates button, or by Restart now.
  const [modal, setModal] = useState(false)
  const [installing, setInstalling] = useState(false)
  const [pos, setPos] = useState<Pos | null>(readPos)
  const box = useRef<HTMLDivElement>(null)

  // "Preview update window" (profile popup): plays the card with fake progress, installs nothing.
  const [demo, setDemo] = useState<Demo | null>(null)
  useEffect(() => {
    const start = () => setDemo({ pct: 0, phase: 'download' })
    window.addEventListener('desktop:update-preview', start)
    return () => window.removeEventListener('desktop:update-preview', start)
  }, [])
  useEffect(() => {
    if (!demo || demo.phase === 'ready') return
    const t = setTimeout(
      () =>
        setDemo((d) => {
          if (!d) return d
          if (d.phase === 'apply') return null
          return d.pct >= 100 ? { pct: 100, phase: 'ready' } : { ...d, pct: d.pct + 1 }
        }),
      demoDelay(demo),
    )
    return () => clearTimeout(t)
  }, [demo])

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
    // Screens-only update: just reload the page (about a second). Full update: silent installer, then reopen.
    setTimeout(() => void (!app && ui ? window.desktop?.applyUiUpdate() : window.desktop?.installUpdate()), 150)
  }

  useEffect(() => {
    installRef.current = install
  })

  const raw = app ?? ui
  const eased = useEased(raw ? (raw.state === 'ready' ? 100 : (raw.percent ?? 0)) : 0)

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

  if (demo) {
    const downloading = demo.phase === 'download'
    const applying = demo.phase === 'apply'
    return (
      <UpdateProgress
        name="Rajubhai Billing"
        version="9.9.9"
        steps={STEPS}
        step={applying ? 1 : 0}
        value={applying ? null : demo.pct}
        message={applying ? 'Installing files, then reopening' : downloading ? 'Downloading the update' : 'Preview: nothing is installed'}
        detail={downloading || demo.phase === 'ready' ? `${((demo.pct / 100) * 85).toFixed(0)} MB of 85 MB · 6 MB/s` : ''}
      >
        {demo.phase === 'ready' ? (
          <>
            <button type="button" onClick={() => setDemo(null)} className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink hover:bg-page">
              Close preview
            </button>
            <button type="button" autoFocus onClick={() => setDemo({ pct: 100, phase: 'apply' })} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white">
              Restart now
            </button>
          </>
        ) : null}
      </UpdateProgress>
    )
  }

  // A full update wins: restarting installs it and brings the newest screens with it.
  const target = app ?? ui
  if (modal && target) {
    const screens = !app
    const downloading = (target.state === 'downloading' || eased < 100) && !installing
    const total = target.total || target.size
    const detail = screens
      ? ''
      : downloading
        ? target.transferred && target.total
          ? `${mb(target.transferred)} of ${mb(target.total)}${target.speed ? ` · ${mb(target.speed)}/s` : ''}${
              target.size && target.total < target.size * 0.9 ? ` (only the changed parts of the ${mb(target.size)} installer)` : ''
            }`
          : total
            ? `Update size: ${mb(total)}`
            : ''
        : target.size
          ? `Update size: ${mb(target.size)}`
          : ''
    return (
      <UpdateProgress
        name="Rajubhai Billing"
        version={target.version}
        steps={STEPS}
        step={installing ? 1 : 0}
        value={installing ? null : downloading ? eased : 100}
        message={
          installing
            ? screens
              ? 'Applying the new screens'
              : 'Installing files, then reopening'
            : downloading
              ? screens
                ? 'Downloading the new screens'
                : 'Downloading the update'
              : screens
                ? 'New screens are downloaded and ready'
                : `Update ${target.version ?? ''} is downloaded and ready`
        }
        detail={detail}
      >
        {!downloading && !installing ? (
          <>
            <button type="button" onClick={() => setModal(false)} className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink hover:bg-page">
              Later
            </button>
            <button type="button" autoFocus onClick={install} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white">
              {screens ? 'Apply now' : 'Restart now'}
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
