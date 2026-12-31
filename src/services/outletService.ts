import { ApiError, apiRequest, multipartApiRequest } from './apiClient'
import { AUTH_TOKEN_KEY, clearAuthStorage } from '../auth/storage'
import { API_BASE_URL } from '../config/api'

export interface OutletMembershipSummary {
  outlet_id: number
  encrypted_id: string
  outlet_name: string
  outlet_code: string | null
  /** Only a Super Admin is shown deactivated outlets; false for those. */
  is_active?: boolean
  groups: string[]
  is_default: boolean
  /** Only returned by the switch call: tokens scoped to the new outlet. */
  access?: string
  refresh?: string
}

export interface OutletSummary {
  id: string
  created_at: string
  updated_at: string
  name: string
  code: string | null
  alias: string
  email: string
  phone: string
  outlet_type: string
  timezone: string
  currency: string
  serving_type: string
  seating_capacity: string
  /** Slugs of the menu channels switched on. */
  menu_channels?: string[]
  /** Listed on the website and app. */
  website_enabled?: boolean
  restaurant_types: string[]
  cuisines: string[]
  online_channels: string[]
  additional_info: string
  address_line1: string
  address_line2: string
  landmark: string
  area: string
  city: string
  state: string
  country: string
  zip_code: string
  latitude: string
  longitude: string
  fax: string
  tin_no: string
  gstin: string
  fssai_no: string
  pan_number: string
  tax_authority: string
  hsn_mandatory_item_level: boolean
  validate_unique_sapcode: boolean
  variation_wise_online_menu: boolean
  enable_kot_for_online_order: boolean
  show_subpayment_details: boolean
  open_24x7: boolean
  closing_hour: string
  closing_minute: string
  extend_closing_notification: boolean
  delivery_slot1_from: string
  delivery_slot1_to: string
  delivery_slot2_from: string
  delivery_slot2_to: string
  online_order_all_days: boolean
  invoice_prefix: string
  starting_invoice_number: string
  invoice_terms_conditions: string
  owner_mobile: string
  manager_phone: string
  decision_maker: string
  direct_number: string
  biller_name: string
  biller_phone: string
  logo: string | null
  images: { id: string; image: string; position: number }[]
}

export interface OutletImageSummary {
  id: string
  image: string
  position: number
}

export type OutletPayload = Partial<
  Omit<
    OutletSummary,
    'id' | 'created_at' | 'updated_at' | 'name' | 'images' | 'logo'
  >
> & { name?: string }

export interface OutletCreatePayload {
  name: string
  code?: string | null
  alias?: string
  outlet_type?: string
  phone: string
  email?: string
  timezone?: string
  seating_capacity?: string
  online_channels?: string[]
  menu_channels?: string[]
  website_enabled?: boolean
  cuisines?: string[]
  address_line1: string
  address_line2?: string
  landmark?: string
  area?: string
  city: string
  state: string
  country?: string
  zip_code: string
  latitude?: string
  longitude?: string
  open_24x7?: boolean
  day_slots?: Record<string, { from: string; to: string }[]>
  holidays?: string[]
  currency?: string
  payment_types?: string[]
  gstin?: string
  fssai_no?: string
  pan_number?: string
  tax_authority?: string
  invoice_prefix?: string
  starting_invoice_number?: string
  invoice_terms_conditions?: string
}

/** FormData payload for the multipart master PATCH. */
export interface OutletUploadPayload {
  logo?: File | null
  images?: File[]
}

function authToken(): string | undefined {
  return localStorage.getItem(AUTH_TOKEN_KEY) ?? undefined
}

/** List the current user's outlets (memberships). */
export async function listOutletsApi(): Promise<OutletMembershipSummary[]> {
  return apiRequest<OutletMembershipSummary[]>('/api/v1/outlets/', {
    method: 'GET',
    token: authToken(),
  })
}

