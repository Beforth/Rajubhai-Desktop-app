import { API_BASE_URL } from '../config/api'
import { AUTH_TOKEN_KEY } from '../auth/storage'
import { apiRequest } from './apiClient'
import { businessDate } from '../utils/businessDay'

/**
 * Finance API (`/api/v1/finance/{outlet}/...`): read-only numbers behind the
 * Finance Dashboard, Transactions and Expenses screens. Money arrives as decimal
 * strings and is turned into numbers here. A part the system has no data for
 * (opening cash, wallets, ...) arrives as `null` and stays `null`.
 */

function authToken(): string | undefined {
  return localStorage.getItem(AUTH_TOKEN_KEY) ?? undefined
}

function num(value: string | number | null | undefined): number {
  const parsed = Number(value ?? 0)
  return Number.isFinite(parsed) ? parsed : 0
}

function numOrNull(value: string | number | null | undefined): number | null {
  return value == null ? null : num(value)
}

// ── dates ────────────────────────────────────────────────────────────────────

/** `YYYY-MM-DD` for a date, in local time (what a date input uses). */
export function toIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export interface FinanceRange {
  from: string
  to: string
}

export const DATE_PRESETS = ['Today', 'Yesterday', 'Last 7 Days', 'This Month'] as const
export type DatePreset = (typeof DATE_PRESETS)[number]

/** The from / to days a quick-pick such as "Yesterday" stands for. */
export function presetRange(preset: string, now: Date = businessDate()): FinanceRange {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const shifted = (days: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate() + days)
  switch (preset) {
    case 'Yesterday':
      return { from: toIsoDate(shifted(-1)), to: toIsoDate(shifted(-1)) }
    case 'Last 7 Days':
      return { from: toIsoDate(shifted(-6)), to: toIsoDate(day) }
    case 'This Month':
      return { from: toIsoDate(new Date(day.getFullYear(), day.getMonth(), 1)), to: toIsoDate(day) }
    default:
      return { from: toIsoDate(day), to: toIsoDate(day) }
  }
}

/** The last `days` days up to today, as a default list range. */
export function lastDaysRange(days: number, now: Date = businessDate()): FinanceRange {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate() - (days - 1))
  return { from: toIsoDate(start), to: toIsoDate(day) }
}

function path(outletId: string, suffix: string, query: Record<string, string | number | undefined> = {}): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value))
  }
  const qs = params.toString()
  return `/api/v1/finance/${outletId}/${suffix}${qs ? `?${qs}` : ''}`
}

function get<T>(url: string): Promise<T> {
  return apiRequest<T>(url, { method: 'GET', token: authToken() })
}

// ── dashboard: summary ───────────────────────────────────────────────────────

export type KpiTone = 'total' | 'card' | 'wallet' | 'cash' | 'online' | 'due' | 'other'

export interface FinanceKpi {
  id: string
  label: string
  tone: KpiTone
  /** `null` when no bill was paid this way in the period (the screen shows a dash). */
  amount: number | null
  bills: number | null
}

export interface PaymentSlice {
  key: string
  name: string
  /** Share of the total, in percent. */
  value: number
  amount: number
}

export interface FinanceSummary {
  kpis: FinanceKpi[]
  distribution: PaymentSlice[]
  deductions: { charges: number; tax: number; discount: number; tips: number }
  totalAmount: number
  totalBills: number
}

interface SummaryDto {
  kpis: Array<{ id: string; label: string; tone: KpiTone; amount: string | null; bills: number | null }>
  distribution: Array<{ key: string; name: string; value: number; amount: string }>
  deductions: { charges: string; tax: string; discount: string; tips: string }
  totalAmount: string
  totalBills: number
}

export async function getFinanceSummaryApi(outletId: string, range: FinanceRange): Promise<FinanceSummary> {
  const dto = await get<SummaryDto>(path(outletId, 'summary/', { from: range.from, to: range.to }))
  return {
    kpis: dto.kpis.map((k) => ({ ...k, amount: numOrNull(k.amount) })),
    distribution: dto.distribution.map((d) => ({ ...d, amount: num(d.amount) })),
    deductions: {
      charges: num(dto.deductions.charges),
      tax: num(dto.deductions.tax),
      discount: num(dto.deductions.discount),
      tips: num(dto.deductions.tips),
    },
    totalAmount: num(dto.totalAmount),
    totalBills: dto.totalBills,
  }
}

