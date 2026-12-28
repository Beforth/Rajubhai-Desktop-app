/** Position of a box the user can drag around the window, remembered between starts. */
export type Pos = { x: number; y: number }

export function readPos(key: string): Pos | null {
  try {
    const p = JSON.parse(localStorage.getItem(key) ?? 'null') as Pos | null
    return p && Number.isFinite(p.x) && Number.isFinite(p.y) ? p : null
  } catch {
    return null
  }
}

/** Keeps a box of this size inside the window. */
export const clamp = (p: Pos, w: number, h: number): Pos => ({
  x: Math.max(0, Math.min(p.x, window.innerWidth - w)),
  y: Math.max(0, Math.min(p.y, window.innerHeight - h)),
})
