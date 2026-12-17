import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './utils/toast.css'
import './desktop/printPatch'
import App from './App.tsx'
import { OfflineStatus } from './components/desktop/OfflineStatus'
import { UpdateBanner } from './components/desktop/UpdateBanner'
import { startOffline } from './offline'

startOffline()
// Five quiet seconds after start = the screens work, so keep a downloaded screens update.
setTimeout(() => void window.desktop?.uiReady(), 5000)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <OfflineStatus />
    <UpdateBanner />
  </StrictMode>,
)
