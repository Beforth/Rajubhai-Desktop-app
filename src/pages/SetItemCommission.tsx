import { useEffect, useMemo, useState } from 'react'

import { showToast } from '../utils/toast'
import { Link, useNavigate } from 'react-router-dom'
import { Pencil, Plus, Search } from 'lucide-react'
import { Badge } from '../components/common/Badge'
import { MenuPageShell } from '../components/layout/MenuPageShell'
import {
  OutlineButton,
  PrimaryButton,
  RowActionButton,
} from '../components/menu/MenuActionButtons'
import { UpdateItemCommissionModal } from '../components/menu/UpdateItemCommissionModal'
import { CategoryMultiSelect } from '../components/menu/CategoryMultiSelect'
import { CommissionTypeSelect } from '../components/menu/CommissionTypeSelect'
import { useAuth } from '../auth/AuthContext'
import {
  listAddonCommissionsApi,
  listItemCommissionsApi,
} from '../services/menuService'
import type {
  AddonCommission,
  ItemCommission,
} from '../types/menu'

type TabId = 'item' | 'addon'

const PAGE_SIZE = 50

async function fetchAllItemCommissions(
  outletId: string,
): Promise<ItemCommission[]> {
  const all: ItemCommission[] = []
  let currentPage = 1
  for (;;) {
    const result = await listItemCommissionsApi(outletId, {
      page: currentPage,
      page_size: 100,
    })
    all.push(...result.results)
    if (!result.next) break
    currentPage += 1
  }
  return all
}

