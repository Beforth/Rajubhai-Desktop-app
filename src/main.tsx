import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './utils/toast.css'
import './desktop/printPatch'
import App from './App.tsx'
import { OfflineStatus } from './components/desktop/OfflineStatus'
import { startOffline } from './offline'

startOffline()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <OfflineStatus />
  </StrictMode>,
)