// ── dashboard: trends ────────────────────────────────────────────────────────

export type TrendKey = 'Cash' | 'Online' | 'Other' | 'Card' | 'UPI' | 'Wallet' | 'Due'

export interface MonthTrendPoint {
  month: string
  Cash: number
  Online: number
  Other: number
  Card: number
  UPI: number
  Wallet: number
  Due: number
}

interface TrendsDto {
  series: TrendKey[]
  months: Array<{ month: string } & Record<TrendKey, string>>
}

export async function getFinanceTrendsApi(outletId: string, months: number): Promise<MonthTrendPoint[]> {
  const dto = await get<TrendsDto>(path(outletId, 'trends/', { months }))
  return dto.months.map((m) => ({
    month: m.month,
    Cash: num(m.Cash),
    Online: num(m.Online),
    Other: num(m.Other),
    Card: num(m.Card),
    UPI: num(m.UPI),
    Wallet: num(m.Wallet),
    Due: num(m.Due),
  }))
}

// ── dashboard: cash ──────────────────────────────────────────────────────────

export interface FinanceCash {
  asOf: string
  /** Not recorded anywhere in the system: `null`. */
  openingCash: number | null
  closingCash: number | null
  missingCash: number | null
  cashBills: { amount: number; count: number }
  cashExpenses: number
  withdrawals: number
  netCash: number
  weekly: Array<{ slot: string; lastWeek: number; currentWeek: number }>
}

interface CashDto {
  asOf: string
  openingCash: string | null
  closingCash: string | null
  missingCash: string | null
  cashBills: { amount: string; count: number }
  cashExpenses: string
  withdrawals: string
  netCash: string
  weekly: Array<{ slot: string; lastWeek: string; currentWeek: string }>
}

export async function getFinanceCashApi(outletId: string, range: FinanceRange): Promise<FinanceCash> {
  const dto = await get<CashDto>(path(outletId, 'cash/', { from: range.from, to: range.to }))
  return {
    asOf: dto.asOf,
    openingCash: numOrNull(dto.openingCash),
    closingCash: numOrNull(dto.closingCash),
    missingCash: numOrNull(dto.missingCash),
    cashBills: { amount: num(dto.cashBills.amount), count: dto.cashBills.count },
    cashExpenses: num(dto.cashExpenses),
    withdrawals: num(dto.withdrawals),
    netCash: num(dto.netCash),
    weekly: dto.weekly.map((w) => ({
      slot: w.slot,
      lastWeek: num(w.lastWeek),
      currentWeek: num(w.currentWeek),
    })),
  }
}

// ── dashboard: online order reconciliation ───────────────────────────────────

export interface OnlinePlatform {
  id: string
  name: string
  outlets: number
  orders: number
  amount: number
}

interface OnlineReconDto {
  platforms: Array<{ id: string; name: string; outlets: number; orders: number; amount: string }>
}

export async function getFinanceOnlineReconApi(outletId: string, range: FinanceRange): Promise<OnlinePlatform[]> {
  const dto = await get<OnlineReconDto>(
    path(outletId, 'online-reconciliation/', { from: range.from, to: range.to }),
  )
  return dto.platforms.map((p) => ({ ...p, amount: num(p.amount) }))
}

// ── transactions ─────────────────────────────────────────────────────────────

export type TransactionTab = 'all' | 'cash' | 'card-upi' | 'wallet' | 'online'

export interface FinanceTransaction {
  id: string
  billNo: string
  orderType: string
  subOrderType: string
  paymentType: string
  tax: number
  discount: number
  total: number
  tip: number
  status: string
  createdOn: string
  orderDate: string
  serviceProvider: string
}

export interface TransactionQuery extends FinanceRange {
  tab: TransactionTab
  /** `online` / `others` under the online tab; `edc` / `qr` / `non-integrated` under card-upi. */
  sub?: string
  status?: string
  orderType?: string
  subOrderType?: string
  paymentType?: string
  billNo?: string
}

