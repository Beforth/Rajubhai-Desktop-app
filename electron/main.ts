import { app, BrowserWindow, ipcMain, Menu, net, Notification, protocol, session, shell } from 'electron'
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import electronUpdater from 'electron-updater'
import { registerOfflineIpc } from './offlineDb.js'
import { checkUi, getUiRoot, initUi, registerUiIpc, startUiUpdate, type UiUpdate } from './uiUpdate.js'
import { baseDist, baseVersion } from './base.js'
import { downloadShell, findShellUpdate, type ShellOffer } from './shellUpdate.js'

const { autoUpdater } = electronUpdater

type PrintJob = 'bill' | 'kot' | 'report'

interface Settings {
  /** Address of the POS server (Django API). */
  apiUrl: string
  /** Windows printer name per job; empty means the Windows default printer. */
  printers: Record<PrintJob, string>
  /** Moves bills and KOTs left on the paper, to cancel the printer's own left offset. */
  leftShiftMm: number
}

const DEV_URL = process.env.VITE_DEV_SERVER_URL
const JOBS: PrintJob[] = ['bill', 'kot', 'report']

// The app:// scheme and the autoplay switch are set in boot.ts (they must come before the app is ready).

// ---- settings (userData/settings.json) -------------------------------------------------------

const settingsFile = () => path.join(app.getPath('userData'), 'settings.json')

/**
 * Default server for a fresh install: POS_API_URL env, else `posApiUrl` stamped into the packaged
 * package.json by CI (electron-builder extraMetadata), else the local server. A local `npm run dist`
 * stamps nothing, so that installer works against a local backend.
 */
function builtInApiUrl(): string {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(app.getAppPath(), 'package.json'), 'utf8')) as { posApiUrl?: string }
    if (pkg.posApiUrl) return pkg.posApiUrl.trim().replace(/\/+$/, '')
  } catch {
    /* fall through to local */
  }
  return 'http://127.0.0.1:8000'
}

function defaults(): Settings {
  return {
    apiUrl: process.env.POS_API_URL ?? builtInApiUrl(),
    printers: { bill: '', kot: '', report: '' },
    leftShiftMm: 0,
  }
}

function clampShift(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(30, Math.max(0, value)) : fallback
}

function readSettings(): Settings {
  const base = defaults()
  try {
    const saved = JSON.parse(fs.readFileSync(settingsFile(), 'utf8')) as Partial<Settings>
    return {
      apiUrl: typeof saved.apiUrl === 'string' && saved.apiUrl ? saved.apiUrl : base.apiUrl,
      printers: { ...base.printers, ...saved.printers },
      leftShiftMm: clampShift(saved.leftShiftMm, base.leftShiftMm),
    }
  } catch {
    return base
  }
}

function writeSettings(input: Partial<Settings>): Settings {
  const current = readSettings()
  const next: Settings = {
    apiUrl: (input.apiUrl ?? current.apiUrl).trim().replace(/\/+$/, ''),
    printers: { ...current.printers },
    leftShiftMm: clampShift(input.leftShiftMm, current.leftShiftMm),
  }
  for (const job of JOBS) {
    const name = input.printers?.[job]
    if (typeof name === 'string') next.printers[job] = name
  }
  fs.writeFileSync(settingsFile(), JSON.stringify(next, null, 2))
  return next
}

// ---- window ----------------------------------------------------------------------------------

let mainWindow: BrowserWindow | null = null

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 820,
    show: false,
    autoHideMenuBar: true,
    title: 'Rajubhai Billing',
    icon: path.join(baseDist(), 'logo.png'),
    webPreferences: {
      preload: path.join(import.meta.dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      // The app only ever loads its own bundled pages and talks to the POS server, which
      // does not list "app://" as a CORS origin. Navigation is locked below.
      webSecurity: false,
    },
  })
  mainWindow.maximize()
  mainWindow.once('ready-to-show', () => mainWindow?.show())
  void mainWindow.loadURL(DEV_URL ?? 'app://billing/')

  const isOwnUrl = (url: string) => url.startsWith('app://billing') || (DEV_URL && url.startsWith(DEV_URL))
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!isOwnUrl(url)) event.preventDefault()
  })
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  // The app menu is removed, so the browser's reload key has to be wired by hand.
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.control && input.shift && !input.alt && input.code === 'KeyR') {
      event.preventDefault()
      mainWindow?.webContents.reloadIgnoringCache()
    }
  })
  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

