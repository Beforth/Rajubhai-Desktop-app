import { Download } from 'lucide-react'
import { useInstallApp } from '../../hooks/useInstallApp'
import { showToast } from '../../utils/toast'
import { IconButton } from './IconButton'

/** Installs the POS as an app (PWA). Hidden when already installed or unsupported. */
export function InstallAppButton({ variant = 'menu' }: { variant?: 'icon' | 'menu' }) {
  const { canInstall, ios, install } = useInstallApp()
  if (!canInstall) return null

  // No native prompt (iPhone, or the browser has not offered one): explain the manual way.
  const onClick = async () => {
    if (await install()) return
    showToast(
      'Install app',
      ios
        ? 'Tap the Share button, then "Add to Home Screen".'
        : 'Open the browser menu (⋮) and choose "Install app" or "Add to Home screen".',
      'neutral',
    )
  }

  if (variant === 'icon') {
    return (
      <IconButton label="Download app" onClick={onClick}>
        <Download size={18} />
      </IconButton>
    )
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-ink hover:bg-page"
    >
      <Download size={18} className="text-muted" />
      Download app
    </button>
  )
}
