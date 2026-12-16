import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, Pencil, Plus, Search, Trash2, X } from 'lucide-react'

import { useAuth } from '../../auth/AuthContext'
import { ConfirmDialog } from '../common/ConfirmDialog'
import { PrimaryButton, RowActionButton } from '../menu/MenuActionButtons'
import {
  createMasterTitleApi,
  deleteMasterTitleApi,
  listMasterTitlesApi,
  updateMasterTitleApi,
  type AccountingKind,
  type MasterTitle,
} from '../../services/accountingTitleService'
import { showToast } from '../../utils/toast'

const NOUN: Record<AccountingKind, string> = {
  expense: 'Expense',
  withdrawal: 'Withdrawal',
}

type StatusFilter = 'all' | 'active' | 'inactive'

const STATUS_TABS: Array<{ id: StatusFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'inactive', label: 'Inactive' },
]

const inputClass =
  'h-9 rounded-md border border-line bg-card px-2.5 text-sm text-ink outline-none focus:border-primary'

function StatCard({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className="rounded-xl border border-line bg-card px-4 py-3">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className={`mt-1 text-2xl font-bold tabular-nums ${tone ?? 'text-ink'}`}>{value}</p>
    </div>
  )
}

/** Expense / Withdrawal Master: the titles offered when recording lines. */
export function TitleMaster({ kind }: { kind: AccountingKind }) {
  const { encryptedOutletId } = useAuth()
  const noun = NOUN[kind]
  const [titles, setTitles] = useState<MasterTitle[]>([])
  const [loading, setLoading] = useState(false)
  const [newName, setNewName] = useState('')
  const [adding, setAdding] = useState(false)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [pendingDelete, setPendingDelete] = useState<MasterTitle | null>(null)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(async () => {
    if (!encryptedOutletId) return
    setLoading(true)
    try {
      setTitles(await listMasterTitlesApi(encryptedOutletId, kind))
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to load titles')
    } finally {
      setLoading(false)
    }
  }, [encryptedOutletId, kind])

  useEffect(() => {
    void load()
  }, [load])

  const stats = useMemo(() => {
    const active = titles.filter((item) => item.isActive).length
    return { total: titles.length, active, inactive: titles.length - active }
  }, [titles])

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return titles.filter((item) => {
      if (status === 'active' && !item.isActive) return false
      if (status === 'inactive' && item.isActive) return false
      return !needle || item.name.toLowerCase().includes(needle)
    })
  }, [titles, query, status])

  async function add() {
    if (!encryptedOutletId) return
    if (!newName.trim()) {
      showToast('Enter a title')
      return
    }
    setAdding(true)
    try {
      await createMasterTitleApi(encryptedOutletId, kind, newName)
      setNewName('')
      showToast('Title added')
      await load()
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to add title')
    } finally {
      setAdding(false)
    }
  }

  async function patch(item: MasterTitle, change: { name?: string; isActive?: boolean }) {
    if (!encryptedOutletId) return
    try {
      const saved = await updateMasterTitleApi(encryptedOutletId, kind, item.id, change)
      setTitles((prev) => prev.map((row) => (row.id === saved.id ? saved : row)))
      setEditingId(null)
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to update title')
    }
  }

  async function confirmDelete() {
    if (!pendingDelete || !encryptedOutletId) return
    setDeleting(true)
    try {
      await deleteMasterTitleApi(encryptedOutletId, kind, pendingDelete.id)
      showToast('Title deleted')
      setPendingDelete(null)
      await load()
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to delete title')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <div className="mb-4 grid grid-cols-3 gap-3">
        <StatCard label="Total titles" value={stats.total} />
        <StatCard label="Active" value={stats.active} tone="text-success" />
        <StatCard label="Inactive" value={stats.inactive} tone="text-muted" />
      </div>

      <div className="mb-4 rounded-xl border border-line bg-card p-4">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={newName}
            maxLength={120}
            placeholder={`New ${noun.toLowerCase()} title`}
            aria-label={`New ${noun.toLowerCase()} title`}
            onChange={(event) => setNewName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void add()
            }}
            className={`${inputClass} h-10 min-w-[220px] flex-1 sm:max-w-sm`}
          />
          <PrimaryButton onClick={() => void add()} disabled={adding || !newName.trim()}>
            <Plus size={15} />
            Add Title
          </PrimaryButton>
        </div>
        <p className="mt-2 text-xs text-muted">
          Once you add a title here, only your titles are offered when recording{' '}
          {noun.toLowerCase()}s. Titles already used on past entries stay available.
        </p>
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-card">
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
            />
            <input
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search titles"
              aria-label="Search titles"
              className="h-9 w-full rounded-md border border-line bg-card pl-9 pr-3 text-sm text-ink outline-none placeholder:text-muted focus:border-primary"
            />
          </div>
          <div className="inline-flex rounded-lg border border-line bg-page p-0.5">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatus(tab.id)}
                className={`h-8 rounded-md px-3 text-sm font-medium transition-colors ${
                  status === tab.id ? 'bg-card text-ink shadow-sm' : 'text-muted hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-left text-sm">
            <thead className="border-b border-line bg-page text-xs font-semibold uppercase tracking-wide text-muted">
              <tr>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={3} className="px-4 py-14 text-center text-sm text-muted">
                    Loading…
                  </td>
                </tr>
              ) : titles.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-4 py-14 text-center">
                    <p className="text-sm font-semibold text-ink">No titles yet</p>
                    <p className="mt-1 text-xs text-muted">
                      The built-in list is used until you add your first title above.
                    </p>
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-4 py-14 text-center text-sm text-muted">
                    No titles match.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id} className="border-b border-line last:border-0 hover:bg-page/50">
                    <td className="px-4 py-3 text-ink">
                      {editingId === item.id ? (
                        <input
                          autoFocus
                          type="text"
                          value={editName}
                          maxLength={120}
                          aria-label="Title"
                          onChange={(event) => setEditName(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') void patch(item, { name: editName })
                            if (event.key === 'Escape') setEditingId(null)
                          }}
                          className={`${inputClass} w-full max-w-sm`}
                        />
                      ) : (
                        <span className={`font-medium ${item.isActive ? '' : 'text-muted'}`}>{item.name}</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={item.isActive}
                          aria-label={`${item.name} active`}
                          data-tooltip={item.isActive ? 'Deactivate' : 'Activate'}
                          onClick={() => void patch(item, { isActive: !item.isActive })}
                          className={`relative inline-flex h-4 w-8 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                            item.isActive ? 'bg-primary' : 'bg-line'
                          }`}
                        >
                          <span
                            className={`inline-block size-3 rounded-full bg-card transition-transform ${
                              item.isActive ? 'translate-x-4.5' : 'translate-x-0.5'
                            }`}
                          />
                        </button>
                        <span className={item.isActive ? 'font-medium text-success' : 'font-medium text-muted'}>
                          {item.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        {editingId === item.id ? (
                          <>
                            <RowActionButton label="Save" onClick={() => void patch(item, { name: editName })}>
                              <Check size={16} />
                            </RowActionButton>
                            <RowActionButton label="Cancel" onClick={() => setEditingId(null)}>
                              <X size={16} />
                            </RowActionButton>
                          </>
                        ) : (
                          <>
                            <RowActionButton
                              label="Rename"
                              onClick={() => {
                                setEditingId(item.id)
                                setEditName(item.name)
                              }}
                            >
                              <Pencil size={16} />
                            </RowActionButton>
                            <RowActionButton label="Delete" onClick={() => setPendingDelete(item)}>
                              <Trash2 size={16} />
                            </RowActionButton>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="border-t border-line bg-page/50 px-4 py-3 text-sm text-muted">
          Showing {filtered.length} of {titles.length} title{titles.length === 1 ? '' : 's'}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title={`Delete ${noun.toLowerCase()} title`}
        target={pendingDelete?.name}
        message={`${pendingDelete?.name ?? 'This title'} will no longer be offered when recording ${noun.toLowerCase()}s.`}
        note="Entries already recorded under this title are not changed."
        confirmLabel="Delete title"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => setPendingDelete(null)}
      />
    </>
  )
}
