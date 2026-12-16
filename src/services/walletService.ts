import { AUTH_TOKEN_KEY } from '../auth/storage'
import { apiRequest } from './apiClient'

/**
 * Virtual Wallet API (`/api/v1/wallet/{outlet}/...`). Money arrives as decimal
 * strings and is turned into numbers here. The ledger is append-only: a mistake
 * is fixed with a correcting line, never by editing one.
 */

function authToken(): string | undefined {
  return localStorage.getItem(AUTH_TOKEN_KEY) ?? undefined
}

function num(value: string | number | null | undefined): number {
  const parsed = Number(value ?? 0)
  return Number.isFinite(parsed) ? parsed : 0
}

function path(outletId: string, suffix = '', query: Record<string, string | number | undefined> = {}): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value))
  }
  const qs = params.toString()
  return `/api/v1/wallet/${outletId}/wallets/${suffix}${qs ? `?${qs}` : ''}`
}

/** How a top-up was paid or a refund was returned. */
export const WALLET_METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'card', label: 'Card' },
  { value: 'bank', label: 'Bank' },
  { value: 'other', label: 'Other' },
] as const

export type WalletMethod = (typeof WALLET_METHODS)[number]['value']
export type LedgerKind = 'topup' | 'refund' | 'adjustment'

export interface WalletRow {
  /** Encrypted id. */
  id: string
  mobileNo: string
  name: string
  remaining: number
  /** ISO timestamp. */
  created: string
}

export interface LedgerLine {
  id: string
  kind: LedgerKind
  /** Signed: money in is positive, money out is negative. */
  amount: number
  balanceAfter: number
  method: string
  note: string
  createdBy: string
  createdAt: string
}

export interface WalletDetail extends WalletRow {
  transactions: LedgerLine[]
  /** More lines exist than were returned. */
  truncated: boolean
}

export interface WalletsPage {
  rows: WalletRow[]
  count: number
  /** Every matching wallet, not just this page. */
  totals: { wallets: number; remaining: number }
}

interface WalletDto {
  id: string
  mobile_no: string
  name: string
  remaining_amount: string
  created: string
}

interface LineDto {
  id: string
  kind: LedgerKind
  amount: string
  balance_after: string
  method: string
  note: string
  created_by: string
  created_at: string
}

function toRow(dto: WalletDto): WalletRow {
  return {
    id: dto.id,
    mobileNo: dto.mobile_no,
    name: dto.name,
    remaining: num(dto.remaining_amount),
    created: dto.created,
  }
}

function toLine(dto: LineDto): LedgerLine {
  return {
    id: dto.id,
    kind: dto.kind,
    amount: num(dto.amount),
    balanceAfter: num(dto.balance_after),
    method: dto.method,
    note: dto.note,
    createdBy: dto.created_by,
    createdAt: dto.created_at,
  }
}

export interface WalletQuery {
  mobile?: string
  /** `YYYY-MM-DD`. */
  from?: string
  to?: string
  page?: number
  pageSize?: number
}

export async function listWalletsApi(outletId: string, query: WalletQuery = {}): Promise<WalletsPage> {
  const dto = await apiRequest<{
    results: WalletDto[]
    count: number
    totals: { wallets: number; remaining: string }
  }>(
    path(outletId, '', {
      mobile: query.mobile?.trim(),
      from: query.from,
      to: query.to,
      page: query.page,
      page_size: query.pageSize,
    }),
    { method: 'GET', token: authToken() },
  )
  return {
    rows: dto.results.map(toRow),
    count: dto.count,
    totals: { wallets: dto.totals.wallets, remaining: num(dto.totals.remaining) },
  }
}

export async function getWalletApi(outletId: string, walletId: string): Promise<WalletDetail> {
  const dto = await apiRequest<WalletDto & { transactions: LineDto[]; truncated: boolean }>(
    path(outletId, `${walletId}/`),
    { method: 'GET', token: authToken() },
  )
  return { ...toRow(dto), transactions: dto.transactions.map(toLine), truncated: dto.truncated }
}

export interface NewWallet {
  mobileNo: string
  name?: string
  /** An optional first top-up. */
  amount?: string
  method?: WalletMethod
  note?: string
}

export async function createWalletApi(outletId: string, wallet: NewWallet): Promise<WalletRow> {
  const dto = await apiRequest<WalletDto>(path(outletId), {
    method: 'POST',
    token: authToken(),
    body: JSON.stringify({
      mobile_no: wallet.mobileNo,
      name: wallet.name ?? '',
      amount: wallet.amount ?? '',
      method: wallet.method ?? 'cash',
      note: wallet.note ?? '',
    }),
  })
  return toRow(dto)
}

export async function topUpWalletApi(
  outletId: string,
  walletId: string,
  input: { amount: string; method: WalletMethod; note?: string },
): Promise<WalletRow> {
  const dto = await apiRequest<WalletDto>(path(outletId, `${walletId}/topup/`), {
    method: 'POST',
    token: authToken(),
    body: JSON.stringify({ amount: input.amount, method: input.method, note: input.note ?? '' }),
  })
  return toRow(dto)
}

/** `refund`: money returned to the customer. `add` / `remove`: a correction. */
export type AdjustKind = 'refund' | 'add' | 'remove'

export async function adjustWalletApi(
  outletId: string,
  walletId: string,
  input: { kind: AdjustKind; amount: string; note: string; method?: WalletMethod },
): Promise<WalletRow> {
  const dto = await apiRequest<WalletDto>(path(outletId, `${walletId}/adjust/`), {
    method: 'POST',
    token: authToken(),
    body: JSON.stringify({
      kind: input.kind,
      amount: input.amount,
      note: input.note,
      method: input.method ?? '',
    }),
  })
  return toRow(dto)
}
