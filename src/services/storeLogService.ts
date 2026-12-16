import { AUTH_TOKEN_KEY } from '../auth/storage'
import { apiRequest } from './apiClient'

/**
 * Online Store Logs API (`/api/v1/store-logs/`): an append-only trail of actions
 * on Swiggy, Zomato and the outlet's own online store. Read-only; the server
 * writes the rows when the actions happen. Ids are opaque encrypted strings.
 */

function authToken(): string | undefined {
  return localStorage.getItem(AUTH_TOKEN_KEY) ?? undefined
}

export interface StoreLog {
  id: string
  /** ISO timestamp. */
  createdAt: string
  outlet: string
  platform: string
  platformLabel: string
  action: string
  detail: string
  performedBy: string
  status: 'success' | 'pending' | 'failed'
  statusLabel: string
}

export interface StoreLogPage {
  rows: StoreLog[]
  count: number
}

export interface StoreLogQuery {
  /** An encrypted outlet id, or `all`. */
  outlet: string
  /** `YYYY-MM-DD`, outlet-local days, inclusive. */
  from?: string
  to?: string
  platform?: string
  status?: string
  search?: string
  page?: number
  pageSize?: number
}

export interface StoreLogFilters {
  outlets: Array<{ id: string; name: string }>
  platforms: Array<{ value: string; label: string }>
  statuses: Array<{ value: string; label: string }>
  /** Platforms an item can be switched on or off for (Swiggy, Zomato). */
  item_platforms: Array<{ value: string; label: string }>
  item_actions: Array<{ value: string; label: string }>
  auto_accept_statuses: Array<{ value: string; label: string }>
  /** Created / Updated / Deleted, for the expense and withdrawal logs. */
  update_types?: Array<{ value: string; label: string }>
}

export interface ClosingHourLog {
  id: string
  /** ISO timestamp. */
  createdAt: string
  outlet: string
  /** The new closing time (`HH:MM`) or `Open 24x7`. */
  closingTime: string
  /** What changed, e.g. "Changed from 23:00 to 02:00". */
  reason: string
  performedBy: string
}

export interface ClosingHourLogPage {
  rows: ClosingHourLog[]
  count: number
}

export interface MoneyLog {
  id: string
  /** ISO timestamp of the change. */
  createdAt: string
  outlet: string
  /** `YYYY-MM-DD`: the business day the line belongs to. */
  day: string
  category: string
  amount: number
  /** The amount before an edit; null for created and deleted lines. */
  previousAmount: number | null
  updateType: 'created' | 'updated' | 'deleted'
  updateTypeLabel: string
  remarks: string
  performedBy: string
}

export interface MoneyLogPage {
  rows: MoneyLog[]
  count: number
}

export type MoneyLogKind = 'expense' | 'withdrawal'

export interface LogQuery {
  /** An encrypted outlet id, or `all`. */
  outlet: string
  from?: string
  to?: string
  search?: string
  page?: number
  pageSize?: number
}

function logParams(query: LogQuery, extra: Record<string, string | undefined> = {}): string {
  const params = new URLSearchParams({ outlet: query.outlet })
  const optional: Record<string, string | number | undefined> = {
    from: query.from,
    to: query.to,
    search: query.search?.trim(),
    page: query.page,
    page_size: query.pageSize,
    ...extra,
  }
  for (const [key, value] of Object.entries(optional)) {
    if (value !== undefined && value !== '') params.set(key, String(value))
  }
  return params.toString()
}

export async function listClosingHourLogsApi(query: LogQuery): Promise<ClosingHourLogPage> {
  const data = await apiRequest<{
    results: Array<{
      id: string
      created_at: string
      outlet: string
      closing_time: string
      reason: string
      performed_by: string
    }>
    count: number
  }>(`/api/v1/store-logs/closing-hours/?${logParams(query)}`, { method: 'GET', token: authToken() })
  return {
    count: data.count,
    rows: data.results.map((dto) => ({
      id: dto.id,
      createdAt: dto.created_at,
      outlet: dto.outlet,
      closingTime: dto.closing_time,
      reason: dto.reason,
      performedBy: dto.performed_by,
    })),
  }
}

export async function listMoneyLogsApi(
  kind: MoneyLogKind,
  query: LogQuery & { updateType?: string },
): Promise<MoneyLogPage> {
  const path = kind === 'expense' ? 'expenses' : 'withdrawals'
  const data = await apiRequest<{
    results: Array<{
      id: string
      created_at: string
      outlet: string
      day: string
      category: string
      amount: number
      previous_amount: number | null
      update_type: MoneyLog['updateType']
      update_type_label: string
      remarks: string
      performed_by: string
    }>
    count: number
  }>(`/api/v1/store-logs/${path}/?${logParams(query, { update_type: query.updateType })}`, {
    method: 'GET',
    token: authToken(),
  })
  return {
    count: data.count,
    rows: data.results.map((dto) => ({
      id: dto.id,
      createdAt: dto.created_at,
      outlet: dto.outlet,
      day: dto.day,
      category: dto.category,
      amount: dto.amount,
      previousAmount: dto.previous_amount,
      updateType: dto.update_type,
      updateTypeLabel: dto.update_type_label,
      remarks: dto.remarks,
      performedBy: dto.performed_by,
    })),
  }
}

