import { useEffect, useRef, useState } from 'react'
import { GripVertical } from 'lucide-react'
import type { DesktopUpdate } from '../../types/desktop'
import { useAuth } from '../../auth/AuthContext'
import { setUpdatePending } from '../../desktop/updateStore'
import { showToast } from '../../utils/toast'
import { UpdateProgress } from './UpdateProgress'

type Update = DesktopUpdate
type Pos = { x: number; y: number }
type Demo = { pct: number; phase: 'download' | 'ready' | 'apply' }

const NAME = 'Rajubhai Billing'
const mb = (bytes?: number) => (bytes ? `${(bytes / 1048576).toFixed(bytes < 10485760 ? 1 : 0)} MB` : '')
const demoDelay = (d: Demo) => (d.phase === 'apply' ? 2500 : 70)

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

/** Moves toward `target` at a visible pace (2% per 40 ms), so a tiny download still shows the bar filling. */
function useEased(target: number) {
  const [shown, setShown] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setShown((p) => (p < target ? Math.min(target, p + 2) : p)), 40)
    return () => clearInterval(t)
  }, [target])
  return shown
}

const btnLight = 'rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink hover:bg-page'
const btnMain = 'rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white'

/**
 * The whole update experience.
 *  - Found: a toast "Update now / Update later" (a Windows notification too when the app is behind).
 *  - Update now: a window with the download progress and a Minimize button. Minimized, a small
 *    draggable chip keeps showing the progress.
 *  - Downloaded: the window asks "Install now / Install later". Later leaves the cloud icon with a dot;
 *    an update that was downloaded installs by itself when the app is closed.
 *  - Screens-only updates (about 1 MB) download by themselves and ask "Apply now / Later".
 */
