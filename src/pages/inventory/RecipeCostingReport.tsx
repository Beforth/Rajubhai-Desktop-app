import { useCallback, useEffect, useRef, useState } from 'react'

import { showToast } from '../../utils/toast'
import { downloadCsv } from '../../utils/exportCsv'
import { Calculator, ChevronDown, Download, X } from 'lucide-react'
import { InventoryPageShell } from '../../components/layout/InventoryPageShell'
import { SearchableSelect } from '../../components/inventory/SearchableSelect'
import { RecipeCostingCalculationDrawer } from '../../components/inventory/RecipeCostingCalculationDrawer'
import { useAuth } from '../../auth/AuthContext'
import { ApiError } from '../../services/apiClient'
import {
  INV_REPORT_PERMISSION,
  listRecipeCostingReportApi,
} from '../../services/inventoryService'

const CALCULATE_FROM_OPTIONS = [
  'Latest average purchase price',
  'Last purchase price',
  "Raw material master's purchasing price",
]

const PRICE_BASIS: Record<string, 'latest_avg' | 'last' | 'master'> = {
  'Latest average purchase price': 'latest_avg',
  'Last purchase price': 'last',
  "Raw material master's purchasing price": 'master',
}

interface RecipeRow {
  id: string
  menuName: string
  recipeCosting: string
  sellingPrice: string
  margin: string
  materials: { name: string; qty: string; unit: string; price: string }[]
}

const RECIPE_HEADERS = [
  'Menu Name',
  'Recipe Costing (₹)',
  'Selling Price (₹)',
  'Margin (%)',
  'Calculation',
]

const marginNum = (value: string) => {
  const n = parseFloat(value)
  return Number.isFinite(n) ? n : 0
}

function exportRows(rows: RecipeRow[], suffix: 'page' | 'all') {
  downloadCsv(
    `recipe-costing-report-${suffix}-${new Date().toISOString().slice(0, 10)}.csv`,
    RECIPE_HEADERS,
    rows.map((row) => [
      row.menuName,
      row.recipeCosting,
      row.sellingPrice,
      row.margin,
      '',
    ]),
  )
  showToast(`Exported ${rows.length} rows`)
}

