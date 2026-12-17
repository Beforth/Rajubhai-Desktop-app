// Update the screens only (no installer, no restart). A release named `ui-latest` on GitHub holds
// `ui-manifest.json` + `ui-bundle.json.gz` (the built web app). The app downloads a newer bundle into
// userData/ui/<version>/ and serves app:// from it after the cashier taps "Reload". The installed
// shell (Electron, printing, offline DB) is untouched; a bundle that needs a newer shell
// (`shellApi` in package.json, stamped into the manifest) is ignored and the installer update applies.
import { app, ipcMain, net } from 'electron'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'

export type UiUpdate = { kind: 'ui'; state: 'downloading' | 'ready'; version?: string; percent?: number }

interface Manifest {
  version: string
  requiresShell: number
  sha256: string
}

const VERSION = /^\d+\.\d+\.\d+$/
let builtIn = ''
let root = ''
let busy = false

const dir = () => path.join(app.getPath('userData'), 'ui')
const file = (name: string) => path.join(dir(), name)
const readJson = <T>(f: string): T | null => {
  try {
    return JSON.parse(fs.readFileSync(f, 'utf8')) as T
  } catch {
    return null
  }
}
const nums = (v: string) => v.split('.').map((n) => parseInt(n, 10) || 0)
export function isNewer(a: string, b: string): boolean {
  const x = nums(a)
  const y = nums(b)
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0)
  return false
}

const shellApi = () => readJson<{ shellApi?: number }>(path.join(app.getAppPath(), 'package.json'))?.shellApi ?? 0
const current = () => readJson<{ version: string }>(file('current.json'))
const bad = () => readJson<{ version: string }>(file('bad.json'))?.version

/** Where app:// serves from: a downloaded bundle newer than the installed app, else the bundled one. */
function pickRoot(): string {
  const cur = current()
  const marker = file('boot-pending')
  if (fs.existsSync(marker)) {
    // The last start with a downloaded bundle never reached the app: fall back for good.
    if (cur) fs.writeFileSync(file('bad.json'), JSON.stringify({ version: cur.version }))
    fs.rmSync(marker, { force: true })
    fs.rmSync(file('current.json'), { force: true })
    return builtIn
  }
  if (cur && VERSION.test(cur.version) && isNewer(cur.version, app.getVersion())) {
    const where = file(cur.version)
    if (fs.existsSync(path.join(where, 'index.html'))) {
      fs.writeFileSync(marker, cur.version)
      return where
    }
  }
  return builtIn
}

export function initUi(builtInDir: string) {
  builtIn = builtInDir
  fs.mkdirSync(dir(), { recursive: true })
  root = app.isPackaged ? pickRoot() : builtInDir
}
export const getUiRoot = () => root

/** `https://github.com/<owner>/<repo>/releases/download/ui-latest`, from the file electron-builder wrote. */
function releaseBase(): string | null {
  try {
    const yml = fs.readFileSync(path.join(process.resourcesPath, 'app-update.yml'), 'utf8')
    const owner = /^owner:\s*(\S+)/m.exec(yml)?.[1]
    const repo = /^repo:\s*(\S+)/m.exec(yml)?.[1]
    return owner && repo ? `https://github.com/${owner}/${repo}/releases/download/ui-latest` : null
  } catch {
    return null
  }
}

async function download(url: string, onPercent: (p: number) => void): Promise<Buffer> {
  const res = await net.fetch(url, { signal: AbortSignal.timeout(120_000) })
  if (!res.ok || !res.body) throw new Error(`download ${res.status}`)
  const total = Number(res.headers.get('content-length')) || 0
  const chunks: Uint8Array[] = []
  let got = 0
  const reader = res.body.getReader()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    got += value.length
    if (total) onPercent(Math.min(99, Math.round((got / total) * 100)))
  }
  return Buffer.concat(chunks)
}

function unpack(gz: Buffer, version: string) {
  const { files } = JSON.parse(zlib.gunzipSync(gz).toString('utf8')) as { files: Record<string, string> }
  const tmp = file(`${version}.tmp`)
  fs.rmSync(tmp, { recursive: true, force: true })
  for (const [rel, b64] of Object.entries(files)) {
    const target = path.resolve(tmp, rel)
    if (!target.startsWith(tmp + path.sep)) throw new Error('bad path in bundle')
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, Buffer.from(b64, 'base64'))
  }
  if (!fs.existsSync(path.join(tmp, 'index.html'))) throw new Error('bundle has no index.html')
  const final = file(version)
  fs.rmSync(final, { recursive: true, force: true })
  fs.renameSync(tmp, final)
  fs.writeFileSync(file('current.json'), JSON.stringify({ version }))
  for (const name of fs.readdirSync(dir())) {
    if (VERSION.test(name) && name !== version && file(name) !== root) fs.rmSync(file(name), { recursive: true, force: true })
  }
}

/** 'found' = a newer bundle was fetched or is on its way, 'latest' = nothing newer, 'error' = could not check. */
export type UiCheck = 'found' | 'latest' | 'error'

export async function checkUi(send: (u: UiUpdate) => void): Promise<UiCheck> {
  const base = releaseBase()
  if (!base) return 'latest' // no release feed baked into this build
  if (busy) return 'found'
  busy = true
  try {
    const res = await net.fetch(`${base}/ui-manifest.json?t=${Date.now()}`, { signal: AbortSignal.timeout(15_000) })
    if (!res.ok) return res.status === 404 ? 'latest' : 'error' // 404 = no screens release published yet
    const m = (await res.json()) as Manifest
    if (!VERSION.test(m.version) || m.version === bad() || m.requiresShell > shellApi()) return 'latest'
    const cur = current()
    const have = cur && isNewer(cur.version, app.getVersion()) ? cur.version : app.getVersion()
    if (!isNewer(m.version, have)) return 'latest'
    send({ kind: 'ui', state: 'downloading', version: m.version, percent: 0 })
    const gz = await download(`${base}/ui-bundle.json.gz`, (percent) => send({ kind: 'ui', state: 'downloading', version: m.version, percent }))
    if (crypto.createHash('sha256').update(gz).digest('hex') !== m.sha256) throw new Error('checksum mismatch')
    unpack(gz, m.version)
    send({ kind: 'ui', state: 'ready', version: m.version })
    return 'found'
  } catch (e) {
    console.warn('ui update failed:', e instanceof Error ? e.message : e) // offline is normal
    return 'error'
  } finally {
    busy = false
  }
}

export function startUiUpdate(send: (u: UiUpdate) => void) {
  if (!app.isPackaged) return
  const run = () => void checkUi(send)
  setTimeout(run, 20_000)
  setInterval(run, 60 * 60 * 1000)
}

export function registerUiIpc(reload: () => void) {
  // The page reached its first render: the bundle works.
  ipcMain.handle('desktop:ui:ok', () => fs.rmSync(file('boot-pending'), { force: true }))
  ipcMain.handle('desktop:ui:apply', () => {
    if (app.isPackaged) root = pickRoot()
    reload()
  })
}