/** Create an outlet. Requires the outlets.add_outlet permission. */
export async function createOutletApi(
  payload: OutletCreatePayload,
): Promise<OutletSummary> {
  return apiRequest<OutletSummary>('/api/v1/outlets/', {
    method: 'POST',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export interface OutletTimings {
  day_slots: Record<string, { from: string; to: string }[]>
  holidays: string[]
}

/** Weekday opening windows and holidays (view_outlet). */
export async function getOutletTimingsApi(
  encryptedId: string,
): Promise<OutletTimings> {
  return apiRequest<OutletTimings>(`/api/v1/outlets/${encryptedId}/timings/`, {
    method: 'GET',
    token: authToken(),
  })
}

/** Full-replace the weekday windows and holidays (change_outlet). */
export async function updateOutletTimingsApi(
  encryptedId: string,
  payload: OutletTimings,
): Promise<OutletTimings> {
  return apiRequest<OutletTimings>(`/api/v1/outlets/${encryptedId}/timings/`, {
    method: 'PUT',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

/** Delete an outlet (soft delete). Requires the outlets.delete_outlet permission. */
export async function deleteOutletApi(encryptedId: string): Promise<unknown> {
  return apiRequest<unknown>(`/api/v1/outlets/${encryptedId}/`, {
    method: 'DELETE',
    token: authToken(),
  })
}

/** Resolve the active outlet to an encrypted id. */
export async function switchOutletApi(
  outletId: number,
): Promise<OutletMembershipSummary> {
  return apiRequest<OutletMembershipSummary>('/api/v1/outlets/switch/', {
    method: 'POST',
    body: JSON.stringify({ outlet_id: outletId }),
    token: authToken(),
  })
}

/** Get an outlet's master record. */
export async function getOutletApi(
  encryptedId: string,
): Promise<OutletSummary> {
  return apiRequest<OutletSummary>(`/api/v1/outlets/${encryptedId}/`, {
    method: 'GET',
    token: authToken(),
  })
}

/**
 * Single-value fields are appended flat (booleans as "true"/"false", list
 * fields as JSON strings); files are appended under their own key.
 */
function appendMultipartField(
  form: FormData,
  key: string,
  value: unknown,
): void {
  if (value === undefined || value === null) return
  if (typeof value === 'boolean') {
    form.append(key, value ? 'true' : 'false')
  } else if (Array.isArray(value)) {
    form.append(key, JSON.stringify(value))
  } else if (value instanceof File || value instanceof Blob) {
    form.append(key, value)
  } else {
    form.append(key, String(value))
  }
}

/** Build a multipart form from a flat payload and optional files. */
export function buildOutletFormData(
  payload: OutletPayload,
  files?: OutletUploadPayload,
): FormData {
  const form = new FormData()
  for (const [key, value] of Object.entries(payload)) {
    appendMultipartField(form, key, value)
  }
  if (files?.logo) form.append('logo', files.logo)
  for (const image of files?.images ?? []) {
    form.append('images', image)
  }
  return form
}

/** Update an outlet (multipart). Requires change_outlet. */
export async function updateOutletApi(
  encryptedId: string,
  payload: OutletPayload,
  files?: OutletUploadPayload,
): Promise<OutletSummary> {
  const form = buildOutletFormData(payload, files)
  return multipartApiRequest<OutletSummary>(
    `/api/v1/outlets/${encryptedId}/`,
    form,
    { method: 'PATCH', token: authToken() },
  )
}

const SETTINGS_GROUPS = [
  'display',
  'calculations',
  'print',
  'customer',
  'connected-services',
  'online-advance',
  'billing-system',
  'sms',
  'gst',
  'payment',
  'time-slots',
  'reasons-otp',
] as const

export type OutletSettingsGroup = (typeof SETTINGS_GROUPS)[number]

export type OutletSettingsRecord = Record<string, unknown>

export function isSettingsGroup(value: string): value is OutletSettingsGroup {
  return (SETTINGS_GROUPS as readonly string[]).includes(value)
}

/** Get one settings group for an outlet. */
export async function getOutletSettingsApi(
  encryptedId: string,
  group: OutletSettingsGroup,
): Promise<OutletSettingsRecord> {
  return apiRequest<OutletSettingsRecord>(
    `/api/v1/outlets/${encryptedId}/settings/${group}/`,
    { method: 'GET', token: authToken() },
  )
}

/** Update one settings group for an outlet (JSON body). */
export async function updateOutletSettingsApi(
  encryptedId: string,
  group: OutletSettingsGroup,
  payload: OutletSettingsRecord,
): Promise<OutletSettingsRecord> {
  return apiRequest<OutletSettingsRecord>(
    `/api/v1/outlets/${encryptedId}/settings/${group}/`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
      token: authToken(),
    },
  )
}

/**
 * Update one settings group with multipart encoding (file upload, e.g. the
 * print logo). Lists are JSON-encoded; booleans sent as "true"/"false".
 */
export async function updateOutletSettingsMultipartApi(
  encryptedId: string,
  group: OutletSettingsGroup,
  payload: OutletSettingsRecord,
  files?: Record<string, File | undefined>,
): Promise<OutletSettingsRecord> {
  const form = new FormData()
  for (const [key, value] of Object.entries(payload)) {
    appendMultipartField(form, key, value)
  }
  for (const [key, file] of Object.entries(files ?? {})) {
    if (file) form.append(key, file)
  }
  return multipartApiRequest<OutletSettingsRecord>(
    `/api/v1/outlets/${encryptedId}/settings/${group}/`,
    form,
    { method: 'PATCH', token: authToken() },
  )
}

export interface OutletDocumentRecord {
  /** Encrypted id. */
  id: string
  name: string
  is_custom: boolean
  /** Login-protected download path (not a public link), or null. */
  file: string | null
  file_name: string | null
}

export interface OutletDocumentInput {
  name: string
  is_custom: boolean
}

/** Get an outlet's uploaded documents. */
export async function getOutletDocumentsApi(
  encryptedId: string,
): Promise<{ documents: OutletDocumentRecord[] }> {
  return apiRequest<{ documents: OutletDocumentRecord[] }>(
    `/api/v1/outlets/${encryptedId}/documents/`,
    { method: 'GET', token: authToken() },
  )
}

/**
 * Download one document's file. The route needs the login token, which a
 * plain `<img>` / `<iframe>` / link cannot send, so it is fetched here and
 * shown from a blob URL.
 */
export async function fetchOutletDocumentFileApi(path: string): Promise<Blob> {
  const token = authToken()
  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
  } catch {
    throw new ApiError('Unable to reach the server. Check that the API is running.', 0)
  }
  if (response.status === 401) {
    clearAuthStorage()
    if (window.location.pathname !== '/login') window.location.replace('/login')
  }
  if (!response.ok) {
    let message = `Could not open the document (${response.status})`
    try {
      const body = (await response.json()) as { message?: string }
      if (body.message) message = body.message
    } catch {
      // not JSON - keep the generic message
    }
    throw new ApiError(message, response.status)
  }
  return response.blob()
}

export interface OutletDocumentsUploadPayload {
  documents: OutletDocumentInput[]
  files: (File | null)[]
}

/**
 * Update outlet documents (multipart, full-replace). The `files` list is
 * index-aligned with `documents`; rows without a new upload are padded with an
 * empty Blob so positions stay aligned (the server treats zero-size parts as
 * "keep the previous file").
 */
export async function updateOutletDocumentsApi(
  encryptedId: string,
  payload: OutletDocumentsUploadPayload,
): Promise<{ documents: OutletDocumentRecord[] }> {
  const form = new FormData()
  form.append('documents', JSON.stringify(payload.documents))
  for (const file of payload.files) {
    form.append('files', file ?? new Blob([]))
  }
  return multipartApiRequest<{ documents: OutletDocumentRecord[] }>(
    `/api/v1/outlets/${encryptedId}/documents/`,
    form,
    { method: 'PATCH', token: authToken() },
  )
}

export type InvoiceSequenceType = 'group' | 'order_type' | 'virtual_brand'

export interface InvoiceSequenceRecord {
  id: string
  invoice_id: string
  name: string
  prefix: string
  number_length: number
  suffix: string
  sequence_type: InvoiceSequenceType
  groups: string[]
  order_types: string[]
  brands: string[]
  is_active: boolean
  created_at: string
  updated_at: string
}

export type InvoiceSequencePayload = Omit<
  InvoiceSequenceRecord,
  'id' | 'created_at' | 'updated_at'
>

/** List an outlet's invoice sequences; optional status=active|inactive. */
export async function listInvoiceSequencesApi(
  encryptedId: string,
  status?: 'active' | 'inactive',
): Promise<InvoiceSequenceRecord[]> {
  const query = status ? `?status=${status}` : ''
  return apiRequest<InvoiceSequenceRecord[]>(
    `/api/v1/outlets/${encryptedId}/invoice-sequences/${query}`,
    { method: 'GET', token: authToken() },
  )
}

/** Create an invoice sequence. */
export async function createInvoiceSequenceApi(
  encryptedId: string,
  payload: InvoiceSequencePayload,
): Promise<InvoiceSequenceRecord> {
  return apiRequest<InvoiceSequenceRecord>(
    `/api/v1/outlets/${encryptedId}/invoice-sequences/`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
      token: authToken(),
    },
  )
}

/** Partially update an invoice sequence (e.g. toggle is_active). */
export async function updateInvoiceSequenceApi(
  encryptedId: string,
  sequenceId: string,
  payload: Partial<InvoiceSequencePayload>,
): Promise<InvoiceSequenceRecord> {
  return apiRequest<InvoiceSequenceRecord>(
    `/api/v1/outlets/${encryptedId}/invoice-sequences/${sequenceId}/`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
      token: authToken(),
    },
  )
}

export interface FloorItemRecord {
  kind: string
  label: string
  x: number
  y: number
  width: number
  height: number
  rotation: number
  font_size: number
}

export interface FloorPlanRecord {
  id: string
  name: string
  is_active: boolean
  items: FloorItemRecord[]
  created_at: string
  updated_at: string
}

export type FloorPlanPayload = Omit<
  FloorPlanRecord,
  'id' | 'created_at' | 'updated_at'
>

/** List an outlet's floor plans. */
export async function listFloorPlansApi(
  encryptedId: string,
): Promise<FloorPlanRecord[]> {
  return apiRequest<FloorPlanRecord[]>(
    `/api/v1/outlets/${encryptedId}/floor-plans/`,
    { method: 'GET', token: authToken() },
  )
}

/** Create a floor plan (items full-replaced from array order). */
export async function createFloorPlanApi(
  encryptedId: string,
  payload: FloorPlanPayload,
): Promise<FloorPlanRecord> {
  return apiRequest<FloorPlanRecord>(
    `/api/v1/outlets/${encryptedId}/floor-plans/`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
      token: authToken(),
    },
  )
}

/** Partially update a floor plan; `items` full-replaces when present. */
export async function updateFloorPlanApi(
  encryptedId: string,
  planId: string,
  payload: Partial<FloorPlanPayload>,
): Promise<FloorPlanRecord> {
  return apiRequest<FloorPlanRecord>(
    `/api/v1/outlets/${encryptedId}/floor-plans/${planId}/`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
      token: authToken(),
    },
  )
}

