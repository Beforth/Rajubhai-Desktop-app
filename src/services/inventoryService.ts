import { apiRequest } from './apiClient'
import { AUTH_TOKEN_KEY } from '../auth/storage'

export const INV_READ_PERMISSION = 'accounts.inv_raw_material_master_read'
export const INV_WRITE_PERMISSION = 'accounts.inv_raw_material_master_write'
// Manual counts accept their own rights feature, with the raw-material master
// rights kept as a fallback so existing roles keep access.
export type StockCountKind = 'available' | 'closing'

/**
 * Manual stock counts are guarded per count type on the backend. The
 * raw-material master right stays in every set because roles created before the
 * split only hold that one.
 */
export const INV_STOCK_COUNT_READ_PERMISSIONS: Record<StockCountKind, readonly string[]> = {
  available: ['accounts.inv_manual_stock_available_read', INV_READ_PERMISSION],
  closing: ['accounts.inv_manual_stock_closing_read', INV_READ_PERMISSION],
}
export const INV_STOCK_COUNT_WRITE_PERMISSIONS: Record<StockCountKind, readonly string[]> = {
  available: ['accounts.inv_manual_stock_available_write', INV_WRITE_PERMISSION],
  closing: ['accounts.inv_manual_stock_closing_write', INV_WRITE_PERMISSION],
}
export const INV_SUPPLIER_READ_PERMISSION = 'accounts.inv_supplier_inventory_read'
export const INV_SUPPLIER_WRITE_PERMISSION = 'accounts.inv_supplier_inventory_write'
export const INV_PURCHASE_READ_PERMISSION = 'accounts.inv_purchase_inventory_read'
export const INV_PURCHASE_WRITE_PERMISSION = 'accounts.inv_purchase_inventory_write'
export const INV_SALES_READ_PERMISSION =
  'accounts.inv_internal_transfer_sales_read'
export const INV_SALES_WRITE_PERMISSION =
  'accounts.inv_internal_transfer_sales_write'
export const INV_WASTAGE_READ_PERMISSION = 'accounts.inv_wastage_inventory_read'
export const INV_WASTAGE_WRITE_PERMISSION =
  'accounts.inv_wastage_inventory_write'

/** True when the user holds at least one of the given codenames. */
export function hasAnyPermission(
  has: (codename: string) => boolean,
  candidates: readonly string[],
): boolean {
  return candidates.some((codename) => has(codename))
}

export type InventoryUnit = {
  id: string
  name: string
  is_active: boolean
  created_at: string
  updated_at: string
}

export type InventoryCategory = {
  id: string
  name: string
  parent_id: string | null
  parent_name: string | null
  is_active: boolean
  position: number
  created_at: string
  updated_at: string
}

export type UnitRef = {
  id: string
  name: string
}

export type CategoryRef = {
  id: string
  name: string
}

export type MaxStockRow = {
  qty: string
  unit_id: string
  unit_name: string
}

export type RawMaterial = {
  id: string
  name: string
  purchase_units: UnitRef[]
  consumption_unit: UnitRef
  conversion_purchase_unit: UnitRef | null
  conversion_qty: string
  category: CategoryRef | null
  sub_category: CategoryRef | null
  purchase_price: string
  transfer_price: string
  reconciliation_price: string
  tax_type: string
  tax_percent: string
  min_stock_unit: UnitRef | null
  min_stock_level: string
  at_par_unit: UnitRef | null
  at_par_level: string
  closing_cycles: string[]
  allow_restock: boolean
  barcode: string
  hsn_code: string
  exclusive_to_outlet: boolean
  is_expiry: boolean
  allow_decimal: boolean
  description: string
  normal_loss_percent: string
  excise_qty: string
  gtin: string
  brand: string
  is_favourite: boolean
  is_finished_good: boolean
  is_active: boolean
  max_stock_rows: MaxStockRow[]
  stock_qty: string
  created_at: string
  updated_at: string
}

export type RawMaterialPayload = {
  name: string
  purchase_unit_ids: string[]
  consumption_unit_id: string
  conversion_purchase_unit_id?: string | null
  conversion_qty?: string
  category_id?: string | null
  sub_category_id?: string | null
  purchase_price?: string
  transfer_price?: string
  reconciliation_price?: string
  tax_type?: string
  tax_percent?: string
  min_stock_unit_id?: string | null
  min_stock_level?: string
  at_par_unit_id?: string | null
  at_par_level?: string
  closing_cycles?: string[]
  allow_restock?: boolean
  barcode?: string
  hsn_code?: string
  exclusive_to_outlet?: boolean
  is_expiry?: boolean
  allow_decimal?: boolean
  description?: string
  normal_loss_percent?: string
  excise_qty?: string
  gtin?: string
  brand?: string
  is_favourite?: boolean
  is_active?: boolean
  max_stock_rows?: { qty: string; unit_id: string }[]
}

export type RawMaterialListData = {
  count: number
  results: RawMaterial[]
  next: string | null
  previous: string | null
}

function authToken(): string | undefined {
  return localStorage.getItem(AUTH_TOKEN_KEY) ?? undefined
}

export function formatInventoryStamp(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
}

export async function listUnitsApi(): Promise<InventoryUnit[]> {
  return apiRequest<InventoryUnit[]>('/api/v1/inventory/units/', {
    method: 'GET',
    token: authToken(),
  })
}

export async function createUnitApi(name: string): Promise<InventoryUnit> {
  return apiRequest<InventoryUnit>('/api/v1/inventory/units/', {
    method: 'POST',
    body: JSON.stringify({ name }),
    token: authToken(),
  })
}

