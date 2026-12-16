import { useEffect, useMemo, useState } from 'react'

import { showToast } from '../../utils/toast'
import { useParams } from 'react-router-dom'
import { useNavigate } from '../../utils/inventoryRouter'
import { Box, FilePenLine, Plus, Trash2 } from 'lucide-react'
import { InventoryPageShell } from '../../components/layout/InventoryPageShell'
import { SearchableSelect } from '../../components/inventory/SearchableSelect'
import {
  DraftRecoveryBanner,
  getInsufficientStockMaterial,
  StockAvailabilityButton,
  StockShortfallNote,
  useInventoryFormDraft,
} from '../../components/inventory/InventoryStockAssist'
import {
  prependById,
  useInventoryQuickAdd,
} from '../../components/inventory/InventoryQuickAdd'
import { SelectRecordAlert } from '../../components/menu/SelectRecordAlert'
import {
  OutlineButton,
  PrimaryButton,
} from '../../components/menu/MenuActionButtons'
import { useAuth } from '../../auth/AuthContext'
import { useInventoryMasters } from '../../state/InventoryMastersContext'
import { ApiError } from '../../services/apiClient'
import {
  INV_WASTAGE_WRITE_PERMISSION,
  createWastageApi,
  getWastageApi,
  listAllRawMaterialsApi,
  listRecipeMenuItemsApi,
  updateWastageApi,
  type MenuItemRef,
  type RawMaterial,
} from '../../services/inventoryService'

interface LineItem {
  id: string
  selected: boolean
  rawMaterial: string
  qty: string
  unit: string
  avgPurchasePrice: string
  amount: string
  note: string
}

const WASTAGE_BY_AREA = [
  'Standard recipe',
  'Standard & Home Delivery',
  'Standard & Zomato',
  'Standard & Swiggy',
  'Standard & Parcel',
  'Standard & Home Website',
]

function emptyLine(): LineItem {
  return {
    id: `line-${Date.now()}-${Math.random()}`,
    selected: false,
    rawMaterial: '',
    qty: '',
    unit: '',
    avgPurchasePrice: '',
    amount: '',
    note: '',
  }
}

