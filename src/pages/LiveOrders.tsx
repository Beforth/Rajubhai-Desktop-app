import { useState } from 'react'
import { useChrome } from '../state/ChromeContext'
import { useAuth } from '../auth/AuthContext'
import {
  BILLING_RIGHT_CODENAME,
  CAPTAIN_ORDER_CODENAME,
} from '../auth/routePermissions'
import { LiveSummaryBoard } from '../components/live-orders/LiveSummaryBoard'
import { LiveTicketBoard } from '../components/live-orders/LiveTicketBoard'
import { ActionCenterDrawer } from '../components/layout/ActionCenterDrawer'
import { NotificationsDrawer } from '../components/layout/NotificationsDrawer'
import { Sidebar } from '../components/layout/Sidebar'
import { SupportAgentDrawer } from '../components/layout/SupportAgentDrawer'
import { TopBar } from '../components/layout/TopBar'
import { brand } from '../theme/brand'

export default function LiveOrders({ view = 'cards' }: { view?: 'cards' | 'summary' }) {
  const { hasPermission } = useAuth()
  // This standalone board is reachable by both roles, so the order-taking
  // target has to follow the rights the user actually holds: a captain (no
  // billing right) would be bounced off `/billing`.
  const billingBase = hasPermission(BILLING_RIGHT_CODENAME)
    ? '/billing'
    : hasPermission(CAPTAIN_ORDER_CODENAME)
      ? '/captain-orders'
      : '/billing'
  const { collapsed, toggleCollapsed } = useChrome()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [supportOpen, setSupportOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [actionCenterOpen, setActionCenterOpen] = useState(false)
  const closeOtherDrawers = () => {
    setSupportOpen(false)
    setNotificationsOpen(false)
    setActionCenterOpen(false)
  }

  return (
    <div className="min-h-screen bg-page">
      <Sidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onToggleCollapse={toggleCollapsed}
        onCloseMobile={() => setMobileOpen(false)}
        activeItem="live-orders"
      />

      <SupportAgentDrawer
        open={supportOpen}
        onClose={() => setSupportOpen(false)}
      />
      <NotificationsDrawer
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
      />
      <ActionCenterDrawer
        open={actionCenterOpen}
        onClose={() => setActionCenterOpen(false)}
      />

      <div
        className={`transition-all duration-300 ${collapsed ? 'lg:pl-[76px]' : 'lg:pl-[264px]'}`}
      >
        <TopBar
          onMenuClick={() => setMobileOpen(true)}
          onSupportClick={() => {
            closeOtherDrawers()
            setSupportOpen(true)
          }}
          onNotificationsClick={() => {
            closeOtherDrawers()
            setNotificationsOpen(true)
          }}
          outletName={brand.outletName}
        />

        <main className="px-4 py-4 sm:px-6">
          {view === 'summary' ? (
            <LiveSummaryBoard cardsTo="/live-orders" billingBase={billingBase} />
          ) : (
            <LiveTicketBoard
              summaryTo="/live-orders/summary"
              billingBase={billingBase}
              maxColumns={3}
            />
          )}
        </main>
      </div>
    </div>
  )
}
