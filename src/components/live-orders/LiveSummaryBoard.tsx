import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Clock3,
  RefreshCw,
} from 'lucide-react'
import { useAuth } from '../../auth/AuthContext'
import { LiveOrdersPanel } from './LiveOrdersPanel'
import {
  LIVE_BOARD_TITLES,
  LIVE_CHANNEL_ICONS,
  type LiveBoardKind,
} from './liveOrdersConfig'
import { LiveOrdersDetailModal } from './LiveOrdersDetailModal'
import {
  liveOrdersApi,
  toLiveOrdersBoard,
  toRunningTables,
  type LiveOrderChannelRow,
  type LiveOrdersSummary,
  type RunningTablesSummary,
  prefetchOrder,
} from '../../services/orderService'
import {
  LIVE_BOARD_REFRESH_EVENTS,
  subscribeToRail,
} from '../../services/liveRailClient'
import {
  billingUrlForKotId,
  billingUrlForOrder,
} from '../../utils/billingLinks'
import { msToNextRollover } from '../../utils/businessDay'

interface LiveDetail {
  board: LiveBoardKind
  row: LiveOrderChannelRow
}

interface LiveSummaryBoardProps {
  /** Where the "Order cards" button goes. */
  cardsTo: string
  /** Order-taking screen a row opens in. */
  billingBase?: string
}

/** Running / pending orders by channel. Shared by the admin and billing screens. */
export function LiveSummaryBoard({ cardsTo, billingBase }: LiveSummaryBoardProps) {
  const navigate = useNavigate()
  const { encryptedOutletId, token } = useAuth()
  const [running, setRunning] = useState<LiveOrdersSummary | null>(null)
  const [pending, setPending] = useState<LiveOrdersSummary | null>(null)
  const [tables, setTables] = useState<RunningTablesSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [reload, setReload] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const [detail, setDetail] = useState<LiveDetail | null>(null)

  useEffect(() => {
    if (!encryptedOutletId) {
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    liveOrdersApi(encryptedOutletId)
      .then((dto) => {
        if (cancelled) return
        setRunning(toLiveOrdersBoard(dto.running))
        setPending(toLiveOrdersBoard(dto.pending))
        setTables(toRunningTables(dto.tables))
        setError(false)
      })
      .catch(() => {
        if (!cancelled) setError(true)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [encryptedOutletId, reload])

  // Live rail → refetch, so a bill settled on the Billing screen leaves Running
  // Orders here without waiting for a manual Refresh.
  useEffect(() => {
    if (!encryptedOutletId || !token) return
    return subscribeToRail({
      outletId: encryptedOutletId,
      token,
      onEvent: (event) => {
        if (LIVE_BOARD_REFRESH_EVENTS.has(event)) {
          setReload((key) => key + 1)
        }
      },
    })
  }, [encryptedOutletId, token])

  // The board starts over at Closing Hours, with no rail event to say so.
  useEffect(() => {
    const timer = window.setTimeout(() => setReload((key) => key + 1), msToNextRollover() + 5000)
    return () => window.clearTimeout(timer)
  }, [reload])

  function handleRefresh() {
    if (refreshing) return
    setRefreshing(true)
    setReload((key) => key + 1)
    window.setTimeout(() => setRefreshing(false), 800)
  }

  return (
    <>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4 sm:gap-6">
            <h1 className="flex items-center gap-2 text-lg font-bold text-ink sm:text-xl">
              <Clock3 size={20} className="text-primary" />
              Live Orders
            </h1>

          </div>

          <div className="flex items-center gap-2">
          <Link
            to={cardsTo}
            className="inline-flex h-9 items-center rounded-lg border border-line bg-card px-3 text-sm font-medium text-ink hover:border-muted"
          >
            Order cards
          </Link>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            aria-label="Refresh live orders"
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-card px-3 text-sm font-medium text-ink transition-colors hover:border-muted disabled:opacity-80"
          >
            <RefreshCw
              size={15}
              className={
                refreshing
                  ? 'animate-spin text-primary'
                  : 'text-muted transition-transform duration-300 hover:rotate-180'
              }
            />
            Refresh
          </button>
          </div>
        </div>

        <LiveOrdersPanel
          loading={loading}
          error={error}
          running={running}
          pending={pending}
          tables={tables}
          onRetry={() => setReload((key) => key + 1)}
          onRowClick={(board, row) => setDetail({ board, row })}
        />

        {detail && encryptedOutletId && (
          <LiveOrdersDetailModal
            open
            outletId={encryptedOutletId}
            board={detail.board}
            rowId={detail.row.id}
            title={`${detail.row.label} · ${LIVE_BOARD_TITLES[detail.board]}`}
            icon={LIVE_CHANNEL_ICONS[detail.row.icon]}
            onClose={() => setDetail(null)}
            onOpenOrder={(orderId) => {
              if (encryptedOutletId) prefetchOrder(encryptedOutletId, orderId)
              navigate(billingUrlForOrder(orderId, billingBase))
            }}
            onOpenKot={(kotId) => navigate(billingUrlForKotId(kotId, billingBase))}
          />
        )}
    </>
  )
}