import { AUTH_TOKEN_KEY } from '../auth/storage'
import { apiRequest } from './apiClient'

/**
 * Service Payment History API (`/api/v1/service-payments/{outlet}/...`): what the
 * outlet paid the POS vendor for subscriptions, add-ons, hardware... Read-only;
 * the vendor side writes the rows. Ids are opaque encrypted strings.
 */

function authToken(): string | undefined {
  return localStorage.getItem(AUTH_TOKEN_KEY) ?? undefined
}

export type ServicePaymentKind =
  | 'pg'
  | 'swiping'
  | 'mdr'
  | 'hardware'
  | 'security-deposit'
  | 'monthly-invoices'
  | 'restaurant-ledgers'

export interface ServicePayment {
  /** Encrypted id. */
  id: string
  kind: ServicePaymentKind
  restaurant: string
  gstin: string
  proformaNo: string
  serviceOpted: string
  /** `new`, `renewal`, `upgrade` or empty. */
  transactionType: string
  /** `subscription`, `addon`, `hardware`, `service` or empty. */
  category: string
  /** Gateway order id. */
  orderId: string
  paymentTypeLabel: string
  /** `YYYY-MM-DD`. */
  proformaDate: string
  paidOn: string | null
  basicAmount: number
  cgst: number
  sgst: number
  igst: number
  grossAmount: number
  status: 'paid' | 'pending' | 'failed'
  statusLabel: string
  invoiceGenerated: boolean
}

export interface ServicePaymentTotals {
  count: number
  basicAmount: number
  cgst: number
  sgst: number
  igst: number
  grossAmount: number
}

export interface ServicePaymentPage {
  rows: ServicePayment[]
  count: number
  totals: ServicePaymentTotals
}

export interface ServicePaymentQuery {
  kind: ServicePaymentKind
  transactionType?: string
  category?: string
  paymentType?: string
  orderId?: string
  proformaNo?: string
  /** `YYYY-MM-DD`. */
  from?: string
  to?: string
  page?: number
  pageSize?: number
}

export interface InvoiceLine {
  label: string
  amount: number
}

export interface ServicePaymentInvoice extends ServicePayment {
  invoiceNo: string
  lines: InvoiceLine[]
}

export interface FilterOption {
  value: string
  label: string
}

export interface ServicePaymentFilters {
  transactionTypes: FilterOption[]
  categories: FilterOption[]
  paymentTypes: FilterOption[]
}

interface PaymentDto {
  id: string
  kind: ServicePaymentKind
  restaurant: string
  gstin: string
  proforma_no: string
  service_opted: string
  transaction_type: string
  category: string
  order_id: string
  payment_type_label: string
  proforma_date: string
  paid_on: string | null
  basic_amount: number
  cgst: number
  sgst: number
  igst: number
  gross_amount: number
  status: ServicePayment['status']
  status_label: string
  invoice_generated: boolean
}

function toPayment(dto: PaymentDto): ServicePayment {
  return {
    id: dto.id,
    kind: dto.kind,
    restaurant: dto.restaurant,
    gstin: dto.gstin,
    proformaNo: dto.proforma_no,
    serviceOpted: dto.service_opted,
    transactionType: dto.transaction_type,
    category: dto.category,
    orderId: dto.order_id,
    paymentTypeLabel: dto.payment_type_label,
    proformaDate: dto.proforma_date,
    paidOn: dto.paid_on,
    basicAmount: dto.basic_amount,
    cgst: dto.cgst,
    sgst: dto.sgst,
    igst: dto.igst,
    grossAmount: dto.gross_amount,
    status: dto.status,
    statusLabel: dto.status_label,
    invoiceGenerated: dto.invoice_generated,
  }
}

function base(outletId: string, suffix: string): string {
  return `/api/v1/service-payments/${outletId}/${suffix}`
}

export async function listServicePaymentsApi(
  outletId: string,
  query: ServicePaymentQuery,
): Promise<ServicePaymentPage> {
  const params = new URLSearchParams({ kind: query.kind })
  const optional: Record<string, string | number | undefined> = {
    transaction_type: query.transactionType,
    category: query.category,
    payment_type: query.paymentType,
    order_id: query.orderId?.trim(),
    proforma_no: query.proformaNo?.trim(),
    from: query.from,
    to: query.to,
    page: query.page,
    page_size: query.pageSize,
  }
  for (const [key, value] of Object.entries(optional)) {
    if (value !== undefined && value !== '') params.set(key, String(value))
  }
  const data = await apiRequest<{
    results: PaymentDto[]
    count: number
    totals: {
      count: number
      basic_amount: number
      cgst: number
      sgst: number
      igst: number
      gross_amount: number
    }
  }>(`${base(outletId, 'payments/')}?${params.toString()}`, {
    method: 'GET',
    token: authToken(),
  })
  return {
    rows: data.results.map(toPayment),
    count: data.count,
    totals: {
      count: data.totals.count,
      basicAmount: data.totals.basic_amount,
      cgst: data.totals.cgst,
      sgst: data.totals.sgst,
      igst: data.totals.igst,
      grossAmount: data.totals.gross_amount,
    },
  }
}

export async function getServicePaymentInvoiceApi(
  outletId: string,
  id: string,
): Promise<ServicePaymentInvoice> {
  const data = await apiRequest<PaymentDto & { invoice_no: string; lines: InvoiceLine[] }>(
    base(outletId, `payments/${id}/`),
    { method: 'GET', token: authToken() },
  )
  return { ...toPayment(data), invoiceNo: data.invoice_no, lines: data.lines }
}

export async function getServicePaymentFiltersApi(
  outletId: string,
): Promise<ServicePaymentFilters> {
  const data = await apiRequest<{
    transaction_types: FilterOption[]
    categories: FilterOption[]
    payment_types: FilterOption[]
  }>(base(outletId, 'filters/'), { method: 'GET', token: authToken() })
  return {
    transactionTypes: data.transaction_types,
    categories: data.categories,
    paymentTypes: data.payment_types,
  }
}
