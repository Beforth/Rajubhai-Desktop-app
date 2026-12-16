import { useCallback, useEffect, useRef, useState } from 'react'

import { showToast } from '../../utils/toast'
import { downloadCsv } from '../../utils/exportCsv'
import { ChevronDown, FileText } from 'lucide-react'
import { InventoryPageShell } from '../../components/layout/InventoryPageShell'
import { SearchableSelect } from '../../components/inventory/SearchableSelect'
import { OutlineButton } from '../../components/menu/MenuActionButtons'
import { ReportTable } from '../../components/inventory/ReportTable'
import { useAuth } from '../../auth/AuthContext'
import { getFoodCostingApi } from '../../services/inventoryService'
import { useReport } from '../../utils/useReport'

const todayIso = () => new Date().toISOString().slice(0, 10)

const HEADERS = [
  'Date',
  'Menu Item',
  'Category',
  'Order Type',
  'Qty Sold',
  'Cost (₹)',
]

function ExportMenu({ onExportAll }: { onExportAll: () => void }) {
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

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line bg-card px-3 text-sm font-medium text-ink hover:bg-page"
      >
        <FileText size={15} className="text-muted" />
        Export
        <ChevronDown size={14} className="text-muted" />
      </button>
      {open ? (
        <ul className="absolute right-0 z-40 mt-1.5 min-w-[180px] overflow-hidden rounded-md border border-line bg-card py-1 shadow-lg">
          <li>
            <button
              type="button"
              onClick={() => {
                onExportAll()
                setOpen(false)
              }}
              className="w-full px-3 py-2 text-left text-sm text-ink hover:bg-page"
            >
              Export All
            </button>
          </li>
        </ul>
      ) : null}
    </div>
  )
}

export default function FoodCostingReport() {
  const { encryptedOutletId } = useAuth()
  const [menuItem, setMenuItem] = useState('')
  const [category, setCategory] = useState('All')
  const [orderType, setOrderType] = useState('All')
  const [fromDate, setFromDate] = useState(todayIso)
  const [toDate, setToDate] = useState(todayIso)
  const [period, setPeriod] = useState(() => ({
    date_from: todayIso(),
    date_to: todayIso(),
  }))

  const load = useCallback(
    () =>
      encryptedOutletId
        ? getFoodCostingApi(encryptedOutletId, period)
        : null,
    [encryptedOutletId, period],
  )
  const { data, loading } = useReport(load)
  const all = data ?? []
  const options = (values: string[]) => ['All', ...new Set(values)]
  const rows = all
    .filter(
      (row) =>
        row.menu_name.toLowerCase().includes(menuItem.trim().toLowerCase()) &&
        (category === 'All' ||
          (row.category_name || 'No Category') === category) &&
        (orderType === 'All' || row.order_type === orderType),
    )
    .map((row) => [
      row.date,
      row.menu_name,
      row.category_name || 'No Category',
      row.order_type,
      row.qty,
      row.cost,
    ])

  function handleClear() {
    setMenuItem('')
    setCategory('All')
    setOrderType('All')
    setFromDate(todayIso())
    setToDate(todayIso())
    setPeriod({ date_from: todayIso(), date_to: todayIso() })
  }

  function exportAll() {
    downloadCsv(`food-costing-${todayIso()}.csv`, HEADERS, rows)
    showToast(`Exported ${rows.length} rows`)
  }

  return (
    <InventoryPageShell activeItem="other-reports">

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-bold text-ink">Food Costing Report</h1>
        <div className="flex flex-wrap items-center gap-2">
          <ExportMenu onExportAll={exportAll} />
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-3 rounded-xl border border-line bg-card p-4">
        <div className="min-w-[150px] flex-1">
          <label className="mb-1.5 block text-sm font-medium text-ink">
            Menu Item
          </label>
          <input
            type="text"
            value={menuItem}
            onChange={(event) => setMenuItem(event.target.value)}
            className="h-10 w-full rounded-md border border-line bg-card px-3 text-sm outline-none focus:border-primary"
          />
        </div>
        <div className="min-w-[150px]">
          <SearchableSelect
            label="Category"
            value={category}
            options={options(all.map((row) => row.category_name || 'No Category'))}
            placeholder="All"
            searchPlaceholder="Search"
            includePlaceholderOption={false}
            onChange={setCategory}
          />
        </div>
        <div className="min-w-[150px]">
          <SearchableSelect
            label="Order Type"
            value={orderType}
            options={options(all.map((row) => row.order_type))}
            placeholder="All"
            searchPlaceholder="Search"
            includePlaceholderOption={false}
            onChange={setOrderType}
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-ink">
            From Date
          </label>
          <input
            type="date"
            value={fromDate}
            onChange={(event) => setFromDate(event.target.value)}
            className="h-10 rounded-md border border-line bg-card px-2.5 text-sm outline-none focus:border-primary"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-ink">
            To Date
          </label>
          <input
            type="date"
            value={toDate}
            onChange={(event) => setToDate(event.target.value)}
            className="h-10 rounded-md border border-line bg-card px-2.5 text-sm outline-none focus:border-primary"
          />
        </div>
        <OutlineButton
          onClick={() => setPeriod({ date_from: fromDate, date_to: toDate })}
        >
          Search
        </OutlineButton>
        <OutlineButton variant="gray" onClick={handleClear}>
          Clear
        </OutlineButton>
      </div>

      <ReportTable
        headers={HEADERS}
        rows={rows}
        emptyText={loading ? 'Loading…' : 'No Food Costing Report Found'}
      />
    </InventoryPageShell>
  )
}
