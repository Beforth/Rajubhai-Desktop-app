import { useEffect, useMemo, useState } from 'react'

import { showToast } from '../utils/toast'
import { Link } from 'react-router-dom'
import { Eye, EyeOff, FileUp, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { Badge } from '../components/common/Badge'
import { MenuPageShell } from '../components/layout/MenuPageShell'
import { AddSpecialNoteModal } from '../components/menu/AddSpecialNoteModal'
import { ImportSpecialNotesModal } from '../components/menu/ImportSpecialNotesModal'
import {
  ActionDropdown,
  OutlineButton,
  PrimaryButton,
  RowActionButton,
} from '../components/menu/MenuActionButtons'
import { ConfirmDeleteModal } from '../components/common/ConfirmDeleteModal'
import { SelectRecordAlert } from '../components/menu/SelectRecordAlert'
import { useAuth } from '../auth/AuthContext'
import {
  deleteSpecialNoteApi,
  listSpecialNotesApi,
  updateSpecialNoteApi,
} from '../services/menuService'
import type { SpecialNote } from '../types/menu'

export default function SpecialNote() {
  const { encryptedOutletId } = useAuth()
  const [nameQuery, setNameQuery] = useState('')
  const [appliedQuery, setAppliedQuery] = useState('')
  const [status, setStatus] = useState<'all' | 'active' | 'inactive'>('all')
  const [notes, setNotes] = useState<SpecialNote[]>([])
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [addOpen, setAddOpen] = useState(false)
  const [editing, setEditing] = useState<SpecialNote | null>(null)
  const [deleting, setDeleting] = useState<SpecialNote[] | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [selectAlertOpen, setSelectAlertOpen] = useState(false)

  useEffect(() => {
    let cancelled = false
    if (!encryptedOutletId) return
    listSpecialNotesApi(encryptedOutletId)
      .then((rows: SpecialNote[]) => {
        if (cancelled) return
        setNotes(rows)
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          showToast(
            error instanceof Error
              ? error.message
              : 'Failed to load special notes',
          )
        }
      })
    return () => {
      cancelled = true
    }
  }, [encryptedOutletId])

  const filteredNotes = useMemo(() => {
    const q = appliedQuery.trim().toLowerCase()
    return notes.filter(
      (note) =>
        (!q || note.title.toLowerCase().includes(q)) &&
        (status === 'all' || note.is_active === (status === 'active')),
    )
  }, [notes, appliedQuery, status])

  const activeCount = notes.filter((note) => note.is_active).length

  function requireSelection() {
    if (selectedIds.size === 0) {
      setSelectAlertOpen(true)
      return false
    }
    return true
  }

  function handleSearch() {
    setAppliedQuery(nameQuery.trim())
  }

  function handleShowAll() {
    setNameQuery('')
    setAppliedQuery('')
    setStatus('all')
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
    if (selectedIds.size === filteredNotes.length) {
      setSelectedIds(new Set())
      return
    }
    setSelectedIds(new Set(filteredNotes.map((note) => note.id)))
  }

  /** Sequential on purpose: parallel writes lock the SQLite database. */
  async function setAvailability(targets: SpecialNote[], available: boolean) {
    if (!encryptedOutletId) return
    let failed = 0
    for (const note of targets) {
      try {
        await updateSpecialNoteApi(encryptedOutletId, note.id, { is_active: available })
      } catch {
        failed += 1
      }
    }
    refreshNotes()
    setSelectedIds(new Set())
    showToast(
      failed
        ? `${failed} note${failed === 1 ? '' : 's'} failed to update`
        : 'Special note availability updated',
    )
  }

  function selectedNotes() {
    return notes.filter((note) => selectedIds.has(note.id))
  }

  async function confirmDelete() {
    if (!encryptedOutletId || !deleting) return
    let failed = 0
    for (const note of deleting) {
      try {
        await deleteSpecialNoteApi(encryptedOutletId, note.id)
      } catch {
        failed += 1
      }
    }
    setDeleting(null)
    refreshNotes()
    setSelectedIds(new Set())
    showToast(failed ? `${failed} note${failed === 1 ? '' : 's'} failed to delete` : 'Special note deleted')
  }

  function refreshNotes() {
    if (!encryptedOutletId) return
    listSpecialNotesApi(encryptedOutletId)
      .then((rows) => setNotes(rows))
      .catch((error: unknown) => {
        showToast(
          error instanceof Error
            ? error.message
            : 'Failed to load special notes',
        )
      })
  }

  return (
    <MenuPageShell
      backTo="/menu"
      activeItem="special-note"
      title={
        <span className="flex flex-wrap items-center gap-1 text-sm! font-medium! sm:text-sm!">
          <Link to="/menu" className="text-primary hover:underline">
            Menu
          </Link>
          <span className="font-normal text-muted">&gt;</span>
          <span className="font-semibold text-ink">Special Note</span>
        </span>
      }
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-ink sm:text-lg">Special Notes</h2>
          <p className="text-xs text-muted">
            Quick instructions billers can attach to an item, like “less spicy”.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <PrimaryButton onClick={() => setAddOpen(true)}>
            <Plus size={15} />
            Add Special Note
          </PrimaryButton>
          <OutlineButton onClick={() => setImportOpen(true)}>
            <FileUp size={15} />
            Import
          </OutlineButton>
          <ActionDropdown
            options={[
              { label: 'Available', onClick: () => requireSelection() && void setAvailability(selectedNotes(), true) },
              { label: 'Not Available', onClick: () => requireSelection() && void setAvailability(selectedNotes(), false) },
              { label: 'Remove', onClick: () => requireSelection() && setDeleting(selectedNotes()), danger: true },
            ]}
          />
        </div>
      </div>

      {/* Status summary - click to filter */}
      <div className="mb-4 grid grid-cols-3 gap-3">
        {(
          [
            { id: 'all', label: 'Total', count: notes.length, tone: 'text-ink' },
            { id: 'active', label: 'Available', count: activeCount, tone: 'text-success' },
            { id: 'inactive', label: 'Inactive', count: notes.length - activeCount, tone: 'text-muted' },
          ] as const
        ).map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={status === c.id}
            onClick={() => {
              setStatus(c.id)
              setSelectedIds(new Set())
            }}
            className={`rounded-xl border bg-card px-4 py-3 text-left transition-colors ${
              status === c.id ? 'border-primary ring-1 ring-primary' : 'border-line hover:border-muted'
            }`}
          >
            <p className="text-xs font-medium text-muted">{c.label}</p>
            <p className={`mt-0.5 text-2xl font-bold ${c.tone}`}>{c.count}</p>
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-card shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-4">
          <div className="relative min-w-[200px] flex-1 sm:max-w-sm">
            <Search
              size={15}
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted"
            />
            <input
              id="special-note-name"
              type="search"
              value={nameQuery}
              onChange={(event) => setNameQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') handleSearch()
              }}
              placeholder="Search special note"
              aria-label="Special note name"
              className="h-9 w-full rounded-lg border border-line bg-card pl-8 pr-3 text-sm text-ink outline-none placeholder:text-muted focus:border-primary"
            />
          </div>
          <OutlineButton onClick={handleSearch}>Search</OutlineButton>
          <OutlineButton variant="gray" onClick={handleShowAll}>
            Clear Filter
          </OutlineButton>
        </div>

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

        {filteredNotes.length === 0 ? (
          <div className="flex min-h-[320px] flex-col items-center justify-center px-6 py-14 text-center">
            <span className="mb-4 flex size-16 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Search size={28} strokeWidth={1.75} />
            </span>
            <p className="text-base font-semibold text-ink">No Record Found</p>
            <p className="mt-1 max-w-sm text-sm text-muted">
              We could not find what you searched for. Try searching again.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="border-b border-line bg-page/80 text-[11px] font-semibold uppercase tracking-wide text-muted">
                <tr>
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      checked={
                        filteredNotes.length > 0 &&
                        selectedIds.size === filteredNotes.length
                      }
                      onChange={toggleSelectAll}
                      className="size-4 accent-primary"
                      aria-label="Select all"
                    />
                  </th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredNotes.map((note) => (
                  <tr
                    key={note.id}
                    className={`border-b border-line transition-colors last:border-b-0 ${
                      selectedIds.has(note.id) ? 'bg-primary/5' : 'hover:bg-page/60'
                    }`}
                  >
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(note.id)}
                        onChange={() => toggleSelect(note.id)}
                        className="size-4 accent-primary"
                        aria-label={`Select ${note.title}`}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-ink">{note.title}</p>
                      {note.note_text ? (
                        <p className="mt-0.5 line-clamp-1 text-xs text-muted">{note.note_text}</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <Badge size="md" dot variant={note.is_active ? 'success' : 'neutral'}>
                        {note.is_active ? 'Available' : 'Inactive'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <RowActionButton label="Edit" boxed onClick={() => setEditing(note)}>
                          <Pencil size={15} />
                        </RowActionButton>
                        <RowActionButton
                          label={note.is_active ? 'Mark not available' : 'Mark available'}
                          boxed
                          onClick={() => void setAvailability([note], !note.is_active)}
                        >
                          {note.is_active ? <EyeOff size={15} /> : <Eye size={15} />}
                        </RowActionButton>
                        <RowActionButton label="Delete" boxed onClick={() => setDeleting([note])}>
                          <Trash2 size={15} />
                        </RowActionButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <AddSpecialNoteModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onSave={refreshNotes}
      />

      <AddSpecialNoteModal
        open={editing !== null}
        note={editing}
        onClose={() => setEditing(null)}
        onSave={refreshNotes}
      />

      <ConfirmDeleteModal
        open={deleting !== null}
        title="Delete special note"
        message={
          deleting && deleting.length === 1
            ? `"${deleting[0].title}" will be removed.`
            : `${deleting?.length ?? 0} special notes will be removed.`
        }
        confirmLabel="Delete"
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeleting(null)}
      />

      <ImportSpecialNotesModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onSuccess={refreshNotes}
      />

      <SelectRecordAlert
        open={selectAlertOpen}
        onClose={() => setSelectAlertOpen(false)}
      />
    </MenuPageShell>
  )
}
