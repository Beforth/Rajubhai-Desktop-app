// What the running app is built from: the installed files, or a newer shell downloaded by
// shellUpdate.ts (boot.ts sets RB_SHELL_* before starting it).
import { app } from 'electron'
import fs from 'node:fs'
import path from 'node:path'

export const VERSION = /^\d+\.\d+\.\d+$/

export const readJson = <T>(f: string): T | null => {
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

const installedPkg = () => readJson<{ shellApi?: number; installerApi?: number }>(path.join(app.getAppPath(), 'package.json'))

/** Version of the code that is running (a downloaded shell counts, not just the installer). */
export const baseVersion = () => process.env.RB_SHELL_VERSION ?? app.getVersion()
/** The screens that came with the running code. */
export const baseDist = () => path.join(process.env.RB_SHELL_DIR ?? app.getAppPath(), 'dist')
/** What the page may ask of the main process (screens bundles say which they need). */
export const shellApi = () => Number(process.env.RB_SHELL_API) || (installedPkg()?.shellApi ?? 0)
/** Bumped when a fast update cannot carry the change (new Electron, packaging, native files). */
export const installerApi = () => installedPkg()?.installerApi ?? 0
