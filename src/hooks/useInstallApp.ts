import { useCallback, useSyncExternalStore } from 'react'

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent)

// The browser fires `beforeinstallprompt` once, early in page load, usually
// before any sidebar has mounted. Listen from module load (main.tsx imports
// this file) and keep the event until a button uses it.
let promptEvent: InstallPromptEvent | null = null
let installed = isStandalone()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((fn) => fn())

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  promptEvent = e as InstallPromptEvent
  emit()
})
window.addEventListener('appinstalled', () => {
  installed = true
  promptEvent = null
  emit()
})

const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}

/** Drives the "Download app" button. */
export function useInstallApp() {
  const hasPrompt = useSyncExternalStore(subscribe, () => promptEvent !== null)
  const isInstalled = useSyncExternalStore(subscribe, () => installed)

  const install = useCallback(async (): Promise<boolean> => {
    if (!promptEvent) return false
    const event = promptEvent
    promptEvent = null
    emit()
    await event.prompt()
    await event.userChoice
    return true
  }, [])

  return {
    /** Hidden only once the app is installed. */
    canInstall: !isInstalled,
    hasPrompt,
    ios: isIos(),
    install,
  }
}