// ---- auto-update (installed builds only; GitHub releases) -------------------------------------
// Downloads a newer release in the background and tells the page. It never restarts by itself,
// since a bill may be open: the cashier taps "Restart now", or it installs the next time the app quits.

function startAutoUpdate() {
  if (!app.isPackaged) return
  let version: string | undefined
  let size: number | undefined // bytes of the full installer
  // update.log in the app data folder: what the updater saw, for when an update "did not show".
  const log = (line: string) => {
    try {
      fs.appendFileSync(path.join(app.getPath('userData'), 'update.log'), `${new Date().toISOString()} ${line}\n`)
    } catch {
      /* logging must never break updating */
    }
  }
  let holdChecks = false // true while an update is downloading or waiting to install
  let offer: ShellOffer | null = null // the fast update for the version found, if the release has one
  let shellReady = false
  let pending: Record<string, unknown> | null = null // an update the cashier has not dealt with yet
  const tell = (state: string, extra: Record<string, number | string | boolean | undefined> = {}) => {
    const payload = { state, version, size, fast: !!offer, ...extra }
    if (state === 'available' || state === 'ready') pending = payload
    mainWindow?.webContents.send('desktop:update', payload)
  }
  // A page that loads after the event (login, or a reload) still hears about a waiting update.
  mainWindow?.webContents.on('did-finish-load', () => {
    if (pending) setTimeout(() => mainWindow?.webContents.send('desktop:update', pending), 1500)
  })
  log(`start v${baseVersion()}`)
  // electron-updater compares against the installed file's version; a downloaded shell is newer.
  if (baseVersion() !== app.getVersion()) {
    const updater = autoUpdater as unknown as { currentVersion: object }
    const SemVer = updater.currentVersion.constructor as new (v: string) => object
    updater.currentVersion = new SemVer(baseVersion())
  }
  // Checks run every minute, so only a change is written down.
  let lastLogged = ''
  const logChange = (line: string) => {
    if (line !== lastLogged) log((lastLogged = line))
  }
  autoUpdater.on('update-not-available', (i) => logChange(`up to date (latest ${i.version})`))
  app.setAppUserModelId('com.rajubhai.billing') // Windows needs it to show notifications for the installed app
  // Windows notification, only when the app is not in front (in front, the in-app message does the job).
  const notify = (body: string, openUpdate: boolean) => {
    if (!Notification.isSupported() || mainWindow?.isFocused()) return
    const n = new Notification({ title: 'Rajubhai Billing', body, icon: path.join(baseDist(), 'logo.png') })
    n.on('click', () => {
      if (!mainWindow) return
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.show()
      mainWindow.focus()
      if (openUpdate) mainWindow.webContents.send('desktop:update', { state: 'available', version, open: true })
    })
    n.show()
  }
  // The cashier chooses: nothing downloads until "Update now". A downloaded update installs by
  // itself when the app is closed, so the next start is already the new version.
  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = true
  // A fast update (just the program files, then a few seconds to reopen) when the release has one.
  let fastFailed = '' // a version whose fast download failed: offer the installer instead
  let notified = '' // one Windows notification per version, not one per check
  autoUpdater.on('update-available', async (i) => {
    version = i.version
    size = i.files?.[0]?.size
    if (offer?.version !== i.version) offer = i.version === fastFailed ? null : await findShellUpdate(i.version)
    if (offer) size = offer.size
    logChange(`update available ${i.version}${offer ? ' (fast)' : ''}`)
    tell('available')
    if (notified === i.version) return
    notified = i.version
    notify(`Update ${i.version} is available. Open the app to update.`, true)
  })
  // `total` is what is actually downloaded: with the blockmap it is only the changed blocks.
  let gotProgress = false
  autoUpdater.on('download-progress', (p) => {
    gotProgress = true
    tell('downloading', { percent: Math.round(p.percent), transferred: p.transferred, total: p.total, speed: p.bytesPerSecond })
  })
  autoUpdater.on('update-downloaded', (i) => {
    version = i.version
    log(`update downloaded ${i.version}`)
    holdChecks = true
    tell('ready')
    notify(`Update ${i.version} is downloaded. Click to install it.`, true)
  })
  autoUpdater.on('error', (e) => {
    console.warn('auto-update failed:', e?.message ?? e) // offline is normal
    logChange(`error: ${e?.stack ?? e?.message ?? e}`)
    if (!holdChecks) return // a background check that failed is not worth a message
    holdChecks = false
    tell('error', { message: String(e?.message ?? e).split('\n')[0].slice(0, 160) })
  })
  ipcMain.handle('desktop:update:download', () => {
    holdChecks = true // no new check while this one downloads
    if (offer) {
      const fast = offer
      let last = 0
      return void downloadShell(fast, (transferred, total, speed) => {
        if (Date.now() - last < 150) return
        last = Date.now()
        tell('downloading', { percent: Math.min(99, Math.round((transferred / total) * 100)), transferred, total, speed })
      })
        .then(() => {
          shellReady = true
          log(`shell downloaded ${fast.version}`)
          tell('ready')
          notify(`Update ${fast.version} is downloaded. Click to restart.`, true)
        })
        .catch((e) => {
          log(`shell download failed: ${e?.message ?? e}`)
          holdChecks = false
          fastFailed = fast.version
          offer = null // the next try uses the installer
          tell('error', { message: String(e?.message ?? e).slice(0, 160) })
        })
    }
    // Installer path. Say so if nothing arrives, instead of leaving the window at 0%.
    log(`download requested ${version}`)
    gotProgress = false
    const stall = setTimeout(() => {
      if (gotProgress) return
      log('download stalled: no data in 60 s')
      holdChecks = false
      tell('error', { message: 'No answer from the update server. Check the internet and try again.' })
    }, 60_000)
    return void autoUpdater
      .downloadUpdate()
      .catch((e) => {
        log(`downloadUpdate rejected: ${e?.stack ?? e}`)
        holdChecks = false
      })
      .finally(() => clearTimeout(stall))
  })
  ipcMain.handle('desktop:update:install', () => {
    if (shellReady) {
      // Fast update: reopen on the downloaded files, a few seconds.
      app.relaunch()
      app.releaseSingleInstanceLock()
      return app.exit(0)
    }
    // Silent install, then reopen: no installer window, the app just closes and comes back.
    return autoUpdater.quitAndInstall(true, true)
  })
  // So an update shows up within a minute of being published without anyone clicking anything:
  // shortly after start, every minute, and when the app window comes back to the front.
  // Nothing is downloaded by a check, only the toast is shown.
  let lastCheck = 0
  const check = () => {
    if (holdChecks) return
    lastCheck = Date.now()
    void autoUpdater.checkForUpdates().catch(() => undefined)
  }
  setTimeout(check, 3_000)
  setInterval(check, 60_000)
  mainWindow?.on('focus', () => {
    if (Date.now() - lastCheck > 30_000) check()
  })
}

