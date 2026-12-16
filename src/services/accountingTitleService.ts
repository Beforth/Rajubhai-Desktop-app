import { apiRequest } from './apiClient'
import { AUTH_TOKEN_KEY } from '../auth/storage'

/**
 * Management > Accounting > Expense & Withdrawal: the listing by title and the
 * title masters (`/api/v1/orders/{outlet}/expenses|withdrawals|expense-titles|
 * withdrawal-titles/...`). Money arrives as JSON numbers. Title ids are opaque
 * encrypted strings.
 */

export type AccountingKind = 'expense' | 'withdrawal'

function authToken(): string | undefined {
  return localStorage.getItem(AUTH_TOKEN_KEY) ?? undefined
}

function base(outletId: string, kind: AccountingKind, group: 'lines' | 'titles'): string {
  const lines = kind === 'expense' ? 'expenses' : 'withdrawals'
  return `/api/v1/orders/${outletId}/${group === 'lines' ? lines : `${kind}-titles`}/`
}

function query(params: object): string {
  const qs = new URLSearchParams()
  for (const [key, value] of Object.entries(params) as Array<[string, string | undefined]>) {
    if (value) qs.set(key, value)
  }
  const text = qs.toString()
  return text ? `?${text}` : ''
}

export interface TitleTotal {
  title: string
  total: number
  count: number
}

export interface TitleSummary {
  rows: TitleTotal[]
  grandTotal: number
}

export interface TitleLine {
  /** `YYYY-MM-DD`. */
  date: string
  amount: number
  explanation: string
  createdBy: string
  /** Expenses only. */
  paidFromLabel?: string
  employee?: string
}

export interface TitleLines {
  title: string
  total: number
  rows: TitleLine[]
}

export interface MasterTitle {
  /** Encrypted id. */
  id: string
  name: string
  isActive: boolean
}

export interface DateRange {
  from?: string
  to?: string
}

export async function getTitleSummaryApi(
  outletId: string,
  kind: AccountingKind,
  params: DateRange & { search?: string },
): Promise<TitleSummary> {
  const data = await apiRequest<{ rows: TitleTotal[]; grand_total: number }>(
    `${base(outletId, kind, 'lines')}summary/${query(params)}`,
    { method: 'GET', token: authToken() },
  )
  return { rows: data.rows, grandTotal: data.grand_total }
}

export async function getTitleLinesApi(
  outletId: string,
  kind: AccountingKind,
  params: DateRange & { title: string },
): Promise<TitleLines> {
  const data = await apiRequest<{
    title: string
    total: number
    rows: Array<{
      date: string
      amount: number
      explanation: string
      created_by: string
      paid_from_label?: string
      employee?: string
    }>
  }>(`${base(outletId, kind, 'lines')}lines/${query(params)}`, {
    method: 'GET',
    token: authToken(),
  })
  return {
    title: data.title,
    total: data.total,
    rows: data.rows.map((row) => ({
      date: row.date,
      amount: row.amount,
      explanation: row.explanation,
      createdBy: row.created_by,
      paidFromLabel: row.paid_from_label,
      employee: row.employee,
    })),
  }
}

interface TitleDto {
  id: string
  name: string
  is_active: boolean
}

function toTitle(dto: TitleDto): MasterTitle {
  return { id: dto.id, name: dto.name, isActive: dto.is_active }
}

export async function listMasterTitlesApi(
  outletId: string,
  kind: AccountingKind,
): Promise<MasterTitle[]> {
  const data = await apiRequest<TitleDto[]>(base(outletId, kind, 'titles'), {
    method: 'GET',
    token: authToken(),
  })
  return data.map(toTitle)
}

export async function createMasterTitleApi(
  outletId: string,
  kind: AccountingKind,
  name: string,
): Promise<MasterTitle> {
  const dto = await apiRequest<TitleDto>(base(outletId, kind, 'titles'), {
    method: 'POST',
    token: authToken(),
    body: JSON.stringify({ name }),
  })
  return toTitle(dto)
}

export async function updateMasterTitleApi(
  outletId: string,
  kind: AccountingKind,
  id: string,
  patch: { name?: string; isActive?: boolean },
): Promise<MasterTitle> {
  const dto = await apiRequest<TitleDto>(`${base(outletId, kind, 'titles')}${id}/`, {
    method: 'PATCH',
    token: authToken(),
    body: JSON.stringify({
      ...(patch.name !== undefined ? { name: patch.name } : {}),
      ...(patch.isActive !== undefined ? { is_active: patch.isActive } : {}),
    }),
  })
  return toTitle(dto)
}

export async function deleteMasterTitleApi(
  outletId: string,
  kind: AccountingKind,
  id: string,
): Promise<void> {
  await apiRequest<unknown>(`${base(outletId, kind, 'titles')}${id}/`, {
    method: 'DELETE',
    token: authToken(),
  })
}
