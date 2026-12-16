import { useCallback, useState } from 'react'

import { InventoryPageShell } from '../../components/layout/InventoryPageShell'
import { ReportTable } from '../../components/inventory/ReportTable'
import { SearchableSelect } from '../../components/inventory/SearchableSelect'
import {
  OutlineButton,
  PrimaryButton,
} from '../../components/menu/MenuActionButtons'
import { useAuth } from '../../auth/AuthContext'
import { getPurchaseBillPaymentsApi } from '../../services/inventoryService'
import { useReport } from '../../utils/useReport'

const FROM_OPTIONS = ['Supplier/Third Party', 'Restaurant']

const daysAgo = (days: number) =>
  new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10)

const defaults = () => ({ from: '', start: daysAgo(7), end: daysAgo(0) })

export default function PurchaseBillPayments() {
  const { encryptedOutletId } = useAuth()
  const [filters, setFilters] = useState(defaults)
  const [applied, setApplied] = useState(defaults)

  const load = useCallback(
    () =>
      encryptedOutletId
        ? getPurchaseBillPaymentsApi(encryptedOutletId, {
            source_type:
              applied.from === 'Restaurant'
                ? 'restaurant'
                : applied.from
                  ? 'supplier'
                  : '',
            date_from: applied.start,
            date_to: applied.end,
          })
        : null,
    [encryptedOutletId, applied],
  )
  const { data, loading } = useReport(load)
  const rows = (data?.rows ?? []).map((row) => [
    row.invoice_number || '—',
    row.invoice_date,
    row.party_name,
    row.total,
    row.paid,
    row.pending,
    row.payment_status,
  ])

  function handleClear() {
    setFilters(defaults())
    setApplied(defaults())
  }

  return (
    <InventoryPageShell activeItem="purchase-bill-payments">
      <div className="mb-4">
        <h1 className="text-lg font-bold text-ink">
          Bulk Purchase Bill Payments
        </h1>
        {data ? (
          <p className="mt-1 text-sm text-muted">
            Total {data.totals.total} · Paid {data.totals.paid} · Pending{' '}
            {data.totals.pending}
          </p>
        ) : null}
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-3 rounded-xl border border-line bg-card p-4">
        <div className="min-w-[220px] flex-1">
          <SearchableSelect
            label="From"
            value={filters.from}
            options={FROM_OPTIONS}
            placeholder="Select type"
            searchPlaceholder="Search"
            includePlaceholderOption
            onChange={(from) => setFilters((prev) => ({ ...prev, from }))}
          />
        </div>
        {(
          [
            ['start', 'Start Date'],
            ['end', 'End Date'],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="block">
            <span className="mb-1.5 block text-sm font-medium text-ink">
              {label}
            </span>
            <input
              type="date"
              value={filters[key]}
              onChange={(event) =>
                setFilters((prev) => ({ ...prev, [key]: event.target.value }))
              }
              className="h-10 rounded-md border border-line bg-card px-2.5 text-sm outline-none focus:border-primary"
            />
          </label>
        ))}
        <PrimaryButton onClick={() => setApplied({ ...filters })}>
          Search
        </PrimaryButton>
        <OutlineButton variant="gray" onClick={handleClear}>
          Clear
        </OutlineButton>
      </div>

      <ReportTable
        headers={[
          'Invoice No',
          'Invoice Date',
          'Party',
          'Total',
          'Paid',
          'Pending',
          'Status',
        ]}
        rows={rows}
        emptyText={
          loading ? 'Loading…' : 'Purchase Invoice Settlement Record Not Found'
        }
      />
    </InventoryPageShell>
  )
}
