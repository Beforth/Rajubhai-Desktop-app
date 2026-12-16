import { useOnlineOrderAutoPrint } from './useOnlineOrderAutoPrint'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { subscribeToRail } from '../services/liveRailClient'
import {
  listOnlineOrdersApi,
  type OnlineOrder,
} from '../services/onlineOrderApi'
import {
acceptWebsiteOrderApi,
listWebsiteOrdersApi,
rejectWebsiteOrderApi,
WEBSITE_REJECT_REASONS,
type WebsiteOrder,
} from '../services/websiteOrderApi'
import {
bindOrderSoundUnlock,
notifyNewOrder,
startOrderRinging,
stopOrderRinging,
} from '../utils/orderSound'
import { showToast } from '../utils/toast'

/** The Accept Orders screen is the one place orders are answered. */
export const ACCEPT_ORDERS_PATH = '/online-orders/accept'

/** Billing screens listen for this to open their Online Orders panel in place. */
export const OPEN_ONLINE_ORDERS_EVENT = 'pos:open-online-orders'

const POLL_MS = 30_000
const FALLBACK_PREPARATION = 20
const RAIL_EVENTS = new Set([
  'online_order.received',
  'online_order.updated',
  'website_order.received',
  'website_order.updated',
])

interface OnlineOrdersValue {
  /** Wera and website orders still waiting for an answer. Quiet counters only. */
  pending: Array<OnlineOrder | WebsiteOrder>
  refresh: () => void
}

const OnlineOrdersContext = createContext<OnlineOrdersValue>({
  pending: [],
  refresh: () => {},
})

/**
 * Keeps the number of waiting online orders up to date for the header and the
 * dashboard. Orders are answered on the Accept Orders page; there is no pop-up to
 * answer. A new website or app (delivery) order rings on a loop and shows a top-center
 * pop-up with the items and Accept / Reject buttons; both stay until the order is answered.
 */
