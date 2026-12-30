import { useState } from 'react'
import { MessageSquare } from 'lucide-react'
import { BillingSettingsShell } from '../../components/billing/BillingSettingsShell'
import { ConfigSectionCard } from '../../components/management/ConfigSectionCard'
import { loadRemovedToasts, saveRemovedToasts, TOAST_KINDS } from '../../utils/toastPrefs'
import { showToast } from '../../utils/toast'

/** Keep or remove each kind of billing confirmation message. Saved on this computer. */
export default function BillingToasts() {
  const [removed, setRemoved] = useState(loadRemovedToasts)

  function setKept(id: string, kept: boolean) {
    const next = kept ? removed.filter((other) => other !== id) : [...removed, id]
    try {
      saveRemovedToasts(next)
      setRemoved(next)
    } catch {
      showToast('Could not save toast settings', '', 'error')
    }
  }

  return (
    <BillingSettingsShell current="Toast Messages">
      <ConfigSectionCard
        icon={<MessageSquare size={16} />}
        title="Toast Messages"
        description="Switch a message off to remove it on this computer. Errors, warnings and new order alerts are always shown."
      >
        <div className="grid gap-3 lg:grid-cols-2">
          {TOAST_KINDS.map((kind) => {
            const kept = !removed.includes(kind.id)
            return (
              <button
                key={kind.id}
                type="button"
                role="switch"
                aria-checked={kept}
                aria-label={kind.label}
                onClick={() => setKept(kind.id, !kept)}
                className="flex cursor-pointer items-center gap-3 rounded-lg border border-line bg-card px-4 py-3 text-left transition-colors hover:border-primary hover:bg-primary/5"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-ink">{kind.label}</span>
                  <span className="mt-0.5 block text-xs text-muted">e.g. “{kind.example}”</span>
                </span>
                <span className={`w-16 text-right text-xs font-semibold ${kept ? 'text-primary' : 'text-muted'}`}>
                  {kept ? 'Kept' : 'Removed'}
                </span>
                <span
                  aria-hidden="true"
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${kept ? 'bg-primary' : 'bg-muted/30'}`}
                >
                  <span
                    className={`absolute left-1 top-1 size-4 rounded-full bg-white shadow transition-transform ${kept ? 'translate-x-5' : 'translate-x-0'}`}
                  />
                </span>
              </button>
            )
          })}
        </div>
      </ConfigSectionCard>
    </BillingSettingsShell>
  )
}
