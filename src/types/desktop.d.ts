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

export interface DesktopApi {
  /** POS server address chosen for this computer. */
  apiUrl: string
  listPrinters: () => Promise<DesktopPrinter[]>
  getSettings: () => Promise<DesktopSettings>
  saveSettings: (settings: Partial<DesktopSettings>) => Promise<DesktopSettings>
  print: (job: PrintJob) => Promise<{ ok: boolean; reason?: string }>
  testPrint: (job: PrintJob) => Promise<{ ok: boolean; reason?: string }>
  offline: DesktopOffline
}

declare global {
  interface Window {
    /** Present only inside the Electron desktop app. */
    desktop?: DesktopApi
  }
}
