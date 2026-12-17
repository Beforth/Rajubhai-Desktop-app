// Fast update of the program itself (no installer): the release `v<X>` carries `shell-manifest.json`
// and `shell-bundle.json.gz` (main process + preload + screens, ~1 MB). The app downloads it into
// userData/shell/<version>/ and the "restart" is just closing and reopening, which takes seconds.
// boot.ts starts it. Only offered when the manifest's `installerApi` equals the installed one;
// otherwise the normal installer update runs.
import { app, net } from 'electron'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { installerApi, readJson, VERSION } from './base.js'

export interface ShellOffer {
  version: string
  size: number
  sha256: string
  shellApi: number
}

const root = () => path.join(app.getPath('userData'), 'shell')
const at = (name: string) => path.join(root(), name)

/** `https://github.com/<owner>/<repo>/releases/download/v<version>`, from the file electron-builder wrote. */
function releaseBase(version: string): string | null {
  try {
    const yml = fs.readFileSync(path.join(process.resourcesPath, 'app-update.yml'), 'utf8')
    const owner = /^owner:\s*(\S+)/m.exec(yml)?.[1]
    const repo = /^repo:\s*(\S+)/m.exec(yml)?.[1]
    return owner && repo ? `https://github.com/${owner}/${repo}/releases/download/v${version}` : null
  } catch {
    return null
  }
}

/** The fast update for `version`, or null when it needs the installer (or none was published). */
export async function findShellUpdate(version: string): Promise<ShellOffer | null> {
  const base = releaseBase(version)
  if (!base || !VERSION.test(version)) return null
  if (readJson<{ version: string }>(at('bad.json'))?.version === version) return null
  try {
    const res = await net.fetch(`${base}/shell-manifest.json`, { signal: AbortSignal.timeout(15_000) })
    if (!res.ok) return null
    const m = (await res.json()) as ShellOffer & { installerApi: number }
    if (m.version !== version || m.installerApi !== installerApi() || !m.sha256 || !m.size) return null
    return { version: m.version, size: m.size, sha256: m.sha256, shellApi: m.shellApi ?? 0 }
  } catch {
    return null
  }
}

/** Downloads, checks and unpacks the shell, and makes it the one the next start runs. */
export async function downloadShell(
  offer: ShellOffer,
  onProgress: (transferred: number, total: number, speed: number) => void,
): Promise<void> {
  const base = releaseBase(offer.version)
  if (!base) throw new Error('no release feed')
  const res = await net.fetch(`${base}/shell-bundle.json.gz`, { signal: AbortSignal.timeout(180_000) })
  if (!res.ok || !res.body) throw new Error(`download ${res.status}`)
  const total = Number(res.headers.get('content-length')) || offer.size
  const chunks: Uint8Array[] = []
  let got = 0
  const started = Date.now()
  const reader = res.body.getReader()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    got += value.length
    onProgress(got, total, got / Math.max(0.2, (Date.now() - started) / 1000))
  }
  const gz = Buffer.concat(chunks)
  if (crypto.createHash('sha256').update(gz).digest('hex') !== offer.sha256) throw new Error('checksum mismatch')

  const { files } = JSON.parse(zlib.gunzipSync(gz).toString('utf8')) as { files: Record<string, string> }
  const tmp = at(`${offer.version}.tmp`)
  fs.rmSync(tmp, { recursive: true, force: true })
  for (const [rel, b64] of Object.entries(files)) {
    const target = path.resolve(tmp, rel)
    if (!target.startsWith(tmp + path.sep)) throw new Error('bad path in bundle')
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, Buffer.from(b64, 'base64'))
  }
  for (const need of ['main.mjs', 'preload.cjs', 'dist/index.html']) {
    if (!fs.existsSync(path.join(tmp, need))) throw new Error(`bundle has no ${need}`)
  }
  const final = at(offer.version)
  fs.rmSync(final, { recursive: true, force: true })
  fs.renameSync(tmp, final)
  fs.rmSync(at('boot-pending'), { force: true })
  fs.writeFileSync(at('current.json'), JSON.stringify({ version: offer.version, shellApi: offer.shellApi }))
  const running = process.env.RB_SHELL_DIR
  for (const name of fs.readdirSync(root())) {
    const dir = at(name)
    if (VERSION.test(name) && name !== offer.version && dir !== running) fs.rmSync(dir, { recursive: true, force: true })
  }
}

/** The page rendered: the downloaded shell works. */
export const clearShellPending = () => fs.rmSync(at('boot-pending'), { force: true })
