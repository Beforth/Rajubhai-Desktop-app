import { useEffect, useMemo, useRef, useState } from 'react'

import { showToast } from '../../utils/toast'
import { downloadCsv } from '../../utils/downloadFile'
import { useNavigate } from '../../utils/inventoryRouter'
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clipboard,
  ClipboardList,
  Eye,
  FileText,
  Pencil,
  Plus,
} from 'lucide-react'
import { InventoryPageShell } from '../../components/layout/InventoryPageShell'
import { SearchableSelect } from '../../components/inventory/SearchableSelect'
import {
  useInventoryQuickAdd,
} from '../../components/inventory/InventoryQuickAdd'
import {
  buildRawMaterialDetails,
  RawMaterialDetailsModal,
  type RawMaterialDetails,
} from '../../components/inventory/RawMaterialDetailsModal'
import { ChangeLogModal } from '../../components/inventory/ChangeLogModal'
import { ConfirmDeleteModal } from '../../components/common/ConfirmDeleteModal'
import { SortableTh } from '../../components/common/SortableTh'
import { PaginationControls } from '../../components/common/PaginationControls'
import { useListQuery } from '../../hooks/useListQuery'
import {
  ActionDropdown,
  OutlineButton,
  PrimaryButton,
  RowActionButton,
} from '../../components/menu/MenuActionButtons'
import { useAuth } from '../../auth/AuthContext'
import { useInventoryMasters } from '../../state/InventoryMastersContext'
import { ApiError } from '../../services/apiClient'
import {
  INV_WRITE_PERMISSION,
  categoryIdByName,
  deleteRawMaterialApi,
  listRawMaterialsApi,
  updateRawMaterialApi,
  type RawMaterial,
} from '../../services/inventoryService'

type ListRow = {
  id: string
  name: string
  category: string
  categoryId: string | null
  favourite: boolean
  active: boolean
  stockQty: number
  unitName: string
  source: RawMaterial
}

function toListRow(row: RawMaterial): ListRow {
  return {
    id: row.id,
    name: row.name,
    category: row.category?.name ?? '',
    categoryId: row.category?.id ?? null,
    favourite: row.is_favourite,
    active: row.is_active,
    stockQty: Number(row.stock_qty || '0'),
    unitName: row.consumption_unit?.name ?? '',
    source: row,
  }
}

async function loadAllRawMaterials(outletId: string): Promise<RawMaterial[]> {
  const first = await listRawMaterialsApi(outletId, { page: 1, kind: 'raw' })
  const rows = [...first.results]
  let page = 2
  while (rows.length < first.count) {
    const next = await listRawMaterialsApi(outletId, { page, kind: 'raw' })
    if (next.results.length === 0) break
    rows.push(...next.results)
    page += 1
  }
  return rows
}

function ClipboardEyeIcon({ size = 15 }: { size?: number }) {
  return (
    <span className="relative inline-flex size-[15px] items-center justify-center">
      <Clipboard size={size} strokeWidth={1.75} />
      <Eye
        size={8}
        strokeWidth={2.25}
        className="absolute -bottom-0.5 -right-0.5 rounded-full bg-page"
      />
    </span>
  )
}

