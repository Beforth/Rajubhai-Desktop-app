import type { AllOrderRow, OrderStatus } from '../mocks/allOrdersData'
import type { BadgeVariant } from '../components/common/Badge'

/** Status pill classes (tinted background + text), from the app's own palette. */
export const STATUS_PILL: Record<OrderStatus, string> = {
  Saved: 'bg-page text-muted ring-1 ring-inset ring-line',
  Printed: 'bg-accent/10 text-accent',
  Settled: 'bg-success/10 text-success',
  Cancelled: 'bg-danger/10 text-danger',
}

/** Status dot per status (legend chips and pills). */
export const STATUS_DOT: Record<OrderStatus, string> = {
  Saved: 'bg-muted',
  Printed: 'bg-accent',
  Settled: 'bg-success',
  Cancelled: 'bg-danger',
}

export const STATUS_LEGEND_LABEL: Record<OrderStatus, string> = {
  Saved: 'Saved',
  Printed: 'Printed',
  Cancelled: 'Cancelled',
  Settled: 'Paid',
}

/** How far a website/app delivery order is, shown instead of "Saved" while the bill is open. */
const ACCENT = { pill: 'bg-accent/10 text-accent', dot: 'bg-accent', badge: 'accent' } as const
const SUCCESS = { pill: 'bg-success/10 text-success', dot: 'bg-success', badge: 'success' } as const
const WEBSITE_STAGE: Record<
  string,
  { label: string; pill: string; dot: string; badge: BadgeVariant }
> = {
  accepted: { label: 'Accepted', ...ACCENT },
  preparing: { label: 'Preparing', ...ACCENT },
  ready: { label: 'Ready', ...SUCCESS },
  out_for_delivery: { label: 'Out for delivery', ...SUCCESS },
  delivered: { label: 'Delivered', ...SUCCESS },
}

/** The label, pill and dot a row's status shows. Paid and Cancelled always win. */
export function orderStatusView(row: Pick<AllOrderRow, 'status' | 'websiteStatus'>): {
  label: string
  pill: string
  dot: string
  /** Set only for a website/app stage; the table badge otherwise uses its own colour. */
  badge?: BadgeVariant
} {
  const stage =
    row.status === 'Saved' || row.status === 'Printed'
      ? WEBSITE_STAGE[row.websiteStatus ?? '']
      : undefined
  return (
    stage ?? {
      label: STATUS_LEGEND_LABEL[row.status],
      pill: STATUS_PILL[row.status],
      dot: STATUS_DOT[row.status],
    }
  )
}
