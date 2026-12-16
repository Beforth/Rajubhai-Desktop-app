import { apiRequest } from './apiClient'
import { AUTH_TOKEN_KEY } from '../auth/storage'

export interface MangwaleAccount {
  configured: boolean
  environment: 'test' | 'live'
  is_active: boolean
  api_key_hint: string
  has_secret: boolean
  has_webhook_secret: boolean
}

export interface MangwaleAccountPayload {
  api_key?: string
  api_secret?: string
  webhook_secret?: string
  environment?: 'test' | 'live'
  is_active?: boolean
}

export type VehicleType = 'bike' | '3wheeler' | '4wheeler'

export interface MangwaleQuote {
  serviceable: boolean
  fare: number | null
  distance_km: number | null
  estimated_time_minutes: number | null
  available_riders: number | null
  price_breakdown: Record<string, number | string>
  simulation: boolean
}

export interface DeliveryBooking {
  status: 'pending' | 'open' | 'delivered' | 'cancelled' | 'failed'
  provider_status: string
  environment: 'test' | 'live'
  external_order_id: string
  mangwale_order_id: string
  crn_number: string
  tracking_url: string
  vehicle_type: VehicleType
  fare: string
  rider: { name?: string; phone?: string; vehicle_number?: string }
  wallet_balance_after: string | null
  refund_amount: string | null
  error_message: string
  can_cancel: boolean
  created_at: string
}

/** What staff read on the order card for each Mangwale status. */
export const RIDER_STATUS_LABEL: Record<string, string> = {
  searching_rider: 'Looking for a rider',
  assigned: 'Rider assigned',
  accepted: 'Rider assigned',
  approaching_pickup: 'Rider on the way to the outlet',
  at_pickup: 'Rider at the outlet',
  arrived_pickup: 'Rider at the outlet',
  picked_up: 'Picked up',
  in_transit: 'On the way to the customer',
  out_for_delivery: 'On the way to the customer',
  at_drop: 'Rider at the customer',
  delivered: 'Delivered',
  completed: 'Delivered',
  cancelled: 'Cancelled',
}

export interface DropPin {
  latitude: string
  longitude: string
  address: string
  landmark: string
}

function token(): string | undefined {
  return localStorage.getItem(AUTH_TOKEN_KEY) ?? undefined
}

const base = (outletId: string) => `/api/v1/delivery/${outletId}`
const orderBase = (outletId: string, orderId: string) =>
  `${base(outletId)}/website-orders/${orderId}`

export function getMangwaleAccountApi(outletId: string): Promise<MangwaleAccount> {
  return apiRequest<MangwaleAccount>(`${base(outletId)}/mangwale/account/`, {
    method: 'GET',
    token: token(),
  })
}

export function saveMangwaleAccountApi(
  outletId: string,
  payload: MangwaleAccountPayload,
): Promise<MangwaleAccount> {
  return apiRequest<MangwaleAccount>(`${base(outletId)}/mangwale/account/`, {
    method: 'PUT',
    body: JSON.stringify(payload),
    token: token(),
  })
}

export function quoteDeliveryApi(
  outletId: string,
  orderId: string,
  vehicleType: VehicleType,
): Promise<MangwaleQuote> {
  return apiRequest<MangwaleQuote>(`${orderBase(outletId, orderId)}/mangwale/quote/`, {
    method: 'POST',
    body: JSON.stringify({ vehicle_type: vehicleType }),
    token: token(),
  })
}

export function getDeliveryBookingApi(
  outletId: string,
  orderId: string,
  refresh = false,
): Promise<DeliveryBooking | null> {
  return apiRequest<DeliveryBooking | null>(
    `${orderBase(outletId, orderId)}/mangwale/${refresh ? '?refresh=1' : ''}`,
    { method: 'GET', token: token() },
  )
}

export function bookRiderApi(
  outletId: string,
  orderId: string,
  vehicleType: VehicleType,
): Promise<DeliveryBooking> {
  return apiRequest<DeliveryBooking>(`${orderBase(outletId, orderId)}/mangwale/`, {
    method: 'POST',
    body: JSON.stringify({ vehicle_type: vehicleType }),
    token: token(),
  })
}

export function cancelRiderApi(
  outletId: string,
  orderId: string,
  reason: string,
): Promise<DeliveryBooking> {
  return apiRequest<DeliveryBooking>(`${orderBase(outletId, orderId)}/mangwale/cancel/`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
    token: token(),
  })
}

export function saveDropPinApi(
  outletId: string,
  orderId: string,
  pin: { latitude: number; longitude: number; address?: string },
): Promise<DropPin> {
  return apiRequest<DropPin>(`${orderBase(outletId, orderId)}/pin/`, {
    method: 'PATCH',
    body: JSON.stringify({
      latitude: pin.latitude.toFixed(6),
      longitude: pin.longitude.toFixed(6),
      ...(pin.address !== undefined ? { address: pin.address } : {}),
    }),
    token: token(),
  })
}