function ExportMenu({
  onExportPage,
  onExportAll,
}: {
  onExportPage?: () => void
  onExportAll?: () => void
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

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-3 text-sm font-medium text-white hover:bg-primary-hover"
      >
        <Download size={15} />
        Export
        <ChevronDown size={14} />
      </button>
      {open ? (
        <ul className="absolute right-0 z-40 mt-1.5 min-w-[180px] overflow-hidden rounded-md border border-line bg-card py-1 shadow-lg">
          <li>
            <button
              type="button"
              onClick={() => {
                onExportPage?.()
                setOpen(false)
              }}
              className="w-full px-3 py-2 text-left text-sm text-ink hover:bg-page"
            >
              Export Current Page
            </button>
          </li>
          <li>
            <button
              type="button"
              onClick={() => {
                onExportAll?.()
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

export default function RecipeCostingReport() {
  const [menuName, setMenuName] = useState('All')
  const [calculateFrom, setCalculateFrom] = useState(
    'Latest average purchase price',
  )
  const [applied, setApplied] = useState({
    menuName: 'All',
    calculateFrom: 'Latest average purchase price',
  })
  const [selectedRow, setSelectedRow] = useState<RecipeRow | null>(null)

  const { encryptedOutletId, hasPermission } = useAuth()
  const canRead = hasPermission(INV_REPORT_PERMISSION)
  const [rows, setRows] = useState<RecipeRow[]>([])
  const [menuNames, setMenuNames] = useState<string[]>([])
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    if (!encryptedOutletId || !canRead) return
    setLoading(true)
    try {
      const data = await listRecipeCostingReportApi(encryptedOutletId, {
        search: applied.menuName === 'All' ? undefined : applied.menuName,
        priceBasis: PRICE_BASIS[applied.calculateFrom] ?? 'latest_avg',
      })
      setRows(
        data.map((row) => ({
          id: row.menu_item_id,
          menuName: row.menu_name,
          recipeCosting: row.recipe_costing,
          sellingPrice: row.selling_price,
          margin: row.margin,
          materials: row.materials,
        })),
      )
      if (applied.menuName === 'All') {
        setMenuNames(data.map((row) => row.menu_name))
      }
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Unable to load recipe costing',
      )
    } finally {
      setLoading(false)
    }
  }, [encryptedOutletId, canRead, applied])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <InventoryPageShell activeItem="other-reports">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-ink">Recipe Costing Report</h1>
          <p className="mt-0.5 text-sm text-muted">
            Costed from{' '}
            <span className="font-medium text-ink">
              {applied.calculateFrom.toLowerCase()}
            </span>
            {applied.menuName === 'All' ? '' : ` · ${applied.menuName}`}
          </p>
        </div>
        <ExportMenu
          onExportPage={() => exportRows(rows, 'page')}
          onExportAll={() => exportRows(rows, 'all')}
        />
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-line bg-card p-2">
        <div className="min-w-[200px] flex-1">
          <SearchableSelect
            label=""
            value={menuName}
            options={['All', ...menuNames]}
            placeholder="All menus"
            searchPlaceholder="Search"
            includePlaceholderOption={false}
            onChange={setMenuName}
          />
        </div>
        <div className="min-w-[260px] flex-[1.4]">
          <SearchableSelect
            label=""
            value={calculateFrom}
            options={CALCULATE_FROM_OPTIONS}
            placeholder="Latest average purchase price"
            searchPlaceholder="Search"
            includePlaceholderOption={false}
            onChange={setCalculateFrom}
          />
        </div>
        <button
          type="button"
          onClick={() => setApplied({ menuName, calculateFrom })}
          className="h-9 rounded-md bg-ink px-4 text-sm font-medium text-card hover:opacity-90"
        >
          Apply
        </button>
        <button
          type="button"
          onClick={() => {
            setMenuName('All')
            setCalculateFrom('Latest average purchase price')
            setApplied({
              menuName: 'All',
              calculateFrom: 'Latest average purchase price',
            })
          }}
          className="inline-flex h-9 items-center gap-1 rounded-md px-2.5 text-sm font-medium text-muted hover:bg-page hover:text-ink"
        >
          <X size={14} />
          Reset
        </button>
      </div>

      <div className="overflow-hidden rounded-lg border border-line bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-page text-xs uppercase tracking-wide text-muted">
                <th className="px-4 py-2.5 font-semibold">Menu Name</th>
                <th className="px-3 py-2.5 text-right font-semibold">
                  Recipe Cost (₹)
                </th>
                <th className="px-3 py-2.5 text-right font-semibold">
                  Selling Price (₹)
                </th>
                <th className="px-3 py-2.5 text-right font-semibold">Margin</th>
                <th className="px-4 py-2.5 text-right font-semibold">
                  Calculation
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-3 py-14 text-center text-sm text-muted"
                  >
                    {loading ? 'Loading recipes…' : 'No recipes found'}
                  </td>
                </tr>
              ) : null}
              {rows.map((row) => {
                const negative = marginNum(row.margin) < 0
                return (
                  <tr
                    key={row.id}
                    className={`border-b border-line last:border-b-0 hover:bg-page/60 ${
                      selectedRow?.id === row.id ? 'bg-primary/5' : ''
                    }`}
                  >
                    <td className="px-4 py-2.5 font-medium text-ink">
                      {row.menuName}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-ink">
                      {row.recipeCosting}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-ink">
                      {row.sellingPrice}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${
                          negative
                            ? 'bg-danger/10 text-danger'
                            : 'bg-success/10 text-success'
                        }`}
                      >
                        {row.margin}%
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedRow(row)}
                        aria-label={`Calculate ${row.menuName}`}
                        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-card px-2.5 text-xs font-medium text-primary hover:bg-primary/5"
                      >
                        <Calculator size={14} />
                        View
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className="border-t border-line bg-page px-4 py-2.5 text-sm text-muted">
          {rows.length.toLocaleString('en-IN')}{' '}
          {rows.length === 1 ? 'recipe' : 'recipes'}
        </div>
      </div>

      <RecipeCostingCalculationDrawer
        open={Boolean(selectedRow)}
        onClose={() => setSelectedRow(null)}
        menuName={selectedRow?.menuName ?? ''}
        sellingPrice={selectedRow?.sellingPrice ?? '0.000'}
        recipeCosting={selectedRow?.recipeCosting ?? '0.000'}
        margin={selectedRow?.margin ?? '0.000'}
        materials={selectedRow?.materials ?? []}
      />
    </InventoryPageShell>
  )
}
