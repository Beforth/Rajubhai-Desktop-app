import { AUTH_TOKEN_KEY } from '../auth/storage'
import { apiRequest } from './apiClient'

/**
 * Utility bill operators API (`/api/v1/utility-bills/{outlet}/...`): who the
 * outlet pays its electricity, water, gas... bills to. Ids are opaque encrypted
 * strings — never parse them.
 */

function authToken(): string | undefined {
  return localStorage.getItem(AUTH_TOKEN_KEY) ?? undefined
}

function base(outletId: string, suffix: string): string {
  return `/api/v1/utility-bills/${outletId}/${suffix}`
}

export interface UtilityOperator {
  /** Encrypted id. */
  id: string
  category: string
  operator: string
  isActive: boolean
}

export interface UtilityCategory {
  category: string
  /** Suggested operators; the add form also lets the user type their own. */
  operators: string[]
}

interface OperatorDto {
  id: string
  category: string
  operator: string
  is_active: boolean
}

function toOperator(dto: OperatorDto): UtilityOperator {
  return {
    id: dto.id,
    category: dto.category,
    operator: dto.operator,
    isActive: dto.is_active,
  }
}

/** Every operator of the outlet (the list is small, so one page of 100 is enough). */
export async function listUtilityOperatorsApi(outletId: string): Promise<UtilityOperator[]> {
  const data = await apiRequest<{ results: OperatorDto[] }>(
    `${base(outletId, 'operators/')}?page_size=100`,
    { method: 'GET', token: authToken() },
  )
  return data.results.map(toOperator)
}

export async function listUtilityCategoriesApi(outletId: string): Promise<UtilityCategory[]> {
  return apiRequest<UtilityCategory[]>(base(outletId, 'categories/'), {
    method: 'GET',
    token: authToken(),
  })
}

export async function createUtilityOperatorApi(
  outletId: string,
  payload: { category: string; operator: string; isActive?: boolean },
): Promise<UtilityOperator> {
  const dto = await apiRequest<OperatorDto>(base(outletId, 'operators/'), {
    method: 'POST',
    token: authToken(),
    body: JSON.stringify({
      category: payload.category,
      operator: payload.operator,
      is_active: payload.isActive ?? true,
    }),
  })
  return toOperator(dto)
}

export async function setUtilityOperatorsActiveApi(
  outletId: string,
  ids: string[],
  isActive: boolean,
): Promise<number> {
  const data = await apiRequest<{ updated: number }>(base(outletId, 'operators/bulk-status/'), {
    method: 'POST',
    token: authToken(),
    body: JSON.stringify({ ids, is_active: isActive }),
  })
  return data.updated
}

export async function deleteUtilityOperatorsApi(outletId: string, ids: string[]): Promise<number> {
  const data = await apiRequest<{ deleted: number }>(base(outletId, 'operators/bulk-delete/'), {
    method: 'POST',
    token: authToken(),
    body: JSON.stringify({ ids }),
  })
  return data.deleted
}
