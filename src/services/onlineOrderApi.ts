import { apiRequest } from './apiClient'
import { AUTH_TOKEN_KEY } from '../auth/storage'

export type OnlineOrderStatus =
  | 'received'
  | 'accepted'
  | 'auto_accepted'
  | 'rejected'
  | 'cancelled'

export interface OnlineOrderItem {
  name: string
  qty: string
  line_total: string
  note: string
}

/** One aggregator order as the Accept Orders screen shows it (money = strings). */
export interface OnlineOrder {
  id: string
  reference: string
  wera_order_id: string
  external_order_id: string
  platform: string
  order_type: 'dine-in' | 'delivery' | 'pick-up'
  payment_mode: 'online' | 'cash'
  prepaid: boolean
  restaurant_fulfilled: boolean
  status: OnlineOrderStatus
  received_at: string
  ordered_at: string | null
  /** Set while the order waits: when Wera will accept it for us. */
  auto_accept_at: string | null
  accepted_at: string | null
  preparation_time: number | null
  /** When the kitchen told Wera the food is ready for pickup. */
  food_ready_at: string | null
  net_amount: string
  gross_amount: string
  discount: string
  customer: {
    name: string
    phone: string
    email: string
    address: string
    delivery_area: string
    address_instructions: string
  }
  instructions: string
  order_otp: string
  is_train_order: boolean
  items: OnlineOrderItem[]
  rider: { name: string; number: string; status: string }
  rejection_reason: string
  cancel_reason: string
  has_pos_order: boolean
  /** The POS bill this order became on accept. */
  order_id: string | null
}

export interface RejectionReason {
  id: number
  label: string
}

export interface OnlineOrderList {
  results: OnlineOrder[]
  counts: { received: number; in_progress: number; closed: number }
  default_preparation_time: number
  auto_accept_seconds: number
  rejection_reasons: RejectionReason[]
}

export interface OnlineOrderQuery {
  status?: OnlineOrderStatus[]
  platform?: string
  search?: string
  /** Longer history, 1-90 days; the server default is 3. */
  days?: number
}

function authToken(): string | undefined {
  return localStorage.getItem(AUTH_TOKEN_KEY) ?? undefined
}

function ordersPath(outletId: string, suffix = ''): string {
  return `/api/v1/integrations/${outletId}/online-orders/${suffix}`
}

export function listOnlineOrdersApi(
  outletId: string,
  query: OnlineOrderQuery = {},
): Promise<OnlineOrderList> {
  const params = new URLSearchParams()
  if (query.status?.length) params.set('status', query.status.join(','))
  if (query.platform) params.set('platform', query.platform)
  if (query.search?.trim()) params.set('search', query.search.trim())
  if (query.days) params.set('days', String(query.days))
  const qs = params.toString()
  return apiRequest<OnlineOrderList>(`${ordersPath(outletId)}${qs ? `?${qs}` : ''}`, {
    method: 'GET',
    token: authToken(),
  })
}

export function acceptOnlineOrderApi(
  outletId: string,
  id: string,
  preparationTime: number,
): Promise<OnlineOrder> {
  return apiRequest<OnlineOrder>(ordersPath(outletId, `${id}/accept/`), {
    method: 'POST',
    body: JSON.stringify({ preparation_time: preparationTime }),
    token: authToken(),
  })
}

export function rejectOnlineOrderApi(
  outletId: string,
  id: string,
  rejectionId: number,
): Promise<OnlineOrder> {
  return apiRequest<OnlineOrder>(ordersPath(outletId, `${id}/reject/`), {
    method: 'POST',
    body: JSON.stringify({ rejection_id: rejectionId }),
    token: authToken(),
  })
}

export function markFoodReadyApi(outletId: string, id: string): Promise<OnlineOrder> {
  return apiRequest<OnlineOrder>(ordersPath(outletId, `${id}/food-ready/`), {
    method: 'POST',
    token: authToken(),
  })
}

// ─── store open / closed at Swiggy and Zomato ────────────────────────────────

export type StorePlatform = 'swiggy' | 'zomato'

export interface StoreStatusRow {
  platform: StorePlatform
  name: string
  /** `null` when Wera's answer could not be read for this platform. */
  open: boolean | null
}

export function getStoreStatusApi(outletId: string): Promise<{ stores: StoreStatusRow[] }> {
  return apiRequest<{ stores: StoreStatusRow[] }>(
    `/api/v1/integrations/${outletId}/store-status/`,
    { method: 'GET', token: authToken() },
  )
}

export function setStoreStatusApi(
  outletId: string,
  body: { platform: StorePlatform | 'all'; open: boolean; reason?: string },
): Promise<{ platforms: StorePlatform[]; open: boolean }> {
  return apiRequest<{ platforms: StorePlatform[]; open: boolean }>(
    `/api/v1/integrations/${outletId}/store-status/`,
    { method: 'POST', body: JSON.stringify(body), token: authToken() },
  )
}
