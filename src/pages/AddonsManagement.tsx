import { useEffect, useMemo, useState } from 'react'

import { showToast } from '../utils/toast'
import { useAuth } from '../auth/AuthContext'
import { Link, useNavigate } from 'react-router-dom'
import {
  ChevronDown,
  ClipboardList,
  Eye,
  Pencil,
  Plus,
} from 'lucide-react'
import { MenuPageShell } from '../components/layout/MenuPageShell'
import {
  ActionDropdown,
  ImportExcelDropdown,
  OutlineButton,
  PrimaryButton,
  RowActionButton,
  SearchByFilterDropdown,
  type SearchByFilterValue,
} from '../components/menu/MenuActionButtons'
import { MenuSectionNav } from '../components/menu/MenuSectionNav'
import { AddonGroupDetailsModal } from '../components/menu/AddonGroupDetailsModal'
import { ShowChangesModal } from '../components/menu/ShowChangesModal'
import { PaginationControls } from '../components/common/PaginationControls'
import type { AddonGroup } from '../types/menu'
import { useMenuReference } from '../state/MenuReferenceContext'
import { ImportModifiersModal } from '../components/menu/ImportModifiersModal'
import { downloadCsv } from '../utils/downloadFile'

export default function AddonsManagement() {
  const navigate = useNavigate()
  const { encryptedOutletId } = useAuth()
  const [groups, setGroups] = useState<AddonGroup[]>([])
  const [departmentQuery, setDepartmentQuery] = useState('')
  const [itemQuery, setItemQuery] = useState('')
  const [searchBy, setSearchBy] = useState<SearchByFilterValue>('all')
  const [appliedDept, setAppliedDept] = useState('')
  const [appliedItem, setAppliedItem] = useState('')
  const [appliedSearchBy, setAppliedSearchBy] =
    useState<SearchByFilterValue>('all')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [viewing, setViewing] = useState<AddonGroup | null>(null)
  const [changesName, setChangesName] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)

  const { addonGroups: refAddonGroups, reload } = useMenuReference([
    'addonGroups',
  ])

  useEffect(() => {
    if (encryptedOutletId) void reload('addonGroups', { force: true })
  }, [encryptedOutletId, reload])

  useEffect(() => {
    setGroups(refAddonGroups)
  }, [refAddonGroups])

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)

  const rows = useMemo(() => {
    const dept = appliedDept.trim().toLowerCase()
    const item = appliedItem.trim().toLowerCase()

    return groups.filter((row) => {
      const matchesDept =
        !dept || row.department_name.toLowerCase().includes(dept)
      const matchesItem =
        !item ||
        row.online_display_name.toLowerCase().includes(item) ||
        row.department_name.toLowerCase().includes(item)

      const matchesFilter =
        appliedSearchBy === 'all'
          ? true
          : appliedSearchBy === 'active'
            ? row.is_active
            : appliedSearchBy === 'inactive'
              ? !row.is_active
              : appliedSearchBy === 'assigned'
                ? Boolean(row.online_display_name.trim())
                : !row.online_display_name.trim()

      return matchesDept && matchesItem && matchesFilter
    })
  }, [appliedDept, appliedItem, appliedSearchBy, groups])

  const pagedRows = useMemo(
    () => rows.slice((page - 1) * pageSize, page * pageSize),
    [rows, page, pageSize],
  )

  const allSelected =
    rows.length > 0 && rows.every((row) => selected.has(row.id))

  function setSelectedStatus(status: 'Active' | 'Inactive') {
    if (selected.size === 0) return
    setGroups((prev) =>
      prev.map((row) =>
        selected.has(row.id)
          ? { ...row, is_active: status === 'Active' }
          : row,
      ),
    )
  }

  function removeSelected() {
    if (selected.size === 0) return
    setGroups((prev) => prev.filter((row) => !selected.has(row.id)))
    setSelected(new Set())
  }

  function handleSearch() {
    setAppliedDept(departmentQuery)
    setAppliedItem(itemQuery)
    setAppliedSearchBy(searchBy)
  }

  function handleShowAll() {
    setDepartmentQuery('')
    setItemQuery('')
    setAppliedDept('')
    setAppliedItem('')
    setSearchBy('all')
    setAppliedSearchBy('all')
    showToast('Filters cleared')
  }

  function handleDownloadSample() {
    downloadCsv(
      [
        'Addon_Group_Name',
        'Addon_Min',
        'Addon_Max',
        'Addon_Item_Selection',
        'Addon_Item_Name',
        'Addon_Item_Price',
        'Attribute',
      ],
      [['Cheese', 0, 1, 'M', 'Extra Cheese', 20, 'veg']],
      'addons-sample.csv',
    )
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
          <span className="font-semibold text-ink">Addon Management</span>
        </span>
      }
    >
      <MenuSectionNav activeTab="addons" />

      <div className="mb-3 flex flex-wrap justify-end gap-2">
        <PrimaryButton onClick={() => navigate('/menu/addons/new')}>
          <Plus size={15} />
          Add New Addon Group
        </PrimaryButton>
        <ActionDropdown
          options={[
            {
              label: 'Active',
              onClick: () => setSelectedStatus('Active'),
            },
            {
              label: 'Inactive',
              onClick: () => setSelectedStatus('Inactive'),
            },
            { label: 'Update in Online' },
            { label: 'Update in POS' },
            { label: 'Update in Captain' },
            { label: 'Remove', onClick: removeSelected },
          ]}
        />
        <OutlineButton variant="gray">Export Excel</OutlineButton>
        <ImportExcelDropdown
          onUpload={() => setImporting(true)}
          onDownloadSample={handleDownloadSample}
        />
      </div>

      <div className="mb-4 rounded-lg border border-line bg-card p-4">
        <div className="grid gap-3 lg:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-ink">
              Department Name
            </label>
            <input
              type="text"
              value={departmentQuery}
              onChange={(event) => setDepartmentQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') handleSearch()
              }}
              className="h-9 w-full rounded-md border border-line px-3 text-sm outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-ink">
              Addon Item Name
            </label>
            <input
              type="text"
              value={itemQuery}
              onChange={(event) => setItemQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') handleSearch()
              }}
              className="h-9 w-full rounded-md border border-line px-3 text-sm outline-none focus:border-primary"
            />
          </div>
          <SearchByFilterDropdown
            label="Search By Department"
            value={searchBy}
            onChange={setSearchBy}
          />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <OutlineButton onClick={handleSearch}>Search</OutlineButton>
          <OutlineButton variant="gray" onClick={handleShowAll}>
            Clear Filter
          </OutlineButton>
          <OutlineButton>Update Rank</OutlineButton>
          <OutlineButton>Assign Addons</OutlineButton>
        </div>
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
                      allSelected ? new Set() : new Set(rows.map((r) => r.id)),
                    )
                  }
                  className="cursor-pointer accent-primary"
                />
              </th>
              <th className="px-3 py-3">Department Name</th>
              <th className="px-3 py-3">Online Display Name</th>
              <th className="px-3 py-3">Rank</th>
              <th className="px-3 py-3">Status</th>
              <th className="px-3 py-3">Addons</th>
              <th className="px-3 py-3">Action</th>
            </tr>
          </thead>
          <tbody>
            {pagedRows.map((row, index) => (
              <tr
                key={row.id}
                className={`border-b border-line last:border-b-0 hover:bg-page/80 ${
                  index % 2 === 1 ? 'bg-primary/[0.02]' : ''
                }`}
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
                <td className="px-3 py-3.5">
                  <button
                    type="button"
                    className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-ink hover:text-primary"
                  >
                    <ChevronDown size={14} className="text-muted" />
                    {row.department_name}
                  </button>
                </td>
                <td className="px-3 py-3.5 text-ink">
                  {row.online_display_name}
                </td>
                <td className="px-3 py-3.5 tabular-nums text-ink">
                  {row.position}
                </td>
                <td className="px-3 py-3.5">
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      row.is_active
                        ? 'bg-success/10 text-success'
                        : 'bg-muted/15 text-muted'
                    }`}
                  >
                    {row.is_active ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td className="px-3 py-3.5 tabular-nums text-ink">
                  {row.addons.length}
                </td>
                <td className="px-3 py-3.5">
                  <div className="flex items-center gap-1">
                    <RowActionButton
                      label="View addon prices"
                      onClick={() => setViewing(row)}
                    >
                      <Eye size={16} />
                    </RowActionButton>
                    <RowActionButton
                      label="Edit"
                      onClick={() => navigate(`/menu/addons/${row.id}/edit`)}
                    >
                      <Pencil size={16} />
                    </RowActionButton>
                    <RowActionButton
                      label="Show Changes"
                      onClick={() => setChangesName(row.department_name)}
                    >
                      <ClipboardList size={16} />
                    </RowActionButton>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <PaginationControls
          totalRecords={rows.length}
          currentPage={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </div>
      <p className="mt-3 text-sm text-muted">
        Note : <span className="font-medium text-primary">Drag row</span> to
        change order/rank.
      </p>

      {importing && (
        <ImportModifiersModal
          onClose={() => setImporting(false)}
          onSaved={() => void reload('addonGroups', { force: true })}
        />
      )}
      <AddonGroupDetailsModal
        open={Boolean(viewing)}
        group={viewing}
        onClose={() => setViewing(null)}
      />
      <ShowChangesModal
        open={Boolean(changesName)}
        name={changesName}
        onClose={() => setChangesName(null)}
      />
    </MenuPageShell>
  )
}