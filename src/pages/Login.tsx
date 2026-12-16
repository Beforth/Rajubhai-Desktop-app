import { useState } from 'react'
import { LoginPage } from '../components/auth/LoginPage'
import { DesktopSettingsModal } from '../components/desktop/DesktopSettingsModal'

export default function Login() {
  const [settingsOpen, setSettingsOpen] = useState(false)
  return (
    <>
      <LoginPage />
      {window.desktop ? (
        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="fixed bottom-4 right-4 z-40 rounded-lg border border-line bg-card px-3 py-2 text-xs font-semibold text-ink shadow hover:bg-page"
        >
          Server address
        </button>
      ) : null}
      {settingsOpen ? <DesktopSettingsModal mode="server" onClose={() => setSettingsOpen(false)} /> : null}
    </>
  )
}
