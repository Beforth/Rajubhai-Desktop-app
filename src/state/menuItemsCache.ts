import { listItemsApi } from '../services/menuService'
import type { Item } from '../types/menu'

const PAGE_SIZE = 100
const ALL_SCOPE = '__all__'

// Items change from other devices, imports and the backend, none of which can
// invalidate this in-memory cache, so a hit is only trusted for a short while.
const CACHE_TTL_MS = 30_000

const cache = new Map<string, { items: Item[]; loadedAt: number }>()
// Callers that ask for the same list while it is loading share one request.
const inflight = new Map<string, Promise<Item[]>>()

function freshHit(key: string, force?: boolean, maxAgeMs = CACHE_TTL_MS): Item[] | null {
  const hit = cache.get(key)
  if (!hit || force || Date.now() - hit.loadedAt > maxAgeMs) return null
  return hit.items
}

function keyFor(outletId: string, scope: string): string {
  return `${outletId}:${scope}`
}

async function loadAllPages(
  outletId: string,
  categoryId?: string,
): Promise<Item[]> {
  const pageOf = (page: number) =>
    listItemsApi(
      outletId,
      categoryId
        ? { category_id: categoryId, page, page_size: PAGE_SIZE }
        : { page, page_size: PAGE_SIZE },
    )
  // Page 1 tells how many pages there are; the rest load side by side instead
  // of one round trip after another (the menu is the slowest screen to open).
  const first = await pageOf(1)
  const pages = Math.ceil((first.count ?? 0) / PAGE_SIZE)
  if (pages <= 1 || !first.next) return first.results
  const rest = await Promise.all(
    Array.from({ length: pages - 1 }, (_, i) => pageOf(i + 2)),
  )
  return [first.results, ...rest.map((r) => r.results)].flat()
}

export async function fetchCategoryItemsCached(
  outletId: string,
  categoryId: string,
  options: { force?: boolean } = {},
): Promise<Item[]> {
  const key = keyFor(outletId, categoryId)
  const hit = freshHit(key, options.force)
  if (hit) return hit
  const items = await loadAllPages(outletId, categoryId)
  cache.set(key, { items, loadedAt: Date.now() })
  return items
}

export async function fetchAllItemsCached(
  outletId: string,
  options: { force?: boolean; maxAgeMs?: number } = {},
): Promise<Item[]> {
  const key = keyFor(outletId, ALL_SCOPE)
  const hit = freshHit(key, options.force, options.maxAgeMs)
  if (hit) return hit
  const pending = inflight.get(key)
  if (pending) return pending
  const request = loadAllPages(outletId)
    .then((items) => {
      cache.set(key, { items, loadedAt: Date.now() })
      saveStoredItems(outletId, items)
      return items
    })
    .finally(() => inflight.delete(key))
  inflight.set(key, request)
  return request
}

// The last full menu is kept on this device so the billing screen can paint it
// at once on the next open, then replace it with the fresh list.
const storeKey = (outletId: string) => `rajubhai.menuItems.${outletId}`

export function peekStoredItems(outletId: string): Item[] | null {
  try {
    const raw = localStorage.getItem(storeKey(outletId))
    return raw ? (JSON.parse(raw) as Item[]) : null
  } catch {
    return null
  }
}

function saveStoredItems(outletId: string, items: Item[]): void {
  try {
    localStorage.setItem(storeKey(outletId), JSON.stringify(items))
  } catch {
    // Storage full or blocked: the menu still loads from the server.
  }
}

export function invalidateMenuItems(
  outletId: string,
  categoryId?: string,
): void {
  if (categoryId) {
    cache.delete(keyFor(outletId, categoryId))
    cache.delete(keyFor(outletId, ALL_SCOPE))
    return
  }
  const prefix = `${outletId}:`
  for (const key of Array.from(cache.keys())) {
    if (key.startsWith(prefix)) cache.delete(key)
  }
}

export function invalidateMenuItemCache(
  outletId: string,
  item: Pick<Item, 'category_id'>,
): void {
  cache.delete(keyFor(outletId, ALL_SCOPE))
  if (item.category_id) cache.delete(keyFor(outletId, item.category_id))
}