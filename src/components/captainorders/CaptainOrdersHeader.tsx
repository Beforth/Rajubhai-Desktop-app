import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  ToggleRight,
  Bell,
  BookOpen,
  ChefHat,
  Armchair,
  Grid2x2,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Monitor,
  Plus,
  Search,
  Settings,
  Store,
  TrendingUp,
  User,
  UtensilsCrossed,
  X,
} from 'lucide-react'
import { ChangelogModal } from '../layout/ChangelogModal'
import { useAuth } from '../../auth/AuthContext'
import { isCashierUser } from '../../auth/routePermissions'
import { BrandLogo } from '../brand/BrandLogo'
import { StoreStatusDrawer } from '../billing/StoreStatusDrawer'
import { NotificationsDrawer } from '../layout/NotificationsDrawer'
import { useNotifications } from '../../state/NotificationsContext'
import { brand } from '../../theme/brand'
import type { DayEndSummaryRow } from '../../mocks/dayEndSummaryData'
import {
  listDayEndClosuresApi,
  toDayEndSummaryRow,
} from '../../services/orderService'

// Only screens a captain can actually open. No Day End and no Logs: both are
// gated on pos_day_end, which captain is denied, so there is no captain
// Day End or Logs screen. Billing's own /logs is unchanged.
const CAPTAIN_SIDEBAR_LINKS = [
  { to: '/captain-orders',            label: 'Captain Orders', icon: ChefHat },
  { to: '/captain-orders/live-orders', label: 'Live Orders',    icon: Monitor },
  { to: '/captain-orders/all-orders',  label: 'All Orders',     icon: BookOpen },
  { to: '/captain-orders/kot',         label: 'KOT',            icon: UtensilsCrossed },
] as const

interface CaptainOrdersHeaderProps {
  billNo: string
  onBillNoChange: (value: string) => void
  onNewOrder: () => void
  onViewKot?: () => void
}

