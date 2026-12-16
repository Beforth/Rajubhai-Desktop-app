import { useCallback, useState } from 'react'

import { InventoryPageShell } from '../../components/layout/InventoryPageShell'
import { ReportTable } from '../../components/inventory/ReportTable'
import {
  OutlineButton,
  PrimaryButton,
} from '../../components/menu/MenuActionButtons'
import { useAuth } from '../../auth/AuthContext'
import { getSemiFinishedCostingApi } from '../../services/inventoryService'
import { downloadCsv } from '../../utils/exportCsv'
import { showToast } from '../../utils/toast'
import { useReport } from '../../utils/useReport'

const HEADERS = [
  'Production Name',
  'Output Item',
  'Output Qty',
  'Unit',
  'Total Cost (₹)',
  'Cost Per Unit (₹)',
]

export default function SemiFinishedFoodCostingReport() {
  const { encryptedOutletId } = useAuth()
  const [productionName, setProductionName] = useState('')
  const [search, setSearch] = useState('')

  const load = useCallback(
    () =>
      encryptedOutletId
        ? getSemiFinishedCostingApi(encryptedOutletId, search)
        : null,
    [encryptedOutletId, search],
  )
  const { data, loading } = useReport(load)
  const rows = (data ?? []).map((row) => [
    row.production_name,
    row.output_name,
    row.output_qty,
    row.unit_name,
    row.total_cost,
    row.unit_cost,
  ])

  function handleClear() {
    setProductionName('')
    setSearch('')
  }

  function exportAll() {
    downloadCsv('semi-finished-food-costing.csv', HEADERS, rows)
    showToast(`Exported ${rows.length} rows`)
  }

  return (
    <InventoryPageShell activeItem="other-reports">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-bold text-ink">Semi FCR Report</h1>
        <OutlineButton disabled={rows.length === 0} onClick={exportAll}>
          Export
        </OutlineButton>
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-3 rounded-xl border border-line bg-card p-4">
        <div className="min-w-[220px] flex-1">
          <label className="mb-1.5 block text-sm font-medium text-ink">
            Production Name
          </label>
          <input
            type="text"
            value={productionName}
            onChange={(event) => setProductionName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') setSearch(productionName.trim())
            }}
            className="h-10 w-full rounded-md border border-line bg-card px-3 text-sm outline-none focus:border-primary"
          />
        </div>
        <PrimaryButton onClick={() => setSearch(productionName.trim())}>
          Search
        </PrimaryButton>
        <OutlineButton variant="gray" onClick={handleClear}>
          Clear
        </OutlineButton>
      </div>

      <ReportTable
        headers={HEADERS}
        rows={rows}
        emptyText={loading ? 'Loading…' : 'No Semi FCR Report Found'}
      />
    </InventoryPageShell>
  )
}
