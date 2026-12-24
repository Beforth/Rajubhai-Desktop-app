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
import { Navigate, useLocation } from 'react-router-dom'
import { showToast } from '../utils/toast'
import {
  fetchPermissionsApi,
  loginApi,
  type AuthUser,
  type LoginCredentials,
  type LoginResult,
} from '../services/authService'
import { ApiError } from '../services/apiClient'
import { getPermissionCatalogApi } from '../services/permissionService'
import { isOnline, probeNow } from '../offline/connectivity'
import { useRoles } from '../state/RoleContext'
import { useInventoryMasters } from '../state/InventoryMastersContext'
import { switchOutletApi } from '../services/outletService'
import {
  AUTH_ENCRYPTED_OUTLET_KEY,
  AUTH_OUTLET_KEY,
  AUTH_PERMISSIONS_KEY,
  AUTH_REFRESH_KEY,
  AUTH_TOKEN_KEY,
  AUTH_USER_KEY,
  clearAuthStorage,
  lastOutletFor,
  rememberLastOutlet,
  updateLastOutlet,
} from './storage'
import { isAdminUser, isSuperAdminUser } from './isAdmin'
import {
  OUTLET_GATE_PERMISSION,
  isCashierRestrictedPath,
  isCashierUser,
  resolveRequiredCodename,
} from './routePermissions'

interface AuthContextValue {
  token: string | null
  refresh: string | null
  user: AuthUser | null
  permissions: string[]
  /** False until the boot-time permission refresh has resolved (or failed). */
  permissionsReady: boolean
  outletId: number | null
  encryptedOutletId: string | null
  isAuthenticated: boolean
  /** Admin role/group only — used for admin-dashboard entry points. */
  isAdmin: boolean
  /** Super Admin role only — the one role that can create outlets. */
  isSuperAdmin: boolean
  hasPermission: (codename: string) => boolean
  /** URL name → qualified POS codename required by each gated screen. */
  screens: Record<string, string>
  /** Codename a pathname requires, or null when it is not gated. */
  requiredPermission: (pathname: string) => string | null
  /** Hybrid gate: outlet permission OR the screen's catalog codename. */
  canAccess: (pathname: string) => boolean
  /**
   * First screen the user may open — admins /dashboard, cashiers the All Orders
   * board, billers /billing, captains the floor plan in captain mode.
   */
  homePath: () => string
  login: (
    credentials: LoginCredentials,
  ) => Promise<{ permissions: string[]; user: AuthUser }>
  logout: () => void
  updateProfile: (patch: Partial<AuthUser>) => void
  switchOutlet: (outletId: number) => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

function readStoredUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(AUTH_USER_KEY)
    return raw ? (JSON.parse(raw) as AuthUser) : null
  } catch {
    return null
  }
}

