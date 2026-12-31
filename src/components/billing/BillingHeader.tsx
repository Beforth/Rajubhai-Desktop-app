import { showToast } from '../../utils/toast'
import { useUpdatePending } from '../../desktop/updateStore'
import { Fragment, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  ToggleRight,
  Bell,
  BookOpen,
  ChefHat,
  ChevronDown,
  ConciergeBell,
  Globe,
  CookingPot,
  Armchair,
  Grid2x2,
  CloudDownload,
  LayoutDashboard,
  LogOut,
  Menu,
  Monitor,
  Plus,
  Radio,
  ReceiptText,
  Sparkles,
  ScrollText,
  Search,
  Settings,
  SlidersHorizontal,
  Store,
  Sun,
  User,
  UtensilsCrossed,
  X,
} from 'lucide-react'
import { useAuth } from '../../auth/AuthContext'
import { useChrome } from '../../state/ChromeContext'
import { ChangelogModal } from '../layout/ChangelogModal'
import { BrandLogo } from '../brand/BrandLogo'
import { HoldIcon } from '../icons/HoldIcon'
import { InstallAppButton } from '../common/InstallAppButton'
import { BillingNotificationsDrawer } from './BillingNotificationsDrawer'
import { OnlineOrdersDrawer } from './OnlineOrdersDrawer'
import {
  ACCEPT_ORDERS_PATH,
  OPEN_ONLINE_ORDERS_EVENT,
  useOnlineOrders,
} from '../../state/OnlineOrdersContext'
import { useNotifications } from '../../state/NotificationsContext'
import { HoldDrawer } from './HoldDrawer'
import { HELD_BILLS_EVENT, listDraftBillsApi } from '../../services/orderService'
import { RecentOrdersDrawer } from './RecentOrdersDrawer'
import { StoreStatusDrawer } from './StoreStatusDrawer'
import { brand } from '../../theme/brand'
import { usePrintLogoUrl } from '../../services/usePrintLogo'
import {
  BILLING_REPORTS,
  BILLING_REPORTS_PATH,
} from '../../config/billingReports'

const SIDEBAR_LINKS = [
  { to: '/billing', label: 'Billing', icon: UtensilsCrossed, shortcut: 'Ctrl+B' },
  { to: '/billing/live-orders', label: 'Live Orders', icon: Monitor, shortcut: 'Ctrl+L' },
  { to: '/billing/all-orders', label: 'All Orders', icon: BookOpen, shortcut: 'Ctrl+A' },
  { to: '/billing/kot', label: 'KOT', icon: ChefHat, shortcut: 'Ctrl+K' },
  { to: '/billing/day-end', label: 'Day End', icon: Sun },
  { to: '/billing/logs', label: 'Logs', icon: ScrollText },
] as const

interface BillingHeaderProps {
  billNo: string
  onBillNoChange: (value: string) => void
  /** Enter in the Bill No box: look that bill up. */
  onBillNoSubmit?: (value: string) => void
  onNewOrder: () => void
  onViewKot?: () => void
}