function FilesMenu({
  onAction,
}: {
  onAction: (label: string) => void
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  function item(label: string) {
    return (
      <li key={label}>
        <button
          type="button"
          onClick={() => {
            onAction(label)
            setOpen(false)
          }}
          className="w-full px-3 py-2 text-left text-sm text-ink hover:bg-page"
        >
          {label}
        </button>
      </li>
    )
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line bg-card px-3 text-sm font-medium text-ink hover:bg-page"
      >
        <FileText size={15} className="text-muted" />
        Files
        <ChevronDown size={14} className="text-muted" />
      </button>
      {open ? (
        <ul className="absolute right-0 z-40 mt-1.5 min-w-[220px] overflow-hidden rounded-md border border-line bg-card py-1 shadow-lg [background-color:var(--color-card)]">
          <li>
            <p className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
              Import
            </p>
            <ul>
              {item('Download')}
              {item('Upload')}
            </ul>
          </li>
          <li>
            <div className="my-1 border-t border-line" />
            <p className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
              Export
            </p>
            <ul>
              {item('Export Current Page')}
              {item('Export All')}
            </ul>
          </li>
        </ul>
      ) : null}
    </div>
  )
}

function CategoryTabBar({
  tabs,
  selected,
  onSelect,
}: {
  tabs: { id: string; label: string }[]
  selected: string
  onSelect: (id: string) => void
}) {
  const scrollerRef = useRef<HTMLDivElement>(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)

  function updateScrollState() {
    const el = scrollerRef.current
    if (!el) return
    const maxScroll = el.scrollWidth - el.clientWidth
    setCanScrollLeft(el.scrollLeft > 2)
    setCanScrollRight(el.scrollLeft < maxScroll - 2)
  }

  useEffect(() => {
    const el = scrollerRef.current
    if (!el) return
    updateScrollState()
    const onScroll = () => updateScrollState()
    el.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', updateScrollState)
    return () => {
      el.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', updateScrollState)
    }
  }, [tabs])

  function scrollBy(direction: -1 | 1) {
    scrollerRef.current?.scrollBy({
      left: direction * 220,
      behavior: 'smooth',
    })
  }

  return (
    <div className="relative z-20 mb-4 flex items-center gap-1">
      <button
        type="button"
        aria-label="Scroll categories left"
        data-tooltip="Scroll categories left"
        disabled={!canScrollLeft}
        onClick={() => scrollBy(-1)}
        className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-page hover:text-ink disabled:cursor-default disabled:opacity-30"
      >
        <ChevronLeft size={16} />
      </button>

      <div
        ref={scrollerRef}
        role="tablist"
        aria-label="Raw material categories"
        className="category-tab-scroller flex min-w-0 flex-1 items-center gap-1 overflow-x-auto overflow-y-hidden py-0.5"
      >
        {tabs.map((tab) => {
          const active = selected === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelect(tab.id)}
              className={`inline-flex shrink-0 cursor-pointer items-center rounded-lg px-3.5 py-2 text-sm transition-colors ${
                active
                  ? 'bg-primary font-semibold text-white'
                  : 'font-medium text-muted hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          )
        })}
      </div>

      <button
        type="button"
        aria-label="Scroll categories right"
        data-tooltip="Scroll categories right"
        disabled={!canScrollRight}
        onClick={() => scrollBy(1)}
        className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-page hover:text-ink disabled:cursor-default disabled:opacity-30"
      >
        <ChevronRight size={16} />
      </button>
    </div>
  )
}

export default function RawMaterials() {
  const navigate = useNavigate()
  const { encryptedOutletId, hasPermission } = useAuth()
  const canWrite = hasPermission(INV_WRITE_PERMISSION)
  const { categories, loadMasters } = useInventoryMasters()
  const [nameInput, setNameInput] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('All')
  const [appliedName, setAppliedName] = useState('')
  const [appliedCategory, setAppliedCategory] = useState('All')
  const [cardCategory, setCardCategory] = useState('all')
  const [rows, setRows] = useState<ListRow[]>([])
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  const [page, setPage] = useState(1)
  const [dirty, setDirty] = useState(false)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [details, setDetails] = useState<RawMaterialDetails | null>(null)
  const [logRecord, setLogRecord] = useState<{
    id: string
    name: string
  } | null>(null)
  const [pendingDelete, setPendingDelete] = useState(false)
  const [pageSize, setPageSize] = useState(25)
  const quickAdd = useInventoryQuickAdd({
    onRawMaterialCreated: (row) => {
      setRows((prev) => [toListRow(row), ...prev])
      setCardCategory('all')
      setCategoryFilter('All')
      setAppliedCategory('All')
      setPage(1)
    },
  })

  const categoryNames = useMemo(
    () => categories.map((row) => row.name),
    [categories],
  )
  const filterCategoryOptions = useMemo(
    () => ['All', ...categoryNames],
    [categoryNames],
  )
  const categoryTabs = useMemo(
    () => [
      { id: 'all', label: 'All categories' },
      ...categoryNames.map((name) => ({ id: name, label: name })),
    ],
    [categoryNames],
  )

  useEffect(() => {
    void loadMasters({ force: true })
  }, [loadMasters])

  useEffect(() => {
    if (!encryptedOutletId) {
      setRows([])
      return
    }
    let cancelled = false
    setLoading(true)
    loadAllRawMaterials(encryptedOutletId)
      .then((items) => {
        if (!cancelled) setRows(items.map(toListRow))
      })
      .catch((err) => {
        if (!cancelled) {
          showToast(
            err instanceof ApiError
              ? err.message
              : 'Unable to load raw materials',
          )
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [encryptedOutletId])

  const filteredRows = useMemo(() => {
    const q = appliedName.trim().toLowerCase()
    return rows.filter((row) => {
      const matchesCategory = (name: string) =>
        row.category === name || row.source.sub_category?.name === name
      if (cardCategory !== 'all' && !matchesCategory(cardCategory)) return false
      if (appliedCategory !== 'All' && !matchesCategory(appliedCategory)) {
        return false
      }
      if (q && !row.name.toLowerCase().includes(q)) return false
      return true
    })
  }, [rows, cardCategory, appliedCategory, appliedName])

  const { sortKey, sortDir, toggleSort, visible } = useListQuery(
    filteredRows,
    (row) => [row.name, row.category, row.stockQty, row.favourite, row.active],
    (row, key) => {
      if (key === 'category') return row.category
      if (key === 'stockQty') return row.stockQty
      if (key === 'favourite') return row.favourite
      if (key === 'active') return row.active
      return row.name
    },
  )

  const totalRecords = visible.length
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize))
  const currentPage = Math.min(page, totalPages)
  const pageRows = visible.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  )
  const pageIds = pageRows.map((row) => row.id)
  const allPageSelected =
    pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id))


  function applySearch() {
    setAppliedName(nameInput)
    setAppliedCategory(categoryFilter)
    setPage(1)
    if (categoryFilter !== 'All') {
      setCardCategory(categoryFilter)
    }
    showToast('Search applied')
  }

  function clearFilters() {
    setNameInput('')
    setCategoryFilter('All')
    setAppliedName('')
    setAppliedCategory('All')
    setCardCategory('all')
    setPage(1)
  }

  function toggleSelectAll() {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (allPageSelected) {
        pageIds.forEach((id) => next.delete(id))
      } else {
        pageIds.forEach((id) => next.add(id))
      }
      return next
    })
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function updateRow(id: string, patch: Partial<ListRow>) {
    setRows((prev) =>
      prev.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    )
    setDirty(true)
  }

  function applyBulk(
    patch: Partial<Pick<ListRow, 'active' | 'favourite'>>,
    message: string,
  ) {
    if (selectedIds.size === 0) {
      showToast('Select at least one raw material')
      return
    }
    setRows((prev) =>
      prev.map((row) =>
        selectedIds.has(row.id) ? { ...row, ...patch } : row,
      ),
    )
    setDirty(true)
    showToast(message)
  }

  function requestDeleteSelected() {
    if (selectedIds.size === 0) {
      showToast('Select at least one raw material')
      return
    }
    setPendingDelete(true)
  }

  async function confirmDeleteSelected() {
    if (!encryptedOutletId) return
    const ids = [...selectedIds]
    try {
      for (const id of ids) {
        await deleteRawMaterialApi(encryptedOutletId, id)
      }
      setRows((prev) => prev.filter((row) => !selectedIds.has(row.id)))
      setSelectedIds(new Set())
      showToast('Selected raw materials deleted')
    } catch (err) {
      showToast(
        err instanceof ApiError
          ? err.message
          : 'Unable to delete selected raw materials',
      )
    }
  }

  async function applyChanges() {
    if (!encryptedOutletId || !canWrite) return
    if (!dirty) {
      showToast('No changes to apply')
      return
    }
    const changed = rows.filter(
      (row) =>
        row.name !== row.source.name ||
        row.categoryId !== (row.source.category?.id ?? null) ||
        row.favourite !== row.source.is_favourite ||
        row.active !== row.source.is_active,
    )
    if (changed.length === 0) {
      setDirty(false)
      showToast('No changes to apply')
      return
    }
    setSaving(true)
    try {
      const updated: ListRow[] = []
      for (const row of changed) {
        const saved = await updateRawMaterialApi(encryptedOutletId, row.id, {
          name: row.name.trim(),
          category_id: row.categoryId,
          is_favourite: row.favourite,
          is_active: row.active,
        })
        updated.push(toListRow(saved))
      }
      const byId = new Map(updated.map((row) => [row.id, row]))
      setRows((prev) => prev.map((row) => byId.get(row.id) ?? row))
      setDirty(false)
      showToast('Changes applied')
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Unable to apply changes',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <InventoryPageShell activeItem="raw-materials">

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-bold text-ink">Raw Materials Management</h1>
        <div className="flex flex-wrap gap-2">
          {canWrite ? (
            <PrimaryButton
              onClick={() => navigate('/inventory/raw-materials/new')}
            >
              <Plus size={15} />
              Create New
            </PrimaryButton>
          ) : null}
          {canWrite ? (
            <OutlineButton onClick={() => quickAdd.open('raw-material')}>
              <Plus size={15} />
              Quick Add
            </OutlineButton>
          ) : null}
          <ActionDropdown
            options={[
              ...(canWrite
                ? [
                    {
                      label: 'Active',
                      onClick: () =>
                        applyBulk({ active: true }, 'Marked as active'),
                    },
                    {
                      label: 'Inactive',
                      onClick: () =>
                        applyBulk({ active: false }, 'Marked as inactive'),
                    },
                    {
                      label: 'Set as Favorite',
                      onClick: () =>
                        applyBulk({ favourite: true }, 'Set as favorite'),
                    },
                    {
                      label: 'Remove From Favorite',
                      onClick: () =>
                        applyBulk({ favourite: false }, 'Removed from favorite'),
                    },
                    {
                      label: 'Delete',
                      danger: true,
                      onClick: requestDeleteSelected,
                    },
                  ]
                : []),
              {
                label: 'Raw material deleted logs',
                onClick: () => showToast('Opening deleted logs'),
              },
            ]}
          />
          <FilesMenu
            onAction={(label) => {
              const headers = ['name', 'category', 'favourite', 'active']
              const toCsv = (list: ListRow[]) =>
                list.map((row) => [
                  row.name,
                  row.category,
                  row.favourite ? 'Yes' : 'No',
                  row.active ? 'Yes' : 'No',
                ])
              if (label === 'Export Current Page') {
                downloadCsv(headers, toCsv(pageRows), 'raw-materials-page.csv')
                showToast('Exported current page')
                return
              }
              if (label === 'Export All') {
                downloadCsv(headers, toCsv(visible), 'raw-materials-all.csv')
                showToast('Exported all')
                return
              }
              if (label === 'Download') {
                downloadCsv(headers, [], 'raw-materials-import-template.csv')
                showToast('Template downloaded')
                return
              }
              showToast(label)
            }}
          />
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-3 rounded-xl border border-line bg-card p-4">
        <div className="min-w-[200px] flex-1">
          <label className="mb-1.5 block text-xs font-semibold text-ink">
            Name
          </label>
          <input
            type="text"
            value={nameInput}
            onChange={(event) => setNameInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') applySearch()
            }}
            className="h-9 w-full rounded-md border border-line bg-card px-3 text-sm outline-none focus:border-primary"
          />
        </div>
        <div className="min-w-[220px]">
          <SearchableSelect
            label="Category"
            value={categoryFilter}
            options={filterCategoryOptions}
            placeholder="All"
            searchPlaceholder="Search"
            includePlaceholderOption={false}
            compact
            onChange={setCategoryFilter}
          />
        </div>
        <OutlineButton onClick={applySearch}>Search</OutlineButton>
        <OutlineButton variant="gray" onClick={clearFilters}>
          Clear
        </OutlineButton>
        {canWrite ? (
          <OutlineButton
            variant="gray"
            onClick={() => {
              void applyChanges()
            }}
          >
            {saving ? 'Saving…' : 'Apply Changes'}
          </OutlineButton>
        ) : null}
      </div>

      <CategoryTabBar
        tabs={categoryTabs}
        selected={cardCategory}
        onSelect={(id) => {
          setCardCategory(id)
          setCategoryFilter(id === 'all' ? 'All' : id)
          setAppliedCategory(id === 'all' ? 'All' : id)
          setPage(1)
        }}
      />

      <div className="overflow-hidden rounded-xl border border-line bg-card">
        <div className="overflow-x-auto">
          <table className="min-w-[900px] w-full text-left text-sm">
            <thead className="border-b border-line bg-page text-xs font-semibold text-ink">
              <tr>
                <th className="w-10 px-3 py-2.5">
                  <input
                    type="checkbox"
                    checked={allPageSelected}
                    onChange={toggleSelectAll}
                    aria-label="Select all on page"
                    className="size-4 accent-primary"
                  />
                </th>
                <SortableTh
                  columnKey="name"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={toggleSort}
                  className="px-3 py-2.5"
                >
                  Name
                </SortableTh>
                <SortableTh
                  columnKey="category"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={toggleSort}
                  className="min-w-[220px] px-3 py-2.5"
                >
                  Category
                </SortableTh>
                <SortableTh
                  columnKey="stockQty"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={toggleSort}
                  align="right"
                  className="px-3 py-2.5"
                >
                  Current Stock
                </SortableTh>
                <SortableTh
                  columnKey="favourite"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={toggleSort}
                  align="center"
                  className="px-3 py-2.5"
                >
                  Set As Favourite
                </SortableTh>
                <SortableTh
                  columnKey="active"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={toggleSort}
                  align="center"
                  className="px-3 py-2.5"
                >
                  Active
                </SortableTh>
                <th className="px-3 py-2.5 text-center">Action</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-3 py-16 text-center text-sm text-muted"
                  >
                    {loading
                      ? 'Loading raw materials…'
                      : 'No raw materials found'}
                  </td>
                </tr>
              ) : (
                pageRows.map((row, index) => (
                  <tr
                    key={row.id}
                    className={`border-b border-line last:border-b-0 ${
                      index % 2 === 1 ? 'bg-page/50' : 'bg-card'
                    }`}
                  >
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(row.id)}
                        onChange={() => toggleSelect(row.id)}
                        aria-label={`Select ${row.name}`}
                        className="size-4 accent-primary"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="text"
                        value={row.name}
                        disabled={!canWrite}
                        onChange={(event) =>
                          updateRow(row.id, { name: event.target.value })
                        }
                        className="h-9 w-full min-w-[160px] rounded-md border border-line bg-card px-2.5 text-sm outline-none focus:border-primary disabled:opacity-70"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <SearchableSelect
                        value={row.category}
                        options={categoryNames}
                        placeholder="Select category"
                        searchPlaceholder="Search"
                        includePlaceholderOption={false}
                        compact
                        dropdownPlacement={
                          index > pageRows.length - 4 ? 'above' : 'below'
                        }
                        onChange={(value) => {
                          if (!canWrite) return
                          updateRow(row.id, {
                            category: value,
                            categoryId:
                              categoryIdByName(categories, value) ?? null,
                          })
                        }}
                        onAddNew={quickAdd.handler('category', (created) =>
                          updateRow(row.id, {
                            category: created.name,
                            categoryId: created.id,
                          }),
                        )}
                      />
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-semibold ${
                        row.stockQty < 0 ? 'text-danger' : 'text-ink'
                      }`}
                    >
                      {row.stockQty} {row.unitName}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <input
                        type="checkbox"
                        checked={row.favourite}
                        disabled={!canWrite}
                        onChange={(event) =>
                          updateRow(row.id, {
                            favourite: event.target.checked,
                          })
                        }
                        aria-label={`Favourite ${row.name}`}
                        className="size-4 accent-primary"
                      />
                    </td>
                    <td className="px-3 py-2 text-center">
                      <input
                        type="checkbox"
                        checked={row.active}
                        disabled={!canWrite}
                        onChange={(event) =>
                          updateRow(row.id, { active: event.target.checked })
                        }
                        aria-label={`Active ${row.name}`}
                        className="size-4 accent-primary"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center justify-center gap-1.5">
                        <RowActionButton
                          boxed
                          label="View Raw Material"
                          onClick={() =>
                            setDetails(buildRawMaterialDetails(row.source))
                          }
                        >
                          <ClipboardList size={15} strokeWidth={1.75} />
                        </RowActionButton>
                        {canWrite ? (
                          <RowActionButton
                            boxed
                            label="Edit"
                            onClick={() =>
                              navigate(`/inventory/raw-materials/${row.id}/edit`)
                            }
                          >
                            <Pencil size={15} strokeWidth={1.75} />
                          </RowActionButton>
                        ) : null}
                        <RowActionButton
                          boxed
                          label="View Log"
                          onClick={() => setLogRecord({ id: row.id, name: row.name })}
                        >
                          <ClipboardEyeIcon />
                        </RowActionButton>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <PaginationControls
          totalRecords={totalRecords}
          currentPage={currentPage}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </div>

      {quickAdd.host}
      <RawMaterialDetailsModal
        open={Boolean(details)}
        details={details}
        onClose={() => setDetails(null)}
      />
      <ChangeLogModal
        kind="raw-materials"
        record={logRecord}
        onClose={() => setLogRecord(null)}
      />
      <ConfirmDeleteModal
        open={pendingDelete}
        title="Delete raw materials"
        target={`${selectedIds.size} selected`}
        message={`${selectedIds.size} selected raw material${selectedIds.size === 1 ? '' : 's'} will be removed from the stock ledger.`}
        consequences={[
          'They stop appearing when you raise production, purchase or wastage entries.',
        ]}
        confirmLabel="Delete"
        onConfirm={() => void confirmDeleteSelected()}
        onClose={() => setPendingDelete(false)}
      />
    </InventoryPageShell>
  )
}
