// Pack dist/ into the screens-only update: ui-out/ui-bundle.json.gz + ui-out/ui-manifest.json.
// Usage: node scripts/pack-ui.mjs <version>   (run `npm run build:web` first)
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'

const version = process.argv[2]
if (!/^\d+\.\d+\.\d+$/.test(version ?? '')) throw new Error('Usage: node scripts/pack-ui.mjs X.Y.Z')
const dist = path.resolve('dist')
const files = {}
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name)
    if (e.isDirectory()) walk(p)
    else files[path.relative(dist, p).split(path.sep).join('/')] = fs.readFileSync(p).toString('base64')
  }
}
walk(dist)
const gz = zlib.gzipSync(JSON.stringify({ files }), { level: 9 })
const { shellApi = 0 } = JSON.parse(fs.readFileSync('package.json', 'utf8'))
fs.mkdirSync('ui-out', { recursive: true })
fs.writeFileSync('ui-out/ui-bundle.json.gz', gz)
fs.writeFileSync(
  'ui-out/ui-manifest.json',
  JSON.stringify({ version, requiresShell: shellApi, sha256: crypto.createHash('sha256').update(gz).digest('hex') }),
)
console.log(`ui ${version}: ${Object.keys(files).length} files, ${(gz.length / 1024).toFixed(0)} KB, requiresShell ${shellApi}`)