export function BillingHeader({
  billNo,
  onBillNoChange,
  onBillNoSubmit,
  onNewOrder,
  onViewKot,
}: BillingHeaderProps) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { logout, user, canAccess, outletId, encryptedOutletId } = useAuth()
  // Saves the print logo on this computer while online, for bills printed offline.
  usePrintLogoUrl()
  const { billingDrawerOpen, setBillingDrawerOpen } = useChrome()
  const updatePending = useUpdatePending()
  const checkForUpdates = async () => {
    if (!window.desktop) return
    showToast('Checking for updates…', undefined, 'info', undefined, undefined, { update: true })
    const found = await window.desktop.checkForUpdates()
    if (found === 'app' || found === 'ui') window.dispatchEvent(new Event('desktop:update-modal')) // the update window takes over
    else if (found === 'latest') showToast('You are up to date', 'This is the latest version.', 'success', undefined, undefined, { update: true })
    else if (found === 'dev') showToast('Updates are off in the development build', undefined, 'info')
    else showToast('Could not check for updates', 'Check the internet connection and try again.', 'danger')
  }
  const [profileOpen, setProfileOpen] = useState(false)

  const [storeInfoOpen, setStoreInfoOpen] = useState(false)
  const [recentOpen, setRecentOpen] = useState(false)
  const [holdOpen, setHoldOpen] = useState(false)
  const [heldCount, setHeldCount] = useState(0)
  useEffect(() => {
    const update = (event: Event) => setHeldCount((event as CustomEvent<number>).detail)
    window.addEventListener(HELD_BILLS_EVENT, update)
    if (encryptedOutletId) listDraftBillsApi(encryptedOutletId).catch(() => undefined)
    return () => window.removeEventListener(HELD_BILLS_EVENT, update)
  }, [encryptedOutletId])
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const { unreadCount } = useNotifications()
  const { pending: pendingOnlineOrders } = useOnlineOrders()
  const [onlineOrdersOpen, setOnlineOrdersOpen] = useState(false)

  // The new-online-order toast opens this panel when it is clicked on a billing screen.
  useEffect(() => {
    const open = (event: Event) => {
      ;(event as CustomEvent<{ handled: boolean }>).detail.handled = true
      setOnlineOrdersOpen(true)
    }
    window.addEventListener(OPEN_ONLINE_ORDERS_EVENT, open)
    return () => window.removeEventListener(OPEN_ONLINE_ORDERS_EVENT, open)
  }, [])
  const [reportsOpen, setReportsOpen] = useState(() =>
    pathname.startsWith(BILLING_REPORTS_PATH),
  )
  const [billingSettingsOpen, setBillingSettingsOpen] = useState(false)
  const [changelogOpen, setChangelogOpen] = useState(false)

  useEffect(() => {
    if (!billingDrawerOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setBillingDrawerOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [billingDrawerOpen, setBillingDrawerOpen])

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

  function handleLogout() {
    logout()
    navigate('/login')
  }

  function closeDrawer() {
    setBillingDrawerOpen(false)
  }

  return (
    <>
      <header className="flex h-14 shrink-0 items-center gap-1.5 border-b border-line bg-card px-1.5 sm:gap-2 sm:px-3">
        <button
          type="button"
          onClick={() => setBillingDrawerOpen((prev) => !prev)}
          aria-label="Open navigation ([)"
          data-tooltip="Open navigation ([)"
          className="inline-flex size-9 items-center justify-center rounded-lg text-muted hover:bg-page hover:text-ink"
        >
          <Menu size={20} />
        </button>

        <div className="flex items-center gap-2">
          <BrandLogo size={32} />
          <span className="hidden max-w-[140px] truncate text-xs font-bold text-ink sm:block md:max-w-[180px]">
            {brand.shortName}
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
            onKeyDown={(event) => {
              if (event.key === 'Enter') onBillNoSubmit?.(billNo)
            }}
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
              ...(canAccess(ACCEPT_ORDERS_PATH)
                ? [
                    {
                      icon: Globe,
                      label:
                        pendingOnlineOrders.length > 0
                          ? `Online Orders (${pendingOnlineOrders.length} new)`
                          : 'Online Orders',
                      count: pendingOnlineOrders.length,
                      onClick: () => setOnlineOrdersOpen(true),
                    },
                  ]
                : []),
              { icon: Store, label: 'Store', onClick: () => setStoreInfoOpen(true) },
              ...(canAccess('/billing/live-orders')
                ? [
                    {
                      icon: Radio,
                      label: 'Live Orders',
                      onClick: () => navigate('/billing/live-orders'),
                    },
                  ]
                : []),
              ...(canAccess('/billing/all-orders')
                ? [
                    {
                      icon: ConciergeBell,
                      label: 'Orders',
                      onClick: () => navigate('/billing/all-orders'),
                    },
                  ]
                : []),
              { icon: ReceiptText, label: 'Recent', onClick: () => setRecentOpen(true) },
              ...(canAccess('/billing')
                ? [
                    {
                      icon: HoldIcon,
                      label: heldCount > 0 ? `Hold (${heldCount})` : 'Hold',
                      count: heldCount,
                      onClick: () => setHoldOpen(true),
                    },
                  ]
                : []),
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
                      onClick: () => navigate('/table-view'),
                    },
                  ]
                : []),
              { icon: Grid2x2, label: 'View KOT', onClick: onViewKot },
              ...(canAccess('/screens')
                ? [
                    {
                      icon: CookingPot,
                      label: 'Kitchen',
                      onClick: () => navigate('/screens'),
                    },
                  ]
                : []),
              // Desktop app: replaces the old Home / Admin Dashboard icon (both
              // are still in the side menu). Looks for a full app update and a
              // screens-only update; the banner then offers Restart / Reload.
              { icon: CloudDownload, label: updatePending ? 'Update waiting' : 'Check for updates', dot: updatePending, onClick: checkForUpdates },
              {
                icon: Bell,
                label: unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications',
                dot: unreadCount > 0,
                onClick: () => setNotificationsOpen(true),
              },
            ] as {
              icon: typeof BookOpen
              label: string
              dot?: boolean
              count?: number
              onClick?: () => void
            }[]
          ).map(({ icon: Icon, label, dot, count, onClick }) => (
            <button
              key={label}
              type="button"
              aria-label={label}
              data-tooltip={label}
              onClick={onClick}
              className="relative hidden size-8 items-center justify-center rounded-lg text-muted hover:bg-page hover:text-ink sm:inline-flex lg:size-9"
            >
              <Icon size={16} />
              {dot ? (
                <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-primary ring-2 ring-card" />
              ) : null}
              {count ? (
                <span className="absolute -right-0.5 -top-0.5 inline-flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold leading-4 text-white ring-2 ring-card">
                  {count > 9 ? '9+' : count}
                </span>
              ) : null}
            </button>
          ))}

          <div className="relative">
            <button
              type="button"
              data-profile-trigger
              aria-label={user?.name ?? 'Profile'}
              data-tooltip={user?.name ?? 'Profile'}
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
                  {window.desktop?.version ? (
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                        App version
                      </p>
                      <p className="mt-0.5 text-xs font-medium text-ink">
                        {window.desktop.version}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false)
                          window.dispatchEvent(new Event('desktop:update-preview'))
                        }}
                        className="mt-1 text-[11px] font-medium text-primary hover:underline"
                      >
                        Preview update window
                      </button>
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
            aria-label="Logout"
            data-tooltip="Logout"
            className="inline-flex size-9 items-center justify-center rounded-lg text-muted hover:bg-page hover:text-primary"
          >
            <LogOut size={16} />
          </button>
        </div>
      </header>

      {/* ─── Side Drawer ─── */}
      {billingDrawerOpen ? (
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
                <span className="text-sm font-bold text-ink">
                  {brand.shortName}
                </span>
              </div>
              <button
                type="button"
                onClick={closeDrawer}
                aria-label="Close"
                data-tooltip="Close"
                className="rounded-lg p-1.5 text-muted hover:bg-page hover:text-ink"
              >
                <X size={18} />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-2">
              <ul className="space-y-0.5">
                {SIDEBAR_LINKS.filter(({ to }) => canAccess(to)).map(
                  ({ to, label, icon: Icon }) => {
                    const active =
                      to === '/billing'
                        ? pathname === '/billing'
                        : pathname.startsWith(to)
                    return (
                      <Fragment key={to}>
                      {to === '/billing/logs' ? (
                        <li>
                          <button
                            type="button"
                            onClick={() => {
                              if (canAccess('/reports')) {
                                closeDrawer()
                                navigate('/reports')
                                return
                              }
                              setReportsOpen((open) => !open)
                            }}
                            aria-expanded={reportsOpen}
                            className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                              (pathname.startsWith(BILLING_REPORTS_PATH) || pathname === '/reports')
                                ? 'font-semibold text-primary'
                                : 'text-ink hover:bg-page'
                            }`}
                          >
                            <LayoutDashboard
                              size={18}
                              className={
                                (pathname.startsWith(BILLING_REPORTS_PATH) || pathname === '/reports')
                                  ? 'text-primary'
                                  : 'text-muted'
                              }
                            />
                            <span className="flex-1">Reports</span>
                            {canAccess('/reports') ? null : (
                              <ChevronDown
                                size={16}
                                className={`text-muted transition-transform ${
                                  reportsOpen ? 'rotate-180' : ''
                                }`}
                              />
                            )}
                          </button>
                          {reportsOpen ? (
                            <ul className="mt-0.5 space-y-0.5 pl-5">
                              {BILLING_REPORTS.map((report) => {
                                const reportPath = `${BILLING_REPORTS_PATH}/${report.slug}`
                                const reportActive = pathname === reportPath
                                return (
                                  <li key={report.slug}>
                                    <Link
                                      to={reportPath}
                                      onClick={closeDrawer}
                                      aria-current={reportActive ? 'page' : undefined}
                                      className={`block rounded-lg px-3 py-2 text-sm ${
                                        reportActive
                                          ? 'bg-primary/10 font-semibold text-primary'
                                          : 'text-ink hover:bg-page'
                                      }`}
                                    >
                                      {report.label}
                                    </Link>
                                  </li>
                                )
                              })}
                            </ul>
                          ) : null}
                        </li>
                      ) : null}
                      <li>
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
                            className={
                              active ? 'text-primary' : 'text-muted'
                            }
                          />
                          {label}
                        </Link>
                      </li>
                      {to === '/billing' && canAccess('/billing/operations') ? (
                        <li>
                          <Link
                            to="/billing/operations"
                            onClick={closeDrawer}
                            aria-current={
                              pathname.startsWith('/billing/operations') ? 'page' : undefined
                            }
                            className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium ${
                              pathname.startsWith('/billing/operations')
                                ? 'bg-primary/10 font-semibold text-primary'
                                : 'text-ink hover:bg-page'
                            }`}
                          >
                            <SlidersHorizontal
                              size={18}
                              className={
                                pathname.startsWith('/billing/operations')
                                  ? 'text-primary'
                                  : 'text-muted'
                              }
                            />
                            Operations
                          </Link>
                        </li>
                      ) : null}
                      </Fragment>
                    )
                  },
                )}

                {canAccess('/billing/settings') ? (
                  <li>
                    <Link
                      to="/billing/settings"
                      onClick={closeDrawer}
                      aria-current={
                        pathname.startsWith('/billing/settings') ? 'page' : undefined
                      }
                      className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium ${
                        pathname.startsWith('/billing/settings')
                          ? 'bg-primary/10 font-semibold text-primary'
                          : 'text-ink hover:bg-page'
                      }`}
                    >
                      <Settings
                        size={18}
                        className={
                          pathname.startsWith('/billing/settings')
                            ? 'text-primary'
                            : 'text-muted'
                        }
                      />
                      Outlet Settings
                    </Link>
                  </li>
                ) : null}

                <li>
                  <button
                    type="button"
                    onClick={() => {
                      closeDrawer()
                      setChangelogOpen(true)
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-ink hover:bg-page"
                  >
                    <Sparkles size={18} className="text-muted" />
                    What&apos;s New
                  </button>
                </li>

                <li>
                  <InstallAppButton />
                </li>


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

            <div className="space-y-1.5 border-t border-line bg-page/60 px-4 py-3 text-xs">
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted">Outlet ID</span>
                <span className="font-semibold text-ink">{outletId ?? '—'}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted">Version</span>
                <span className="font-semibold text-ink">{brand.appVersion}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted">Biller</span>
                <span className="max-w-[160px] truncate font-semibold text-ink">
                  {user?.name ?? '—'}
                </span>
              </div>
            </div>
          </aside>
        </div>
      ) : null}

      <StoreStatusDrawer open={storeInfoOpen} onClose={() => setStoreInfoOpen(false)} />
      <RecentOrdersDrawer open={recentOpen} onClose={() => setRecentOpen(false)} />
      <HoldDrawer open={holdOpen} onClose={() => setHoldOpen(false)} />
      <OnlineOrdersDrawer open={onlineOrdersOpen} onClose={() => setOnlineOrdersOpen(false)} />
      <BillingNotificationsDrawer
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
      />

      {/* ─── MODAL: Billing Settings ─── */}
      <ChangelogModal open={changelogOpen} onClose={() => setChangelogOpen(false)} />

      {billingSettingsOpen ? (
        <BillingSettingsModal onClose={() => setBillingSettingsOpen(false)} />
      ) : null}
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
