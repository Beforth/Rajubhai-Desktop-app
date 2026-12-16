/**
 * API base URL. In the desktop app it is the POS server address saved on this computer
 * (set by the installer; override with POS_API_URL or settings.json). In a plain browser, an empty string uses the Vite proxy.
 */
export const API_BASE_URL = (
  window.desktop?.apiUrl ??
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ??
  ''
).replace(/\/+$/, '')
