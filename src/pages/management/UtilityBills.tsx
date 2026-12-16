import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Search, Trash2, X } from 'lucide-react'

import { showToast } from '../../utils/toast'
import { downloadCsv } from '../../utils/exportCsv'
import { useAuth } from '../../auth/AuthContext'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { ExportExcelMenu } from '../../components/all-orders/ExportExcelMenu'
import { ReportsPageShell } from '../../components/layout/ReportsPageShell'
import { PrimaryButton } from '../../components/menu/MenuActionButtons'
import { categoryStyle } from '../../components/utilitybills/categoryStyle'
import {
  deleteUtilityOperatorsApi,
  listUtilityOperatorsApi,
  setUtilityOperatorsActiveApi,
  type UtilityOperator,
} from '../../services/utilityBillService'

type StatusFilter = 'all' | 'active' | 'inactive'

const STATUS_TABS: Array<{ id: StatusFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'inactive', label: 'Inactive' },
]

function StatCard({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className="rounded-xl border border-line bg-card px-4 py-3">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className={`mt-1 text-2xl font-bold tabular-nums ${tone ?? 'text-ink'}`}>{value}</p>
    </div>
  )
}

export default function UtilityBills() {
  const navigate = useNavigate()
  const { encryptedOutletId } = useAuth()
  const [rows, setRows] = useState<UtilityOperator[]>([])
  const [loading, setLoading] = useState(false)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [deleteIds, setDeleteIds] = useState<string[] | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    if (!encryptedOutletId) return
    setLoading(true)
    try {
      setRows(await listUtilityOperatorsApi(encryptedOutletId))
      setSelected(new Set())
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to load operators')
    } finally {
      setLoading(false)
    }
  }, [encryptedOutletId])

  useEffect(() => {
    void load()
  }, [load])

  const stats = useMemo(() => {
    const active = rows.filter((row) => row.isActive).length
    return { total: rows.length, active, inactive: rows.length - active }
  }, [rows])

  const categories = useMemo(() => {
    const counts = new Map<string, number>()
    for (const row of rows) counts.set(row.category, (counts.get(row.category) ?? 0) + 1)
    return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b))
  }, [rows])

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return rows.filter((row) => {
      if (category !== 'all' && row.category !== category) return false
      if (status === 'active' && !row.isActive) return false
      if (status === 'inactive' && row.isActive) return false
      return !needle || row.operator.toLowerCase().includes(needle)
    })
  }, [rows, query, category, status])

  const allSelected = filtered.length > 0 && filtered.every((row) => selected.has(row.id))

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function setActive(ids: string[], active: boolean) {
    if (!encryptedOutletId || ids.length === 0) return
    setBusy(true)
    try {
      await setUtilityOperatorsActiveApi(encryptedOutletId, ids, active)
      setRows((prev) =>
        prev.map((row) => (ids.includes(row.id) ? { ...row, isActive: active } : row)),
      )
      setSelected(new Set())
      showToast(
        ids.length === 1
          ? active
            ? 'Operator activated'
            : 'Operator deactivated'
          : `${ids.length} operators ${active ? 'activated' : 'deactivated'}`,
      )
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to update operators')
    } finally {
      setBusy(false)
    }
  }

  async function confirmDelete() {
    if (!encryptedOutletId || !deleteIds) return
    setBusy(true)
    try {
      const count = await deleteUtilityOperatorsApi(encryptedOutletId, deleteIds)
      showToast(count === 1 ? 'Operator deleted' : `${count} operators deleted`)
      setDeleteIds(null)
      await load()
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to delete operators')
    } finally {
      setBusy(false)
    }
  }

  function exportRows() {
    downloadCsv(
      `utility-bill-operators-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Operator', 'Category', 'Status'],
      filtered.map((row) => [row.operator, row.category, row.isActive ? 'Active' : 'Inactive']),
    )
    showToast(`Exported ${filtered.length} rows`)
  }

  const deleteTarget =
    deleteIds && deleteIds.length === 1 ? rows.find((row) => row.id === deleteIds[0]) : undefined

  return (
    <ReportsPageShell
      title="Utility Bill Operator"
      activeItem="acct-utility-bills"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <PrimaryButton onClick={() => navigate('/management/accounting/utility-bills/add')}>
            <Plus size={15} />
            Add Operator
          </PrimaryButton>
          <ExportExcelMenu onExportPage={exportRows} onExportAll={exportRows} />
        </div>
      }
    >
      <div className="mb-4 grid grid-cols-3 gap-3">
        <StatCard label="Total operators" value={stats.total} />
        <StatCard label="Active" value={stats.active} tone="text-success" />
        <StatCard label="Inactive" value={stats.inactive} tone="text-muted" />
      </div>

      <div className="mb-4 space-y-3 rounded-xl border border-line bg-card p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
            <Search
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
            />
            <input
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search operators"
              aria-label="Search operators"
              className="h-10 w-full rounded-lg border border-line bg-card pl-9 pr-3 text-sm text-ink outline-none placeholder:text-muted focus:border-primary"
            />
          </div>
          <div className="inline-flex rounded-lg border border-line bg-page p-0.5">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatus(tab.id)}
                className={`h-8 rounded-md px-3 text-sm font-medium transition-colors ${
                  status === tab.id
                    ? 'bg-card text-ink shadow-sm'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          {filtered.length > 0 ? (
            <label className="ml-auto inline-flex cursor-pointer items-center gap-2 text-sm text-muted">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={(event) =>
                  setSelected(event.target.checked ? new Set(filtered.map((row) => row.id)) : new Set())
                }
                className="cursor-pointer accent-primary"
              />
              Select all
            </label>
          ) : null}
        </div>

        {categories.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {[['all', stats.total] as const, ...categories].map(([name, count]) => {
              const active = category === name
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => setCategory(name)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors ${
                    active
                      ? 'border-primary bg-primary/10 font-semibold text-primary'
                      : 'border-line bg-card text-ink hover:bg-page'
                  }`}
                >
                  {name === 'all' ? 'All categories' : name}
                  <span className={`text-xs ${active ? 'text-primary' : 'text-muted'}`}>{count}</span>
                </button>
              )
            })}
          </div>
        ) : null}
      </div>

      {selected.size > 0 ? (
        <div className="sticky top-2 z-10 mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-primary/30 bg-card px-4 py-2.5 shadow-md">
          <p className="mr-auto text-sm font-semibold text-ink">{selected.size} selected</p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void setActive([...selected], true)}
            className="h-8 rounded-md border border-line bg-card px-3 text-sm font-medium text-ink hover:bg-page disabled:opacity-60"
          >
            Activate
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void setActive([...selected], false)}
            className="h-8 rounded-md border border-line bg-card px-3 text-sm font-medium text-ink hover:bg-page disabled:opacity-60"
          >
            Deactivate
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setDeleteIds([...selected])}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-red-200 bg-red-50 px-3 text-sm font-medium text-red-700 hover:bg-red-100 disabled:opacity-60"
          >
            <Trash2 size={14} />
            Delete
          </button>
          <button
            type="button"
            onClick={() => setSelected(new Set())}
            aria-label="Clear selection"
            data-tooltip="Clear selection"
            className="rounded-md p-1.5 text-muted hover:bg-page hover:text-ink"
          >
            <X size={16} />
          </button>
        </div>
      ) : null}

      {loading ? (
        <p className="rounded-xl border border-line bg-card px-6 py-16 text-center text-sm text-muted">
          Loading…
        </p>
      ) : rows.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border border-dashed border-line bg-card px-6 py-16 text-center">
          <span className="mb-4 flex size-16 items-center justify-center rounded-full bg-page">
            <Plus size={28} className="text-muted/60" />
          </span>
          <p className="text-base font-semibold text-ink">No utility bill operators yet</p>
          <p className="mt-1 max-w-sm text-sm text-muted">
            Add the electricity, water, gas, internet and telephone providers you pay bills to.
          </p>
          <div className="mt-5">
            <PrimaryButton onClick={() => navigate('/management/accounting/utility-bills/add')}>
              <Plus size={15} />
              Add your first operator
            </PrimaryButton>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border border-line bg-card px-6 py-14 text-center">
          <span className="mb-3 flex size-14 items-center justify-center rounded-full bg-page">
            <Search size={26} strokeWidth={1.5} className="text-muted/60" />
          </span>
          <p className="text-base font-semibold text-ink">No operators match</p>
          <p className="mt-1 text-sm text-muted">Try a different search or clear the filters.</p>
          <button
            type="button"
            onClick={() => {
              setQuery('')
              setCategory('all')
              setStatus('all')
            }}
            className="mt-4 text-sm font-medium text-primary hover:underline"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="border-b border-line bg-page text-xs font-semibold uppercase tracking-wide text-muted">
                <tr>
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      aria-label="Select all operators"
                      checked={allSelected}
                      onChange={(event) =>
                        setSelected(
                          event.target.checked
                            ? new Set(filtered.map((row) => row.id))
                            : new Set(),
                        )
                      }
                      className="cursor-pointer accent-primary"
                    />
                  </th>
                  <th className="px-4 py-3">Operator</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => {
                  const { icon: Icon, tile } = categoryStyle(row.category)
                  const isSelected = selected.has(row.id)
                  return (
                    <tr
                      key={row.id}
                      className={`border-b border-line last:border-0 ${
                        isSelected ? 'bg-primary/5' : 'hover:bg-page/50'
                      }`}
                    >
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label={`Select ${row.operator}`}
                          checked={isSelected}
                          onChange={() => toggle(row.id)}
                          className="cursor-pointer accent-primary"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div className={`flex items-center gap-3 ${row.isActive ? '' : 'opacity-60'}`}>
                          <span
                            className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${tile}`}
                          >
                            <Icon size={16} />
                          </span>
                          <span className="font-medium text-ink">{row.operator}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-ink">{row.category}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={row.isActive}
                            aria-label={`${row.operator} active`}
                            data-tooltip={row.isActive ? 'Deactivate' : 'Activate'}
                            disabled={busy}
                            onClick={() => void setActive([row.id], !row.isActive)}
                            className={`relative inline-flex h-4 w-8 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-60 ${
                              row.isActive ? 'bg-primary' : 'bg-line'
                            }`}
                          >
                            <span
                              className={`inline-block size-3 rounded-full bg-card transition-transform ${
                                row.isActive ? 'translate-x-4.5' : 'translate-x-0.5'
                              }`}
                            />
                          </button>
                          <span
                            className={`font-medium ${row.isActive ? 'text-success' : 'text-muted'}`}
                          >
                            {row.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end">
                          <button
                            type="button"
                            aria-label={`Delete ${row.operator}`}
                            data-tooltip="Delete"
                            onClick={() => setDeleteIds([row.id])}
                            className="rounded-md p-1.5 text-muted transition-colors hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="border-t border-line bg-page/50 px-4 py-3 text-sm text-muted">
            Showing {filtered.length} of {rows.length} operator{rows.length === 1 ? '' : 's'}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteIds)}
        title={deleteIds && deleteIds.length > 1 ? 'Delete utility bill operators' : 'Delete utility bill operator'}
        target={deleteTarget?.operator}
        message={
          deleteIds && deleteIds.length > 1
            ? `${deleteIds.length} selected operators will be removed from the list.`
            : `${deleteTarget?.operator ?? 'This operator'} will be removed from the list.`
        }
        note="Operators are archived, not erased, and can be added again later."
        confirmLabel="Delete"
        loading={busy}
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeleteIds(null)}
      />
    </ReportsPageShell>
  )
}
