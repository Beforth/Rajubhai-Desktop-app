/**
 * Billing > Outlet Settings > Toast Messages: which confirmations this computer
 * removes. Only the messages listed here can be removed; errors, warnings and
 * alerts always show.
 */
const KEY = 'rajubhai.billing.removedToasts'

export const TOAST_KINDS = [
  { id: 'item-added', label: 'Item added to the bill', example: 'Added Cheese Dabeli', pattern: /^Added (?!“)/ },
  { id: 'kot-sent', label: 'KOT sent', example: 'KOT 12 sent · printing', pattern: /\bKOT \S+ sent\b/ },
  { id: 'bill-saved', label: 'Bill saved / printing', example: 'Bill #105 · printing bill', pattern: /^e?Bill #.*(saved|printing bill|table printed)/ },
  { id: 'settled', label: 'Order settled (also shows due and change to return)', example: 'Settled ₹450 · Cash · Return ₹50', pattern: /^(Order settled|Settled ₹)/ },
  { id: 'payment', label: 'Payment chosen', example: 'Card payment selected', pattern: /^(Card payment selected|Paid via )/ },
  { id: 'opened', label: 'Order / KOT opened in billing', example: 'Opened KOT 12 · Table 4', pattern: /^Opened (KOT|order|advance order) / },
  { id: 'held', label: 'Bill held / resumed', example: 'Bill put on hold for Raj', pattern: /^(Bill put on hold|Held bill resumed)/ },
  { id: 'removed', label: 'Item, customer, KOT or order removed', example: 'All items removed', pattern: /^(Item removed|All items removed|Customer removed from bill|KOT cancelled|KOT dismissed|Order cancelled$)/ },
  { id: 'favorite', label: 'Favorite item changed', example: 'Vada Pav added to Favorite Items', pattern: /(added to|removed from) Favorite Items$/ },
  { id: 'online', label: 'Online order answered', example: 'Order accepted - kitchen ticket sent', pattern: /^(Order accepted|Order rejected|Marked food ready|Marked as Food Is Ready)/ },
  { id: 'other', label: 'Order notes saved, advance order booked', example: 'Order notes saved', pattern: /^(Order notes (saved|cleared)|Advance order \S+ booked)$/ },
]

export function loadRemovedToasts(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : []
  } catch {
    return []
  }
}

export function saveRemovedToasts(ids: string[]): void {
  localStorage.setItem(KEY, JSON.stringify(ids))
}

export function isToastRemoved(message: string): boolean {
  const removed = loadRemovedToasts()
  return TOAST_KINDS.some((kind) => removed.includes(kind.id) && kind.pattern.test(message))
}