function readStoredPermissions(): string[] {
  try {
    const raw = localStorage.getItem(AUTH_PERMISSIONS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : []
  } catch {
    return []
  }
}

function readStoredOutletId(): number | null {
  const raw = localStorage.getItem(AUTH_OUTLET_KEY)
  if (!raw) return null
  const n = Number(raw)
  return Number.isFinite(n) ? n : null
}

function readStoredEncryptedOutletId(): string | null {
  return localStorage.getItem(AUTH_ENCRYPTED_OUTLET_KEY)
}

/** Derive the encrypted id for the active outlet from the memberships list. */
function encryptedIdForOutlet(
  user: AuthUser | null,
  outletId: number | null,
): string | null {
  if (!user || outletId == null) return null
  return (
    user.memberships.find((m) => m.outletId === outletId)?.encryptedId ?? null
  )
}

/**
 * Sign in. Online this is the normal login, and the account is remembered on this computer (the
 * password only as a salted hash, in the encrypted offline store). With the server out of reach
 * the same name and password are checked against that, so billing can start without internet.
 */
async function signIn(credentials: LoginCredentials): Promise<LoginResult> {
  const offline = window.desktop?.offline
  const savedHere = async () =>
    ((await offline?.accountVerify(credentials.identifier, credentials.password)) ?? null) as LoginResult | null
  const notSaved = () =>
    new ApiError(
      'The server cannot be reached, and this login has not been used on this computer yet (or the password is wrong).',
      0,
    )
  const fromServer = async () => {
    const result = await loginApi(credentials)
    void offline?.accountSave(credentials.identifier, credentials.password, result)
    return result
  }
  if (offline) {
    // The login request has no time limit, so on a dead connection it just waits. Ask the server
    // first. A login this computer already knows waits only a moment (not at all when the app
    // already knows it is offline); a new one gets the full time.
    const saved = await savedHere()
    const up = saved ? isOnline() && (await probeNow(1_500)) : await probeNow()
    if (!up) {
      if (!saved) throw notSaved()
      // The server may only be slow: if it answers later, keep its new keys for the next request.
      void fromServer()
        .then((fresh) => {
          if (localStorage.getItem(AUTH_TOKEN_KEY) !== saved.token) return // signed out meanwhile
          localStorage.setItem(AUTH_TOKEN_KEY, fresh.token)
          localStorage.setItem(AUTH_REFRESH_KEY, fresh.refresh)
        })
        .catch(() => undefined)
      return saved
    }
  }
  try {
    return await fromServer()
  } catch (error) {
    if (!offline || !(error instanceof ApiError) || error.status !== 0) throw error
    const saved = await savedHere()
    if (saved) return saved
    throw notSaved()
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const { clearRoles } = useRoles()
  const { clearMasters } = useInventoryMasters()
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem(AUTH_TOKEN_KEY),
  )
  const [refresh, setRefresh] = useState<string | null>(() =>
    localStorage.getItem(AUTH_REFRESH_KEY),
  )
  const [user, setUser] = useState<AuthUser | null>(readStoredUser)
  const [permissions, setPermissions] = useState<string[]>(readStoredPermissions)
  const [permissionsReady, setPermissionsReady] = useState(false)
  const [outletId, setOutletId] = useState<number | null>(readStoredOutletId)
  const [encryptedOutletId, setEncryptedOutletId] = useState<string | null>(
    readStoredEncryptedOutletId,
  )
  const [screens, setScreens] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!token) {
      setScreens({})
      return
    }
    let cancelled = false
    getPermissionCatalogApi()
      .then((catalog) => {
        if (!cancelled) setScreens(catalog.screens ?? {})
      })
      .catch(() => {
        // Catalog is best-effort: without it the route guard cannot restrict,
        // but the backend still enforces every permission.
      })
    return () => {
      cancelled = true
    }
  }, [token])

  // Refresh the permission snapshot from the server on each app start. The
  // stored snapshot is only rewritten at login, so backend-side changes (e.g.
  // group permission templates) would otherwise leave route guards denying
  // screens until the user logs out and back in.
  useEffect(() => {
    if (!token) return
    let cancelled = false
    fetchPermissionsApi(token)
      .then(({ permissions: freshPermissions }) => {
        if (cancelled) return
        localStorage.setItem(
          AUTH_PERMISSIONS_KEY,
          JSON.stringify(freshPermissions),
        )
        setPermissions(freshPermissions)
      })
      .catch(() => {
        // Best-effort refresh: the stored snapshot still applies on failure.
      })
      .finally(() => {
        if (!cancelled) setPermissionsReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [token])

  const login = useCallback(async (credentials: LoginCredentials) => {
    // A Super Admin signs straight back into the outlet they were in at logout, with no outlet
    // question. If that outlet is no longer valid the server asks to choose, as before.
    const remembered = credentials.outletId == null ? lastOutletFor(credentials.identifier) : null
    const result = await signIn(remembered != null ? { ...credentials, outletId: remembered } : credentials)
    if (isSuperAdminUser(result.user) && result.outletId != null) rememberLastOutlet(credentials.identifier, result.outletId)
    localStorage.setItem(AUTH_TOKEN_KEY, result.token)
    localStorage.setItem(AUTH_REFRESH_KEY, result.refresh)
    localStorage.setItem(AUTH_USER_KEY, JSON.stringify(result.user))
    localStorage.setItem(
      AUTH_PERMISSIONS_KEY,
      JSON.stringify(result.permissions),
    )
    if (result.outletId != null) {
      localStorage.setItem(AUTH_OUTLET_KEY, String(result.outletId))
    } else {
      localStorage.removeItem(AUTH_OUTLET_KEY)
    }
    const encryptedId = encryptedIdForOutlet(result.user, result.outletId)
    if (encryptedId) {
      localStorage.setItem(AUTH_ENCRYPTED_OUTLET_KEY, encryptedId)
    } else {
      localStorage.removeItem(AUTH_ENCRYPTED_OUTLET_KEY)
    }
    setToken(result.token)
    setRefresh(result.refresh)
    setUser(result.user)
    setPermissions(result.permissions)
    setPermissionsReady(true)
    setOutletId(result.outletId)
    setEncryptedOutletId(encryptedId)
    // The user is returned alongside the permissions because the landing
    // screen is role-aware: a cashier and a biller hold identical permissions
    // but land on different screens, so the caller needs both.
    return { permissions: result.permissions, user: result.user }
  }, [])

  const logout = useCallback(() => {
    clearAuthStorage()
    clearRoles()
    clearMasters()
    setToken(null)
    setRefresh(null)
    setUser(null)
    setPermissions([])
    setPermissionsReady(false)
    setOutletId(null)
    setEncryptedOutletId(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const updateProfile = useCallback((patch: Partial<AuthUser>) => {
    setUser((prev) => {
      if (!prev) return prev
      const next = { ...prev, ...patch }
      localStorage.setItem(AUTH_USER_KEY, JSON.stringify(next))
      return next
    })
  }, [])

  const hasPermission = useCallback(
    (codename: string) => permissions.includes(codename),
    [permissions],
  )

  const requiredPermission = useCallback(
    (pathname: string): string | null =>
      resolveRequiredCodename(pathname, screens),
    [screens],
  )

  const canAccess = useCallback(
    (pathname: string): boolean => {
      // A cashier never sees Menu, Reports or Management. Checked before the
      // permission lookup because some of those screens map to a right a
      // cashier legitimately holds (`pos_item_master_read` gates
      // `/menu/multi-item-images`), so permission alone would let them in.
      if (isCashierUser(user) && isCashierRestrictedPath(pathname)) return false
      const codename = requiredPermission(pathname)
      if (!codename) return true
      return (
        hasPermission(OUTLET_GATE_PERMISSION) || hasPermission(codename)
      )
    },
    [requiredPermission, hasPermission, user],
  )

  const homePath = useCallback((): string => {
    // The desktop app is the billing panel; /profile is the always-open fallback.
    return canAccess('/billing') ? '/billing' : '/profile'
  }, [canAccess])

  const switchOutlet = useCallback(
    async (targetOutletId: number) => {
      const summary = await switchOutletApi(targetOutletId)
      // The server scopes by the outlet inside the token, so adopt the new one.
      const activeToken = summary.access ?? token
      if (summary.access && summary.refresh) {
        localStorage.setItem(AUTH_TOKEN_KEY, summary.access)
        localStorage.setItem(AUTH_REFRESH_KEY, summary.refresh)
        setToken(summary.access)
        setRefresh(summary.refresh)
      }
      localStorage.setItem(AUTH_OUTLET_KEY, String(summary.outlet_id))
      if (summary.encrypted_id) {
        localStorage.setItem(AUTH_ENCRYPTED_OUTLET_KEY, summary.encrypted_id)
      } else {
        localStorage.removeItem(AUTH_ENCRYPTED_OUTLET_KEY)
      }
      setOutletId(summary.outlet_id)
      setEncryptedOutletId(summary.encrypted_id ?? null)
      if (isSuperAdminUser(user)) updateLastOutlet(summary.outlet_id)

      setUser((prev) => {
        if (!prev) return prev
        const next: AuthUser = {
          ...prev,
          outlet: summary.outlet_name,
          outletId: summary.outlet_id,
          groups: summary.groups,
        }
        if (summary.encrypted_id) {
          next.encryptedOutletId = summary.encrypted_id
        }
        localStorage.setItem(AUTH_USER_KEY, JSON.stringify(next))
        return next
      })

      if (activeToken) {
        const perm = await fetchPermissionsApi(activeToken)
        localStorage.setItem(
          AUTH_PERMISSIONS_KEY,
          JSON.stringify(perm.permissions),
        )
        setPermissions(perm.permissions)
      }
    },
    [token, user],
  )

  const isAdmin = isAdminUser(user)
  const isSuperAdmin = isSuperAdminUser(user)

  const value = useMemo<AuthContextValue>(
    () => ({
      token,
      refresh,
      user,
      permissions,
      permissionsReady,
      outletId,
      encryptedOutletId,
      isAuthenticated: Boolean(token),
      isAdmin,
      isSuperAdmin,
      hasPermission,
      screens,
      requiredPermission,
      canAccess,
      homePath,
      login,
      logout,
      updateProfile,
      switchOutlet,
    }),
    [
      token,
      refresh,
      user,
      permissions,
      permissionsReady,
      outletId,
      encryptedOutletId,
      isAdmin,
      isSuperAdmin,
      hasPermission,
      screens,
      requiredPermission,
      canAccess,
      homePath,
      login,
      logout,
      updateProfile,
      switchOutlet,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider')
  return ctx
}

/** Redirects unauthenticated visitors to /login, preserving origin. */
export function ProtectedRoute({ children }: { children: ReactNode }) {
  const {
    isAuthenticated,
    permissionsReady,
    canAccess,
    requiredPermission,
    homePath,
    user,
  } = useAuth()
  const location = useLocation()
  const notifiedRef = useRef<string | null>(null)

  const codename = isAuthenticated ? requiredPermission(location.pathname) : null
  const allowed = !codename || canAccess(location.pathname)
  // A cashier turned away from Menu, Reports or Management is refused by role,
  // not by a missing right. Naming the codename here would tell them to obtain a
  // permission they already hold (`pos_item_master_read` gates
  // `/menu/multi-item-images`), so the message states the role rule instead.
  const roleRestricted =
    !allowed && isCashierUser(user) && isCashierRestrictedPath(location.pathname)

  useEffect(() => {
    if (!isAuthenticated || !codename || allowed) return
    if (notifiedRef.current === location.pathname) return
    notifiedRef.current = location.pathname
    showToast(
      roleRestricted
        ? 'Menu, Reports and Management are not available for your role.'
        : `Permission denied. Required permission: ${codename}.`,
    )
  }, [isAuthenticated, codename, allowed, roleRestricted, location.pathname])

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }
  if (!permissionsReady) {
    // Wait for the boot-time permission refresh before ruling on access so a
    // stale snapshot can never deny (or falsely allow) a gated screen.
    return (
      <div className="flex h-dvh items-center justify-center bg-page text-muted">
        <span className="text-sm">Checking permissions…</span>
      </div>
    )
  }
  if (!allowed) {
    return <Navigate to={homePath()} replace />
  }
  return children
}
