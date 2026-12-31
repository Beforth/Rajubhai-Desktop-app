import { apiRequest } from './apiClient'
import { AUTH_TOKEN_KEY } from '../auth/storage'

export type ReportSlug =
  | 'sales-summary'
  | 'sales-report'
  | 'group-wise'
  | 'variation-wise'
  | 'cover-size'
  | 'tip-summary'
  | 'counter-summary'
  | 'locality-wise'
  | 'captain-wise'
  | 'settlement-summary'
  | 'nc-item-summary'
  | 'assignee-wise'
  | 'item-wise'
  | 'category-wise'
  | 'payment-mode'
  | 'bills'
  | 'cancelled'
  | 'discounts'
  | 'dues'
  | 'tax'
  | 'kot'
  | 'online-orders'
  | 'customers'

export interface ReportColumn {
  key: string
  label: string
  type: 'text' | 'number' | 'money'
}

/** Money and quantities arrive as strings (`"125.00"`); counts as numbers. */
export type ReportCell = string | number

export interface ReportResult {
  slug: ReportSlug
  title: string
  columns: ReportColumn[]
  rows: Record<string, ReportCell>[]
  totals: Record<string, ReportCell>
  truncated: boolean
  from: string
  to: string
  /** The clock hours covered, when the day does not end at midnight. */
  window?: string
}

/** `GET /api/v1/orders/{outlet}/reports/{slug}/?from=&to=` (outlet-local days). */
/** `payment` narrows the report to one payment group; '' or absent = all. */
export interface ReportQuery {
  from: string
  to: string
  payment?: string
}

export const PAYMENT_OPTIONS = [
  { value: '', label: 'All' },
  { value: 'cash', label: 'Cash' },
  { value: 'card', label: 'Card' },
  { value: 'upi', label: 'UPI' },
  { value: 'wallet', label: 'Wallet' },
  { value: 'online', label: 'Online' },
  { value: 'due', label: 'Due' },
  { value: 'other', label: 'Other' },
]

/** Reports the server accepts `?payment=` for. */
export const PAYMENT_FILTER_SLUGS: readonly string[] = [
  'sales-report',
  'order-summary',
  'employee-summary',
  'counter-summary',
  'settlement-summary',
  'payment-mode',
  'bills',
  'cancelled',
  'discounts',
]

function reportQuery({ from, to, payment }: ReportQuery): string {
  const query = new URLSearchParams({ from, to })
  if (payment) query.set('payment', payment)
  return query.toString()
}

export function fetchReportApi(
  outletId: string,
  slug: ReportSlug,
  range: ReportQuery,
): Promise<ReportResult> {
  return apiRequest<ReportResult>(
    `/api/v1/orders/${outletId}/reports/${slug}/?${reportQuery(range)}`,
    { method: 'GET', token: localStorage.getItem(AUTH_TOKEN_KEY) ?? undefined },
  )
}

export interface OrderSummaryResult {
  slug: 'order-summary'
  title: string
  from: string
  to: string
  /** The clock hours covered, when the day does not end at midnight. */
  window?: string
  status: { status: string; my_amount: string; total: string; orders: number }[]
  status_total: { my_amount: string; total: string; orders: number }
  success: {
    orders: number
    invoice_from: string
    invoice_to: string
    lines: { label: string; amount: string }[]
  }
  cancelled: { count: number; amount: string }
  performance: {
    avg_per_bill: string
    avg_per_customer: string
    avg_discount_per_order: string
  }
  order_types: { type: string; count: number; total: string; net: string }[]
  payments: { mode: string; total: string }[]
  web_orders: { source: string; total: string; orders: number }[]
  advance: { count: number; completed: number; received: string; total: string }
  online: {
    rows: { source: string; my_amount: string; total: string; orders: number }[]
    total: { my_amount: string; total: string; orders: number }
  }
}

/** `GET /api/v1/orders/{outlet}/reports/order-summary/` — blocks, not table rows. */
export function fetchOrderSummaryApi(
  outletId: string,
  range: ReportQuery,
): Promise<OrderSummaryResult> {
  return apiRequest<OrderSummaryResult>(
    `/api/v1/orders/${outletId}/reports/order-summary/?${reportQuery(range)}`,
    { method: 'GET', token: localStorage.getItem(AUTH_TOKEN_KEY) ?? undefined },
  )
}

export interface EmployeeSummaryResult {
  slug: 'employee-summary'
  title: string
  from: string
  to: string
  /** The clock hours covered, when the day does not end at midnight. */
  window?: string
  billers: {
    name: string
    punched: number
    success: number
    cancelled: number
    discounted: number
    modified: number
    reprinted: number
    payments: { mode: string; total: string }[]
    total: string
  }[]
  totals: Record<string, number>
  grand_total: string
}

/** `GET /api/v1/orders/{outlet}/reports/employee-summary/` — per billing user blocks. */
export function fetchEmployeeSummaryApi(
  outletId: string,
  range: ReportQuery,
): Promise<EmployeeSummaryResult> {
  return apiRequest<EmployeeSummaryResult>(
    `/api/v1/orders/${outletId}/reports/employee-summary/?${reportQuery(range)}`,
    { method: 'GET', token: localStorage.getItem(AUTH_TOKEN_KEY) ?? undefined },
  )
}

export interface TipSummaryResult {
  slug: 'tip-summary'
  title: string
  from: string
  to: string
  /** The clock hours covered, when the day does not end at midnight. */
  window?: string
  total_tip: string
  employees: { employee: string; amount: string }[]
  tables: { table: string; amount: string }[]
}

/** `GET /api/v1/orders/{outlet}/reports/tip-summary/` — tips by employee and by table. */
export function fetchTipSummaryApi(
  outletId: string,
  range: { from: string; to: string },
): Promise<TipSummaryResult> {
  const query = new URLSearchParams({ from: range.from, to: range.to })
  return apiRequest<TipSummaryResult>(
    `/api/v1/orders/${outletId}/reports/tip-summary/?${query.toString()}`,
    { method: 'GET', token: localStorage.getItem(AUTH_TOKEN_KEY) ?? undefined },
  )
}