function toNumber(value: string) {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

function formatAmount(value: number) {
  return value.toFixed(3)
}

export default function AddWastage() {
  const navigate = useNavigate()
  const { id } = useParams()
  const { encryptedOutletId, hasPermission } = useAuth()
  const canWrite = hasPermission(INV_WASTAGE_WRITE_PERMISSION)
  const isEdit = Boolean(id)
  const { units, loadMasters } = useInventoryMasters()
  const [wastageFor, setWastageFor] = useState<'raw-material' | 'item'>(
    'raw-material',
  )
  const [wastageDate, setWastageDate] = useState(
    () => new Date().toISOString().slice(0, 10),
  )
  const [wastageByArea, setWastageByArea] = useState('Standard recipe')
  const [lines, setLines] = useState<LineItem[]>([emptyLine()])
  const isItemMode = wastageFor === 'item'
  const [error, setError] = useState('')
  const [noteLineId, setNoteLineId] = useState<string | null>(null)
  const [noteDraft, setNoteDraft] = useState('')
  const [alertMessage, setAlertMessage] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [rawMaterials, setRawMaterials] = useState<RawMaterial[]>([])
  const [menuItems, setMenuItems] = useState<MenuItemRef[]>([])
  const quickAdd = useInventoryQuickAdd({
    onRawMaterialCreated: (row) =>
      setRawMaterials((prev) => prependById(prev, row)),
  })
  const draft = useInventoryFormDraft(
    `rajubhai.inventory.wastage.${encryptedOutletId ?? 'unknown'}.${id ?? 'new'}`,
    { wastageFor, wastageDate, wastageByArea, lines },
    (saved) => {
      setWastageFor(saved.wastageFor)
      setWastageDate(saved.wastageDate)
      setWastageByArea(saved.wastageByArea)
      setLines(saved.lines)
    },
  )

  useEffect(() => {
    void loadMasters()
  }, [loadMasters])

  useEffect(() => {
    if (!encryptedOutletId) return
    void listAllRawMaterialsApi(encryptedOutletId)
      .then(setRawMaterials)
      .catch((err) => {
        setRawMaterials([])
        showToast(
          err instanceof ApiError
            ? err.message
            : 'Unable to load raw materials',
        )
      })
    void listRecipeMenuItemsApi(encryptedOutletId)
      .then(setMenuItems)
      .catch(() => setMenuItems([]))
  }, [encryptedOutletId])

  useEffect(() => {
    if (!id || !encryptedOutletId) return
    getWastageApi(encryptedOutletId, id)
      .then((row) => {
        setWastageFor(row.wastage_for === 'item' ? 'item' : 'raw-material')
        setWastageDate(row.wastage_date)
        setWastageByArea(row.wastage_by_area || 'Standard recipe')
        setLines(
          row.lines.length
            ? row.lines.map((line) => ({
                id: `line-${line.raw_material_id || line.item_id}-${Math.random()}`,
                selected: false,
                rawMaterial: line.item_name || line.raw_material_name || '',
                qty: line.qty,
                unit: line.unit_name || '',
                avgPurchasePrice: line.avg_purchase_price,
                amount: line.amount,
                note: line.note,
              }))
            : [emptyLine()],
        )
      })
      .catch((err) => {
        showToast(
          err instanceof ApiError ? err.message : 'Unable to load wastage',
        )
      })
  }, [id, encryptedOutletId])

  const catalogNames = isItemMode
    ? menuItems.map((row) => row.name)
    : rawMaterials.map((row) => row.name)
  const unitNames = units.filter((row) => row.is_active).map((row) => row.name)
  const materialLabel = isItemMode ? 'Item' : 'Raw Material'

  const allSelected = lines.length > 0 && lines.every((line) => line.selected)
  const noteLine = lines.find((line) => line.id === noteLineId)
  const hasSelection = lines.some((line) => line.selected)

  const totalAmount = useMemo(
    () =>
      lines.reduce((sum, line) => {
        const amount =
          toNumber(line.amount) ||
          toNumber(line.qty) * toNumber(line.avgPurchasePrice)
        return sum + amount
      }, 0),
    [lines],
  )

  function updateLine(id: string, patch: Partial<LineItem>) {
    setLines((prev) =>
      prev.map((line) => {
        if (line.id !== id) return line
        const next = { ...line, ...patch }
        if ('qty' in patch || 'avgPurchasePrice' in patch) {
          const qty = toNumber(next.qty)
          const price = toNumber(next.avgPurchasePrice)
          if (qty > 0 && price > 0) {
            next.amount = formatAmount(qty * price)
          }
        }
        return next
      }),
    )
  }

  function toggleAll(checked: boolean) {
    setLines((prev) => prev.map((line) => ({ ...line, selected: checked })))
  }

  function removeSelectedLines() {
    if (!hasSelection) {
      showToast('Select at least one row to remove')
      return
    }
    const remaining = lines.filter((line) => !line.selected)
    setLines(remaining.length > 0 ? remaining : [emptyLine()])
  }

  function handleWastageForChange(next: 'raw-material' | 'item') {
    setWastageFor(next)
    setLines([emptyLine()])
    setNoteLineId(null)
  }

  async function handleSave() {
    if (!canWrite || !encryptedOutletId) return
    if (!wastageDate) {
      setError('Date is required')
      return
    }
    const validLines = lines.filter((line) => {
      if (!line.rawMaterial || toNumber(line.qty) <= 0) return false
      if (isItemMode) return true
      return Boolean(line.unit)
    })
    if (validLines.length === 0) {
      setError(
        isItemMode
          ? 'Add at least one item with quantity'
          : 'Add at least one raw material with quantity and unit',
      )
      return
    }
    let payloadLines
    try {
      payloadLines = validLines.map((line) => {
        if (isItemMode) {
          const item = menuItems.find((row) => row.name === line.rawMaterial)
          if (!item) throw new Error('Select a saved menu item')
          return {
            item_id: item.id,
            qty: line.qty,
            note: line.note,
          }
        }
        const raw = rawMaterials.find((row) => row.name === line.rawMaterial)
        const unit = units.find((row) => row.name === line.unit)
        if (!raw || !unit) {
          throw new Error('Select a saved raw material and unit')
        }
        return {
          raw_material_id: raw.id,
          qty: line.qty,
          unit_id: unit.id,
          avg_purchase_price: line.avgPurchasePrice || '0',
          amount:
            line.amount ||
            String(toNumber(line.qty) * toNumber(line.avgPurchasePrice)),
          note: line.note,
        }
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save wastage')
      return
    }
    setError('')
    setSaving(true)
    try {
      const payload = {
        wastage_for: isItemMode ? 'item' : 'raw_material',
        wastage_date: wastageDate,
        wastage_by_area: isItemMode ? wastageByArea : '',
        total_amount: String(totalAmount),
        lines: payloadLines,
      }
      if (isEdit && id) await updateWastageApi(encryptedOutletId, id, payload)
      else await createWastageApi(encryptedOutletId, payload)
      draft.clearDraft()
      showToast(isEdit ? 'Wastage updated' : 'Wastage saved')
      navigate('/inventory/wastage')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to save wastage')
    } finally {
      setSaving(false)
    }
  }

  return (
    <InventoryPageShell activeItem="wastage">
      <DraftRecoveryBanner
        visible={draft.hasDraft}
        onRestore={draft.restoreDraft}
        onDiscard={draft.discardDraft}
      />
      <div className="mb-4">
        <h1 className="text-lg font-bold text-ink">
          {isEdit ? 'Edit Wastage Details' : 'Add Wastage Details'}
        </h1>
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-6 rounded-xl border border-line bg-card p-4">
        <div>
          <p className="mb-2 text-sm font-medium text-ink">Wastage for</p>
          <div className="flex flex-wrap gap-4">
            {(
              [
                { value: 'raw-material', label: 'Raw Material' },
                { value: 'item', label: 'Item' },
              ] as const
            ).map((option) => (
              <label
                key={option.value}
                className="inline-flex cursor-pointer items-center gap-2 text-sm text-ink"
              >
                <input
                  type="radio"
                  name="wastage-for"
                  checked={wastageFor === option.value}
                  onChange={() => handleWastageForChange(option.value)}
                  className="size-4 accent-primary"
                />
                {option.label}
              </label>
            ))}
          </div>
        </div>
        <div className="min-w-[200px]">
          <label className="mb-1.5 block text-sm font-medium text-ink">
            Date <span className="text-primary">*</span>
          </label>
          <input
            type="date"
            value={wastageDate}
            onChange={(event) => setWastageDate(event.target.value)}
            className="h-10 w-full rounded-md border border-line bg-card px-3 text-sm outline-none focus:border-primary"
          />
        </div>
        {isItemMode ? (
          <div className="min-w-[240px]">
            <SearchableSelect
              label="Wastage by area"
              value={wastageByArea}
              options={WASTAGE_BY_AREA}
              placeholder="Select area"
              searchPlaceholder="Search"
              includePlaceholderOption={false}
              onChange={setWastageByArea}
            />
          </div>
        ) : null}
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-end gap-2">
        <OutlineButton onClick={() => setLines((prev) => [...prev, emptyLine()])}>
          <Plus size={15} />
          Add New
        </OutlineButton>
        <OutlineButton variant="gray" onClick={removeSelectedLines}>
          Remove
        </OutlineButton>
      </div>

      <div className="overflow-x-auto rounded-xl border border-line bg-card [&:has([aria-expanded=true])]:overflow-visible">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-line bg-page text-xs font-semibold text-muted">
            <tr>
              <th className="px-3 py-3">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={(event) => toggleAll(event.target.checked)}
                  className="size-4 accent-primary"
                  aria-label="Select all rows"
                />
              </th>
              <th className="px-3 py-3">
                {materialLabel} <span className="text-primary">*</span>
              </th>
              <th className="px-3 py-3">
                Quantity <span className="text-primary">*</span>
              </th>
              {!isItemMode ? (
                <>
                  <th className="px-3 py-3">
                    Unit <span className="text-primary">*</span>
                  </th>
                  <th className="px-3 py-3">Average Purchase Price</th>
                  <th className="px-3 py-3">Amount</th>
                  <th className="px-3 py-3">Action</th>
                </>
              ) : (
                <th className="px-3 py-3">Description</th>
              )}
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr
                key={line.id}
                className={`border-b border-line align-top last:border-b-0 ${
                  getInsufficientStockMaterial(error) === line.rawMaterial
                    ? 'bg-red-50 outline outline-1 outline-red-200'
                    : ''
                }`}
              >
                <td className="px-3 py-2.5">
                  <input
                    type="checkbox"
                    checked={line.selected}
                    onChange={(event) =>
                      updateLine(line.id, { selected: event.target.checked })
                    }
                    className="mt-2.5 size-4 accent-primary"
                    aria-label="Select row"
                  />
                </td>
                <td className="min-w-[200px] px-3 py-2.5 relative z-0 [&:has([aria-expanded=true])]:z-30">
                  <SearchableSelect
                    value={line.rawMaterial}
                    options={catalogNames}
                    placeholder={`Select ${materialLabel}`}
                    searchPlaceholder="Search..."
                    compact
                    dropdownPlacement="auto"
                    onChange={(value) => {
                      if (isItemMode) {
                        updateLine(line.id, { rawMaterial: value })
                        return
                      }
                      const material = rawMaterials.find((m) => m.name === value)
                      updateLine(line.id, {
                        rawMaterial: value,
                        unit: material?.consumption_unit.name ?? line.unit,
                        avgPurchasePrice:
                          material?.purchase_price ?? line.avgPurchasePrice,
                        amount:
                          material && toNumber(line.qty) > 0
                            ? formatAmount(
                                toNumber(line.qty) *
                                  toNumber(material.purchase_price),
                              )
                            : line.amount,
                      })
                    }}
                    onAddNew={
                      isItemMode
                        ? undefined
                        : quickAdd.handler('raw-material', (row) =>
                            updateLine(line.id, {
                              rawMaterial: row.name,
                              unit: row.consumption_unit.name,
                              avgPurchasePrice: row.purchase_price,
                            }),
                          )
                    }
                  />
                  {!isItemMode && encryptedOutletId ? (
                    <StockAvailabilityButton
                      outletId={encryptedOutletId}
                      material={rawMaterials.find(
                        (row) => row.name === line.rawMaterial,
                      )}
                    />
                  ) : null}
                  {!isItemMode &&
                  getInsufficientStockMaterial(error) === line.rawMaterial ? (
                    <StockShortfallNote
                      available={
                        rawMaterials.find(
                          (row) => row.name === line.rawMaterial,
                        )?.stock_qty ?? '0'
                      }
                      availableUnit={
                        rawMaterials.find(
                          (row) => row.name === line.rawMaterial,
                        )?.consumption_unit.name
                      }
                      required={line.qty || '0'}
                      requiredUnit={line.unit}
                    />
                  ) : null}
                </td>
                <td className="px-3 py-2.5">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={line.qty}
                    onChange={(event) =>
                      updateLine(line.id, { qty: event.target.value })
                    }
                    placeholder="Quantity"
                    className="h-9 w-28 rounded-md border border-line px-2 text-sm outline-none focus:border-primary"
                  />
                </td>
                {!isItemMode ? (
                  <>
                    <td className="min-w-[140px] px-3 py-2.5 relative z-0 [&:has([aria-expanded=true])]:z-30">
                      <SearchableSelect
                        value={line.unit}
                        options={unitNames}
                        placeholder="Select Unit"
                        searchPlaceholder="Search unit..."
                        compact
                        onChange={(value) =>
                          updateLine(line.id, { unit: value })
                        }
                      />
                    </td>
                    <td className="px-3 py-2.5">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={line.avgPurchasePrice}
                        onChange={(event) =>
                          updateLine(line.id, {
                            avgPurchasePrice: event.target.value,
                          })
                        }
                        placeholder="Avg. Purchase Price"
                        className="h-9 w-36 rounded-md border border-line px-2 text-sm outline-none focus:border-primary"
                      />
                    </td>
                    <td className="px-3 py-2.5">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={line.amount}
                        onChange={(event) =>
                          updateLine(line.id, { amount: event.target.value })
                        }
                        placeholder="Amount"
                        className="h-9 w-28 rounded-md border border-line px-2 text-sm outline-none focus:border-primary"
                      />
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex h-9 items-center gap-1.5">
                        <button
                          type="button"
                          aria-label="Select batch"
                          data-tooltip="Select batch"
                          onClick={() => {
                            if (!line.rawMaterial.trim()) {
                              setAlertMessage(
                                'Kindly ensure that Raw Material selected before selecting a batch.',
                              )
                              return
                            }
                            showToast(`Select batch for ${line.rawMaterial}`)
                          }}
                          className="inline-flex size-8 items-center justify-center rounded-md border border-line bg-page text-ink hover:bg-line/40"
                        >
                          <Box size={15} strokeWidth={1.75} />
                        </button>
                        <button
                          type="button"
                          aria-label="Add description"
                          data-tooltip="Add description"
                          onClick={() => {
                            setNoteDraft(line.note)
                            setNoteLineId(line.id)
                          }}
                          className={`inline-flex size-8 items-center justify-center rounded-md border border-line bg-page ${
                            line.note
                              ? 'text-primary'
                              : 'text-ink hover:bg-line/40'
                          }`}
                        >
                          <FilePenLine size={15} strokeWidth={1.75} />
                        </button>
                        <button
                          type="button"
                          aria-label="Remove row"
                          data-tooltip="Remove row"
                          onClick={() =>
                            setLines((prev) => {
                              const next = prev.filter(
                                (row) => row.id !== line.id,
                              )
                              return next.length > 0 ? next : [emptyLine()]
                            })
                          }
                          className="rounded p-1.5 text-primary hover:bg-primary/10"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </>
                ) : (
                  <td className="px-3 py-2.5">
                    <div className="flex h-9 items-center gap-1.5">
                      <button
                        type="button"
                        aria-label="Add description"
                        data-tooltip="Add description"
                        onClick={() => {
                          setNoteDraft(line.note)
                          setNoteLineId(line.id)
                        }}
                        className={`inline-flex size-8 items-center justify-center rounded-md border border-line bg-page ${
                          line.note
                            ? 'text-primary'
                            : 'text-ink hover:bg-line/40'
                        }`}
                      >
                        <FilePenLine size={15} strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        aria-label="Remove row"
                        data-tooltip="Remove row"
                        onClick={() =>
                          setLines((prev) => {
                            const next = prev.filter(
                              (row) => row.id !== line.id,
                            )
                            return next.length > 0 ? next : [emptyLine()]
                          })
                        }
                        className="rounded p-1.5 text-primary hover:bg-primary/10"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!isItemMode ? (
        <div className="mt-4 flex justify-end text-sm text-ink">
          <span>
            Total Amount: <strong>{formatAmount(totalAmount)}</strong>
          </span>
        </div>
      ) : null}

      {error ? (
        <p
          className={`mt-3 rounded-md px-3 py-2 text-xs font-medium ${
            getInsufficientStockMaterial(error)
              ? 'border border-red-200 bg-red-50 text-red-700'
              : 'text-primary'
          }`}
        >
          {error}
        </p>
      ) : null}

      <div className="mt-6 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
        <button
          type="button"
          onClick={() => navigate('/inventory/wastage')}
          className="inline-flex h-9 items-center justify-center rounded-md border border-line bg-card px-4 text-sm font-medium text-ink hover:bg-page"
        >
          Cancel
        </button>
        <PrimaryButton onClick={() => void handleSave()} disabled={saving || !canWrite}>
          {saving ? 'Saving…' : 'Save Changes'}
        </PrimaryButton>
      </div>

      {noteLine ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close description"
            className="absolute inset-0 bg-ink/40"
            onClick={() => setNoteLineId(null)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-description-title"
            className="relative z-10 w-full max-w-lg rounded-lg border border-line bg-card p-5 shadow-xl"
          >
            <h3
              id="add-description-title"
              className="sr-only"
            >
              Add Description
            </h3>
            <textarea
              value={noteDraft}
              onChange={(event) => setNoteDraft(event.target.value)}
              rows={8}
              placeholder="Add Description"
              className="w-full resize-y rounded-md border border-line px-3 py-2.5 text-sm outline-none placeholder:text-muted focus:border-primary"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNoteLineId(null)}
                className="inline-flex h-9 items-center justify-center rounded-md border border-line bg-card px-4 text-sm font-medium text-ink hover:bg-page"
              >
                Cancel
              </button>
              <PrimaryButton
                onClick={() => {
                  updateLine(noteLine.id, { note: noteDraft })
                  setNoteLineId(null)
                }}
              >
                Done
              </PrimaryButton>
            </div>
          </div>
        </div>
      ) : null}

      <SelectRecordAlert
        open={Boolean(alertMessage)}
        message={alertMessage ?? undefined}
        onClose={() => setAlertMessage(null)}
      />
      {quickAdd.host}
    </InventoryPageShell>
  )
}