export function OnlineOrdersProvider({ children }: { children: ReactNode }) {
  const { encryptedOutletId, token, canAccess } = useAuth()
  const navigate = useNavigate()
  const [pending, setPending] = useState<Array<OnlineOrder | WebsiteOrder>>([])
  const [reload, setReload] = useState(0)
  // Open "new order" pop-ups by order id, so one can be closed when its order is answered.
  const popups = useRef(new Map<string, () => void>())
  const prepMinutes = useRef(FALLBACK_PREPARATION)
  const allowed = canAccess(ACCEPT_ORDERS_PATH)
  const active = Boolean(encryptedOutletId && token && allowed)

  const refresh = useCallback(() => setReload((n) => n + 1), [])
  const { element: autoPrintElement, onRailEvent, catchUp } = useOnlineOrderAutoPrint(
    encryptedOutletId,
    active,
  )

  useEffect(() => {
    if (!active || !encryptedOutletId) {
      setPending([])
      return
    }
    let cancelled = false
    // Two independent sources: one failing must not zero the other's count.
    Promise.allSettled([
      listOnlineOrdersApi(encryptedOutletId, { status: ['received'] }),
      listWebsiteOrdersApi(encryptedOutletId, { status: ['received'] }),
    ]).then(([wera, website]) => {
      if (cancelled) return
      if (wera.status === 'fulfilled') {
        prepMinutes.current = wera.value.default_preparation_time ?? FALLBACK_PREPARATION
      }
      if (website.status === 'fulfilled') {
        // An order answered elsewhere (Accept Orders page, auto-accept) closes its pop-up.
        const waiting = new Set(website.value.results.map((o) => o.id))
        popups.current.forEach((close, id) => {
          if (waiting.has(id)) return
          close()
          popups.current.delete(id)
        })
      }
      setPending((previous) => {
        const previousWera = previous.filter((o) => o.platform !== 'website')
        const previousWebsite = previous.filter((o) => o.platform === 'website')
        // A failed check is not worth interrupting anyone for; keep that source's last count.
        return [
          ...(wera.status === 'fulfilled' ? wera.value.results : previousWera),
          ...(website.status === 'fulfilled' ? website.value.results : previousWebsite),
        ]
      })
    })
    return () => {
      cancelled = true
    }
  }, [active, encryptedOutletId, reload])

  useEffect(() => {
    if (!active) return
    const timer = window.setInterval(refresh, POLL_MS)
    return () => window.clearInterval(timer)
  }, [active, refresh])

  /** Runs accept/reject for the order in a pop-up, then closes the pop-up. */
  const answerFromPopup = useCallback(
    async (id: string, call: (outletId: string) => Promise<unknown>, done: string, failed: string) => {
      if (!encryptedOutletId) return
      try {
        await call(encryptedOutletId)
        showToast(done)
        popups.current.get(id)?.()
        popups.current.delete(id)
        if (popups.current.size === 0) stopOrderRinging()
      } catch (failure) {
        showToast(failure instanceof Error ? failure.message : failed)
      } finally {
        refresh()
      }
    },
    [encryptedOutletId, refresh],
  )

  // A newly received order starts the ring (see the 'website_order.received' event below).
  // It rings while a new-order pop-up is open, and stops once every such order is accepted or
  // rejected. Orders already pending when the page loads or someone logs in never ring.
  useEffect(() => {
    if (popups.current.size === 0) stopOrderRinging()
  }, [pending])
  useEffect(() => stopOrderRinging, [])

  useEffect(() => {
    if (!active || !encryptedOutletId || !token) return
    return subscribeToRail({
      outletId: encryptedOutletId,
      token,
      onStatus: (status) => {
        if (status === 'open') void catchUp()
      },
      onEvent: (event, data) => {
        onRailEvent(event, data)
        if (event === 'website_order.received') {
          // The food app and the website send the same event.
          const order = data as Partial<WebsiteOrder> | undefined
          const orderId = order?.id
          void startOrderRinging().then((started) => {
            if (!started) {
              notifyNewOrder(
                'New online order received',
                [order?.reference, order?.customer_name, order?.grand_total && `₹${order.grand_total}`]
                  .filter(Boolean)
                  .join(' · '),
              )
            }
            const lines = (order?.items ?? []).map((item) => {
              const extras = (item.addons ?? []).map((a) => a.name).join(', ')
              return `${item.qty} × ${item.name}${item.variation ? ` (${item.variation})` : ''}${
                extras ? ` + ${extras}` : ''
              }`
            })
            const close = showToast(
              'New online order received',
              [
                order?.reference,
                order?.customer_name,
                order?.grand_total && `₹${order.grand_total}`,
                // The browser refuses sound until the page has been clicked once.
                !started && 'Click anywhere to turn the ring on',
              ]
                .filter(Boolean)
                .join(' · '),
              'success',
              'top-center',
              () => {
                // On a billing screen the panel opens over the open bill; anywhere
                // else the cashier goes to the Accept Orders page.
                const request = new CustomEvent(OPEN_ONLINE_ORDERS_EVENT, {
                  detail: { handled: false },
                })
                window.dispatchEvent(request)
                if (!(request.detail as { handled: boolean }).handled) {
                  navigate(ACCEPT_ORDERS_PATH)
                }
              },
              orderId
                ? {
                    sticky: true,
                    lines,
                    actions: [
                      {
                        label: 'Accept order',
                        onClick: () =>
                          answerFromPopup(
                            orderId,
                            (outlet) => acceptWebsiteOrderApi(outlet, orderId, prepMinutes.current),
                            'Order accepted - kitchen ticket sent',
                            'Could not accept the order',
                          ),
                      },
                      {
                        label: 'Reject',
                        secondary: true,
                        choices: WEBSITE_REJECT_REASONS.map((reason) => ({
                          label: reason.label,
                          onClick: () =>
                            answerFromPopup(
                              orderId,
                              (outlet) => rejectWebsiteOrderApi(outlet, orderId, reason.id),
                              'Order rejected',
                              'Could not reject the order',
                            ),
                        })),
                      },
                    ],
                  }
                : { lines },
            )
            if (orderId) popups.current.set(orderId, close)
          })
        }
        if (RAIL_EVENTS.has(event)) refresh()
      },
    })
  }, [active, encryptedOutletId, token, refresh, navigate, answerFromPopup, onRailEvent, catchUp])

  // Sound is allowed only after the first click or key press; listen for it while signed in.
  useEffect(() => {
    if (!active) return
    return bindOrderSoundUnlock()
  }, [active])

  const value = useMemo(() => ({ pending, refresh }), [pending, refresh])
  return (
    <OnlineOrdersContext.Provider value={value}>
      {children}
      {autoPrintElement}
    </OnlineOrdersContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useOnlineOrders(): OnlineOrdersValue {
  return useContext(OnlineOrdersContext)
}
