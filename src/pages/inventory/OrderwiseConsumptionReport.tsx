import { useCallback, useEffect, useRef, useState } from 'react'

import { showToast } from '../../utils/toast'
import { downloadCsv } from '../../utils/exportCsv'
import { ChevronDown, Clock, Download, Search } from 'lucide-react'
import { InventoryPageShell } from '../../components/layout/InventoryPageShell'
import { ReportTable } from '../../components/inventory/ReportTable'
import {
  OutlineButton,
  PrimaryButton,
} from '../../components/menu/MenuActionButtons'
import { useAuth } from '../../auth/AuthContext'
import { getOrderwiseConsumptionApi } from '../../services/inventoryService'
import { useReport } from '../../utils/useReport'

const ORDER_TYPE_OPTIONS = ['Orders', 'Production Execution']

const todayIso = () => new Date().toISOString().slice(0, 10)

function ExportMenu({
  disabled,
  onExportAll,
}: {
  disabled?: boolean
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
        disabled={disabled}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line bg-card px-3 text-sm font-medium text-ink hover:bg-page disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Download size={15} className="text-muted" />
        Export
        <ChevronDown size={14} className="text-muted" />
      </button>
      {open ? (
        <ul className="absolute right-0 z-40 mt-1.5 min-w-[140px] overflow-hidden rounded-md border border-line bg-card py-1 shadow-lg">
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

export default function OrderwiseConsumptionReport() {
  const { encryptedOutletId } = useAuth()
  const [orderNumber, setOrderNumber] = useState('')
  const [fromDate, setFromDate] = useState(todayIso)
  const [toDate, setToDate] = useState(todayIso)
  const [orderType, setOrderType] = useState('Orders')
  const [applied, setApplied] = useState({
    search: '',
    fromDate: todayIso(),
    toDate: todayIso(),
    orderType: 'Orders',
  })
  const load = useCallback(
    () =>
      encryptedOutletId
        ? getOrderwiseConsumptionApi(encryptedOutletId, {
            source: applied.orderType === 'Orders' ? 'orders' : 'production',
            search: applied.search,
            date_from: applied.fromDate,
            date_to: applied.toDate,
          })
        : null,
    [encryptedOutletId, applied],
  )
  const { data, loading } = useReport(load)
  const rows = (data ?? []).map((row) => [
    row.reference,
    row.date,
    row.raw_material_name,
    row.qty,
    row.unit_name,
  ])

  const searchLabel =
    orderType === 'Orders' ? 'Search order number…' : 'Search production run…'

  function handleSearch() {
    setApplied({ search: orderNumber.trim(), fromDate, toDate, orderType })
  }

  function handleClear() {
    setOrderNumber('')
    setFromDate(todayIso())
    setToDate(todayIso())
    setOrderType('Orders')
    setApplied({
      search: '',
      fromDate: todayIso(),
      toDate: todayIso(),
      orderType: 'Orders',
    })
  }

  function exportAll() {
    downloadCsv(
      `orderwise-consumption-all-${todayIso()}.csv`,
      ['Reference', 'Date', 'Raw Material', 'Consumption Qty', 'Unit'],
      rows,
    )
    showToast(`Exported ${rows.length} rows`)
  }

  return (
    <InventoryPageShell activeItem="orderwise-consumption">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-ink">Orderwise Consumption</h1>
          <p className="mt-1 text-sm text-muted">
            Which raw materials each {applied.orderType === 'Orders' ? 'order' : 'production run'} used
            {' '}for{' '}
            <span className="font-medium text-ink">
              {applied.fromDate === applied.toDate
                ? applied.fromDate
                : `${applied.fromDate} → ${applied.toDate}`}
            </span>
            .
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled
            className="inline-flex h-9 cursor-not-allowed items-center gap-1.5 rounded-md border border-line bg-page px-3 text-sm font-medium text-muted"
          >
            <Clock size={15} />
            In Queue Orders
          </button>
          <ExportMenu disabled={rows.length === 0} onExportAll={exportAll} />
        </div>
      </div>

      <div className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border border-line bg-card p-4">
        <div>
          <span className="mb-1.5 block text-sm font-medium text-ink">
            Order Type
          </span>
          <div className="inline-flex h-10 rounded-md border border-line bg-page p-0.5">
            {ORDER_TYPE_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setOrderType(option)}
                aria-pressed={orderType === option}
                className={`rounded px-3 text-sm font-medium transition ${
                  orderType === option
                    ? 'bg-card text-primary shadow-sm'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {option}
              </button>
            ))}
          </div>
        </div>
        <div className="min-w-[200px] flex-1">
          <label className="mb-1.5 block text-sm font-medium text-ink">
            {orderType === 'Orders' ? 'Order Number' : 'Run Number'}
          </label>
          <div className="relative">
            <Search
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
            />
            <input
              type="text"
              value={orderNumber}
              onChange={(event) => setOrderNumber(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') handleSearch()
              }}
              placeholder={searchLabel}
              className="h-10 w-full rounded-md border border-line bg-card pl-9 pr-3 text-sm outline-none focus:border-primary"
            />
          </div>
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-ink">
            Period
          </label>
          <div className="flex h-10 items-center gap-2 rounded-md border border-line bg-card px-2.5 focus-within:border-primary">
            <input
              type="date"
              value={fromDate}
              max={toDate}
              aria-label="From date"
              onChange={(event) => setFromDate(event.target.value)}
              className="bg-transparent text-sm outline-none"
            />
            <span className="text-muted">→</span>
            <input
              type="date"
              value={toDate}
              min={fromDate}
              aria-label="To date"
              onChange={(event) => setToDate(event.target.value)}
              className="bg-transparent text-sm outline-none"
            />
          </div>
        </div>
        <PrimaryButton onClick={handleSearch}>Search</PrimaryButton>
        <OutlineButton variant="gray" onClick={handleClear}>
          Clear
        </OutlineButton>
      </div>

      <ReportTable
        headers={[
          applied.orderType === 'Orders' ? 'Order' : 'Run',
          'Date',
          'Raw Material',
          'Consumed',
          'Unit',
        ]}
        rows={rows}
        emptyText={loading ? 'Loading…' : 'No consumption records found'}
      />
    </InventoryPageShell>
  )
}
