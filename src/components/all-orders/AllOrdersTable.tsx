import type { ReactNode, SVGProps } from 'react'
import { Banknote, Eye, Pencil, ReceiptText, Search, ShoppingCart, X } from 'lucide-react'
import type { AllOrderRow, OrderStatus } from '../../mocks/allOrdersData'
import { formatINR } from '../../utils/format'
import { Badge, type BadgeVariant } from '../common/Badge'
import { orderStatusView } from '../../utils/billingOrderStatus'
import { useListQuery } from '../../hooks/useListQuery'
import { Table, type Column } from '../common/Table'

/** `accent` (orange) marks a bill nobody has printed yet — same convention as
 *  `LiveOrdersDetailModal`'s `saved` chip. Exhaustive over `OrderStatus` so a
 *  new status fails to compile instead of silently defaulting to green. */
const STATUS_VARIANT: Record<OrderStatus, BadgeVariant> = {
  Saved: 'accent',
  Printed: 'success',
  Settled: 'success',
  Cancelled: 'primary',
}

/** Credit card + edit mark — matches POS-Eble “Change Payment Type” action. */
function ChangePaymentIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <rect x="2.5" y="5" width="15.5" height="11" rx="2" />
      <path d="M2.5 9h15.5" />
      {/* Small diagonal edit / pencil tip at bottom-right of the card */}
      <path d="M16 19.5c1.2-1.8 3.3-3.2 4.5-3.8" strokeWidth="2.25" />
    </svg>
  )
}

interface AllOrdersTableProps {
  rows: AllOrderRow[]
  selected: Set<string>
  onToggle: (id: string) => void
  onToggleAll: () => void
  onView?: (row: AllOrderRow) => void
  onViewKot?: (row: AllOrderRow) => void
  onEdit?: (row: AllOrderRow) => void
  onChangePayment?: (row: AllOrderRow) => void
  onSettleDue?: (row: AllOrderRow) => void
  onCancel?: (row: AllOrderRow) => void
  onOpenInBilling?: (row: AllOrderRow) => void
}

function ActionButton({
  label,
  onClick,
  children,
}: {
  label: string
  onClick?: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      data-tooltip={label}
      onClick={onClick}
      className="flex size-7 items-center justify-center rounded border border-line bg-card text-muted transition-colors hover:border-muted hover:bg-page hover:text-ink"
    >
      {children}
    </button>
  )
}