export function CaptainOrdersHeader({
  billNo,
  onBillNoChange,
  onNewOrder,
  onViewKot,
}: CaptainOrdersHeaderProps) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { logout, user, encryptedOutletId, isAdmin, canAccess, homePath } = useAuth()
  // The Home entry is a counter-role affordance: an admin (whose landing is the
  // dashboard) and a cashier (whose landing is All Orders) get it, a plain
  // biller and a captain do not. `isAdmin` implies `canSeeHome`, so the
  // admin-only cross-links below keep rendering whenever this block does.
  const canSeeHome = isAdmin || isCashierUser(user)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [storeInfoOpen, setStoreInfoOpen] = useState(false)
  const [quickReportsOpen, setQuickReportsOpen] = useState(false)
  const [billingSettingsOpen, setBillingSettingsOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const { unreadCount } = useNotifications()
  const [recentDayEnd, setRecentDayEnd] = useState<DayEndSummaryRow[]>([])

  useEffect(() => {
    let cancelled = false
    if (!encryptedOutletId) return
    listDayEndClosuresApi(encryptedOutletId)
      .then((dtos) => {
        if (!cancelled) setRecentDayEnd(dtos.map(toDayEndSummaryRow).slice(0, 7))
      })
      .catch(() => {
        if (!cancelled) setRecentDayEnd([])
      })
    return () => {
      cancelled = true
    }
  }, [encryptedOutletId])

  useEffect(() => {
    if (!drawerOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawerOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [drawerOpen])

  useEffect(() => {
    if (!profileOpen) return
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as HTMLElement
      if (
        !target.closest('[data-profile-popover]') &&
        !target.closest('[data-profile-trigger]')
      ) {
        setProfileOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [profileOpen])

  const recentSummary = useMemo(() => {
    const rows = recentDayEnd.slice(0, 7)
    const today = rows[0]
    const weekOrders = rows.reduce((s, r) => s + r.orders, 0)
    const weekTotal = rows.reduce((s, r) => s + r.total, 0)
    return { today, weekOrders, weekTotal, rows }
  }, [recentDayEnd])

  function handleLogout() {
    logout()
    navigate('/login')
  }

  function closeDrawer() {
    setDrawerOpen(false)
  }

  return (
    <>
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-card px-2 sm:gap-3 sm:px-3">
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="Open navigation"
          data-tooltip="Open navigation"
          className="inline-flex size-9 items-center justify-center rounded-lg text-muted hover:bg-page hover:text-ink"
        >
          <Menu size={20} />
        </button>

        <div className="flex items-center gap-2">
          <BrandLogo size={32} />
          <span className="hidden max-w-[140px] truncate text-xs font-bold text-ink sm:block md:max-w-[180px]">
            Captain Orders
          </span>
        </div>

        <button
          type="button"
          onClick={onNewOrder}
          aria-label="New Order"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-semibold text-white hover:bg-primary-hover"
        >
          <Plus size={16} strokeWidth={2.5} />
          <span>New Order</span>
        </button>

        <div className="relative ml-1 hidden min-w-0 flex-1 md:block md:max-w-xs">
          <Search
            size={14}
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            value={billNo}
            onChange={(event) => onBillNoChange(event.target.value)}
            placeholder="Bill No"
            className="h-9 w-full rounded-lg border border-line bg-page pl-8 pr-3 text-sm text-ink outline-none placeholder:text-muted focus:border-primary"
          />
        </div>

        <div className="ml-auto flex items-center gap-0.5 sm:gap-1">
          {(
            [
              ...(canAccess('/billing/menu-on-off')
                ? [
                    {
                      icon: ToggleRight,
                      label: 'Menu On/Off',
                      onClick: () => navigate('/billing/menu-on-off'),
                    },
                  ]
                : []),
              { icon: Store, label: 'Store', onClick: () => setStoreInfoOpen(true) },
              // Navigating icons are gated exactly like UniversalSearchBar gates
              // its results: `/customer-display` is unmapped (admin-only) and
              // `/screens` needs `pos_kot_live_view` — rendering them for anyone
              // else offered a screen ProtectedRoute refuses.
              ...(canAccess('/customer-display')
                ? [
                    {
                      icon: Monitor,
                      label: 'Display',
                      onClick: () => navigate('/customer-display'),
                    },
                  ]
                : []),
              ...(canAccess('/table-view')
                ? [
                    {
                      icon: Armchair,
                      label: 'Table View',
                      onClick: () => navigate('/table-view?from=captain'),
                    },
                  ]
                : []),
              { icon: Grid2x2, label: 'View KOT', onClick: onViewKot },
              ...(canAccess('/screens')
                ? [
                    {
                      icon: ChefHat,
                      label: 'Kitchen',
                      onClick: () => navigate('/screens'),
                    },
                  ]
                : []),
              { icon: LayoutDashboard, label: 'Reports', onClick: () => setQuickReportsOpen(true) },
              ...(isAdmin
                ? [
                    {
                      icon: UtensilsCrossed,
                      label: 'Billing',
                      onClick: () => navigate('/billing'),
                    },
                  ]
                : []),
              // It goes to *this* user's landing screen, so a cashier reaches
              // All Orders exactly as login leaves them, while an admin keeps
              // the dashboard. `/dashboard` itself is unmapped (admin-only), so
              // hard-coding it here would bounce everyone else. A plain biller
              // and a captain get no Home entry at all (`canSeeHome`).
              ...(canSeeHome
                ? [
                    {
                      icon: Home,
                      label: isAdmin ? 'Admin Dashboard' : 'Home',
                      onClick: () => navigate(homePath()),
                    },
                  ]
                : []),
              {
                icon: Bell,
                label: unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications',
                dot: unreadCount > 0,
                onClick: () => setNotificationsOpen(true),
              },
              { icon: Settings, label: 'Settings', onClick: () => setBillingSettingsOpen(true) },
            ] as {
              icon: typeof BookOpen
              label: string
              dot?: boolean
              onClick?: () => void
            }[]
          ).map(({ icon: Icon, label, dot, onClick }) => (
            <button
              key={label}
              type="button"
              data-tooltip={label}
              aria-label={label}
              onClick={onClick}
              className="relative hidden size-8 items-center justify-center rounded-lg text-muted hover:bg-page hover:text-ink sm:inline-flex lg:size-9"
            >
              <Icon size={16} />
              {dot ? (
                <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-primary ring-2 ring-card" />
              ) : null}
            </button>
          ))}

          <div className="relative">
            <button
              type="button"
              data-profile-trigger
              data-tooltip={user?.name ?? 'Profile'}
              aria-label={user?.name ?? 'Profile'}
              onClick={() => setProfileOpen((p) => !p)}
              className={`hidden size-8 items-center justify-center rounded-lg sm:inline-flex lg:size-9 ${
                profileOpen
                  ? 'bg-primary/10 text-primary'
                  : 'text-muted hover:bg-page hover:text-ink'
              }`}
            >
              {user?.photoUrl ? (
                <img
                  src={user.photoUrl}
                  alt={user.name}
                  className="size-6 rounded-full object-cover"
                />
              ) : (
                <User size={16} />
              )}
            </button>

            {profileOpen ? (
              <div
                data-profile-popover
                className="absolute right-0 top-full z-50 mt-2 w-64 overflow-hidden rounded-xl border border-line bg-card shadow-lg"
              >
                <div className="border-b border-line bg-page/60 px-4 py-3">
                  <div className="flex items-center gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                      {user?.photoUrl ? (
                        <img
                          src={user.photoUrl}
                          alt={user.name}
                          className="size-10 rounded-full object-cover"
                        />
                      ) : (
                        (user?.name ?? 'U').charAt(0).toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-ink">
                        {user?.name ?? 'Unknown'}
                      </p>
                      <p className="truncate text-[11px] text-muted">
                        {user?.identifier ?? ''}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="space-y-2 px-4 py-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                      Outlet
                    </p>
                    <p className="mt-0.5 truncate text-xs font-medium text-ink">
                      {user?.outlet ?? '—'}
                    </p>
                  </div>
                  {user?.phone ? (
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                        Phone
                      </p>
                      <p className="mt-0.5 text-xs font-medium text-ink">
                        {user.phone}
                      </p>
                    </div>
                  ) : null}
                </div>
                <div className="border-t border-line px-2 py-2">
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false)
                      handleLogout()
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-ink hover:bg-page hover:text-primary"
                  >
                    <LogOut size={14} />
                    Logout
                  </button>
                </div>
              </div>
            ) : null}
          </div>
          <button
            type="button"
            onClick={handleLogout}
            data-tooltip="Logout"
            aria-label="Logout"
            className="inline-flex size-9 items-center justify-center rounded-lg text-muted hover:bg-page hover:text-primary"
          >
            <LogOut size={16} />
          </button>
        </div>
      </header>

      {drawerOpen ? (
        <div className="fixed inset-0 z-50 flex">
          <button
            type="button"
            aria-label="Close navigation"
            className="absolute inset-0 bg-black/40"
            onClick={closeDrawer}
          />
          <aside className="relative z-10 flex h-full w-[280px] flex-col bg-card shadow-xl">
            <div className="flex h-14 items-center justify-between border-b border-line px-4">
              <div className="flex items-center gap-2">
                <BrandLogo size={32} />
                <span className="text-sm font-bold text-ink">{brand.shortName}</span>
              </div>
              <button
                type="button"
                onClick={closeDrawer}
                aria-label="Close"
                data-tooltip="Close"
                className="rounded-lg p-1.5 text-muted hover:bg-page"
              >
                <X size={18} />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-2">
              <ul className="space-y-0.5">
                {CAPTAIN_SIDEBAR_LINKS.filter(({ to }) => canAccess(to)).map(
                  ({ to, label, icon: Icon }) => {
                    const active =
                      to === '/captain-orders'
                        ? pathname === '/captain-orders'
                        : pathname.startsWith(to)
                    return (
                      <li key={to}>
                        <Link
                          to={to}
                          onClick={closeDrawer}
                          aria-current={active ? 'page' : undefined}
                          className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium ${
                            active
                              ? 'bg-primary/10 text-primary font-semibold'
                              : 'text-ink hover:bg-page'
                          }`}
                        >
                          <Icon
                            size={18}
                            className={active ? 'text-primary' : 'text-muted'}
                          />
                          {label}
                        </Link>
                      </li>
                    )
                  },
                )}

                {canSeeHome ? (
                  <>
                    <li className="my-2 border-t border-line" />
                    {isAdmin ? (
                      <li>
                        <Link
                          to="/billing"
                          onClick={closeDrawer}
                          className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-ink hover:bg-page"
                        >
                          <UtensilsCrossed size={18} className="text-muted" />
                          Billing
                        </Link>
                      </li>
                    ) : null}
                    <li>
                      <Link
                        to={homePath()}
                        onClick={closeDrawer}
                        className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-ink hover:bg-page"
                      >
                        <Home size={18} className="text-muted" />
                        {isAdmin ? 'Admin Dashboard' : 'Home'}
                      </Link>
                    </li>
                  </>
                ) : null}

                <li className="my-2 border-t border-line" />

                <li>
                  <button
                    type="button"
                    onClick={() => {
                      closeDrawer()
                      handleLogout()
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-ink hover:bg-page hover:text-primary"
                  >
                    <LogOut size={18} className="text-muted" />
                    Logout
                  </button>
                </li>
              </ul>
            </nav>
          </aside>
        </div>
      ) : null}

      <StoreStatusDrawer open={storeInfoOpen} onClose={() => setStoreInfoOpen(false)} />
      <NotificationsDrawer open={notificationsOpen} onClose={() => setNotificationsOpen(false)} />

      {/* ─── MODAL: Quick Reports ─── */}
      {quickReportsOpen ? (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close reports"
            onClick={() => setQuickReportsOpen(false)}
            className="absolute inset-0 bg-black/45"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Quick Reports"
            className="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-line bg-card shadow-2xl"
          >
            <header className="flex items-center justify-between border-b border-line px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <LayoutDashboard size={18} className="text-primary" />
                <h2 className="text-base font-bold text-ink">
                  Daily Summary
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setQuickReportsOpen(false)}
                aria-label="Close"
                data-tooltip="Close"
                className="rounded-lg p-1.5 text-muted hover:bg-page hover:text-ink"
              >
                <X size={18} />
              </button>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
              <div className="mb-5 grid grid-cols-3 gap-3">
                <div className="rounded-lg border border-line bg-page/60 p-3 text-center">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                    Today&apos;s Orders
                  </p>
                  <p className="mt-1 text-xl font-extrabold text-ink">
                    {recentSummary.today?.orders ?? 0}
                  </p>
                </div>
                <div className="rounded-lg border border-line bg-page/60 p-3 text-center">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                    Today&apos;s Revenue
                  </p>
                  <p className="mt-1 text-xl font-extrabold text-accent">
                    ₹
                    {(recentSummary.today?.total ?? 0).toLocaleString(
                      'en-IN',
                    )}
                  </p>
                </div>
                <div className="rounded-lg border border-line bg-page/60 p-3 text-center">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                    7-Day Revenue
                  </p>
                  <p className="mt-1 text-xl font-extrabold text-ink">
                    ₹{recentSummary.weekTotal.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>

              <div className="rounded-lg border border-line">
                <div className="grid grid-cols-3 border-b border-line bg-page/60 px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-muted">
                  <span>Date</span>
                  <span className="text-center">Orders</span>
                  <span className="text-right">Revenue</span>
                </div>
                <div className="divide-y divide-line">
                  {recentSummary.rows.map((row) => (
                    <div
                      key={row.id}
                      className="grid grid-cols-3 items-center px-3 py-2.5 text-sm"
                    >
                      <span className="font-medium text-ink">
                        {row.createdDate}
                      </span>
                      <span className="text-center tabular-nums text-ink">
                        {row.orders}
                      </span>
                      <span className="text-right font-semibold tabular-nums text-accent">
                        ₹{row.total.toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-4 flex items-center gap-2 rounded-lg border border-line bg-page/60 p-3">
                <TrendingUp size={16} className="shrink-0 text-success" />
                <p className="text-xs font-medium text-muted">
                  Average daily revenue:{' '}
                  <span className="font-bold text-ink">
                    ₹
                    {Math.round(
                      recentSummary.rows.length > 0
                        ? recentSummary.weekTotal / recentSummary.rows.length
                        : 0,
                    ).toLocaleString('en-IN')}
                  </span>
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* ─── MODAL: Billing Settings ─── */}
      {billingSettingsOpen ? (
        <BillingSettingsModal onClose={() => setBillingSettingsOpen(false)} />
      ) : null}

      {/* Only the once-after-update popup; there is no menu entry here. */}
      <ChangelogModal open={false} onClose={() => {}} />
    </>
  )
}

function BillingSettingsModal({ onClose }: { onClose: () => void }) {
  const [defaultOrderType, setDefaultOrderType] = useState('dine-in')
  const [autoPrintKot, setAutoPrintKot] = useState(true)
  const [defaultPayment, setDefaultPayment] = useState('cash')
  const [taxRate, setTaxRate] = useState('5')
  const [showSaved, setShowSaved] = useState(false)

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  function handleSave() {
    setShowSaved(true)
    window.setTimeout(() => setShowSaved(false), 2000)
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close settings"
        onClick={onClose}
        className="absolute inset-0 bg-black/45"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Billing Settings"
        className="relative z-10 flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-line bg-card shadow-2xl"
      >
        <header className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Settings size={18} className="text-primary" />
            <h2 className="text-base font-bold text-ink">
              Billing Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            data-tooltip="Close"
            className="rounded-lg p-1.5 text-muted hover:bg-page hover:text-ink"
          >
            <X size={18} />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-muted">
              Default Order Type
            </label>
            <select
              value={defaultOrderType}
              onChange={(e) => setDefaultOrderType(e.target.value)}
              className="h-10 w-full rounded-lg border border-line bg-page px-3 text-sm text-ink outline-none focus:border-primary"
            >
              <option value="dine-in">Dine In</option>
              <option value="delivery">Delivery</option>
              <option value="pick-up">Pick Up</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-line bg-page/60 px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-ink">
                Auto-print KOT
              </p>
              <p className="text-xs text-muted">
                Automatically print KOT when sent to kitchen
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={autoPrintKot}
              onClick={() => setAutoPrintKot((v) => !v)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                autoPrintKot ? 'bg-primary' : 'bg-line'
              }`}
            >
              <span
                className={`inline-block size-4 rounded-full bg-white shadow-sm transition-transform ${
                  autoPrintKot ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-muted">
              Default Payment Method
            </label>
            <select
              value={defaultPayment}
              onChange={(e) => setDefaultPayment(e.target.value)}
              className="h-10 w-full rounded-lg border border-line bg-page px-3 text-sm text-ink outline-none focus:border-primary"
            >
              <option value="cash">Cash</option>
              <option value="card">Card</option>
              <option value="upi">UPI</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-muted">
              Tax Rate (%)
            </label>
            <div className="relative">
              <input
                type="number"
                min={0}
                max={100}
                value={taxRate}
                onChange={(e) => setTaxRate(e.target.value)}
                className="h-10 w-full rounded-lg border border-line bg-page pl-3 pr-8 text-sm text-ink outline-none focus:border-primary"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm font-bold text-muted">
                %
              </span>
            </div>
          </div>

          {showSaved ? (
            <div className="rounded-lg border border-success/20 bg-success/5 px-3 py-2 text-center text-xs font-bold text-success">
              Settings saved successfully
            </div>
          ) : null}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-line px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-line bg-page px-4 py-2 text-sm font-semibold text-ink hover:bg-card"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-hover"
          >
            Save Settings
          </button>
        </div>
      </div>
    </div>
  )
}