export function UpdateBanner() {
  const [app, setApp] = useState<Update | null>(null)
  const [ui, setUi] = useState<Update | null>(null)
  const [modal, setModal] = useState(false)
  const [installing, setInstalling] = useState(false)
  const [pos, setPos] = useState<Pos | null>(readPos)
  const box = useRef<HTMLDivElement>(null)
  const modalRef = useRef(false)
  const seen = useRef(new Set<string>())
  const actions = useRef({ download: () => {}, install: () => {} })
  // Nothing about updates shows before sign-in; what arrives meanwhile is kept and shown after it.
  const { isAuthenticated } = useAuth()
  const signedIn = useRef(isAuthenticated)

  useEffect(() => {
    modalRef.current = modal
  }, [modal])

  // The cloud icon in the header shows a dot while an update is waiting.
  useEffect(() => {
    setUpdatePending(!!app || ui?.state === 'ready')
  }, [app, ui])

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

  // Toasts, once per found update / ready screens update, and not while the window is open.
  function announce(u: Update) {
    const key = `${u.kind ?? 'app'}:${u.state}:${u.version}`
    if (!signedIn.current || !u.version || seen.current.has(key) || modalRef.current) return
    if (u.kind === 'ui' ? u.state !== 'ready' : u.state !== 'available') return
    seen.current.add(key)
    if (u.kind === 'ui') {
      showToast(`New screens ${u.version} are ready`, 'Apply them to see the changes. It takes a second.', 'success', undefined, undefined, {
        sticky: true,
        update: true,
        actions: [
          { label: 'Apply now', onClick: () => void window.desktop?.applyUiUpdate() },
          { label: 'Later', secondary: true },
        ],
      })
      return
    }
    showToast(
      `Update ${u.version} is available`,
      !u.size ? 'A newer version is ready to download.' : u.fast ? `${mb(u.size)} update. The app reopens in a few seconds.` : `Update size: up to ${mb(u.size)}, usually much less (only the changed parts download).`, 'info', undefined, undefined, {
      sticky: true,
      update: true,
      actions: [
        { label: 'Update now', onClick: () => void window.dispatchEvent(new Event('desktop:update-download')) },
        { label: 'Update later', secondary: true },
      ],
    })
  }

  useEffect(
    () =>
      window.desktop?.onUpdate((u) => {
        if (u.open) {
          setModal(true) // a Windows notification was clicked
          return
        }
        announce(u)
        if (u.kind === 'ui') {
          setUi(u)
          return
        }
        if (u.state === 'error') {
          if (signedIn.current) showToast('Update failed', u.message || 'Check the internet connection, then try again.', 'danger')
          setInstalling(false)
          setModal(false)
          setApp((p) => (p ? { ...p, state: 'available', percent: 0 } : p))
          return
        }
        setApp((p) => (p && p.version === u.version && u.state === 'available' && p.state !== 'available' ? p : { ...p, ...u }))
        if (u.state === 'ready') setModal(true) // ask: Install now / Install later
      }),
    // announce only reads refs, so the first copy is fine
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  useEffect(() => {
    signedIn.current = isAuthenticated
    if (!isAuthenticated) return
    if (app) announce(app)
    if (ui) announce(ui)
    // Only signing in should re-announce.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated])

  // Start the download of the update that was found.
  function download() {
    setApp((p) => (p ? { ...p, state: 'downloading', percent: 0, transferred: 0 } : p))
    setModal(true)
    void window.desktop?.downloadUpdate()
  }

  // Replace the files and reopen (screens-only: reload the page). The window is already
  // blocking, so give it a moment to paint first.
  function install() {
    setModal(true)
    setInstalling(true)
    setTimeout(() => void (!app && ui ? window.desktop?.applyUiUpdate() : window.desktop?.installUpdate()), 150)
  }

  useEffect(() => {
    actions.current = { download, install }
  })
  useEffect(() => {
    const open = () => setModal(true)
    const go = () => actions.current.install()
    const dl = () => actions.current.download()
    window.addEventListener('desktop:update-modal', open)
    window.addEventListener('desktop:update-install', go)
    window.addEventListener('desktop:update-download', dl)
    return () => {
      window.removeEventListener('desktop:update-modal', open)
      window.removeEventListener('desktop:update-install', go)
      window.removeEventListener('desktop:update-download', dl)
    }
  }, [])

  const raw = app ?? ui
  const eased = useEased(raw ? (raw.state === 'ready' ? 100 : (raw.percent ?? 0)) : 0)

  // A smaller window must not leave the chip off-screen.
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

  if (!isAuthenticated) return null

  if (demo) {
    const downloading = demo.phase === 'download'
    const applying = demo.phase === 'apply'
    return (
      <UpdateProgress
        name={NAME}
        version="9.9.9"
        value={applying ? null : demo.pct}
        message={applying ? 'Installing files, then reopening' : downloading ? 'Downloading the update' : 'Preview: nothing is installed'}
        detail={downloading || demo.phase === 'ready' ? `${((demo.pct / 100) * 85).toFixed(0)} MB of 85 MB · 6 MB/s` : ''}
      >
        {downloading ? (
          <button type="button" onClick={() => setDemo(null)} className={btnLight}>
            Minimize
          </button>
        ) : null}
        {demo.phase === 'ready' ? (
          <>
            <button type="button" onClick={() => setDemo(null)} className={btnLight}>
              Install later
            </button>
            <button type="button" autoFocus onClick={() => setDemo({ pct: 100, phase: 'apply' })} className={btnMain}>
              Install now
            </button>
          </>
        ) : null}
      </UpdateProgress>
    )
  }

  // A full update wins: installing it brings the newest screens with it.
  const target = app ?? ui
  if (modal && target) {
    const screens = !app
    const phase: 'installing' | 'available' | 'downloading' | 'ready' = installing
      ? 'installing'
      : target.state === 'available'
        ? 'available'
        : target.state === 'downloading' || eased < 100
          ? 'downloading'
          : 'ready'
    const sizeLine = target.size ? `Update size: ${target.fast ? '' : 'up to '}${mb(target.size)}` : ''
    const detail = screens
      ? ''
      : phase === 'downloading' && target.transferred && target.total
        ? `${mb(target.transferred)} of ${mb(target.total)}${target.speed ? ` · ${mb(target.speed)}/s` : ''}${
            target.size && target.total < target.size * 0.9 ? ` (only the changed parts of the ${mb(target.size)} update)` : ''
          }`
        : sizeLine
    const message = {
      installing: screens ? 'Applying the new screens' : 'Installing files, then reopening',
      available: `Update ${target.version ?? ''} is available`,
      downloading: screens ? 'Downloading the new screens' : 'Downloading the update',
      ready: screens ? 'New screens are downloaded and ready' : `Update ${target.version ?? ''} is downloaded and ready`,
    }[phase]
    return (
      <UpdateProgress
        name={NAME}
        version={target.version}
        value={phase === 'installing' ? null : phase === 'available' ? 0 : phase === 'downloading' ? eased : 100}
        message={message}
        detail={detail}
      >
        {phase === 'downloading' ? (
          <button type="button" onClick={() => setModal(false)} className={btnLight}>
            Minimize
          </button>
        ) : null}
        {phase === 'available' ? (
          <>
            <button type="button" onClick={() => setModal(false)} className={btnLight}>
              Update later
            </button>
            <button type="button" autoFocus onClick={download} className={btnMain}>
              Update now
            </button>
          </>
        ) : null}
        {phase === 'ready' ? (
          <>
            <button type="button" onClick={() => setModal(false)} className={btnLight}>
              {screens ? 'Later' : 'Install later'}
            </button>
            <button type="button" autoFocus onClick={install} className={btnMain}>
              {screens ? 'Apply now' : 'Install now'}
            </button>
          </>
        ) : null}
      </UpdateProgress>
    )
  }

  // Minimized: a small draggable chip keeps showing the download progress.
  if (app?.state === 'downloading' && !installing) {
    return (
      <div
        ref={box}
        onPointerDown={startDrag}
        style={pos ? { left: pos.x, top: pos.y } : { right: 12, bottom: 12 }}
        className="fixed z-[80] flex cursor-grab touch-none select-none items-center gap-2 rounded-xl border border-line bg-card py-2 pl-1.5 pr-3 text-sm shadow-lg active:cursor-grabbing print:hidden"
      >
        <GripVertical size={16} className="shrink-0 text-muted" aria-hidden />
        <div className="w-52">
          <div className="flex justify-between text-ink">
            <span>Downloading update {app.version}</span>
            <span className="font-semibold">{eased}%</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-page">
            <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${eased}%` }} />
          </div>
        </div>
        <button type="button" onClick={() => setModal(true)} className="cursor-pointer text-sm font-semibold text-primary">
          Show
        </button>
      </div>
    )
  }

  return null
}