/** "Check for updates" button: look for both kinds now and say what was found. */
function registerUpdateCheck(send: (u: UiUpdate) => void) {
  ipcMain.handle('desktop:update:check', async (): Promise<'dev' | 'app' | 'ui' | 'latest' | 'error'> => {
    if (!app.isPackaged) return 'dev'
    let failed = false
    try {
      if ((await autoUpdater.checkForUpdates())?.isUpdateAvailable) return 'app'
    } catch {
      failed = true
    }
    const ui = await checkUi(send)
    if (ui === 'found') return 'ui'
    return failed || ui === 'error' ? 'error' : 'latest'
  })
}

// ---- app:// serves the built web app; any unknown path falls back to index.html (SPA) --------

function registerAppProtocol() {
  protocol.handle('app', (request) => {
    const base = getUiRoot()
    const requested = path.resolve(base, '.' + decodeURIComponent(new URL(request.url).pathname))
    if (requested !== base && !requested.startsWith(base + path.sep)) {
      return new Response('Forbidden', { status: 403 })
    }
    const isFile = fs.existsSync(requested) && fs.statSync(requested).isFile()
    return net.fetch(pathToFileURL(isFile ? requested : path.join(base, 'index.html')).toString())
  })
}

/** The POS server only accepts WebSocket and API calls from its own origin; present it. */
function rewriteOriginForServer() {
  session.defaultSession.webRequest.onBeforeSendHeaders((details, callback) => {
    const headers = details.requestHeaders
    try {
      const server = new URL(readSettings().apiUrl)
      const target = new URL(details.url)
      if (target.host === server.host && headers.Origin?.startsWith('app://')) {
        headers.Origin = server.origin
      }
    } catch {
      // unreadable URL: leave the request alone
    }
    callback({ requestHeaders: headers })
  })
}