/** Delete a floor plan. */
export async function deleteFloorPlanApi(
  encryptedId: string,
  planId: string,
): Promise<unknown> {
  return apiRequest<unknown>(
    `/api/v1/outlets/${encryptedId}/floor-plans/${planId}/`,
    { method: 'DELETE', token: authToken() },
  )
}
export type PrinterType = 'general' | 'ebill'
export type PrinterJob = 'Bill' | 'KOT' | 'Report'

export interface PrinterRecord {
  id: string
  name: string
  printer_type: PrinterType
  assigned_for: PrinterJob[]
  created_at: string
  updated_at: string
}

export type PrinterPayload = Partial<
  Pick<PrinterRecord, 'name' | 'printer_type' | 'assigned_for'>
>

/** List an outlet's printers (a biller may read this). */
export async function listPrintersApi(
  encryptedId: string,
): Promise<PrinterRecord[]> {
  return apiRequest<PrinterRecord[]>(
    `/api/v1/outlets/${encryptedId}/printers/`,
    { method: 'GET', token: authToken() },
  )
}

export async function createPrinterApi(
  encryptedId: string,
  payload: PrinterPayload,
): Promise<PrinterRecord> {
  return apiRequest<PrinterRecord>(`/api/v1/outlets/${encryptedId}/printers/`, {
    method: 'POST',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

/** Rename, change type, or set what the printer prints (`assigned_for`). */
export async function updatePrinterApi(
  encryptedId: string,
  printerId: string,
  payload: PrinterPayload,
): Promise<PrinterRecord> {
  return apiRequest<PrinterRecord>(
    `/api/v1/outlets/${encryptedId}/printers/${printerId}/`,
    { method: 'PATCH', body: JSON.stringify(payload), token: authToken() },
  )
}

export async function deletePrinterApi(
  encryptedId: string,
  printerId: string,
): Promise<unknown> {
  return apiRequest<unknown>(
    `/api/v1/outlets/${encryptedId}/printers/${printerId}/`,
    { method: 'DELETE', token: authToken() },
  )
}

export type SubOrderTypeKind = 'default' | 'third_party' | 'manual'
export type SubOrderTypeOrderType = 'dine-in' | 'delivery' | 'pick-up'

export interface SubOrderTypeRecord {
  id: string
  name: string
  kind: SubOrderTypeKind
  order_types: SubOrderTypeOrderType[]
  is_active: boolean
  created_at: string
  updated_at: string
}

/** List an outlet's sub order types (the standard set is created on first use). */
export async function listSubOrderTypesApi(
  encryptedId: string,
): Promise<SubOrderTypeRecord[]> {
  return apiRequest<SubOrderTypeRecord[]>(
    `/api/v1/outlets/${encryptedId}/sub-order-types/`,
    { method: 'GET', token: authToken() },
  )
}

/** Add a manual sub order type. */
export async function createSubOrderTypeApi(
  encryptedId: string,
  payload: Pick<SubOrderTypeRecord, 'name' | 'order_types' | 'is_active'>,
): Promise<SubOrderTypeRecord> {
  return apiRequest<SubOrderTypeRecord>(
    `/api/v1/outlets/${encryptedId}/sub-order-types/`,
    { method: 'POST', body: JSON.stringify(payload), token: authToken() },
  )
}

/** Standard rows accept only `is_active`; manual rows also name / order types. */
export async function updateSubOrderTypeApi(
  encryptedId: string,
  id: string,
  payload: Partial<Pick<SubOrderTypeRecord, 'name' | 'order_types' | 'is_active'>>,
): Promise<SubOrderTypeRecord> {
  return apiRequest<SubOrderTypeRecord>(
    `/api/v1/outlets/${encryptedId}/sub-order-types/${id}/`,
    { method: 'PATCH', body: JSON.stringify(payload), token: authToken() },
  )
}

/** Delete a manual sub order type (soft delete). */
export async function deleteSubOrderTypeApi(
  encryptedId: string,
  id: string,
): Promise<unknown> {
  return apiRequest<unknown>(
    `/api/v1/outlets/${encryptedId}/sub-order-types/${id}/`,
    { method: 'DELETE', token: authToken() },
  )
}

export interface DeliveryDistanceRecord {
  id: string
  /** Decimal strings, e.g. "3.00". */
  from_km: string
  to_km: string
  charge: string
  created_at: string
  updated_at: string
}

export type DeliveryDistancePayload = Pick<
  DeliveryDistanceRecord,
  'from_km' | 'to_km' | 'charge'
>

/** List an outlet's delivery distance bands, nearest first. */
export async function listDeliveryDistancesApi(
  encryptedId: string,
): Promise<DeliveryDistanceRecord[]> {
  return apiRequest<DeliveryDistanceRecord[]>(
    `/api/v1/outlets/${encryptedId}/delivery-distances/`,
    { method: 'GET', token: authToken() },
  )
}

export async function createDeliveryDistanceApi(
  encryptedId: string,
  payload: DeliveryDistancePayload,
): Promise<DeliveryDistanceRecord> {
  return apiRequest<DeliveryDistanceRecord>(
    `/api/v1/outlets/${encryptedId}/delivery-distances/`,
    { method: 'POST', body: JSON.stringify(payload), token: authToken() },
  )
}

export async function updateDeliveryDistanceApi(
  encryptedId: string,
  id: string,
  payload: Partial<DeliveryDistancePayload>,
): Promise<DeliveryDistanceRecord> {
  return apiRequest<DeliveryDistanceRecord>(
    `/api/v1/outlets/${encryptedId}/delivery-distances/${id}/`,
    { method: 'PATCH', body: JSON.stringify(payload), token: authToken() },
  )
}

export async function deleteDeliveryDistanceApi(
  encryptedId: string,
  id: string,
): Promise<unknown> {
  return apiRequest<unknown>(
    `/api/v1/outlets/${encryptedId}/delivery-distances/${id}/`,
    { method: 'DELETE', token: authToken() },
  )
}

export interface AreaDeliveryChargeRecord {
  id: string
  name: string
  /** Decimal string, e.g. "40.00". */
  charge: string
  is_active: boolean
  created_at: string
  updated_at: string
}

export type AreaDeliveryChargePayload = Pick<
  AreaDeliveryChargeRecord,
  'name' | 'charge' | 'is_active'
>

/** List an outlet's area / locality delivery charges, by name. */
export async function listAreaDeliveryChargesApi(
  encryptedId: string,
): Promise<AreaDeliveryChargeRecord[]> {
  return apiRequest<AreaDeliveryChargeRecord[]>(
    `/api/v1/outlets/${encryptedId}/area-delivery-charges/`,
    { method: 'GET', token: authToken() },
  )
}

export async function createAreaDeliveryChargeApi(
  encryptedId: string,
  payload: AreaDeliveryChargePayload,
): Promise<AreaDeliveryChargeRecord> {
  return apiRequest<AreaDeliveryChargeRecord>(
    `/api/v1/outlets/${encryptedId}/area-delivery-charges/`,
    { method: 'POST', body: JSON.stringify(payload), token: authToken() },
  )
}

export async function updateAreaDeliveryChargeApi(
  encryptedId: string,
  id: string,
  payload: Partial<AreaDeliveryChargePayload>,
): Promise<AreaDeliveryChargeRecord> {
  return apiRequest<AreaDeliveryChargeRecord>(
    `/api/v1/outlets/${encryptedId}/area-delivery-charges/${id}/`,
    { method: 'PATCH', body: JSON.stringify(payload), token: authToken() },
  )
}

export async function deleteAreaDeliveryChargeApi(
  encryptedId: string,
  id: string,
): Promise<unknown> {
  return apiRequest<unknown>(
    `/api/v1/outlets/${encryptedId}/area-delivery-charges/${id}/`,
    { method: 'DELETE', token: authToken() },
  )
}

export type CustomStatusStage ='accepted' | 'food_ready' | 'dispatched'

export interface CustomOrderStatusRecord {
  after_stage: CustomStatusStage
  name: string
  position: number
}

/** Read the outlet's custom order statuses (a biller may read this). */
export async function getCustomOrderStatusesApi(
  encryptedId: string,
): Promise<{ statuses: CustomOrderStatusRecord[] }> {
  return apiRequest<{ statuses: CustomOrderStatusRecord[] }>(
    `/api/v1/outlets/${encryptedId}/custom-order-statuses/`,
    { method: 'GET', token: authToken() },
  )
}

/** Replace the whole set; position follows array order within each step. */
export async function saveCustomOrderStatusesApi(
  encryptedId: string,
  statuses: Array<Pick<CustomOrderStatusRecord, 'after_stage' | 'name'>>,
): Promise<{ statuses: CustomOrderStatusRecord[] }> {
  return apiRequest<{ statuses: CustomOrderStatusRecord[] }>(
    `/api/v1/outlets/${encryptedId}/custom-order-statuses/`,
    { method: 'PUT', body: JSON.stringify({ statuses }), token: authToken() },
  )
}

export interface CurrencyRateRecord {
  code: string
  /** Units of `code` one unit of the base currency buys; null when not set. */
  rate: number | null
  print_on_bill: boolean
}

export interface CurrencyRates {
  base_currency: string
  max_printed_on_bill: number
  currencies: CurrencyRateRecord[]
}

/** Every supported currency with its saved rate (a biller may read this). */
export async function getCurrencyRatesApi(encryptedId: string): Promise<CurrencyRates> {
  return apiRequest<CurrencyRates>(
    `/api/v1/outlets/${encryptedId}/currency-rates/`,
    { method: 'GET', token: authToken() },
  )
}

/** Replace the whole set; entries without a rate are not saved. */
export async function saveCurrencyRatesApi(
  encryptedId: string,
  currencies: CurrencyRateRecord[],
): Promise<CurrencyRates> {
  return apiRequest<CurrencyRates>(
    `/api/v1/outlets/${encryptedId}/currency-rates/`,
    { method: 'PUT', body: JSON.stringify({ currencies }), token: authToken() },
  )
}
