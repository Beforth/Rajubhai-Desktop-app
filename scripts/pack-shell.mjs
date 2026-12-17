// Pack the program itself into the fast update: shell-out/shell-bundle.json.gz + shell-out/shell-manifest.json.
// Contents: main process (one bundled file), preload, and the built screens.
// Usage: node scripts/pack-shell.mjs <version>   (run `npm run build` first)
import { spawnSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'

const version = process.argv[2]
if (!/^\d+\.\d+\.\d+$/.test(version ?? '')) throw new Error('Usage: node scripts/pack-shell.mjs X.Y.Z')

fs.rmSync('shell-out', { recursive: true, force: true })
fs.mkdirSync('shell-out', { recursive: true })
const bundled = spawnSync(
  'npx',
  ['rolldown', 'dist-electron/main.js', '--format', 'esm', '--platform', 'node', '--external', 'electron', '--file', 'shell-out/main.mjs'],
  { stdio: 'inherit', shell: true },
)
if (bundled.status !== 0) throw new Error('rolldown failed')

const files = {
  'main.mjs': fs.readFileSync('shell-out/main.mjs').toString('base64'),
  'preload.cjs': fs.readFileSync('dist-electron/preload.cjs').toString('base64'),
}
const dist = path.resolve('dist')
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name)
    if (e.isDirectory()) walk(p)
    else files['dist/' + path.relative(dist, p).split(path.sep).join('/')] = fs.readFileSync(p).toString('base64')
  }
}
walk(dist)

const gz = zlib.gzipSync(JSON.stringify({ files }), { level: 9 })
const { shellApi = 0, installerApi = 0 } = JSON.parse(fs.readFileSync('package.json', 'utf8'))
fs.rmSync('shell-out/main.mjs')
fs.writeFileSync('shell-out/shell-bundle.json.gz', gz)
fs.writeFileSync(
  'shell-out/shell-manifest.json',
  JSON.stringify({ version, shellApi, installerApi, size: gz.length, sha256: crypto.createHash('sha256').update(gz).digest('hex') }),
)
console.log(`shell ${version}: ${Object.keys(files).length} files, ${(gz.length / 1024).toFixed(0)} KB, installerApi ${installerApi}`)
