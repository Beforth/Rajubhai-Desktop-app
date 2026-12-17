import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check } from 'lucide-react'

interface Props {
  name: string
  version?: string
  /** Step labels, in order. */
  steps: string[]
  /** Index of the current step. */
  step: number
  /** 0-100 for the current step, or null when the length is unknown (shows a moving bar). */
  value: number | null
  message: string
  /** Extra line under the bar, e.g. "12.4 MB of 85 MB". */
  detail?: string
  /** Buttons, when the update waits for the user. */
  children?: ReactNode
}

/**
 * Centered, blocking update window: nothing behind it can be clicked or typed into (the rest of the
 * page is made `inert`), so a bill cannot be touched while files are being replaced.
 */
export function UpdateProgress({ name, version, steps, step, value, message, detail, children }: Props) {
  useEffect(() => {
    const root = document.getElementById('root')
    root?.setAttribute('inert', '')
    return () => root?.removeAttribute('inert')
  }, [])

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={`Updating ${name}`}
        className="w-full max-w-md rounded-2xl border border-line bg-card p-6 shadow-2xl"
      >
        <div className="flex items-center gap-3">
          <img src="/logo.png" alt="" className="size-11 rounded-xl object-contain" />
          <div className="min-w-0">
            <p className="text-base font-bold text-ink">Updating {name}</p>
            {version ? <p className="text-xs text-muted">Version {version}</p> : null}
          </div>
        </div>

        <ol className="mt-5 flex items-center">
          {steps.map((label, i) => {
            const done = i < step
            const now = i === step
            return (
              <li key={label} className="flex flex-1 items-center last:flex-none">
                <span className="flex flex-col items-center gap-1">
                  <span
                    className={`flex size-6 items-center justify-center rounded-full text-xs font-bold ${
                      done ? 'bg-primary text-white' : now ? 'border-2 border-primary text-primary' : 'border border-line text-muted'
                    }`}
                  >
                    {done ? <Check size={14} /> : i + 1}
                  </span>
                  <span className={`text-[11px] font-semibold ${now ? 'text-ink' : 'text-muted'}`}>{label}</span>
                </span>
                {i < steps.length - 1 ? <span className={`mx-2 mb-4 h-0.5 flex-1 rounded ${done ? 'bg-primary' : 'bg-line'}`} /> : null}
              </li>
            )
          })}
        </ol>

        <div className="mt-4 h-2 overflow-hidden rounded-full bg-page">
          <div
            className={`h-full rounded-full bg-primary transition-[width] duration-200 ${value === null ? 'w-full animate-pulse' : ''}`}
            style={value === null ? undefined : { width: `${value}%` }}
          />
        </div>
        <div className="mt-2 flex items-baseline justify-between gap-3 text-sm">
          <span className="font-medium text-ink">{message}</span>
          {value !== null ? <span className="font-semibold text-ink">{value}%</span> : null}
        </div>
        {detail ? <p className="mt-0.5 text-xs text-muted">{detail}</p> : null}

        {children ? (
          <div className="mt-5 flex justify-end gap-2">{children}</div>
        ) : (
          <p className="mt-4 text-xs text-muted">Please wait. Billing is paused until the update is done.</p>
        )}
      </div>
    </div>,
    document.body,
  )
}