export async function updateUnitApi(
  id: string,
  payload: { name?: string; is_active?: boolean },
): Promise<InventoryUnit> {
  return apiRequest<InventoryUnit>(`/api/v1/inventory/units/${id}/`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export async function deleteUnitApi(id: string): Promise<void> {
  await apiRequest(`/api/v1/inventory/units/${id}/`, {
    method: 'DELETE',
    token: authToken(),
  })
}

export async function listCategoriesApi(): Promise<InventoryCategory[]> {
  return apiRequest<InventoryCategory[]>('/api/v1/inventory/categories/', {
    method: 'GET',
    token: authToken(),
  })
}

export async function createCategoryApi(payload: {
  name: string
  parent_id?: string | null
  is_active?: boolean
}): Promise<InventoryCategory> {
  return apiRequest<InventoryCategory>('/api/v1/inventory/categories/', {
    method: 'POST',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export async function updateCategoryApi(
  id: string,
  payload: {
    name?: string
    parent_id?: string | null
    is_active?: boolean
  },
): Promise<InventoryCategory> {
  return apiRequest<InventoryCategory>(`/api/v1/inventory/categories/${id}/`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export async function deleteCategoryApi(id: string): Promise<void> {
  await apiRequest(`/api/v1/inventory/categories/${id}/`, {
    method: 'DELETE',
    token: authToken(),
  })
}

function rawPath(outletId: string, suffix = ''): string {
  return `/api/v1/inventory/${outletId}/raw-materials/${suffix}`
}

export async function listRawMaterialsApi(
  outletId: string,
  params?: {
    search?: string
    categoryId?: string
    page?: number
    /** `raw` hides finished goods (the Raw Materials page). */
    kind?: 'raw'
  },
): Promise<RawMaterialListData> {
  const query = new URLSearchParams()
  if (params?.search) query.set('search', params.search)
  if (params?.categoryId) query.set('category_id', params.categoryId)
  if (params?.kind) query.set('kind', params.kind)
  if (params?.page) query.set('page', String(params.page))
  query.set('page_size', '100')
  const qs = query.toString()
  return apiRequest<RawMaterialListData>(`${rawPath(outletId)}${qs ? `?${qs}` : ''}`, {
    method: 'GET',
    token: authToken(),
  })
}

export async function getRawMaterialApi(
  outletId: string,
  id: string,
): Promise<RawMaterial> {
  return apiRequest<RawMaterial>(rawPath(outletId, `${id}/`), {
    method: 'GET',
    token: authToken(),
  })
}

export type StockMovement = {
  id: string
  qty: string
  reason: string
  reason_label: string
  created_at: string
  document_type: string | null
  document_id: string | null
  document_number: string
}

export type RawMaterialStockActivity = {
  raw_material_id: string
  raw_material_name: string
  stock_qty: string
  consumption_unit_name: string
  movements: StockMovement[]
}

export async function getRawMaterialStockActivityApi(
  outletId: string,
  rawMaterialId: string,
): Promise<RawMaterialStockActivity> {
  return apiRequest<RawMaterialStockActivity>(
    rawPath(outletId, `${rawMaterialId}/stock-movements/`),
    { method: 'GET', token: authToken() },
  )
}

export async function createRawMaterialApi(
  outletId: string,
  payload: RawMaterialPayload,
): Promise<RawMaterial> {
  return apiRequest<RawMaterial>(rawPath(outletId), {
    method: 'POST',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export async function updateRawMaterialApi(
  outletId: string,
  id: string,
  payload: Partial<RawMaterialPayload>,
): Promise<RawMaterial> {
  return apiRequest<RawMaterial>(rawPath(outletId, `${id}/`), {
    method: 'PATCH',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export async function deleteRawMaterialApi(
  outletId: string,
  id: string,
): Promise<void> {
  await apiRequest(rawPath(outletId, `${id}/`), {
    method: 'DELETE',
    token: authToken(),
  })
}

export async function listAllRawMaterialsApi(
  outletId: string,
): Promise<RawMaterial[]> {
  const first = await listRawMaterialsApi(outletId, { page: 1 })
  const rows = [...first.results]
  let page = 2
  while (rows.length < first.count) {
    const next = await listRawMaterialsApi(outletId, { page })
    if (next.results.length === 0) break
    rows.push(...next.results)
    page += 1
  }
  return rows
}

export function unitIdByName(
  units: InventoryUnit[],
  name: string,
): string | undefined {
  const needle = name.trim().toLowerCase()
  return units.find((row) => row.name.toLowerCase() === needle)?.id
}

export function categoryIdByName(
  categories: InventoryCategory[],
  name: string,
): string | undefined {
  const needle = name.trim().toLowerCase()
  if (!needle || needle === 'no category' || needle === 'no sub category') {
    return undefined
  }
  return categories.find((row) => row.name.toLowerCase() === needle)?.id
}

export type PaginatedList<T> = {
  count: number
  results: T[]
  next: string | null
  previous: string | null
}

export type Supplier = {
  id: string
  name: string
  company: string
  email: string
  phone: string
  registered_under_gst: boolean
  gst_no: string
  register_address: string
  state: string
  city: string
  pin_code: string
  shipping_address: string
  shipping_state: string
  shipping_city: string
  shipping_pin_code: string
  fssai_lic_no: string
  pan: string
  msme_number: string
  tan: string
  cin: string
  tcs_percent: string
  type: string
  payment_terms: string
  delivery_terms: string
  is_active: boolean
  created_at: string
  updated_at: string
}

export type SupplierPayload = {
  name: string
  company: string
  email?: string
  phone?: string
  registered_under_gst?: boolean
  gst_no?: string
  register_address?: string
  state?: string
  city?: string
  pin_code?: string
  shipping_address?: string
  shipping_state?: string
  shipping_city?: string
  shipping_pin_code?: string
  fssai_lic_no?: string
  pan?: string
  msme_number?: string
  tan?: string
  cin?: string
  tcs_percent?: string
  type?: string
  payment_terms?: string
  delivery_terms?: string
  is_active?: boolean
}

export type PurchaseLine = {
  batch_no?: string
  expiry_date?: string | null
  raw_material_id: string
  raw_material_name: string
  qty: string
  unit_id: string
  unit_name: string
  price: string
  amount: string
  cgst: string
  sgst: string
  igst: string
  note: string
}

export type Purchase = {
  purchase_order_id?: string | null
  id: string
  source_type: string
  supplier_id: string | null
  supplier_name: string | null
  restaurant_id: string | null
  restaurant_name: string | null
  invoice_date: string
  invoice_number: string
  subtotal: string
  discount: string
  other_charges: string
  other_taxes: string
  grand_total: string
  payment_status: string
  update_inventory_stock: boolean
  lines: PurchaseLine[]
  created_at: string
  updated_at: string
}

export type PurchasePayload = {
  purchase_order_id?: string | null
  source_type: string
  supplier_id?: string | null
  restaurant_id?: string | null
  invoice_date: string
  invoice_number?: string
  subtotal?: string
  discount?: string
  other_charges?: string
  other_taxes?: string
  grand_total?: string
  payment_status?: string
  update_inventory_stock?: boolean
  lines: {
    raw_material_id: string
    qty: string
    unit_id: string
    price?: string
    amount?: string
    cgst?: string
    sgst?: string
    igst?: string
    note?: string
    batch_no?: string
    expiry_date?: string | null
  }[]
}

export type SimpleDocLine = {
  raw_material_id: string
  raw_material_name: string
  qty: string
  unit_id: string
  unit_name: string
  price: string
  amount: string
  cgst: string
  sgst: string
  igst: string
  note: string
}

export type PurchaseOrder = {
  other_details?: OtherDetails
  id: string
  source_type: string
  supplier_id: string | null
  supplier_name: string | null
  restaurant_id: string | null
  restaurant_name: string | null
  delivery_date: string
  delivery_time: string | null
  po_number: string
  invoice_number?: string
  recipient_can_edit: boolean
  subtotal: string
  delivery_charges: string
  grand_total: string
  payment_status?: 'unpaid' | 'partial' | 'paid'
  lines: SimpleDocLine[]
  created_at: string
  updated_at: string
}

export type PurchaseOrderPayload = {
  other_details?: OtherDetails
  source_type: string
  supplier_id?: string | null
  restaurant_id?: string | null
  delivery_date: string
  delivery_time?: string | null
  po_number?: string
  invoice_number?: string
  recipient_can_edit?: boolean
  subtotal?: string
  delivery_charges?: string
  grand_total?: string
  payment_status?: 'unpaid' | 'partial' | 'paid'
  lines: {
    raw_material_id: string
    qty: string
    unit_id: string
    price?: string
    amount?: string
    cgst?: string
    sgst?: string
    igst?: string
    note?: string
  }[]
}

export type RecipeLine = {
  raw_material_id: string
  raw_material_name: string
  qty: string
  unit_id: string
  unit_name: string
  area: string
}

export type GoodsCategory = 'semi_finished' | 'finished' | 'on_the_go'

export const GOODS_CATEGORY_OPTIONS: { value: GoodsCategory; label: string }[] = [
  { value: 'semi_finished', label: 'Semi Finished Good' },
  { value: 'finished', label: 'Finished Good' },
  { value: 'on_the_go', label: 'No Finished Goods (On the go)' },
]

export type ItemRecipe = {
  id: string
  item_id: string
  item_name: string
  item_category_name: string
  goods_category: GoodsCategory
  lines: RecipeLine[]
  created_at: string
  updated_at: string
}

export type RecipePayload = {
  item_id: string
  goods_category?: GoodsCategory
  lines?: {
    raw_material_id: string
    qty: string
    unit_id: string
    area?: string
  }[]
}

export type MenuItemRef = {
  id: string
  name: string
  category_name: string
}

/** One page of menu items for a lazily loaded picker. */
export async function listMenuItemsPageApi(
  outletId: string,
  params: {
    search?: string
    page?: number
    pageSize?: number
    /** Leave out items that are already a finished good. */
    excludeStocked?: boolean
  },
): Promise<PaginatedList<MenuItemRef>> {
  const query = new URLSearchParams({
    menu_items: '1',
    page: String(params.page ?? 1),
    page_size: String(params.pageSize ?? 20),
  })
  if (params.search) query.set('search', params.search)
  if (params.excludeStocked) query.set('exclude_stocked', '1')
  return apiRequest<PaginatedList<MenuItemRef>>(`${recipePath(outletId)}?${query}`, {
    method: 'GET',
    token: authToken(),
  })
}

export type DocListParams = {
  search?: string
  dateFrom?: string
  dateTo?: string
  sourceType?: string
  paymentStatus?: string
  updateInventoryStock?: string
  page?: number
}

async function loadAllPages<T>(
  fetchPage: (page: number) => Promise<PaginatedList<T>>,
): Promise<T[]> {
  const first = await fetchPage(1)
  const rows = [...first.results]
  let page = 2
  while (rows.length < first.count) {
    const next = await fetchPage(page)
    if (next.results.length === 0) break
    rows.push(...next.results)
    page += 1
  }
  return rows
}

function docQuery(params?: DocListParams): string {
  const query = new URLSearchParams()
  if (params?.search) query.set('search', params.search)
  if (params?.dateFrom) query.set('date_from', params.dateFrom)
  if (params?.dateTo) query.set('date_to', params.dateTo)
  if (params?.sourceType && params.sourceType !== 'all') {
    query.set('source_type', params.sourceType)
  }
  if (params?.paymentStatus && params.paymentStatus !== 'all') {
    query.set('payment_status', params.paymentStatus)
  }
  if (
    params?.updateInventoryStock &&
    params.updateInventoryStock !== 'all'
  ) {
    query.set('update_inventory_stock', params.updateInventoryStock)
  }
  if (params?.page) query.set('page', String(params.page))
  query.set('page_size', '100')
  const qs = query.toString()
  return qs ? `?${qs}` : ''
}

export async function listSuppliersApi(search?: string): Promise<Supplier[]> {
  const query = new URLSearchParams()
  if (search) query.set('search', search)
  const qs = query.toString()
  return apiRequest<Supplier[]>(
    `/api/v1/inventory/suppliers/${qs ? `?${qs}` : ''}`,
    { method: 'GET', token: authToken() },
  )
}

export async function getSupplierApi(id: string): Promise<Supplier> {
  return apiRequest<Supplier>(`/api/v1/inventory/suppliers/${id}/`, {
    method: 'GET',
    token: authToken(),
  })
}

export async function createSupplierApi(
  payload: SupplierPayload,
): Promise<Supplier> {
  return apiRequest<Supplier>('/api/v1/inventory/suppliers/', {
    method: 'POST',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export async function updateSupplierApi(
  id: string,
  payload: Partial<SupplierPayload>,
): Promise<Supplier> {
  return apiRequest<Supplier>(`/api/v1/inventory/suppliers/${id}/`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export async function deleteSupplierApi(id: string): Promise<void> {
  await apiRequest(`/api/v1/inventory/suppliers/${id}/`, {
    method: 'DELETE',
    token: authToken(),
  })
}

function purchasePath(outletId: string, suffix = ''): string {
  return `/api/v1/inventory/${outletId}/purchases/${suffix}`
}

function poPath(outletId: string, suffix = ''): string {
  return `/api/v1/inventory/${outletId}/purchase-orders/${suffix}`
}

function returnPath(outletId: string, suffix = ''): string {
  return `/api/v1/inventory/${outletId}/purchase-returns/${suffix}`
}

function recipePath(outletId: string, suffix = ''): string {
  return `/api/v1/inventory/${outletId}/recipes/${suffix}`
}

export async function listPurchasesApi(
  outletId: string,
  params?: DocListParams,
): Promise<PaginatedList<Purchase>> {
  return apiRequest<PaginatedList<Purchase>>(
    `${purchasePath(outletId)}${docQuery(params)}`,
    { method: 'GET', token: authToken() },
  )
}

export async function listAllPurchasesApi(
  outletId: string,
  params?: DocListParams,
): Promise<Purchase[]> {
  return loadAllPages((page) =>
    listPurchasesApi(outletId, { ...params, page }),
  )
}

export async function getPurchaseApi(
  outletId: string,
  id: string,
): Promise<Purchase> {
  return apiRequest<Purchase>(purchasePath(outletId, `${id}/`), {
    method: 'GET',
    token: authToken(),
  })
}

export async function createPurchaseApi(
  outletId: string,
  payload: PurchasePayload,
): Promise<Purchase> {
  return apiRequest<Purchase>(purchasePath(outletId), {
    method: 'POST',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export async function updatePurchaseApi(
  outletId: string,
  id: string,
  payload: Partial<PurchasePayload>,
): Promise<Purchase> {
  return apiRequest<Purchase>(purchasePath(outletId, `${id}/`), {
    method: 'PATCH',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export async function deletePurchaseApi(
  outletId: string,
  id: string,
): Promise<void> {
  await apiRequest(purchasePath(outletId, `${id}/`), {
    method: 'DELETE',
    token: authToken(),
  })
}

export async function listPurchaseOrdersApi(
  outletId: string,
  params?: DocListParams,
): Promise<PaginatedList<PurchaseOrder>> {
  return apiRequest<PaginatedList<PurchaseOrder>>(
    `${poPath(outletId)}${docQuery(params)}`,
    { method: 'GET', token: authToken() },
  )
}

export async function listAllPurchaseOrdersApi(
  outletId: string,
  params?: DocListParams,
): Promise<PurchaseOrder[]> {
  return loadAllPages((page) =>
    listPurchaseOrdersApi(outletId, { ...params, page }),
  )
}

export async function getPurchaseOrderApi(
  outletId: string,
  id: string,
): Promise<PurchaseOrder> {
  return apiRequest<PurchaseOrder>(poPath(outletId, `${id}/`), {
    method: 'GET',
    token: authToken(),
  })
}

export async function createPurchaseOrderApi(
  outletId: string,
  payload: PurchaseOrderPayload,
): Promise<PurchaseOrder> {
  return apiRequest<PurchaseOrder>(poPath(outletId), {
    method: 'POST',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export async function updatePurchaseOrderApi(
  outletId: string,
  id: string,
  payload: Partial<PurchaseOrderPayload>,
): Promise<PurchaseOrder> {
  return apiRequest<PurchaseOrder>(poPath(outletId, `${id}/`), {
    method: 'PATCH',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export async function deletePurchaseOrderApi(
  outletId: string,
  id: string,
): Promise<void> {
  await apiRequest(poPath(outletId, `${id}/`), {
    method: 'DELETE',
    token: authToken(),
  })
}

export async function listPurchaseReturnsApi(
  outletId: string,
  params?: DocListParams,
): Promise<PaginatedList<PurchaseOrder>> {
  return apiRequest<PaginatedList<PurchaseOrder>>(
    `${returnPath(outletId)}${docQuery(params)}`,
    { method: 'GET', token: authToken() },
  )
}

export async function listAllPurchaseReturnsApi(
  outletId: string,
  params?: DocListParams,
): Promise<PurchaseOrder[]> {
  return loadAllPages((page) =>
    listPurchaseReturnsApi(outletId, { ...params, page }),
  )
}

export async function getPurchaseReturnApi(
  outletId: string,
  id: string,
): Promise<PurchaseOrder> {
  return apiRequest<PurchaseOrder>(returnPath(outletId, `${id}/`), {
    method: 'GET',
    token: authToken(),
  })
}

export async function createPurchaseReturnApi(
  outletId: string,
  payload: PurchaseOrderPayload,
): Promise<PurchaseOrder> {
  return apiRequest<PurchaseOrder>(returnPath(outletId), {
    method: 'POST',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export async function updatePurchaseReturnApi(
  outletId: string,
  id: string,
  payload: Partial<PurchaseOrderPayload>,
): Promise<PurchaseOrder> {
  return apiRequest<PurchaseOrder>(returnPath(outletId, `${id}/`), {
    method: 'PATCH',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export async function deletePurchaseReturnApi(
  outletId: string,
  id: string,
): Promise<void> {
  await apiRequest(returnPath(outletId, `${id}/`), {
    method: 'DELETE',
    token: authToken(),
  })
}

export async function listRecipesApi(
  outletId: string,
  params?: { search?: string; page?: number },
): Promise<PaginatedList<ItemRecipe>> {
  const query = new URLSearchParams()
  if (params?.search) query.set('search', params.search)
  if (params?.page) query.set('page', String(params.page))
  query.set('page_size', '100')
  const qs = query.toString()
  return apiRequest<PaginatedList<ItemRecipe>>(
    `${recipePath(outletId)}${qs ? `?${qs}` : ''}`,
    { method: 'GET', token: authToken() },
  )
}

export async function listAllRecipesApi(outletId: string): Promise<ItemRecipe[]> {
  return loadAllPages((page) => listRecipesApi(outletId, { page }))
}

export async function getRecipeApi(
  outletId: string,
  id: string,
): Promise<ItemRecipe> {
  return apiRequest<ItemRecipe>(recipePath(outletId, `${id}/`), {
    method: 'GET',
    token: authToken(),
  })
}

export async function createRecipeApi(
  outletId: string,
  payload: RecipePayload,
): Promise<ItemRecipe> {
  return apiRequest<ItemRecipe>(recipePath(outletId), {
    method: 'POST',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export async function updateRecipeApi(
  outletId: string,
  id: string,
  payload: Partial<RecipePayload>,
): Promise<ItemRecipe> {
  return apiRequest<ItemRecipe>(recipePath(outletId, `${id}/`), {
    method: 'PATCH',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export async function deleteRecipeApi(
  outletId: string,
  id: string,
): Promise<void> {
  await apiRequest(recipePath(outletId, `${id}/`), {
    method: 'DELETE',
    token: authToken(),
  })
}

export async function listRecipeMenuItemsApi(
  outletId: string,
): Promise<MenuItemRef[]> {
  return apiRequest<MenuItemRef[]>(
    `${recipePath(outletId)}?menu_items=1&page_size=100`,
    { method: 'GET', token: authToken() },
  )
}

export type TaxedDocLine = {
  raw_material_id: string
  raw_material_name: string
  qty: string
  unit_id: string
  unit_name: string
  price: string
  amount: string
  cgst: string
  sgst: string
  igst: string
  note: string
}

export type Sale = {
  purchase_order_id?: string | null
  other_details?: OtherDetails
  id: string
  source_type: string
  supplier_id: string | null
  supplier_name: string | null
  restaurant_id: string | null
  restaurant_name: string | null
  invoice_date: string
  invoice_number: string
  subtotal: string
  discount: string
  other_charges: string
  other_taxes: string
  grand_total: string
  payment_status: string
  payment_date: string | null
  paid_amount: string
  payment_method: string
  update_inventory_stock: boolean
  recipient_can_edit: boolean
  lines: TaxedDocLine[]
  created_at: string
  updated_at: string
}

export type SalePayload = {
  purchase_order_id?: string | null
  other_details?: OtherDetails
  source_type: string
  supplier_id?: string | null
  restaurant_id?: string | null
  invoice_date: string
  invoice_number?: string
  subtotal?: string
  discount?: string
  other_charges?: string
  other_taxes?: string
  grand_total?: string
  payment_status?: string
  payment_date?: string | null
  paid_amount?: string
  payment_method?: string
  update_inventory_stock?: boolean
  recipient_can_edit?: boolean
  lines: {
    raw_material_id: string
    qty: string
    unit_id: string
    price?: string
    amount?: string
    cgst?: string
    sgst?: string
    igst?: string
    note?: string
  }[]
}

export type StockTransfer = {
  purchase_order_id?: string | null
  other_details?: OtherDetails
  id: string
  source_type: string
  supplier_id: string | null
  supplier_name: string | null
  restaurant_id: string | null
  restaurant_name: string | null
  invoice_date: string
  challan_number: string
  grand_total: string
  payment_status: string
  payment_date: string | null
  paid_amount: string
  payment_method: string
  update_inventory_stock: boolean
  recipient_can_edit: boolean
  lines: SimpleDocLine[]
  created_at: string
  updated_at: string
}

export type StockTransferPayload = {
  purchase_order_id?: string | null
  other_details?: OtherDetails
  source_type: string
  supplier_id?: string | null
  restaurant_id?: string | null
  invoice_date: string
  challan_number?: string
  grand_total?: string
  payment_status?: string
  payment_date?: string | null
  paid_amount?: string
  payment_method?: string
  update_inventory_stock?: boolean
  recipient_can_edit?: boolean
  lines: {
    raw_material_id: string
    qty: string
    unit_id: string
    price?: string
    amount?: string
    note?: string
  }[]
}

export type WastageLine = {
  raw_material_id: string | null
  raw_material_name: string | null
  item_id: string | null
  item_name: string | null
  qty: string
  unit_id: string | null
  unit_name: string | null
  avg_purchase_price: string
  amount: string
  note: string
}

export type Wastage = {
  id: string
  wastage_for: string
  wastage_date: string
  wastage_by_area: string
  status: string
  total_amount: string
  lines: WastageLine[]
  created_at: string
  updated_at: string
}

export type WastagePayload = {
  wastage_for?: string
  wastage_date: string
  wastage_by_area?: string
  status?: string
  total_amount?: string
  lines: {
    raw_material_id?: string | null
    item_id?: string | null
    qty: string
    unit_id?: string | null
    avg_purchase_price?: string
    amount?: string
    note?: string
  }[]
}

export type SalesReturnDoc = {
  id: string
  source_type: string
  supplier_id: string | null
  supplier_name: string | null
  restaurant_id: string | null
  restaurant_name: string | null
  invoice_date: string
  credit_note_number: string
  sale_invoice_number: string
  subtotal: string
  discount: string
  other_charges: string
  other_taxes: string
  grand_total: string
  payment_status: string
  payment_date: string | null
  paid_amount: string
  payment_method: string
  update_inventory_stock: boolean
  lines: TaxedDocLine[]
  created_at: string
  updated_at: string
}

export type SalesReturnPayload = {
  source_type: string
  supplier_id?: string | null
  restaurant_id?: string | null
  invoice_date: string
  credit_note_number?: string
  sale_invoice_number?: string
  subtotal?: string
  discount?: string
  other_charges?: string
  other_taxes?: string
  grand_total?: string
  payment_status?: string
  payment_date?: string | null
  paid_amount?: string
  payment_method?: string
  update_inventory_stock?: boolean
  lines: {
    raw_material_id: string
    qty: string
    unit_id: string
    price?: string
    amount?: string
    cgst?: string
    sgst?: string
    igst?: string
    note?: string
  }[]
}

export type InventoryDocumentType =
  | 'purchase'
  | 'purchase_return'
  | 'sale'
  | 'transfer'
  | 'sales_return'

export type InventoryDocumentPayment = {
  id: string
  amount: string
  payment_method: string
  payment_method_label: string
  paid_at: string
  note: string
  created_by: string | null
  created_at: string
}

export type InventoryDocumentPaymentSummary = {
  payments: InventoryDocumentPayment[]
  grand_total: string
  paid_total: string
  due_amount: string
  payment_status: 'unpaid' | 'partial' | 'paid'
}

function documentPaymentsPath(
  outletId: string,
  documentType: InventoryDocumentType,
  documentId: string,
): string {
  const query = new URLSearchParams({
    document_type: documentType,
    document_id: documentId,
  })
  return `/api/v1/inventory/${outletId}/document-payments/?${query.toString()}`
}

export async function getDocumentPaymentsApi(
  outletId: string,
  documentType: InventoryDocumentType,
  documentId: string,
): Promise<InventoryDocumentPaymentSummary> {
  return apiRequest<InventoryDocumentPaymentSummary>(
    documentPaymentsPath(outletId, documentType, documentId),
    { method: 'GET', token: authToken() },
  )
}

export async function addDocumentPaymentApi(
  outletId: string,
  documentType: InventoryDocumentType,
  documentId: string,
  payload: {
    amount: string
    payment_method: string
    paid_at: string
    note?: string
  },
): Promise<InventoryDocumentPaymentSummary> {
  return apiRequest<InventoryDocumentPaymentSummary>(
    documentPaymentsPath(outletId, documentType, documentId),
    {
      method: 'POST',
      body: JSON.stringify(payload),
      token: authToken(),
    },
  )
}

export type WastageListParams = DocListParams & {
  status?: string
  categoryId?: string
}

function salePath(outletId: string, suffix = ''): string {
  return `/api/v1/inventory/${outletId}/sales/${suffix}`
}

function transferPath(outletId: string, suffix = ''): string {
  return `/api/v1/inventory/${outletId}/transfers/${suffix}`
}

function wastagePath(outletId: string, suffix = ''): string {
  return `/api/v1/inventory/${outletId}/wastage/${suffix}`
}

function salesReturnPath(outletId: string, suffix = ''): string {
  return `/api/v1/inventory/${outletId}/sales-returns/${suffix}`
}

function wastageQuery(params?: WastageListParams): string {
  const query = new URLSearchParams()
  if (params?.dateFrom) query.set('date_from', params.dateFrom)
  if (params?.dateTo) query.set('date_to', params.dateTo)
  if (params?.status && params.status !== 'all' && params.status !== 'All') {
    query.set('status', params.status)
  }
  if (params?.categoryId) query.set('category_id', params.categoryId)
  if (params?.page) query.set('page', String(params.page))
  query.set('page_size', '100')
  const qs = query.toString()
  return qs ? `?${qs}` : ''
}

export async function listSalesApi(
  outletId: string,
  params?: DocListParams,
): Promise<PaginatedList<Sale>> {
  return apiRequest<PaginatedList<Sale>>(
    `${salePath(outletId)}${docQuery(params)}`,
    { method: 'GET', token: authToken() },
  )
}

export async function listAllSalesApi(
  outletId: string,
  params?: DocListParams,
): Promise<Sale[]> {
  return loadAllPages((page) => listSalesApi(outletId, { ...params, page }))
}

export async function getSaleApi(outletId: string, id: string): Promise<Sale> {
  return apiRequest<Sale>(salePath(outletId, `${id}/`), {
    method: 'GET',
    token: authToken(),
  })
}

export async function createSaleApi(
  outletId: string,
  payload: SalePayload,
): Promise<Sale> {
  return apiRequest<Sale>(salePath(outletId), {
    method: 'POST',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export async function updateSaleApi(
  outletId: string,
  id: string,
  payload: Partial<SalePayload>,
): Promise<Sale> {
  return apiRequest<Sale>(salePath(outletId, `${id}/`), {
    method: 'PATCH',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export async function deleteSaleApi(
  outletId: string,
  id: string,
): Promise<void> {
  await apiRequest(salePath(outletId, `${id}/`), {
    method: 'DELETE',
    token: authToken(),
  })
}

export async function listTransfersApi(
  outletId: string,
  params?: DocListParams,
): Promise<PaginatedList<StockTransfer>> {
  return apiRequest<PaginatedList<StockTransfer>>(
    `${transferPath(outletId)}${docQuery(params)}`,
    { method: 'GET', token: authToken() },
  )
}

export async function listAllTransfersApi(
  outletId: string,
  params?: DocListParams,
): Promise<StockTransfer[]> {
  return loadAllPages((page) => listTransfersApi(outletId, { ...params, page }))
}

export async function getTransferApi(
  outletId: string,
  id: string,
): Promise<StockTransfer> {
  return apiRequest<StockTransfer>(transferPath(outletId, `${id}/`), {
    method: 'GET',
    token: authToken(),
  })
}

export async function createTransferApi(
  outletId: string,
  payload: StockTransferPayload,
): Promise<StockTransfer> {
  return apiRequest<StockTransfer>(transferPath(outletId), {
    method: 'POST',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export async function updateTransferApi(
  outletId: string,
  id: string,
  payload: Partial<StockTransferPayload>,
): Promise<StockTransfer> {
  return apiRequest<StockTransfer>(transferPath(outletId, `${id}/`), {
    method: 'PATCH',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export async function deleteTransferApi(
  outletId: string,
  id: string,
): Promise<void> {
  await apiRequest(transferPath(outletId, `${id}/`), {
    method: 'DELETE',
    token: authToken(),
  })
}

export async function listWastageApi(
  outletId: string,
  params?: WastageListParams,
): Promise<PaginatedList<Wastage>> {
  return apiRequest<PaginatedList<Wastage>>(
    `${wastagePath(outletId)}${wastageQuery(params)}`,
    { method: 'GET', token: authToken() },
  )
}

export async function listAllWastageApi(
  outletId: string,
  params?: WastageListParams,
): Promise<Wastage[]> {
  return loadAllPages((page) => listWastageApi(outletId, { ...params, page }))
}

export async function getWastageApi(
  outletId: string,
  id: string,
): Promise<Wastage> {
  return apiRequest<Wastage>(wastagePath(outletId, `${id}/`), {
    method: 'GET',
    token: authToken(),
  })
}

export async function createWastageApi(
  outletId: string,
  payload: WastagePayload,
): Promise<Wastage> {
  return apiRequest<Wastage>(wastagePath(outletId), {
    method: 'POST',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export async function updateWastageApi(
  outletId: string,
  id: string,
  payload: Partial<WastagePayload>,
): Promise<Wastage> {
  return apiRequest<Wastage>(wastagePath(outletId, `${id}/`), {
    method: 'PATCH',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export async function deleteWastageApi(
  outletId: string,
  id: string,
): Promise<void> {
  await apiRequest(wastagePath(outletId, `${id}/`), {
    method: 'DELETE',
    token: authToken(),
  })
}

export type StockEntryLine = {
  id: string
  raw_material_id: string
  raw_material_name: string
  unit_name: string
  qty: string
  value: string
  reason: string
  position: number
}

export type StockEntry = {
  id: string
  kind: 'available' | 'closing'
  kind_label: string
  stock_date: string
  cycle: string
  period_start: string
  period_end: string
  period_label: string
  note: string
  lines: StockEntryLine[]
  created_at: string
  updated_at: string
}

export type StockEntryLinePayload = {
  raw_material_id: string
  qty: string
  value?: string
  reason?: string
}

export type StockEntryPayload = {
  kind?: 'available' | 'closing'
  stock_date: string
  cycle?: string
  note?: string
  lines: StockEntryLinePayload[]
}

export type StockEntryListParams = {
  search?: string
  kind?: string
  dateFrom?: string
  dateTo?: string
  page?: number
}

export type ManualStockEntryReportRow = {
  entry_id: string
  kind: string
  kind_label: string
  stock_date: string
  cycle: string
  raw_material_id: string
  raw_material_name: string
  category_name: string
  unit_name: string
  qty: string
  value: string
  reason: string
}

function stockEntryPath(outletId: string, suffix = ''): string {
  return `/api/v1/inventory/${outletId}/stock-entries/${suffix}`
}

function stockEntryQuery(params?: StockEntryListParams): string {
  const query = new URLSearchParams()
  if (params?.search) query.set('search', params.search)
  if (params?.kind && params.kind !== 'all' && params.kind !== 'All') {
    query.set('kind', params.kind)
  }
  if (params?.dateFrom) query.set('date_from', params.dateFrom)
  if (params?.dateTo) query.set('date_to', params.dateTo)
  if (params?.page) query.set('page', String(params.page))
  query.set('page_size', '100')
  const qs = query.toString()
  return qs ? `?${qs}` : ''
}

export async function listStockEntriesApi(
  outletId: string,
  params?: StockEntryListParams,
): Promise<PaginatedList<StockEntry>> {
  return apiRequest<PaginatedList<StockEntry>>(
    `${stockEntryPath(outletId)}${stockEntryQuery(params)}`,
    { method: 'GET', token: authToken() },
  )
}

export interface StockCountMaterial {
  id: string
  name: string
  unit_id: string | null
  unit_name: string
  category_name: string
  book_qty: string
  min_stock_level: string
  at_par_level: string
  purchase_price: string
  reconciliation_price: string
  is_favourite: boolean
}

export interface StockCountContext {
  kind: string
  cycle: string
  available_cycles: string[]
  period_start: string
  period_end: string
  period_label: string
  counted_entry_id: string | null
  counted_date: string | null
  last_counted_date: string | null
  materials: StockCountMaterial[]
}

/** Count-sheet bootstrap. Guarded by the stock-count right, not master data. */
export async function getStockCountContextApi(
  outletId: string,
  kind: string,
  params?: { stockDate?: string; cycle?: string },
): Promise<StockCountContext> {
  const query = new URLSearchParams({ kind })
  if (params?.stockDate) query.set('stock_date', params.stockDate)
  if (params?.cycle) query.set('cycle', params.cycle)
  return apiRequest<StockCountContext>(
    `${stockEntryPath(outletId, 'context/')}?${query.toString()}`,
    { method: 'GET', token: authToken() },
  )
}

export async function listAllStockEntriesApi(
  outletId: string,
  params?: StockEntryListParams,
): Promise<StockEntry[]> {
  return loadAllPages((page) =>
    listStockEntriesApi(outletId, { ...params, page }),
  )
}

export async function getStockEntryApi(
  outletId: string,
  id: string,
): Promise<StockEntry> {
  return apiRequest<StockEntry>(stockEntryPath(outletId, `${id}/`), {
    method: 'GET',
    token: authToken(),
  })
}

export async function createStockEntryApi(
  outletId: string,
  payload: StockEntryPayload,
): Promise<StockEntry> {
  return apiRequest<StockEntry>(stockEntryPath(outletId), {
    method: 'POST',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export async function updateStockEntryApi(
  outletId: string,
  id: string,
  payload: Partial<StockEntryPayload>,
): Promise<StockEntry> {
  return apiRequest<StockEntry>(stockEntryPath(outletId, `${id}/`), {
    method: 'PATCH',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export async function deleteStockEntryApi(
  outletId: string,
  id: string,
): Promise<void> {
  await apiRequest(stockEntryPath(outletId, `${id}/`), {
    method: 'DELETE',
    token: authToken(),
  })
}

export type ManualStockEntryReportParams = ReportListParams & {
  kind?: string
}

export async function listManualStockEntryReportApi(
  outletId: string,
  params?: ManualStockEntryReportParams,
): Promise<PaginatedList<ManualStockEntryReportRow>> {
  const query = new URLSearchParams(reportQuery(params).replace(/^\?/, ''))
  if (params?.kind && params.kind !== 'all' && params.kind !== 'All') {
    query.set('kind', params.kind)
  }
  const qs = query.toString()
  return apiRequest<PaginatedList<ManualStockEntryReportRow>>(
    `${reportPath(outletId, 'manual-stock-entry')}${qs ? `?${qs}` : ''}`,
    { method: 'GET', token: authToken() },
  )
}

export async function listAllManualStockEntryReportApi(
  outletId: string,
  params?: ManualStockEntryReportParams,
): Promise<ManualStockEntryReportRow[]> {
  return loadAllPages((page) =>
    listManualStockEntryReportApi(outletId, { ...params, page }),
  )
}

export async function listSalesReturnsApi(
  outletId: string,
  params?: DocListParams,
): Promise<PaginatedList<SalesReturnDoc>> {
  return apiRequest<PaginatedList<SalesReturnDoc>>(
    `${salesReturnPath(outletId)}${docQuery(params)}`,
    { method: 'GET', token: authToken() },
  )
}

export async function listAllSalesReturnsApi(
  outletId: string,
  params?: DocListParams,
): Promise<SalesReturnDoc[]> {
  return loadAllPages((page) =>
    listSalesReturnsApi(outletId, { ...params, page }),
  )
}

export async function getSalesReturnApi(
  outletId: string,
  id: string,
): Promise<SalesReturnDoc> {
  return apiRequest<SalesReturnDoc>(salesReturnPath(outletId, `${id}/`), {
    method: 'GET',
    token: authToken(),
  })
}

export async function createSalesReturnApi(
  outletId: string,
  payload: SalesReturnPayload,
): Promise<SalesReturnDoc> {
  return apiRequest<SalesReturnDoc>(salesReturnPath(outletId), {
    method: 'POST',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export async function updateSalesReturnApi(
  outletId: string,
  id: string,
  payload: Partial<SalesReturnPayload>,
): Promise<SalesReturnDoc> {
  return apiRequest<SalesReturnDoc>(salesReturnPath(outletId, `${id}/`), {
    method: 'PATCH',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export async function deleteSalesReturnApi(
  outletId: string,
  id: string,
): Promise<void> {
  await apiRequest(salesReturnPath(outletId, `${id}/`), {
    method: 'DELETE',
    token: authToken(),
  })
}

export const INV_PRODUCTION_READ_PERMISSION =
  'accounts.inv_production_master_module_read'
export const INV_PRODUCTION_WRITE_PERMISSION =
  'accounts.inv_production_master_module_write'
export const INV_REPORT_PERMISSION = 'accounts.inv_inventory_report'

export type ProductionProcessLine = {
  raw_material_id: string
  raw_material_name: string
  qty: string
  unit_id: string
  unit_name: string
}

export type ProductionProcess = {
  id: string
  name: string
  output_raw_material_id: string
  output_raw_material_name: string
  output_category_name: string
  output_qty: string
  output_unit_id: string
  output_unit_name: string
  default_quantity: string | null
  description: string
  auto_production: boolean
  is_active: boolean
  lines: ProductionProcessLine[]
  created_at: string
  updated_at: string
}

export type ProductionProcessPayload = {
  name: string
  output_raw_material_id: string
  output_qty: string
  output_unit_id: string
  default_quantity?: string | null
  description?: string
  auto_production?: boolean
  is_active?: boolean
  lines: {
    raw_material_id: string
    qty: string
    unit_id: string
  }[]
}

export type ProductionRunLine = {
  raw_material_id: string
  raw_material_name: string
  qty: string
  unit_id: string
  unit_name: string
  price: string
}

export type ProductionRun = {
  id: string
  process_id: string
  process_name: string
  output_raw_material_id: string
  output_raw_material_name: string
  output_unit_id: string
  output_unit_name: string
  production_type: string
  output_qty: string
  with_price: boolean
  purchase_order_id: string | null
  lines: ProductionRunLine[]
  created_at: string
  updated_at: string
}

export type ProductionRunPayload = {
  process_id: string
  production_type?: string
  output_qty: string
  with_price?: boolean
  purchase_order_id?: string | null
}

export type StockSummaryApiRow = {
  raw_material_id: string
  raw_material_name: string
  unit_name: string
  opening: string
  purchase: string
  excess: string
  total_in: string
  consumed: string
  wastage: string
  normal_loss: string
  transfer: string
  shortage: string
  production: string
  total_out: string
  closing_stock: string
  closing_summary: string
  difference: string
}

export type StockSummaryReport = {
  rows: StockSummaryApiRow[]
  totals: {
    total_in: string
    total_out: string
    closing_stock: string
    difference: string
  }
}

export type PaymentLedgerReport = {
  rows: {
    party_name: string
    company_name: string
    payables: string
    receivables: string
  }[]
  totals: { payables: string; receivables: string }
}

export type RecipeCostingRow = {
  menu_item_id: string
  menu_name: string
  recipe_costing: string
  selling_price: string
  margin: string
  materials: { name: string; qty: string; unit: string; price: string }[]
}

export type StockTimewiseRow = {
  raw_material_id: string
  raw_material_name: string
  category_name: string
  unit_name: string
  opening: string
  closing: string
  difference: string
}

export type PaymentSummaryReport = {
  rows: {
    party_name: string
    total: string
    paid: string
    pending: string
    payments: {
      date: string
      method: string
      amount: string
      document_number: string
    }[]
  }[]
  totals: { total: string; paid: string; pending: string }
}

export type ConsumptionSummaryRow = {
  raw_material_id: string
  raw_material_name: string
  unit_name: string
  avg_price: string
  days: { qty: string; cost: string }[]
  total_qty: string
  total_cost: string
}

export type ConsumptionSummaryReport = {
  days: string[]
  rows: ConsumptionSummaryRow[]
}

export type OpeningClosingRow = {
  raw_material_id: string
  raw_material_name: string
  unit_name: string
  opening_qty: string
  opening_value: string
  avg_price: string
  closing_qty: string
  closing_value: string
}

export type OpeningClosingReport = {
  rows: OpeningClosingRow[]
  totals: { opening_value: string; closing_value: string }
}

export type CurrentStockRow = {
  raw_material_id: string
  raw_material_name: string
  category_name: string
  consumption_unit_name: string
  stock_qty: string
  min_stock: string | null
  at_par_stock: string | null
  stock_level: 'negative' | 'minimum' | 'at_par' | 'ok'
}

export type MaterialPurchaseReportRow = {
  raw_material_id: string
  raw_material_name: string
  category_name: string
  qty: string
  unit_name: string
  price: string
  amount: string
  invoice_date: string
  invoice_number: string
  supplier_name: string
}

export type MaterialTransferReportRow = {
  raw_material_id: string
  raw_material_name: string
  category_name: string
  qty: string
  unit_name: string
  price: string
  amount: string
  invoice_date: string
  challan_number: string
  destination: string
}

export type PurchaseSalesReturnReportRow = {
  return_type: string
  date: string
  document_number: string
  party_name: string
  raw_material_id: string
  raw_material_name: string
  category_name: string
  qty: string
  unit_name: string
  amount: string
}

export type ReportListParams = {
  search?: string
  categoryId?: string
  dateFrom?: string
  dateTo?: string
  page?: number
}

function processPath(outletId: string, suffix = '') {
  return `/api/v1/inventory/${outletId}/production-processes/${suffix}`
}

function runPath(outletId: string, suffix = '') {
  return `/api/v1/inventory/${outletId}/production-runs/${suffix}`
}

function reportPath(outletId: string, slug: string) {
  return `/api/v1/inventory/${outletId}/reports/${slug}/`
}

function reportQuery(params?: ReportListParams): string {
  const query = new URLSearchParams()
  if (params?.search) query.set('search', params.search)
  if (params?.categoryId && params.categoryId !== 'all') {
    query.set('category_id', params.categoryId)
  }
  if (params?.dateFrom) query.set('date_from', params.dateFrom)
  if (params?.dateTo) query.set('date_to', params.dateTo)
  if (params?.page) query.set('page', String(params.page))
  query.set('page_size', '100')
  const qs = query.toString()
  return qs ? `?${qs}` : ''
}

export async function listProductionProcessesApi(
  outletId: string,
  params?: { search?: string; categoryId?: string; page?: number },
): Promise<PaginatedList<ProductionProcess>> {
  const query = new URLSearchParams()
  if (params?.search) query.set('search', params.search)
  if (params?.categoryId && params.categoryId !== 'all') {
    query.set('category_id', params.categoryId)
  }
  if (params?.page) query.set('page', String(params.page))
  query.set('page_size', '100')
  const qs = query.toString()
  return apiRequest<PaginatedList<ProductionProcess>>(
    `${processPath(outletId)}${qs ? `?${qs}` : ''}`,
    { method: 'GET', token: authToken() },
  )
}

export async function listAllProductionProcessesApi(
  outletId: string,
  params?: { search?: string; categoryId?: string },
): Promise<ProductionProcess[]> {
  return loadAllPages((page) =>
    listProductionProcessesApi(outletId, { ...params, page }),
  )
}

export async function getProductionProcessApi(
  outletId: string,
  id: string,
): Promise<ProductionProcess> {
  return apiRequest<ProductionProcess>(processPath(outletId, `${id}/`), {
    method: 'GET',
    token: authToken(),
  })
}

export async function createProductionProcessApi(
  outletId: string,
  payload: ProductionProcessPayload,
): Promise<ProductionProcess> {
  return apiRequest<ProductionProcess>(processPath(outletId), {
    method: 'POST',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export async function updateProductionProcessApi(
  outletId: string,
  id: string,
  payload: Partial<ProductionProcessPayload>,
): Promise<ProductionProcess> {
  return apiRequest<ProductionProcess>(processPath(outletId, `${id}/`), {
    method: 'PATCH',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export async function deleteProductionProcessApi(
  outletId: string,
  id: string,
): Promise<void> {
  await apiRequest(processPath(outletId, `${id}/`), {
    method: 'DELETE',
    token: authToken(),
  })
}

export async function listProductionRunsApi(
  outletId: string,
  params?: {
    search?: string
    productionType?: string
    dateFrom?: string
    dateTo?: string
    page?: number
  },
): Promise<PaginatedList<ProductionRun>> {
  const query = new URLSearchParams()
  if (params?.search) query.set('search', params.search)
  if (params?.productionType) query.set('production_type', params.productionType)
  if (params?.dateFrom) query.set('date_from', params.dateFrom)
  if (params?.dateTo) query.set('date_to', params.dateTo)
  if (params?.page) query.set('page', String(params.page))
  query.set('page_size', '100')
  const qs = query.toString()
  return apiRequest<PaginatedList<ProductionRun>>(
    `${runPath(outletId)}${qs ? `?${qs}` : ''}`,
    { method: 'GET', token: authToken() },
  )
}

export async function createProductionRunApi(
  outletId: string,
  payload: ProductionRunPayload,
): Promise<ProductionRun> {
  return apiRequest<ProductionRun>(runPath(outletId), {
    method: 'POST',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export async function deleteProductionRunApi(
  outletId: string,
  id: string,
): Promise<void> {
  await apiRequest(runPath(outletId, `${id}/`), {
    method: 'DELETE',
    token: authToken(),
  })
}

export type FinishedGoodRecipeLine = {
  raw_material_id: string
  raw_material_name: string
  qty: string
  unit_id: string
  unit_name: string
}

/** A menu item kept in stock. `menu_item_id` is null only for older, unlinked ones. */
export type FinishedGood = {
  id: string
  name: string
  menu_item_id: string | null
  unit_id: string
  unit_name: string
  category_name: string
  min_stock_level: string
  is_active: boolean
  stock_qty: string
  goods_category: GoodsCategory
  /** The menu item's recipe for ONE unit (`batch_qty` is always 1). */
  recipe: {
    batch_qty: string
    goods_category: GoodsCategory
    lines: FinishedGoodRecipeLine[]
  } | null
  created_at: string
  updated_at: string
}

export type FinishedGoodLinePayload = {
  raw_material_id: string
  qty: string
  unit_id: string
}

export type FinishedGoodPayload = {
  /** The menu item this stock stands for. On update only for an unlinked one. */
  menu_item_id: string
  unit_id: string
  min_stock_level?: string
  is_active?: boolean
  /** `finished` (default) or `semi_finished`. */
  goods_category?: GoodsCategory
  /** Lines are divided by `batch_qty` and stored as the item's per-unit recipe. */
  recipe?: { batch_qty: string; lines: FinishedGoodLinePayload[] } | null
}

export type FinishedGoodBatch = {
  id: string
  batch_no: string
  finished_good_id: string
  finished_good_name: string
  category_name: string
  unit_name: string
  qty: string
  batch_date: string
  expiry_date: string | null
  note: string
  used_recipe: boolean
  lines: {
    raw_material_id: string
    raw_material_name: string
    qty: string
    unit_id: string
    unit_name: string
  }[]
  created_at: string
  updated_at: string
}

export type FinishedGoodBatchPayload = {
  finished_good_id: string
  /** Leave blank to have the next BATCH-0001 style number assigned. */
  batch_no?: string
  qty: string
  batch_date?: string
  /** Optional; `null` clears it. Not before `batch_date`. */
  expiry_date?: string | null
  note?: string
  /** Omit to use the saved recipe scaled to `qty`. */
  lines?: FinishedGoodLinePayload[]
  save_as_recipe?: boolean
}

function finishedGoodPath(outletId: string, suffix = '') {
  return `/api/v1/inventory/${outletId}/finished-goods/${suffix}`
}

function finishedGoodBatchPath(outletId: string, suffix = '') {
  return `/api/v1/inventory/${outletId}/finished-good-batches/${suffix}`
}

export async function listAllFinishedGoodsApi(
  outletId: string,
  params?: { search?: string },
): Promise<FinishedGood[]> {
  return loadAllPages((page) => {
    const query = new URLSearchParams()
    if (params?.search) query.set('search', params.search)
    query.set('page', String(page))
    query.set('page_size', '100')
    return apiRequest<PaginatedList<FinishedGood>>(
      `${finishedGoodPath(outletId)}?${query.toString()}`,
      { method: 'GET', token: authToken() },
    )
  })
}

export async function createFinishedGoodApi(
  outletId: string,
  payload: FinishedGoodPayload,
): Promise<FinishedGood> {
  return apiRequest<FinishedGood>(finishedGoodPath(outletId), {
    method: 'POST',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export async function updateFinishedGoodApi(
  outletId: string,
  id: string,
  payload: Partial<FinishedGoodPayload>,
): Promise<FinishedGood> {
  return apiRequest<FinishedGood>(finishedGoodPath(outletId, `${id}/`), {
    method: 'PATCH',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export async function deleteFinishedGoodApi(
  outletId: string,
  id: string,
): Promise<void> {
  await apiRequest(finishedGoodPath(outletId, `${id}/`), {
    method: 'DELETE',
    token: authToken(),
  })
}

export async function listFinishedGoodBatchesApi(
  outletId: string,
  params?: { search?: string; page?: number },
): Promise<PaginatedList<FinishedGoodBatch>> {
  const query = new URLSearchParams()
  if (params?.search) query.set('search', params.search)
  if (params?.page) query.set('page', String(params.page))
  query.set('page_size', '100')
  return apiRequest<PaginatedList<FinishedGoodBatch>>(
    `${finishedGoodBatchPath(outletId)}?${query.toString()}`,
    { method: 'GET', token: authToken() },
  )
}

export async function createFinishedGoodBatchApi(
  outletId: string,
  payload: FinishedGoodBatchPayload,
): Promise<FinishedGoodBatch> {
  return apiRequest<FinishedGoodBatch>(finishedGoodBatchPath(outletId), {
    method: 'POST',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export async function updateFinishedGoodBatchApi(
  outletId: string,
  id: string,
  payload: Partial<Omit<FinishedGoodBatchPayload, 'finished_good_id' | 'save_as_recipe'>>,
): Promise<FinishedGoodBatch> {
  return apiRequest<FinishedGoodBatch>(finishedGoodBatchPath(outletId, `${id}/`), {
    method: 'PATCH',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export async function deleteFinishedGoodBatchApi(
  outletId: string,
  id: string,
): Promise<void> {
  await apiRequest(finishedGoodBatchPath(outletId, `${id}/`), {
    method: 'DELETE',
    token: authToken(),
  })
}

export async function listCurrentStockReportApi(
  outletId: string,
  params?: ReportListParams & { stockLevel?: string },
): Promise<CurrentStockRow[]> {
  const query = new URLSearchParams(reportQuery(params).replace(/^\?/, ''))
  if (params?.stockLevel && params.stockLevel !== 'all') {
    query.set('stock_level', params.stockLevel)
  }
  return apiRequest<CurrentStockRow[]>(
    `${reportPath(outletId, 'current-stock')}?${query.toString()}`,
    { method: 'GET', token: authToken() },
  )
}

export async function getStockSummaryReportApi(
  outletId: string,
  params?: ReportListParams & { unitType?: 'purchase' | 'consumption' },
): Promise<StockSummaryReport> {
  const query = new URLSearchParams(reportQuery(params).replace(/^\?/, ''))
  query.delete('page_size')
  if (params?.unitType) query.set('unit_type', params.unitType)
  return apiRequest<StockSummaryReport>(
    `${reportPath(outletId, 'stock-summary')}?${query.toString()}`,
    { method: 'GET', token: authToken() },
  )
}

export async function getPaymentLedgerReportApi(
  outletId: string,
  params: {
    partyType: 'supplier' | 'customer' | 'third_party' | 'all'
    search?: string
  },
): Promise<PaymentLedgerReport> {
  const query = new URLSearchParams()
  query.set('party_type', params.partyType)
  if (params.search) query.set('search', params.search)
  return apiRequest<PaymentLedgerReport>(
    `${reportPath(outletId, 'payment-ledger')}?${query.toString()}`,
    { method: 'GET', token: authToken() },
  )
}

export async function listRecipeCostingReportApi(
  outletId: string,
  params: {
    search?: string
    priceBasis: 'latest_avg' | 'last' | 'master'
  },
): Promise<RecipeCostingRow[]> {
  const query = new URLSearchParams()
  if (params.search) query.set('search', params.search)
  query.set('price_basis', params.priceBasis)
  return apiRequest<RecipeCostingRow[]>(
    `${reportPath(outletId, 'recipe-costing')}?${query.toString()}`,
    { method: 'GET', token: authToken() },
  )
}

export async function listStockTimewiseReportApi(
  outletId: string,
  params: {
    search?: string
    categoryId?: string
    fromDateTime: Date
    toDateTime: Date
    unitType: 'purchase' | 'consumption'
  },
): Promise<StockTimewiseRow[]> {
  const query = new URLSearchParams()
  if (params.search) query.set('search', params.search)
  if (params.categoryId && params.categoryId !== 'all') {
    query.set('category_id', params.categoryId)
  }
  query.set('from_datetime', params.fromDateTime.toISOString())
  query.set('to_datetime', params.toDateTime.toISOString())
  query.set('unit_type', params.unitType)
  return apiRequest<StockTimewiseRow[]>(
    `${reportPath(outletId, 'stock-timewise')}?${query.toString()}`,
    { method: 'GET', token: authToken() },
  )
}

async function getPaymentSummaryReportApi(
  slug: string,
  outletId: string,
  params: { search?: string; dateFrom: string; dateTo: string },
): Promise<PaymentSummaryReport> {
  const query = new URLSearchParams()
  if (params.search) query.set('search', params.search)
  query.set('date_from', params.dateFrom)
  query.set('date_to', params.dateTo)
  return apiRequest<PaymentSummaryReport>(
    `${reportPath(outletId, slug)}?${query.toString()}`,
    { method: 'GET', token: authToken() },
  )
}

export function getSupplierPaymentReportApi(
  outletId: string,
  params: { search?: string; dateFrom: string; dateTo: string },
) {
  return getPaymentSummaryReportApi('supplier-payment', outletId, params)
}

export function getTransferPaymentReportApi(
  outletId: string,
  params: { search?: string; dateFrom: string; dateTo: string },
) {
  return getPaymentSummaryReportApi('transfer-payment', outletId, params)
}

export async function getConsumptionSummaryReportApi(
  outletId: string,
  params?: ReportListParams & { categoryIds?: string[] },
): Promise<ConsumptionSummaryReport> {
  const query = new URLSearchParams(reportQuery(params).replace(/^\?/, ''))
  query.delete('page_size')
  if (params?.categoryIds?.length) {
    query.set('category_ids', params.categoryIds.join(','))
  }
  return apiRequest<ConsumptionSummaryReport>(
    `${reportPath(outletId, 'consumption-summary')}?${query.toString()}`,
    { method: 'GET', token: authToken() },
  )
}

export async function getOpeningClosingReportApi(
  outletId: string,
  params?: ReportListParams,
): Promise<OpeningClosingReport> {
  const query = new URLSearchParams(reportQuery(params).replace(/^\?/, ''))
  query.delete('page_size')
  return apiRequest<OpeningClosingReport>(
    `${reportPath(outletId, 'opening-closing')}?${query.toString()}`,
    { method: 'GET', token: authToken() },
  )
}

export async function listMaterialPurchaseReportApi(
  outletId: string,
  params?: ReportListParams,
): Promise<PaginatedList<MaterialPurchaseReportRow>> {
  return apiRequest<PaginatedList<MaterialPurchaseReportRow>>(
    `${reportPath(outletId, 'material-purchase')}${reportQuery(params)}`,
    { method: 'GET', token: authToken() },
  )
}

export async function listAllMaterialPurchaseReportApi(
  outletId: string,
  params?: ReportListParams,
): Promise<MaterialPurchaseReportRow[]> {
  return loadAllPages((page) =>
    listMaterialPurchaseReportApi(outletId, { ...params, page }),
  )
}

export async function listMaterialTransferReportApi(
  outletId: string,
  params?: ReportListParams,
): Promise<PaginatedList<MaterialTransferReportRow>> {
  return apiRequest<PaginatedList<MaterialTransferReportRow>>(
    `${reportPath(outletId, 'material-transfer')}${reportQuery(params)}`,
    { method: 'GET', token: authToken() },
  )
}

export async function listAllMaterialTransferReportApi(
  outletId: string,
  params?: ReportListParams,
): Promise<MaterialTransferReportRow[]> {
  return loadAllPages((page) =>
    listMaterialTransferReportApi(outletId, { ...params, page }),
  )
}

export async function listPurchaseSalesReturnReportApi(
  outletId: string,
  params?: ReportListParams,
): Promise<PurchaseSalesReturnReportRow[]> {
  return apiRequest<PurchaseSalesReturnReportRow[]>(
    `${reportPath(outletId, 'purchase-sales-return')}${reportQuery(params)}`,
    { method: 'GET', token: authToken() },
  )
}

export type OtherDetails = {
  bank_name?: string
  bank_branch?: string
  ifsc?: string
  account_number?: string
  register_address?: string
  shipping_address?: string
  reverse_charge?: boolean
  terms?: string
}

export type InventoryPreferences = {
  transfer?: {
    rounding: string
    show_cess_tax: boolean
    use_avg_purchase_price: boolean
  }
  wastage?: { amount_based_approval: boolean }
  invoice_templates?: Record<string, string>
}

export type InventorySettings = {
  preferences: InventoryPreferences
  stock_update_cycle: string
  default_update_inventory_stock: boolean
  allow_negative_stock: boolean
  sales_invoice_label: string
  sales_rounding: string
  show_cess_tax: boolean
  use_avg_purchase_price: boolean
  sales_terms: string
  updated_at: string
}

export type InventorySettingsPayload = Partial<{
  preferences: InventoryPreferences
  stock_update_cycle: string
  default_update_inventory_stock: boolean
  allow_negative_stock: boolean
  sales_invoice_label: string
  sales_rounding: string
  show_cess_tax: boolean
  use_avg_purchase_price: boolean
  sales_terms: string
}>

export type DashboardSummary = {
  date: string
  stock_worth: string
  below_par_count: number
  below_min_count: number
  low_stock: {
    raw_material_id: string
    name: string
    stock_qty: string
    min_stock: string | null
    at_par_stock: string | null
    unit_name: string
    pct: number
  }[]
  top_materials: {
    raw_material_id: string
    name: string
    stock_qty: string
    worth: string
    share_pct: number
  }[]
  purchase_total: string
  pending_payment: string
  purchase_by_supplier: {
    supplier_id: string
    name: string
    current: string
    pending: string
  }[]
  wastage_total: string
  wastage_count: number
  pending_tasks: {
    id: string
    po_number: string
    supplier: string
    items: string
    amount: string
    delivery_date: string
    stage: string
  }[]
  accuracy_pct: number
  cogs_available: boolean
}

function settingsPath(outletId: string) {
  return `/api/v1/inventory/${outletId}/settings/`
}

function dashboardPath(outletId: string) {
  return `/api/v1/inventory/${outletId}/dashboard/`
}

export async function getInventorySettingsApi(
  outletId: string,
): Promise<InventorySettings> {
  return apiRequest<InventorySettings>(settingsPath(outletId), {
    method: 'GET',
    token: authToken(),
  })
}

export async function updateInventorySettingsApi(
  outletId: string,
  payload: InventorySettingsPayload,
): Promise<InventorySettings> {
  return apiRequest<InventorySettings>(settingsPath(outletId), {
    method: 'PATCH',
    body: JSON.stringify(payload),
    token: authToken(),
  })
}

export async function getDashboardSummaryApi(
  outletId: string,
  date?: string,
): Promise<DashboardSummary> {
  const query = new URLSearchParams()
  if (date) query.set('date', date)
  const qs = query.toString()
  return apiRequest<DashboardSummary>(
    `${dashboardPath(outletId)}${qs ? `?${qs}` : ''}`,
    { method: 'GET', token: authToken() },
  )
}

// --- incoming POs, orderwise consumption, costing, bill payments -----------

export type IncomingPurchaseOrder = PurchaseOrder & {
  buyer_id: string
  buyer_name: string
}

export function listIncomingPurchaseOrdersApi(
  outletId: string,
): Promise<IncomingPurchaseOrder[]> {
  return loadAllPages((page) =>
    apiRequest<PaginatedList<IncomingPurchaseOrder>>(
      `${poPath(outletId, 'incoming/')}?page=${page}`,
      { method: 'GET', token: authToken() },
    ),
  )
}

export type OrderwiseConsumptionRow = {
  reference: string
  date: string
  raw_material_name: string
  unit_name: string
  qty: string
}

export type FoodCostingRow = {
  date: string
  menu_name: string
  category_name: string
  order_type: string
  qty: string
  cost: string
}

export type SemiFinishedCostingRow = {
  production_name: string
  output_name: string
  output_qty: string
  unit_name: string
  total_cost: string
  unit_cost: string
}

export type BillPaymentReport = {
  rows: {
    invoice_number: string
    invoice_date: string
    party_name: string
    total: string
    paid: string
    pending: string
    payment_status: string
  }[]
  totals: { total: string; paid: string; pending: string }
}

function getReport<T>(
  outletId: string,
  slug: string,
  params: Record<string, string>,
): Promise<T> {
  return apiRequest<T>(
    `${reportPath(outletId, slug)}?${new URLSearchParams(params)}`,
    { method: 'GET', token: authToken() },
  )
}

export function getOrderwiseConsumptionApi(
  outletId: string,
  params: { source: string; search: string; date_from: string; date_to: string },
) {
  return getReport<OrderwiseConsumptionRow[]>(
    outletId,
    'orderwise-consumption',
    params,
  )
}

export function getFoodCostingApi(
  outletId: string,
  params: { date_from: string; date_to: string },
) {
  return getReport<FoodCostingRow[]>(outletId, 'food-costing', params)
}

export function getSemiFinishedCostingApi(outletId: string, search: string) {
  return getReport<SemiFinishedCostingRow[]>(outletId, 'semi-finished-costing', {
    search,
  })
}

export function getPurchaseBillPaymentsApi(
  outletId: string,
  params: { source_type: string; date_from: string; date_to: string },
) {
  return getReport<BillPaymentReport>(
    outletId,
    'purchase-bill-payments',
    params,
  )
}

export type InventoryChangeLog = {
  created_at: string
  before: Record<string, string>
  after: Record<string, string>
  user_name: string
  ip_address: string
}

/** Latest page (newest first) of a raw material's or recipe's edit history. */
export function listInventoryChangeLogsApi(
  outletId: string,
  kind: 'raw-materials' | 'recipes',
  id: string,
): Promise<PaginatedList<InventoryChangeLog>> {
  return apiRequest<PaginatedList<InventoryChangeLog>>(
    `/api/v1/inventory/${outletId}/${kind}/${id}/logs/`,
    { method: 'GET', token: authToken() },
  )
}

export type PoReceivedRow = {
  po_number: string
  date: string
  party_name: string
  status: 'pending' | 'partial' | 'received'
  ordered_amount: string
  received_amount: string
}

export type VarianceRow = {
  po_number: string
  date: string | null
  party_name: string
  raw_material_name: string
  unit_name: string
  expected_qty: string
  actual_qty: string
  variance_qty: string
  variance_amount: string
}

export type ExpiryBatchRow = {
  raw_material_name: string
  batch_no: string
  expiry_date: string | null
  qty: string
  unit_name: string
  source: string
}

export function getPoReceivedReportApi(
  outletId: string,
  params: { date_from: string; date_to: string },
) {
  return getReport<PoReceivedRow[]>(outletId, 'po-received', params)
}

export function getPoVarianceReportApi(
  outletId: string,
  params: { date_from: string; date_to: string },
) {
  return getReport<VarianceRow[]>(outletId, 'po-variance', params)
}

export function getSalesTransferVarianceApi(
  outletId: string,
  params: { mode: string; date_from: string; date_to: string },
) {
  return getReport<VarianceRow[]>(outletId, 'sales-transfer-variance', params)
}

export function getExpiryBatchReportApi(
  outletId: string,
  params: { view: string; within_days: string; search: string },
) {
  return getReport<ExpiryBatchRow[]>(outletId, 'expiry-batchwise', params)
}