export function AllOrdersTable({
  rows,
  selected,
  onToggle,
  onToggleAll,
  onView,
  onViewKot,
  onEdit,
  onChangePayment,
  onSettleDue,
  onCancel,
  onOpenInBilling,
}: AllOrdersTableProps) {
  const { sortKey, sortDir, toggleSort, visible } = useListQuery(
    rows,
    (row) => [
      row.orderNo,
      row.orderType,
      row.customerName,
      row.assignTo,
      row.items,
      row.myAmount,
      row.tax,
      row.discount,
      row.grandTotal,
      row.payment,
      row.status,
      row.created,
    ],
    (row, key) => {
      if (key === 'orderType') return row.orderType
      if (key === 'customerName') return row.customerName
      if (key === 'assignTo') return row.assignTo
      if (key === 'items') return row.items
      if (key === 'myAmount') return row.myAmount
      if (key === 'tax') return row.tax
      if (key === 'discount') return row.discount
      if (key === 'grandTotal') return row.grandTotal
      if (key === 'payment') return row.payment
      if (key === 'status') return row.status
      if (key === 'created') return row.created
      return row.orderNo
    },
  )

  const allSelected =
    visible.length > 0 && visible.every((row) => selected.has(row.id))

  const columns: Column<AllOrderRow>[] = [
    {
      key: 'select',
      header: (
        <input
          type="checkbox"
          checked={allSelected}
          onChange={onToggleAll}
          aria-label="Select all orders"
          className="size-3.5 accent-primary"
        />
      ),
      render: (row) => (
        <input
          type="checkbox"
          checked={selected.has(row.id)}
          onChange={() => onToggle(row.id)}
          aria-label={`Select order ${row.orderNo}`}
          className="size-3.5 accent-primary"
        />
      ),
    },
    {
      key: 'orderNo',
      header: 'Order No.',
      sortable: true,
      render: (row) => (
        <span className="font-semibold text-primary">{row.orderNo}</span>
      ),
    },
    {
      key: 'orderType',
      header: 'Order Type',
      sortable: true,
      render: (row) => (
        <span className="text-xs font-semibold uppercase tracking-wide text-ink">
          {row.orderType}
        </span>
      ),
    },
    {
      key: 'customerName',
      header: 'Customer Name',
      sortable: true,
      render: (row) => row.customerName || '—',
    },
    {
      key: 'assignTo',
      header: 'Assign To',
      sortable: true,
      render: (row) => row.assignTo || '—',
    },
    {
      key: 'items',
      header: 'Items',
      className: 'min-w-[180px]',
      sortable: true,
      render: (row) => (
        <span className="line-clamp-2 max-w-[220px] text-xs">{row.items}</span>
      ),
    },
    {
      key: 'myAmount',
      header: 'My Amount (₹)',
      align: 'center',
      sortable: true,
      render: (row) => (
        <span className="whitespace-nowrap tabular-nums">{formatINR(row.myAmount, 2)}</span>
      ),
    },
    {
      key: 'tax',
      header: 'Tax (₹)',
      align: 'center',
      sortable: true,
      render: (row) => (
        <span className="whitespace-nowrap tabular-nums">{formatINR(row.tax, 2)}</span>
      ),
    },
    {
      key: 'discount',
      header: 'Discount (₹)',
      align: 'center',
      sortable: true,
      render: (row) => (
        <span className="whitespace-nowrap tabular-nums">{formatINR(row.discount, 2)}</span>
      ),
    },
    {
      key: 'grandTotal',
      header: 'Grand Total [Round Off] (₹)',
      align: 'center',
      sortable: true,
      render: (row) => (
        <span className="whitespace-nowrap font-semibold tabular-nums">
          {formatINR(row.grandTotal, 2)}
        </span>
      ),
    },
    {
      key: 'payment',
      header: 'Payment',
      sortable: true,
      render: (row) => <span className="text-xs">{row.payment}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      render: (row) => {
        const view = orderStatusView(row)
        return (
          <Badge variant={view.badge ?? STATUS_VARIANT[row.status]} size="sm">
            {view.badge ? view.label : row.status}
          </Badge>
        )
      },
    },
    {
      key: 'created',
      header: 'Created',
      sortable: true,
      render: (row) => (
        <span className="whitespace-nowrap text-xs text-muted">
          {row.created}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      // Billing-gated actions render only when the caller passes their handler,
      // so a role that may read the board but not settle it (Captain) gets a
      // read-only row instead of a button that silently does nothing.
      render: (row) => (
        <div className="flex items-center gap-1.5">
          {onView && (
            <ActionButton label="View" onClick={() => onView(row)}>
              <Eye size={13} />
            </ActionButton>
          )}
          {onViewKot && (
            <ActionButton label="View KOT" onClick={() => onViewKot(row)}>
              <ReceiptText size={13} />
            </ActionButton>
          )}
          {onOpenInBilling && row.status !== 'Cancelled' ? (
            <ActionButton
              label="Open in billing"
              onClick={() => onOpenInBilling(row)}
            >
              <ShoppingCart size={13} />
            </ActionButton>
          ) : null}
          {onEdit && (
            <ActionButton label="Edit" onClick={() => onEdit(row)}>
              <Pencil size={13} />
            </ActionButton>
          )}
          {onChangePayment && (
            <ActionButton
              label="Change Payment Type"
              onClick={() => onChangePayment(row)}
            >
              <ChangePaymentIcon width={13} height={13} />
            </ActionButton>
          )}
          {onCancel && row.status !== 'Cancelled' && (
            <ActionButton label="Cancel Order" onClick={() => onCancel(row)}>
              <X size={13} />
            </ActionButton>
          )}
          {onSettleDue && (row.balanceDue ?? 0) > 0 && (
            <ActionButton label="Settle Due" onClick={() => onSettleDue(row)}>
              <Banknote size={13} />
            </ActionButton>
          )}
        </div>
      ),
    },
  ]

  if (rows.length === 0) {
    return (
      <div className="flex min-h-[280px] flex-col items-center justify-center bg-card px-6 py-16 text-center">
        <span className="mb-4 flex size-16 items-center justify-center rounded-full bg-page text-muted">
          <Search size={28} />
        </span>
        <p className="text-base font-semibold text-ink">No Results Found</p>
        <p className="mt-1 text-sm text-muted">
          We couldn&apos;t find a match for your search.
        </p>
      </div>
    )
  }

  return (
    <Table
      columns={columns}
      rows={visible}
      rowKey={(row) => row.id}
      dense
      sortKey={sortKey}
      sortDir={sortDir}
      onSort={toggleSort}
    />
  )
}
