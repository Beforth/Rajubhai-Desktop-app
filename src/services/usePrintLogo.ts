import { useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { getOutletSettingsApi } from './outletService'

const CACHE_MS = 60_000
const cache = new Map<string, { url: string; at: number }>()
const inflight = new Map<string, Promise<string>>()

// A copy of the logo stays on this computer, so a bill printed with no internet looks the same.
const storeKey = (outletId: string) => `rajubhai.printLogo.${outletId}`
const stored = (outletId: string) => localStorage.getItem(storeKey(outletId)) ?? ''

async function asDataUrl(url: string): Promise<string> {
  const response = await fetch(url, { signal: AbortSignal.timeout(10_000) })
  if (!response.ok) throw new Error(`Logo download failed (${response.status})`)
  const blob = await response.blob()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

async function keepCopy(outletId: string, url: string): Promise<string> {
  if (!url) {
    localStorage.removeItem(storeKey(outletId))
    return ''
  }
  try {
    const data = await asDataUrl(url)
    try {
      localStorage.setItem(storeKey(outletId), data)
    } catch {
      // Too big to keep: it still prints while online.
    }
    return data
  } catch {
    return stored(outletId) || url
  }
}

async function loadLogo(outletId: string): Promise<string> {
  const hit = cache.get(outletId)
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.url
  const pending = inflight.get(outletId)
  if (pending) return pending
  const request = getOutletSettingsApi(outletId, 'print')
    .then((data) => keepCopy(outletId, typeof data.print_logo === 'string' ? data.print_logo : ''))
    .then((url) => {
      cache.set(outletId, { url, at: Date.now() })
      return url
    })
    .finally(() => inflight.delete(outletId))
  inflight.set(outletId, request)
  return request
}

/** The outlet's print logo (Print Settings > Print Logo), or '' when none is set. */
export function usePrintLogoUrl(): string {
  const { encryptedOutletId } = useAuth()
  const [url, setUrl] = useState(
    () => (encryptedOutletId ? (cache.get(encryptedOutletId)?.url ?? stored(encryptedOutletId)) : ''),
  )

  useEffect(() => {
    if (!encryptedOutletId) return
    let cancelled = false
    loadLogo(encryptedOutletId)
      .then((value) => {
        if (!cancelled) setUrl(value)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [encryptedOutletId])

  return url
}
