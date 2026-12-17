import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

const BARS = 36

interface Props {
  name: string
  version?: string
  /** Step names, in order, e.g. fetch / apply / reopen. */
  steps: string[]
  /** Index of the current step. */
  step: number
  /** 0-100 for the current step, or null when the length is unknown (the bars sweep). */
  value: number | null
  message: string
  /** Small line under the message, e.g. "12 MB of 85 MB · 3 MB/s". */
  detail?: string
  /** Buttons for when the update waits for the user. */
  children?: ReactNode
}

/**
 * Updater card (name → version, big monospace percent, segmented bar, step row) in a centered,
 * blocking window: the rest of the page is made `inert`, so nothing behind it can be clicked or typed into.
 */
export function UpdateProgress({ name, version, steps, step, value, message, detail, children }: Props) {
  useEffect(() => {
    const root = document.getElementById('root')
    root?.setAttribute('inert', '')
    return () => root?.removeAttribute('inert')
  }, [])

  const pct = value === null ? null : Math.min(100, Math.max(0, Math.round(value)))
  const lit = pct === null ? 0 : Math.round((pct / 100) * BARS)

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]">
      <style>{'@keyframes upd-sweep{0%,100%{background-color:var(--color-line,#e5e7eb)}50%{background-color:var(--color-primary,#e11d2e)}}'}</style>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={`${name} update, ${steps[step] ?? ''} ${pct ?? ''}`}
        className="relative w-[27rem] max-w-full overflow-hidden rounded-lg border border-line bg-card shadow-2xl"
      >
        <span aria-hidden className="absolute inset-y-4 left-0 w-0.5 bg-primary" />
        <div className="grid gap-5 px-6 pb-5 pt-5">
          <div className="flex items-baseline justify-between gap-4">
            <p className="text-lg text-muted">
              {name}
              {version ? (
                <>
                  {' '}
                  <span aria-hidden>→</span> <span className="text-primary">v{version}</span>
                </>
              ) : null}
            </p>
            <span className="font-mono text-sm text-muted">{steps[step]}</span>
          </div>

          <div className="flex items-end justify-between gap-4">
            <p className="font-mono leading-none text-ink">
              <span className="text-6xl tabular-nums">{pct === null ? '··' : String(pct).padStart(2, '0')}</span>
              <span className="ml-2 text-sm text-muted">%</span>
            </p>
            <div className="pb-1 text-right text-sm text-muted">
              <p>{message}</p>
              {detail ? <p className="mt-0.5 text-xs">{detail}</p> : null}
            </div>
          </div>

          <div aria-hidden className="flex h-8 items-end justify-between gap-[3px]">
            {Array.from({ length: BARS }, (_, i) => (
              <span
                key={i}
                style={{
                  height: `${55 + ((i * 7) % 5) * 11}%`,
                  ...(pct === null ? { animation: 'upd-sweep 1.1s ease-in-out infinite', animationDelay: `${i * 30}ms` } : {}),
                }}
                className={`flex-1 rounded-[1px] transition-colors duration-200 ${pct !== null ? (i < lit ? 'bg-primary' : 'bg-line') : ''}`}
              />
            ))}
          </div>

          <ol className="flex justify-between font-mono text-sm">
            {steps.map((s, i) => (
              <li key={s} aria-current={i === step ? 'step' : undefined} className={`flex items-center gap-2.5 ${i === step ? 'text-ink' : 'text-muted'}`}>
                <span aria-hidden className={`grid size-4 place-content-center ${i === step ? 'rounded-[2px] border border-primary' : ''}`}>
                  <span className={`size-2 ${i <= step ? 'bg-ink' : 'bg-line'}`} />
                </span>
                {s}
              </li>
            ))}
          </ol>
        </div>
        {children ? (
          <div className="flex justify-end gap-2 border-t border-line px-6 py-3">{children}</div>
        ) : (
          <p className="border-t border-line py-3 text-center text-xs text-muted">Please wait. Billing is paused until the update is done.</p>
        )}
      </div>
    </div>,
    document.body,
  )
}
