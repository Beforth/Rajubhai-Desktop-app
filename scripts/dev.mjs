// Dev loop: Vite dev server + compiled Electron main/preload + Electron window.
import { spawn, spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { createServer } from 'vite'

const require = createRequire(import.meta.url)
const electronBinary = require('electron')

const compiled = spawnSync('npx', ['tsc', '-p', 'tsconfig.electron.json'], { stdio: 'inherit', shell: true })
if (compiled.status !== 0) process.exit(compiled.status ?? 1)

const server = await createServer()
await server.listen()
const url = server.resolvedUrls?.local[0]
if (!url) throw new Error('Vite did not report a local URL')

const electron = spawn(electronBinary, ['.'], {
  stdio: 'inherit',
  env: { ...process.env, VITE_DEV_SERVER_URL: url },
})
electron.on('exit', async (code) => {
  await server.close()
  process.exit(code ?? 0)
})