export interface AutoAcceptLog {
  id: string
  /** ISO timestamp. */
  createdAt: string
  outlet: string
  /** Always "All online orders" for now: the switches apply to every online order. */
  platform: string
  /** What was changed, e.g. "KOT print after auto-accept". */
  label: string
  status: 'enabled' | 'disabled'
  statusLabel: string
  performedBy: string
}

export interface AutoAcceptLogPage {
  rows: AutoAcceptLog[]
  count: number
}

export interface AutoAcceptLogQuery {
  /** An encrypted outlet id, or `all`. */
  outlet: string
  from?: string
  to?: string
  /** `enabled` or `disabled`. */
  status?: string
  search?: string
  page?: number
  pageSize?: number
}

interface AutoAcceptLogDto {
  id: string
  created_at: string
  outlet: string
  platform: string
  label: string
  status: 'enabled' | 'disabled'
  status_label: string
  performed_by: string
}

export async function listAutoAcceptLogsApi(query: AutoAcceptLogQuery): Promise<AutoAcceptLogPage> {
  const params = new URLSearchParams({ outlet: query.outlet })
  const optional: Record<string, string | number | undefined> = {
    from: query.from,
    to: query.to,
    status: query.status,
    search: query.search?.trim(),
    page: query.page,
    page_size: query.pageSize,
  }
  for (const [key, value] of Object.entries(optional)) {
    if (value !== undefined && value !== '') params.set(key, String(value))
  }
  const data = await apiRequest<{ results: AutoAcceptLogDto[]; count: number }>(
    `/api/v1/store-logs/auto-accept/?${params.toString()}`,
    { method: 'GET', token: authToken() },
  )
  return {
    count: data.count,
    rows: data.results.map((dto) => ({
      id: dto.id,
      createdAt: dto.created_at,
      outlet: dto.outlet,
      platform: dto.platform,
      label: dto.label,
      status: dto.status,
      statusLabel: dto.status_label,
      performedBy: dto.performed_by,
    })),
  }
}

export interface ItemLog {
  id: string
  /** ISO timestamp. */
  createdAt: string
  outlet: string
  itemName: string
  /** The item's short code, or empty. */
  itemCode: string
  platform: string
  platformLabel: string
  action: 'on' | 'off'
  actionLabel: string
  performedBy: string
}

export interface ItemLogPage {
  rows: ItemLog[]
  count: number
}

export interface ItemLogQuery {
  /** An encrypted outlet id, or `all`. */
  outlet: string
  from?: string
  to?: string
  platform?: string
  /** `on` or `off`. */
  action?: string
  search?: string
  page?: number
  pageSize?: number
}

interface ItemLogDto {
  id: string
  created_at: string
  outlet: string
  item_name: string
  item_code: string
  platform: string
  platform_label: string
  action: 'on' | 'off'
  action_label: string
  performed_by: string
}

export async function listItemLogsApi(query: ItemLogQuery): Promise<ItemLogPage> {
  const params = new URLSearchParams({ outlet: query.outlet })
  const optional: Record<string, string | number | undefined> = {
    from: query.from,
    to: query.to,
    platform: query.platform,
    action: query.action,
    search: query.search?.trim(),
    page: query.page,
    page_size: query.pageSize,
  }
  for (const [key, value] of Object.entries(optional)) {
    if (value !== undefined && value !== '') params.set(key, String(value))
  }
  const data = await apiRequest<{ results: ItemLogDto[]; count: number }>(
    `/api/v1/store-logs/items/?${params.toString()}`,
    { method: 'GET', token: authToken() },
  )
  return {
    count: data.count,
    rows: data.results.map((dto) => ({
      id: dto.id,
      createdAt: dto.created_at,
      outlet: dto.outlet,
      itemName: dto.item_name,
      itemCode: dto.item_code,
      platform: dto.platform,
      platformLabel: dto.platform_label,
      action: dto.action,
      actionLabel: dto.action_label,
      performedBy: dto.performed_by,
    })),
  }
}

interface LogDto {
  id: string
  created_at: string
  outlet: string
  platform: string
  platform_label: string
  action: string
  detail: string
  performed_by: string
  status: StoreLog['status']
  status_label: string
}

export async function listStoreLogsApi(query: StoreLogQuery): Promise<StoreLogPage> {
  const params = new URLSearchParams({ outlet: query.outlet })
  const optional: Record<string, string | number | undefined> = {
    from: query.from,
    to: query.to,
    platform: query.platform,
    status: query.status,
    search: query.search?.trim(),
    page: query.page,
    page_size: query.pageSize,
  }
  for (const [key, value] of Object.entries(optional)) {
    if (value !== undefined && value !== '') params.set(key, String(value))
  }
  const data = await apiRequest<{ results: LogDto[]; count: number }>(
    `/api/v1/store-logs/?${params.toString()}`,
    { method: 'GET', token: authToken() },
  )
  return {
    count: data.count,
    rows: data.results.map((dto) => ({
      id: dto.id,
      createdAt: dto.created_at,
      outlet: dto.outlet,
      platform: dto.platform,
      platformLabel: dto.platform_label,
      action: dto.action,
      detail: dto.detail,
      performedBy: dto.performed_by,
      status: dto.status,
      statusLabel: dto.status_label,
    })),
  }
}

export async function getStoreLogFiltersApi(): Promise<StoreLogFilters> {
  return apiRequest<StoreLogFilters>('/api/v1/store-logs/filters/', {
    method: 'GET',
    token: authToken(),
  })
}