export interface FinanceTransactionsResult {
  rows: FinanceTransaction[]
  count: number
  /** More bills matched than the list carries. */
  truncated: boolean
  /** Amount per tab over every matching bill. */
  totals: Record<TransactionTab, number>
  paymentTypes: string[]
  subOrderTypes: string[]
}

interface TransactionsDto {
  results: Array<{
    id: string
    billNo: string
    orderType: string
    subOrderType: string
    paymentType: string
    tax: string
    discount: string
    total: string
    tip: string
    status: string
    createdOn: string
    orderDate: string
    serviceProvider: string
  }>
  count: number
  truncated: boolean
  totals: Record<TransactionTab, string>
  paymentTypes: string[]
  subOrderTypes: string[]
}

function transactionParams(query: TransactionQuery) {
  return {
    from: query.from,
    to: query.to,
    tab: query.tab,
    sub: query.sub,
    status: query.status,
    order_type: query.orderType,
    sub_order_type: query.subOrderType,
    payment_type: query.paymentType,
    bill_no: query.billNo,
  }
}

export async function getFinanceTransactionsApi(
  outletId: string,
  query: TransactionQuery,
): Promise<FinanceTransactionsResult> {
  const dto = await get<TransactionsDto>(path(outletId, 'transactions/', transactionParams(query)))
  return {
    rows: dto.results.map((r) => ({
      ...r,
      tax: num(r.tax),
      discount: num(r.discount),
      total: num(r.total),
      tip: num(r.tip),
    })),
    count: dto.count,
    truncated: dto.truncated,
    totals: {
      all: num(dto.totals.all),
      cash: num(dto.totals.cash),
      'card-upi': num(dto.totals['card-upi']),
      wallet: num(dto.totals.wallet),
      online: num(dto.totals.online),
    },
    paymentTypes: dto.paymentTypes,
    subOrderTypes: dto.subOrderTypes,
  }
}

/** Download the bills matching `query` as a CSV file. */
export async function downloadFinanceTransactionsApi(outletId: string, query: TransactionQuery): Promise<void> {
  const token = authToken()
  const response = await fetch(
    `${API_BASE_URL}${path(outletId, 'transactions/export/', transactionParams(query))}`,
    { headers: token ? { Authorization: `Bearer ${token}` } : {} },
  )
  if (!response.ok) throw new Error(`The download failed (${response.status}).`)
  const blob = await response.blob()
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = `transactions_${query.from}_${query.to}.csv`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(link.href)
}

// ── expenses ─────────────────────────────────────────────────────────────────

export interface FinanceExpense {
  id: string
  expenseDate: string
  description: string
  amount: number
  category: string
  status: string
  type: string
  paidFrom: string
  billingUser: string
}

export interface ExpenseQuery extends FinanceRange {
  status?: string
  type?: string
  paidFrom?: string
  min?: string
  max?: string
}

export interface ExpenseSummary {
  expense: { amount: number; count: number }
  withdrawal: { amount: number; count: number }
  cashTopUp: { amount: number; count: number }
}

export interface FinanceExpensesResult {
  rows: FinanceExpense[]
  count: number
  truncated: boolean
  summary: ExpenseSummary
}

interface ExpensesDto {
  results: Array<Omit<FinanceExpense, 'amount'> & { amount: string }>
  count: number
  truncated: boolean
  summary: Record<keyof ExpenseSummary, { amount: string; count: number }>
}

export async function getFinanceExpensesApi(
  outletId: string,
  query: ExpenseQuery,
): Promise<FinanceExpensesResult> {
  const dto = await get<ExpensesDto>(
    path(outletId, 'expenses/', {
      from: query.from,
      to: query.to,
      status: query.status,
      type: query.type,
      paid_from: query.paidFrom,
      min: query.min,
      max: query.max,
    }),
  )
  const money = (v: { amount: string; count: number }) => ({ amount: num(v.amount), count: v.count })
  return {
    rows: dto.results.map((r) => ({ ...r, amount: num(r.amount) })),
    count: dto.count,
    truncated: dto.truncated,
    summary: {
      expense: money(dto.summary.expense),
      withdrawal: money(dto.summary.withdrawal),
      cashTopUp: money(dto.summary.cashTopUp),
    },
  }
}