export default function SetItemCommission() {
  const navigate = useNavigate()
  const { encryptedOutletId } = useAuth()
  const [tab, setTab] = useState<TabId>('item')
  const [categoryIds, setCategoryIds] = useState<string[]>([])
  const [itemQuery, setItemQuery] = useState('')
  const [commissionType, setCommissionType] = useState('all')
  const [applied, setApplied] = useState({
    categoryIds: [] as string[],
    itemQuery: '',
    commissionType: 'all',
  })
  const [page, setPage] = useState(1)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [rows, setRows] = useState<ItemCommission[]>([])
  const [addonRows, setAddonRows] = useState<AddonCommission[]>([])
  const [editing, setEditing] = useState<{
    kind: 'item' | 'addon'
    row: ItemCommission | AddonCommission
  } | null>(null)

  useEffect(() => {
    let cancelled = false
    if (!encryptedOutletId) return
    Promise.all([
      fetchAllItemCommissions(encryptedOutletId),
      listAddonCommissionsApi(encryptedOutletId),
    ])
      .then(([items, addons]) => {
        if (cancelled) return
        setRows(items)
        setAddonRows(addons)
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          showToast(
            error instanceof Error ? error.message : 'Failed to load commissions',
          )
        }
      })
    return () => {
      cancelled = true
    }
  }, [encryptedOutletId])

  const categoryOptions = useMemo(() => {
    const names = Array.from(
      new Set(rows.map((row) => row.category_name).filter(Boolean)),
    )
    return names.map((name) => ({ id: name, name }))
  }, [rows])

  const filtered = useMemo(() => {
    if (tab === 'addon') return []
    return rows.filter((row) => {
      if (
        applied.categoryIds.length > 0 &&
        !applied.categoryIds.includes(row.category_name)
      ) {
        return false
      }
      if (applied.itemQuery.trim()) {
        const q = applied.itemQuery.trim().toLowerCase()
        if (!row.item_name.toLowerCase().includes(q)) return false
      }
      if (
        applied.commissionType !== 'all' &&
        row.commission_type !== applied.commissionType
      ) {
        return false
      }
      return true
    })
  }, [rows, applied, tab])

  const addonFiltered = useMemo(() => {
    if (tab !== 'addon') return []
    return addonRows.filter((row) => {
      if (applied.itemQuery.trim()) {
        const q = applied.itemQuery.trim().toLowerCase()
        if (!row.addon_name.toLowerCase().includes(q)) return false
      }
      if (
        applied.commissionType !== 'all' &&
        row.commission_type !== applied.commissionType
      ) {
        return false
      }
      return true
    })
  }, [addonRows, applied, tab])

  const activeRows = tab === 'item' ? filtered : addonFiltered
  const total = activeRows.length
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pageStart = total === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1
  const pageEnd = Math.min(currentPage * PAGE_SIZE, total)
  const pageRows = activeRows.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  )

  const pageNumbers = useMemo(() => {
    const maxButtons = 5
    const start = Math.max(
      1,
      Math.min(currentPage - 2, totalPages - maxButtons + 1),
    )
    const end = Math.min(totalPages, start + maxButtons - 1)
    const nums: number[] = []
    for (let n = start; n <= end; n += 1) nums.push(n)
    return nums
  }, [currentPage, totalPages])

  function handleSearch() {
    setApplied({
      categoryIds,
      itemQuery,
      commissionType,
    })
    setPage(1)
    setSelectedIds(new Set())
  }

  function handleShowAll() {
    setCategoryIds([])
    setItemQuery('')
    setCommissionType('all')
    setApplied({ categoryIds: [], itemQuery: '', commissionType: 'all' })
    setPage(1)
    setSelectedIds(new Set())
    showToast('Filters cleared')
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleSelectAll() {
    const ids = pageRows.map((row) => row.id)
    if (ids.every((id) => selectedIds.has(id))) {
      setSelectedIds((prev) => {
        const next = new Set(prev)
        ids.forEach((id) => next.delete(id))
        return next
      })
      return
    }
    setSelectedIds((prev) => {
      const next = new Set(prev)
      ids.forEach((id) => next.add(id))
      return next
    })
  }

  function handleSaved(updated: ItemCommission | AddonCommission) {
    if (editing?.kind === 'addon') {
      setAddonRows((prev) =>
        prev.map((row) => (row.id === updated.id ? (updated as AddonCommission) : row)),
      )
    } else {
      setRows((prev) =>
        prev.map((row) => (row.id === updated.id ? (updated as ItemCommission) : row)),
      )
    }
    setEditing(null)
  }

  const sourceRows: (ItemCommission | AddonCommission)[] =
    tab === 'item' ? rows : addonRows
  const typeCounts = { all: sourceRows.length, Percentage: 0, Fixed: 0, 'Not Configured': 0 }
  for (const r of sourceRows) {
    if (r.commission_type in typeCounts) {
      typeCounts[r.commission_type as 'Percentage' | 'Fixed' | 'Not Configured'] += 1
    }
  }

  function pickType(type: string) {
    setCommissionType(type)
    setApplied((prev) => ({ ...prev, commissionType: type }))
    setPage(1)
    setSelectedIds(new Set())
  }

  const allOnPage =
    pageRows.length > 0 && pageRows.every((row) => selectedIds.has(row.id))

  return (
    <MenuPageShell
      backTo="/menu"
      activeItem="item-commission"
      title={
        <span className="flex flex-wrap items-center gap-1 text-sm! font-medium! sm:text-sm!">
          <Link to="/menu" className="text-primary hover:underline">
            Menu
          </Link>
          <span className="font-normal text-muted">&gt;</span>
          <span className="font-semibold text-ink">Set Menu Commission</span>
        </span>
      }
    >
      {/* Header: tabs + primary action */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-line bg-page p-1">
          {(
            [
              { id: 'item' as const, label: 'Item Commission', count: rows.length },
              { id: 'addon' as const, label: 'Addon Commission', count: addonRows.length },
            ] as const
          ).map((t) => {
            const active = tab === t.id
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id)
                  setPage(1)
                  setSelectedIds(new Set())
                }}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-card text-primary shadow-sm'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {t.label}
                <span
                  className={`rounded-full px-1.5 text-[11px] ${
                    active ? 'bg-primary/10 text-primary' : 'bg-line text-muted'
                  }`}
                >
                  {t.count}
                </span>
              </button>
            )
          })}
        </div>
        <PrimaryButton onClick={() => navigate('/menu/add-commission')}>
          <Plus size={15} />
          Add Menu Commission
        </PrimaryButton>
      </div>

      {/* Type summary - click to filter */}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {(
          [
            { id: 'all', label: 'All', tone: 'text-ink' },
            { id: 'Percentage', label: 'Percentage', tone: 'text-primary' },
            { id: 'Fixed', label: 'Fixed', tone: 'text-success' },
            { id: 'Not Configured', label: 'Not configured', tone: 'text-muted' },
          ] as const
        ).map((s) => {
          const active = applied.commissionType === s.id
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => pickType(s.id)}
              aria-pressed={active}
              className={`rounded-xl border bg-card px-4 py-3 text-left transition-colors ${
                active ? 'border-primary ring-1 ring-primary' : 'border-line hover:border-muted'
              }`}
            >
              <p className="text-xs font-medium text-muted">{s.label}</p>
              <p className={`mt-0.5 text-2xl font-bold ${s.tone}`}>{typeCounts[s.id]}</p>
            </button>
          )
        })}
      </div>

      {/* Filters */}
      <div className="mb-4 flex flex-wrap items-end gap-3 rounded-xl border border-line bg-card p-4">
        {tab === 'item' ? (
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-ink">
              Category
            </label>
            <CategoryMultiSelect
              options={categoryOptions}
              selectedIds={categoryIds}
              onChange={setCategoryIds}
            />
          </div>
        ) : null}
        <div className="min-w-[200px] flex-1 sm:max-w-sm">
          <label className="mb-1.5 block text-xs font-semibold text-ink">
            {tab === 'item' ? 'Item' : 'Addon Item'}
          </label>
          <div className="relative">
            <Search
              size={15}
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted"
            />
            <input
              type="search"
              value={itemQuery}
              onChange={(event) => setItemQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') handleSearch()
              }}
              placeholder={tab === 'item' ? 'Search item name' : 'Search addon name'}
              className="h-9 w-full rounded-lg border border-line bg-card pl-8 pr-3 text-sm text-ink outline-none placeholder:text-muted focus:border-primary"
            />
          </div>
        </div>
        <div className="min-w-[160px]">
          <label className="mb-1.5 block text-xs font-semibold text-ink">
            Commission Type
          </label>
          <CommissionTypeSelect
            value={commissionType}
            onChange={setCommissionType}
          />
        </div>
        <OutlineButton onClick={handleSearch}>Search</OutlineButton>
        <OutlineButton variant="gray" onClick={handleShowAll}>
          Clear Filter
        </OutlineButton>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-line bg-card shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        {selectedIds.size > 0 ? (
          <div className="flex items-center justify-between border-b border-line bg-primary/5 px-4 py-2 text-sm">
            <span className="font-semibold text-ink">{selectedIds.size} selected</span>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="font-medium text-primary hover:underline"
            >
              Clear selection
            </button>
          </div>
        ) : null}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-line bg-page/80 text-[11px] font-semibold uppercase tracking-wide text-muted">
              <tr>
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    checked={allOnPage}
                    onChange={toggleSelectAll}
                    className="size-4 accent-primary"
                    aria-label="Select all on page"
                  />
                </th>
                <th className="px-4 py-3">{tab === 'item' ? 'Item' : 'Addon Item'}</th>
                <th className="px-4 py-3">{tab === 'item' ? 'Category' : 'Group'}</th>
                <th className="px-4 py-3">Commission Type</th>
                <th className="px-4 py-3 text-right">Commission Value</th>
                <th className="w-16 px-4 py-3 text-right">Edit</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-16 text-center text-sm text-muted">
                    No Record Found
                  </td>
                </tr>
              ) : (
                pageRows.map((row) => {
                  const name = 'item_name' in row ? row.item_name : row.addon_name
                  const sub = 'item_name' in row ? row.category_name : row.group_name
                  const type = row.commission_type
                  const value = row.commission_value
                  const hasValue = value !== null && value !== '' && type !== 'Not Configured'
                  const shown = !hasValue
                    ? '—'
                    : type === 'Percentage'
                      ? `${value}%`
                      : type === 'Fixed'
                        ? `₹${value}`
                        : String(value)
                  return (
                    <tr
                      key={row.id}
                      className={`border-b border-line transition-colors last:border-b-0 ${
                        selectedIds.has(row.id) ? 'bg-primary/5' : 'hover:bg-page/60'
                      }`}
                    >
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(row.id)}
                          onChange={() => toggleSelect(row.id)}
                          className="size-4 accent-primary"
                          aria-label={`Select ${name}`}
                        />
                      </td>
                      <td className="px-4 py-3 font-semibold text-ink">{name}</td>
                      <td className="px-4 py-3 text-muted">{sub}</td>
                      <td className="px-4 py-3">
                        <Badge
                          size="md"
                          dot
                          variant={
                            type === 'Percentage'
                              ? 'primary'
                              : type === 'Fixed'
                                ? 'success'
                                : 'neutral'
                          }
                        >
                          {type}
                        </Badge>
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-semibold tabular-nums ${
                          hasValue ? 'text-ink' : 'text-muted'
                        }`}
                      >
                        {shown}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end">
                          <RowActionButton
                            label="Edit"
                            boxed
                            onClick={() => setEditing({ kind: tab, row })}
                          >
                            <Pencil size={15} />
                          </RowActionButton>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
          <p className="text-sm text-muted">
            {total === 0
              ? 'Showing 0 records'
              : `Showing ${pageStart} to ${pageEnd} of ${total} records`}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            {pageNumbers.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setPage(n)}
                className={`inline-flex h-8 min-w-8 items-center justify-center rounded-md border px-2 text-sm font-medium ${
                  n === currentPage
                    ? 'border-primary bg-primary/5 text-primary'
                    : 'border-line bg-card text-ink hover:bg-page'
                }`}
              >
                {n}
              </button>
            ))}
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex h-8 items-center justify-center rounded-md border border-line bg-card px-3 text-sm font-medium text-ink hover:bg-page disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage(totalPages)}
              className="inline-flex h-8 items-center justify-center rounded-md border border-line bg-card px-3 text-sm font-medium text-ink hover:bg-page disabled:cursor-not-allowed disabled:opacity-40"
            >
              Last
            </button>
          </div>
        </div>
      </div>

      <UpdateItemCommissionModal
        open={editing !== null}
        onClose={() => setEditing(null)}
        row={editing?.row ?? null}
        kind={editing?.kind ?? 'item'}
        onSaved={handleSaved}
      />
    </MenuPageShell>
  )
}