import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ChevronDown, ClipboardList, Pencil, Plus, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '../components/common/ConfirmDialog'
import { deleteTaxApi, updateTaxApi } from '../services/menuService'
import { showToast } from '../utils/toast'
import { MenuPageShell } from '../components/layout/MenuPageShell'
import {
  ActionDropdown,
  OutlineButton,
  PrimaryButton,
  RowActionButton,
} from '../components/menu/MenuActionButtons'
import { MenuSectionNav } from '../components/menu/MenuSectionNav'
import { SelectRecordAlert } from '../components/menu/SelectRecordAlert'
import { ShowChangesModal } from '../components/menu/ShowChangesModal'
import { PaginationControls } from '../components/common/PaginationControls'
import type { Tax } from '../types/menu'
import { useAuth } from '../auth/AuthContext'
import { useMenuReference } from '../state/MenuReferenceContext'

export default function TaxesManagement() {
  const navigate = useNavigate()
  const location = useLocation()
  const { encryptedOutletId } = useAuth()
  const savedTaxType =
    (location.state as { taxType?: 'item' | 'order' } | null)?.taxType ?? 'order'
  const [taxes, setTaxes] = useState<Tax[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [taxType] = useState<'item' | 'order'>(savedTaxType)
  const [changesName, setChangesName] = useState<string | null>(null)
  const [selectAlertOpen, setSelectAlertOpen] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)

  const { taxes: refTaxes, reload } = useMenuReference(['taxes'])

  useEffect(() => {
    if (encryptedOutletId) void reload('taxes', { force: true })
  }, [encryptedOutletId, reload])

  useEffect(() => {
    setTaxes(refTaxes)
  }, [refTaxes])

  const totalRecords = taxes.length
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize))
  const currentPage = Math.min(page, totalPages)
  const pageRows = useMemo(
    () => taxes.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [taxes, currentPage, pageSize],
  )

  const allSelected =
    pageRows.length > 0 && pageRows.every((row) => selected.has(row.id))

  const [pendingDelete, setPendingDelete] = useState<Tax | null>(null)
  const [deleting, setDeleting] = useState(false)

  async function persistStatus(ids: string[], active: boolean) {
    if (!encryptedOutletId) return
    const results = await Promise.allSettled(
      ids.map((id) => updateTaxApi(encryptedOutletId, id, { is_active: active })),
    )
    const ok = new Set(ids.filter((_, i) => results[i].status === 'fulfilled'))
    setTaxes((prev) =>
      prev.map((row) => (ok.has(row.id) ? { ...row, is_active: active } : row)),
    )
    if (ok.size < ids.length) showToast('Failed to update tax status')
    else showToast(active ? 'Tax activated' : 'Tax deactivated')
  }

  async function confirmDelete() {
    if (!pendingDelete || !encryptedOutletId) return
    setDeleting(true)
    try {
      await deleteTaxApi(encryptedOutletId, pendingDelete.id)
      const id = pendingDelete.id
      setTaxes((prev) => prev.filter((row) => row.id !== id))
      setSelected((prev) => {
        const next = new Set(prev)
        next.delete(id)
        return next
      })
      showToast('Tax deleted')
      setPendingDelete(null)
      void reload('taxes', { force: true })
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete tax')
    } finally {
      setDeleting(false)
    }
  }

  function setSelectedStatus(status: 'Active' | 'Inactive') {
    if (selected.size === 0) {
      setSelectAlertOpen(true)
      return
    }
    void persistStatus([...selected], status === 'Active')
  }

  return (
    <MenuPageShell
      backTo="/menu"
      title={
        <span className="flex flex-wrap items-center gap-1 text-sm! font-medium! sm:text-sm!">
          <Link to="/menu" className="text-primary hover:underline">
            Menu Management
          </Link>
          <span className="font-normal text-muted">&gt;</span>
          <span className="font-semibold text-ink">Tax Configuration</span>
        </span>
      }
    >
      <MenuSectionNav activeTab="taxes" />

      <div className="mb-4 flex flex-wrap justify-end gap-2">
        <PrimaryButton onClick={() => navigate('/menu/taxes/new')}>
          <Plus size={15} />
          Add Tax
        </PrimaryButton>
        <OutlineButton
          variant="gray"
          onClick={() => navigate('/menu/taxes/backward-printing')}
        >
          Backward Tax Printing Settings
        </OutlineButton>
        <OutlineButton variant="gray">Reset Bill No.</OutlineButton>
        <button
          type="button"
          onClick={() => navigate('/menu/taxes/item-order-wise')}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-line bg-card px-3 text-sm font-medium text-ink hover:bg-page"
        >
          Tax Type: {taxType === 'order' ? 'Order Wise' : 'Item Wise'}
          <ChevronDown size={14} className="text-muted" />
        </button>
        <ActionDropdown
          options={[
            {
              label: 'Active',
              onClick: () => setSelectedStatus('Active'),
            },
            {
              label: 'InActive',
              onClick: () => setSelectedStatus('Inactive'),
            },
          ]}
        />
      </div>

      <div className="overflow-x-auto rounded-lg border border-line bg-card">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-line bg-page text-sm font-semibold text-ink">
            <tr>
              <th className="w-10 px-3 py-3">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={() =>
                    setSelected(
                      allSelected
                        ? new Set()
                        : new Set(pageRows.map((r) => r.id)),
                    )
                  }
                  className="cursor-pointer accent-primary"
                />
              </th>
              <th className="px-3 py-3">Title</th>
              <th className="px-3 py-3">Online Display Name</th>
              <th className="px-3 py-3">Tax Type</th>
              <th className="px-3 py-3">Type</th>
              <th className="px-3 py-3">Amount</th>
              <th className="px-3 py-3">Status</th>
              <th className="px-3 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {pageRows.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-3 py-12 text-center text-sm text-muted">
                  No taxes found
                </td>
              </tr>
            ) : (
              pageRows.map((row) => (
                <tr
                  key={row.id}
                  className="border-b border-line last:border-b-0 hover:bg-page/80"
                >
                  <td className="px-3 py-3.5">
                    <input
                      type="checkbox"
                      checked={selected.has(row.id)}
                      onChange={() =>
                        setSelected((prev) => {
                          const next = new Set(prev)
                          if (next.has(row.id)) next.delete(row.id)
                          else next.add(row.id)
                          return next
                        })
                      }
                      className="cursor-pointer accent-primary"
                    />
                  </td>
                  <td className="px-3 py-3.5 font-medium text-ink">{row.title}</td>
                  <td className="px-3 py-3.5 text-ink">
                    {row.online_display_name}
                  </td>
                  <td className="px-3 py-3.5 text-ink">{row.tax_type}</td>
                  <td className="px-3 py-3.5 text-ink">{row.type}</td>
                  <td className="px-3 py-3.5 tabular-nums text-ink">
                    {row.amount}
                  </td>
                  <td className="px-3 py-3.5">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={row.is_active}
                        aria-label={`${row.title} active`}
                        data-tooltip={row.is_active ? 'Deactivate' : 'Activate'}
                        onClick={() => void persistStatus([row.id], !row.is_active)}
                        className={`relative inline-flex h-4 w-8 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                          row.is_active ? 'bg-primary' : 'bg-line'
                        }`}
                      >
                        <span
                          className={`inline-block size-3 rounded-full bg-card transition-transform ${
                            row.is_active ? 'translate-x-4.5' : 'translate-x-0.5'
                          }`}
                        />
                      </button>
                      <span
                        className={`font-medium ${
                          row.is_active ? 'text-success' : 'text-muted'
                        }`}
                      >
                        {row.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                  </td>
                  <td className="px-3 py-3.5">
                    <div className="flex items-center gap-1">
                      <RowActionButton
                        label="Edit"
                        onClick={() => navigate(`/menu/taxes/${row.id}/edit`)}
                      >
                        <Pencil size={16} />
                      </RowActionButton>
                      <RowActionButton
                        label="Show Changes"
                        onClick={() => setChangesName(row.title)}
                      >
                        <ClipboardList size={16} />
                      </RowActionButton>
                      <RowActionButton
                        label="Delete"
                        onClick={() => setPendingDelete(row)}
                      >
                        <Trash2 size={16} />
                      </RowActionButton>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        <PaginationControls
          totalRecords={totalRecords}
          currentPage={currentPage}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </div>
      <p className="mt-3 text-sm text-muted">
        Note : <span className="font-medium text-primary">Drag row</span> to
        change order/rank.
      </p>

      <SelectRecordAlert
        open={selectAlertOpen}
        onClose={() => setSelectAlertOpen(false)}
      />
      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete tax"
        target={pendingDelete?.title}
        message={`${pendingDelete?.title ?? 'This tax'} will be removed from the tax list.`}
        note="The tax is archived, not erased. It stops being applied to new bills; past bills keep their recorded tax."
        confirmLabel="Delete tax"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => setPendingDelete(null)}
      />
      <ShowChangesModal
        open={Boolean(changesName)}
        name={changesName}
        onClose={() => setChangesName(null)}
      />
    </MenuPageShell>
  )
}