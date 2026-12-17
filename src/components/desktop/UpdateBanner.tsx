import { useEffect, useRef, useState } from 'react'
import { GripVertical } from 'lucide-react'

type Update = { kind?: 'ui'; state: 'downloading' | 'ready'; version?: string; percent?: number }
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
  const [pos, setPos] = useState<Pos | null>(readPos)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => window.desktop?.onUpdate((u) => (u.kind === 'ui' ? setUi(u) : setApp(u))), [])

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
            onClick={() => void (isUi ? window.desktop?.applyUiUpdate() : window.desktop?.installUpdate())}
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
