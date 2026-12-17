import { contextBridge, ipcRenderer } from 'electron'

type PrintJob = 'bill' | 'kot' | 'report'

// The API address is needed synchronously, before the React app loads.
const { apiUrl, version } = ipcRenderer.sendSync('desktop:config') as { apiUrl: string; version: string }

contextBridge.exposeInMainWorld('desktop', {
  apiUrl,
  version,
  listPrinters: () => ipcRenderer.invoke('desktop:printers'),
  getSettings: () => ipcRenderer.invoke('desktop:settings:get'),
  saveSettings: (settings: unknown) => ipcRenderer.invoke('desktop:settings:set', settings),
  print: (job: PrintJob) => ipcRenderer.invoke('desktop:print', job),
  testPrint: (job: PrintJob) => ipcRenderer.invoke('desktop:test-print', job),
  onUpdate: (cb: (u: Record<string, unknown>) => void) => {
    const handler = (_e: unknown, u: Record<string, unknown>) => cb(u)
    ipcRenderer.on('desktop:update', handler)
    return () => ipcRenderer.removeListener('desktop:update', handler)
  },
  downloadUpdate: () => ipcRenderer.invoke('desktop:update:download'),
  installUpdate: () => ipcRenderer.invoke('desktop:update:install'),
  checkForUpdates: () => ipcRenderer.invoke('desktop:update:check'),
  applyUiUpdate: () => ipcRenderer.invoke('desktop:ui:apply'),
  uiReady: () => ipcRenderer.invoke('desktop:ui:ok'),
  offline: {
    get: (ns: string, k: string) => ipcRenderer.invoke('offline:get', ns, k),
    set: (ns: string, k: string, value: unknown) => ipcRenderer.invoke('offline:set', ns, k, value),
    del: (ns: string, k: string) => ipcRenderer.invoke('offline:del', ns, k),
    clear: (ns: string) => ipcRenderer.invoke('offline:clear', ns),
    outboxAdd: (entry: unknown) => ipcRenderer.invoke('offline:outbox:add', entry),
    outboxList: () => ipcRenderer.invoke('offline:outbox:list'),
    outboxUpdate: (id: number, patch: unknown) => ipcRenderer.invoke('offline:outbox:update', id, patch),
    outboxRemove: (id: number) => ipcRenderer.invoke('offline:outbox:remove', id),
    accountSave: (username: string, password: string, payload: unknown) =>
      ipcRenderer.invoke('offline:account:save', username, password, payload),
    accountVerify: (username: string, password: string) =>
      ipcRenderer.invoke('offline:account:verify', username, password),
  },
})
