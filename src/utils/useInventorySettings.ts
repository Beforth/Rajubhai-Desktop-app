import { useCallback } from 'react'

import { useAuth } from '../auth/AuthContext'
import { ApiError } from '../services/apiClient'
import {
  getInventorySettingsApi,
  updateInventorySettingsApi,
  type InventorySettingsPayload,
} from '../services/inventoryService'
import { showToast } from './toast'
import { useReport } from './useReport'

/** Loads the outlet's inventory settings while `open`, and saves a patch. */
export function useInventorySettings(open: boolean) {
  const { encryptedOutletId } = useAuth()
  const load = useCallback(
    () =>
      open && encryptedOutletId
        ? getInventorySettingsApi(encryptedOutletId)
        : null,
    [open, encryptedOutletId],
  )
  const { data: settings, loading } = useReport(load)

  /** Resolves true once saved. */
  async function save(patch: InventorySettingsPayload) {
    if (!encryptedOutletId) return false
    try {
      await updateInventorySettingsApi(encryptedOutletId, patch)
      showToast('Settings saved')
      return true
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Unable to save settings',
      )
      return false
    }
  }

  return { settings, loading, save }
}
