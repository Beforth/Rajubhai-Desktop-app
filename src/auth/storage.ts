export const AUTH_TOKEN_KEY = 'rajubhai.auth.token'
export const AUTH_REFRESH_KEY = 'rajubhai.auth.refresh'
export const AUTH_USER_KEY = 'rajubhai.auth.user'
export const AUTH_PERMISSIONS_KEY = 'rajubhai.auth.permissions'
export const AUTH_OUTLET_KEY = 'rajubhai.auth.outletId'
export const AUTH_ENCRYPTED_OUTLET_KEY = 'rajubhai.auth.encryptedOutletId'

export const AUTH_STORAGE_KEYS = [
  AUTH_TOKEN_KEY,
  AUTH_REFRESH_KEY,
  AUTH_USER_KEY,
  AUTH_PERMISSIONS_KEY,
  AUTH_OUTLET_KEY,
  AUTH_ENCRYPTED_OUTLET_KEY,
] as const

export function clearAuthStorage(): void {
  for (const key of AUTH_STORAGE_KEYS) {
    localStorage.removeItem(key)
  }
}

// Super Admin only: the outlet they were last working in. It is NOT part of AUTH_STORAGE_KEYS, so
// logging out keeps it, and the next sign-in on this device goes straight back to that outlet.
const LAST_OUTLET_KEY = 'rajubhai.lastOutlet'

export function rememberLastOutlet(identifier: string, outletId: number): void {
  localStorage.setItem(LAST_OUTLET_KEY, JSON.stringify({ identifier: identifier.trim().toLowerCase(), outletId }))
}

/** The remembered outlet for this login name, or null. */
export function lastOutletFor(identifier: string): number | null {
  try {
    const saved = JSON.parse(localStorage.getItem(LAST_OUTLET_KEY) ?? 'null') as { identifier?: string; outletId?: number } | null
    if (saved?.identifier === identifier.trim().toLowerCase() && Number.isFinite(saved.outletId)) return saved.outletId ?? null
  } catch {
    /* unreadable: ask for the outlet as before */
  }
  return null
}

/** The signed-in Super Admin switched outlets: keep the new one (only if one is remembered for them). */
export function updateLastOutlet(outletId: number): void {
  try {
    const saved = JSON.parse(localStorage.getItem(LAST_OUTLET_KEY) ?? 'null') as { identifier?: string } | null
    if (saved?.identifier) localStorage.setItem(LAST_OUTLET_KEY, JSON.stringify({ ...saved, outletId }))
  } catch {
    /* ignore */
  }
}