// ---- printing --------------------------------------------------------------------------------

type PrintResult = { ok: boolean; reason?: string }

function printWebContents(contents: Electron.WebContents, deviceName: string): Promise<PrintResult> {
  return new Promise((resolve) => {
    contents.print(
      {
        silent: true,
        printBackground: true,
        deviceName,
        margins: { marginType: 'none' },
        // Without this Electron lays the page out on A4 and the driver squeezes it onto the roll:
        // text comes out too big and the right edge is cut off.
        usePrinterDefaultPageSize: true,
      },
      (success, failureReason) => resolve(success ? { ok: true } : { ok: false, reason: failureReason }),
    )
  })
}

// Windows accepts a job for an unplugged or switched-off printer and only queues it, so the
// print "succeeds". Ask Windows afterwards and say so; runs on the side so printing is not slowed.
function warnIfPrinterOffline(deviceName: string) {
  if (process.platform !== 'win32') return
  const script =
    '$p = Get-CimInstance Win32_Printer | Where-Object { if ($env:POS_PRINTER) { $_.Name -eq $env:POS_PRINTER } else { $_.Default } }; if ($p.WorkOffline) { $p.Name }'
  execFile(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', script],
    { env: { ...process.env, POS_PRINTER: deviceName }, windowsHide: true, timeout: 10000 },
    (error, stdout) => {
      const name = stdout.trim()
      if (error || !name || !Notification.isSupported()) return
      new Notification({
        title: 'Printer is offline or unplugged',
        body: `${name}: check power and cable. The ticket is waiting in the Windows print queue.`,
        icon: path.join(baseDist(), 'logo.png'),
      }).show()
    },
  )
}

function registerIpc() {
  registerOfflineIpc()
  ipcMain.on('desktop:config', (event) => {
    event.returnValue = { apiUrl: readSettings().apiUrl, version: baseVersion() }
  })
  ipcMain.handle('desktop:settings:get', () => readSettings())
  ipcMain.handle('desktop:settings:set', (_event, input: Partial<Settings>) => writeSettings(input))
  ipcMain.handle('desktop:printers', async (event) => {
    const list = await event.sender.getPrintersAsync()
    return list.map((p) => ({ name: p.name, displayName: p.displayName }))
  })

  // Prints the page that asked, with no Windows or Chrome dialog.
  ipcMain.handle('desktop:print', (event, job: PrintJob) => {
    const printers = readSettings().printers
    const deviceName = JOBS.includes(job) ? printers[job] : ''
    warnIfPrinterOffline(deviceName)
    return printWebContents(event.sender, deviceName)
  })

  ipcMain.handle('desktop:test-print', async (_event, job: PrintJob) => {
    const deviceName = readSettings().printers[job] ?? ''
    const page = new BrowserWindow({ show: false, webPreferences: { sandbox: true } })
    try {
      const html = `<body style="font:14px monospace;margin:8px"><b>Rajubhai Billing</b><br>Test print (${job})<br>${new Date().toLocaleString()}<br>Printer: ${deviceName || 'Windows default'}</body>`
      await page.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html))
      warnIfPrinterOffline(deviceName)
      return await printWebContents(page.webContents, deviceName)
    } finally {
      page.destroy()
    }
  })
}

// ---- start-up --------------------------------------------------------------------------------

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  })
  void app.whenReady().then(() => {
    Menu.setApplicationMenu(null)
    initUi(baseDist())
    registerIpc()
    registerUiIpc(() => mainWindow?.webContents.reloadIgnoringCache())
    registerAppProtocol()
    rewriteOriginForServer()
    createWindow()
    startAutoUpdate()
    const sendUpdate = (u: UiUpdate) => mainWindow?.webContents.send('desktop:update', u)
    startUiUpdate(sendUpdate)
    registerUpdateCheck(sendUpdate)
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}
