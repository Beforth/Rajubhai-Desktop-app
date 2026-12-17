// Entry point. Starts the newest downloaded shell (userData/shell/<version>/main.mjs) when there is
// one, else the installed electron/main.js. A downloaded shell that does not start, or whose page
// never renders, is dropped for good and the installed one runs.
import { app, protocol } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { isNewer, readJson, VERSION } from './base.js'

// These must be set before the app is ready, so they live here and not in the swappable main.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
])
// The new-order ring must start with no click, so drop Chromium's autoplay restriction.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')

const root = path.join(app.getPath('userData'), 'shell')
const at = (name: string) => path.join(root, name)

/** The downloaded shell to run, or null for the installed one. */
function pickShell(): { dir: string; version: string; api: number } | null {
  if (!app.isPackaged) return null
  const cur = readJson<{ version: string; shellApi?: number }>(at('current.json'))
  const marker = at('boot-pending')
  if (fs.existsSync(marker)) {
    // The last start with a downloaded shell never reached the page: fall back for good.
    if (cur) fs.writeFileSync(at('bad.json'), JSON.stringify({ version: cur.version }))
    fs.rmSync(marker, { force: true })
    fs.rmSync(at('current.json'), { force: true })
    return null
  }
  if (!cur || !VERSION.test(cur.version) || !isNewer(cur.version, app.getVersion())) return null
  const dir = at(cur.version)
  if (!fs.existsSync(path.join(dir, 'main.mjs'))) return null
  fs.writeFileSync(marker, cur.version)
  return { dir, version: cur.version, api: cur.shellApi ?? 0 }
}

async function start() {
  const shell = pickShell()
  if (shell) {
    process.env.RB_SHELL_DIR = shell.dir
    process.env.RB_SHELL_VERSION = shell.version
    process.env.RB_SHELL_API = String(shell.api)
    try {
      await import(pathToFileURL(path.join(shell.dir, 'main.mjs')).href)
      return
    } catch (e) {
      console.warn('downloaded shell failed to load:', e)
      fs.writeFileSync(at('bad.json'), JSON.stringify({ version: shell.version }))
      fs.rmSync(at('boot-pending'), { force: true })
      fs.rmSync(at('current.json'), { force: true })
      delete process.env.RB_SHELL_DIR
      delete process.env.RB_SHELL_VERSION
      delete process.env.RB_SHELL_API
    }
  }
  await import('./main.js')
}

void start()
