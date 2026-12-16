import { useEffect, useState, type ReactNode } from 'react'
import { RefreshCw } from 'lucide-react'
import { formatMinutesAgo } from '../../utils/format'
import { TooltipWrapper } from '../common/TooltipWrapper'

/** "Updated N mins ago", re-counted while the page stays open. */
function UpdatedAgo({ at }: { at: number }) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000)
    return () => window.clearInterval(timer)
  }, [])

  const minutes = Math.max(0, Math.floor((now - at) / 60_000))

  return (
    <span className="flex items-center gap-1.5">
      <span className="size-1.5 rounded-full bg-success" />
      Updated {formatMinutesAgo(minutes)}
    </span>
  )
}

interface PageContainerProps {
  title: ReactNode
  actions?: ReactNode
  /** Extra control shown on the right of the "Updated" row. */
  syncActions?: ReactNode
  /** Epoch ms of the last successful data fetch; omit or null to hide. */
  updatedAt?: number | null
  onRefresh?: () => void
  /** When false, the refresh icon spins only on click (no hover rotate). */
  refreshHoverRotate?: boolean
  className?: string
  children: ReactNode
}

export function PageContainer({
  title,
  actions,
  syncActions,
  updatedAt,
  onRefresh,
  refreshHoverRotate = true,
  className = '',
  children,
}: PageContainerProps) {
  const [refreshing, setRefreshing] = useState(false)

  function handleRefresh() {
    if (!onRefresh || refreshing) return
    setRefreshing(true)
    onRefresh()
    window.setTimeout(() => setRefreshing(false), 800)
  }

  return (
    <main className={`px-4 py-4 sm:px-5 ${className}`}>
      <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-bold text-ink sm:text-xl">{title}</h1>

        <div className="flex flex-wrap items-center gap-2">
          {actions}
          {onRefresh && (
                <TooltipWrapper label="Refresh data">
                  <button
                    type="button"
                    onClick={handleRefresh}
                    disabled={refreshing}
                    aria-label="Refresh data"
                    className="inline-flex size-9 items-center justify-center rounded-lg border border-line bg-card text-muted transition-colors hover:border-primary/40 hover:text-primary disabled:opacity-80"
                  >
                    <RefreshCw
                      size={16}
                      className={
                        refreshing
                          ? 'animate-spin'
                          : refreshHoverRotate
                            ? 'transition-transform duration-300 hover:rotate-180'
                            : undefined
                      }
                    />
                  </button>
                </TooltipWrapper>
          )}
        </div>
      </div>

      {updatedAt || syncActions ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
            {updatedAt ? <UpdatedAgo at={updatedAt} /> : null}
          </div>
          {syncActions}
        </div>
      ) : null}

      {children}
    </main>
  )
}
