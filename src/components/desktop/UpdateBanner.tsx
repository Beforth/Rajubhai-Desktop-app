import { useEffect, useState } from 'react'

type Update = { kind?: 'ui'; state: 'downloading' | 'ready'; version?: string; percent?: number }

/**
 * Bottom-right note for updates. Two kinds: a full app update (restart installs it) and a
 * screens-only update (reload applies it, nothing is reinstalled). The cashier picks the moment.
 */
export function UpdateBanner() {
  const [app, setApp] = useState<Update | null>(null)
  const [ui, setUi] = useState<Update | null>(null)
  const [hidden, setHidden] = useState(false)

  useEffect(() => window.desktop?.onUpdate((u) => (u.kind === 'ui' ? setUi(u) : setApp(u))), [])

  // A full update wins: restarting installs it and brings the newest screens with it.
  const update = app ?? ui
  if (!update || (hidden && update.state === 'ready')) return null
  const isUi = update.kind === 'ui' && !app
  return (
    <div className="fixed bottom-3 right-3 z-[80] flex items-center gap-3 rounded-xl border border-line bg-card px-3 py-2 text-sm shadow-lg print:hidden">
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
            className="rounded-lg bg-primary px-3 py-1 font-semibold text-white"
          >
            {isUi ? 'Reload now' : 'Restart now'}
          </button>
          <button type="button" onClick={() => setHidden(true)} className="text-muted">
            Later
          </button>
        </>
      )}
    </div>
  )
}
