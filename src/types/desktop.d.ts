export type PrintJob = 'bill' | 'kot' | 'report'

export interface DesktopPrinter {
  name: string
  displayName: string
}

export interface DesktopSettings {
  apiUrl: string
  printers: Record<PrintJob, string>
  /** Millimetres to move bills and KOTs left on the paper. */
  leftShiftMm: number
}

/** Encrypted on-disk store used for offline billing (see electron/offlineDb.ts). */
export interface DesktopOffline {
  get: (ns: string, k: string) => Promise<unknown>
  set: (ns: string, k: string, value: unknown) => Promise<void>
  del: (ns: string, k: string) => Promise<void>
  clear: (ns: string) => Promise<void>
  outboxAdd: (entry: unknown) => Promise<number>
  outboxList: () => Promise<Array<Record<string, unknown> & { id: number; at: number }>>
  outboxUpdate: (id: number, patch: Record<string, unknown>) => Promise<void>
  outboxRemove: (id: number) => Promise<void>
  accountSave: (username: string, password: string, payload: unknown) => Promise<void>
  accountVerify: (username: string, password: string) => Promise<unknown>
}

/** One update event. Sizes are bytes; `total`/`transferred`/`speed` come from the running download. */
export interface DesktopUpdate {
  kind?: 'ui'
  state: 'available' | 'downloading' | 'ready' | 'error'
  version?: string
  percent?: number
  /** What "Update now" downloads: the fast-update package, else (at most) the full installer. */
  size?: number
  /** True when the update is the small package and a restart takes seconds. */
  fast?: boolean
  /** Why an update failed, to show the cashier. */
  message?: string
  /** Bytes the download really needs (less than `size` when only changed blocks are fetched). */
  total?: number
  transferred?: number
  speed?: number
  /** Set when a Windows notification was clicked: open the update window. */
  open?: boolean
}

export interface DesktopApi {
  /** POS server address chosen for this computer. */
  apiUrl: string
  /** Installed app version, e.g. 1.0.5. */
  version: string
  listPrinters: () => Promise<DesktopPrinter[]>
  getSettings: () => Promise<DesktopSettings>
  saveSettings: (settings: Partial<DesktopSettings>) => Promise<DesktopSettings>
  print: (job: PrintJob) => Promise<{ ok: boolean; reason?: string }>
  testPrint: (job: PrintJob) => Promise<{ ok: boolean; reason?: string }>
  offline: DesktopOffline
  /**
   * A newer release is downloading or ready. `kind: 'ui'` is a screens-only update (apply = reload the
   * page); otherwise it is a full app update (install = restart). Returns an unsubscribe.
   */
  onUpdate: (cb: (u: DesktopUpdate) => void) => () => void
  /** Start downloading the update found by the last check. */
  downloadUpdate: () => Promise<void>
  installUpdate: () => Promise<void>
  applyUiUpdate: () => Promise<void>
  /** Look for a full app update and a screens update now. */
  checkForUpdates: () => Promise<'dev' | 'app' | 'ui' | 'latest' | 'error'>
  /** Tell the shell the page rendered, so a downloaded screens bundle is kept. */
  uiReady: () => Promise<void>
}

declare global {
  interface Window {
    /** Present only inside the Electron desktop app. */
    desktop?: DesktopApi
  }
}
