import type { AuthUser } from '../services/authService'

/** True for the Super Admin role, the only one that may create outlets (the API enforces it too). */
export function isSuperAdminUser(user: AuthUser | null | undefined): boolean {
  return user?.role?.code?.trim().toLowerCase() === 'superadmin'
}

/** True when the signed-in user is an Admin (role code/name or outlet group). */
export function isAdminUser(user: AuthUser | null | undefined): boolean {
  if (!user) return false
  const roleCode = user.role?.code?.trim().toLowerCase()
  const roleName = user.role?.name?.trim().toLowerCase()
  if (roleCode === 'admin' || roleName === 'admin') return true
  if (isSuperAdminUser(user)) return true
  return user.groups.some((group) => group.trim().toLowerCase() === 'admin')
}
