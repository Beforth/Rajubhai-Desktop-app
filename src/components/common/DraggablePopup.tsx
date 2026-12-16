import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

interface DraggablePopupProps {
  title: string
  subtitle?: string
  /** Extra header controls (icon buttons) shown before the close button. */
  actions?: ReactNode
  onClose: () => void
  children: ReactNode
}

const MARGIN = 8

/**
 * Non-modal floating popup the user can drag anywhere on screen by its title
 * bar. Position is kept while it stays mounted and clamped to the viewport.
 */
export function DraggablePopup({
  title,
  subtitle,
  actions,
  onClose,
  children,
}: DraggablePopupProps) {
  const boxRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ dx: number; dy: number } | null>(null)
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)

  const clamp = useCallback((x: number, y: number) => {
    const el = boxRef.current
    const w = el?.offsetWidth ?? 0
    const h = el?.offsetHeight ?? 0
    return {
      x: Math.min(Math.max(MARGIN, x), Math.max(MARGIN, window.innerWidth - w - MARGIN)),
      y: Math.min(Math.max(MARGIN, y), Math.max(MARGIN, window.innerHeight - h - MARGIN)),
    }
  }, [])

  // Start centred.
  useLayoutEffect(() => {
    const el = boxRef.current
    if (!el) return
    setPos(
      clamp(
        (window.innerWidth - el.offsetWidth) / 2,
        (window.innerHeight - el.offsetHeight) / 2,
      ),
    )
  }, [clamp])

  // Keep it on screen if the window shrinks.
  useLayoutEffect(() => {
    const onResize = () => setPos((p) => (p ? clamp(p.x, p.y) : p))
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [clamp])

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest('button')) return
    if (!pos) return
    drag.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!drag.current) return
    setPos(clamp(e.clientX - drag.current.dx, e.clientY - drag.current.dy))
  }

  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    drag.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
  }

  return createPortal(
    <div
      ref={boxRef}
      role="dialog"
      aria-label={title}
      className="fixed z-[60] w-[480px] max-w-[calc(100vw-16px)] overflow-hidden rounded-xl border-2 border-primary/50 bg-card shadow-2xl ring-4 ring-primary/10"
      style={{
        left: pos?.x ?? 0,
        top: pos?.y ?? 0,
        visibility: pos ? 'visible' : 'hidden',
      }}
    >
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className="flex cursor-move touch-none select-none items-start justify-between gap-2 border-b border-primary/30 bg-primary/5 px-3 py-2.5"
      >
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink">{title}</p>
          {subtitle ? (
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{subtitle}</p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {actions}
          <button
            type="button"
            aria-label="Close"
            data-tooltip="Close"
            onClick={onClose}
            className="rounded-md p-1.5 text-muted transition-colors hover:bg-card hover:text-ink"
          >
            <X size={14} />
          </button>
        </div>
      </div>
      <div className="max-h-[calc(100dvh-120px)] overflow-y-auto p-4">{children}</div>
    </div>,
    document.body,
  )
}
