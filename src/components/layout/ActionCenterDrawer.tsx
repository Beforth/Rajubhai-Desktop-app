import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, X } from 'lucide-react'
import { useAuth } from '../../auth/AuthContext'
import { getDashboardActionCenterApi } from '../../services/dashboardService'
import { useDashboardMetric } from '../../state/useDashboardMetric'
import type { ActionKey } from '../../types'

interface ActionCenterDrawerProps {
  open: boolean
  onClose: () => void
}

const ITEMS_PATH = '/menu/base-menu'

const ACTIONS: Record<
  ActionKey,
  { title: string; description: string; filter: string }
> = {
  'missing-description': {
    title: 'Items missing description',
    description:
      'Add description to enhance customer awareness of items on order platforms.',
    filter: 'description',
  },
  'missing-photo': {
    title: 'Items missing photos',
    description:
      'Add photos to increase the visibility of your menu on order platform.',
    filter: 'photo',
  },
}

export function ActionCenterDrawer({
  open,
  onClose,
}: ActionCenterDrawerProps) {
  const navigate = useNavigate()
  const { encryptedOutletId, canAccess } = useAuth()
  // Fetched each time the drawer opens, so the counts follow menu edits.
  const { data, loading, error, refetch } = useDashboardMetric(
    open ? encryptedOutletId : null,
    getDashboardActionCenterApi,
    null,
  )
  const items = data?.items.filter((item) => item.count > 0) ?? []

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  useEffect(() => {
    if (!open) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [open])

  function viewItems(filter: string) {
    onClose()
    navigate(`${ITEMS_PATH}?missing=${filter}`)
  }

  return (
    <div
      className={`fixed inset-0 z-50 ${open ? 'pointer-events-auto' : 'pointer-events-none'}`}
      aria-hidden={!open}
    >
      <button
        type="button"
        aria-label="Close action center"
        onClick={onClose}
        className={`absolute inset-0 bg-black/40 transition-opacity duration-300 ${
          open ? 'opacity-100' : 'opacity-0'
        }`}
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Action Center"
        className={`absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-card transition-transform duration-300 ease-out ${
          open ? 'translate-x-0 shadow-2xl' : 'translate-x-full'
        }`}
      >
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-line px-5">
          <h2 className="text-base font-bold text-ink">Action Center</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            data-tooltip="Close"
            className="rounded-lg p-2 text-muted transition-colors hover:bg-page hover:text-ink"
          >
            <X size={18} />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {loading ? (
            <p className="py-12 text-center text-sm text-muted">Loading…</p>
          ) : error ? (
            <div className="py-12 text-center">
              <p className="text-sm text-danger">{error}</p>
              <button
                type="button"
                onClick={refetch}
                className="mt-2 h-8 rounded-lg border border-line px-3 text-xs font-medium text-ink transition-colors hover:bg-page"
              >
                Retry
              </button>
            </div>
          ) : items.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted">
              No pending actions
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {items.map(({ key, count }) => {
                const action = ACTIONS[key]
                if (!action) return null
                return (
                  <li key={key} className="py-4 first:pt-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-ink">
                          {action.title}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-muted">
                          <span className="font-semibold text-ink">
                            {count}
                          </span>{' '}
                          {count === 1 ? 'item' : 'items'}. {action.description}
                        </p>
                      </div>
                      {canAccess(ITEMS_PATH) && (
                        <button
                          type="button"
                          onClick={() => viewItems(action.filter)}
                          className="h-8 shrink-0 rounded-lg border border-primary px-3 text-xs font-medium text-primary transition-colors hover:bg-primary/5"
                        >
                          View Item
                        </button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </aside>
    </div>
  )
}

interface ActionCenterButtonProps {
  count?: number
  onClick: () => void
}

export function ActionCenterButton({
  count = 0,
  onClick,
}: ActionCenterButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="relative inline-flex h-9 items-center gap-2 rounded-full border border-primary/40 bg-card px-3.5 text-sm font-medium text-primary transition-colors hover:bg-primary/5"
    >
      <Bell size={15} className="fill-primary text-primary" />
      <span className="hidden sm:inline">Action Center</span>
      {count > 0 && (
        <span className="absolute -right-1 -top-1 flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-white">
          {count > 9 ? '9+' : count}
        </span>
      )}
    </button>
  )
}
