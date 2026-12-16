import { useEffect, useState } from 'react'
import { ConfirmDialog } from '../common/ConfirmDialog'
import { BillReceipt } from './BillReceipt'
import { cancelledReceipt } from '../../utils/cancelledReceipt'
import type { OrderDto } from '../../services/orderService'

/**
 * After an order is cancelled: ask whether to reprint its bill, and only print the
 * cancelled bill if the cashier says yes.
 */
export function CancelledBillPrompt({
  cancelled,
  onDone,
}: {
  cancelled: { order: OrderDto; reason: string } | null
  onDone: () => void
}) {
  const [printing, setPrinting] = useState(false)

  useEffect(() => {
    if (!cancelled) setPrinting(false)
  }, [cancelled])

  if (!cancelled) return null

  if (printing) {
    const receipt = cancelledReceipt(cancelled.order)
    return (
      <BillReceipt
        autoPrint
        meta={receipt.meta}
        items={receipt.items}
        charges={receipt.charges}
        paymentMode={receipt.paymentMode}
        cancelled={{ reason: cancelled.reason }}
        onClose={onDone}
      />
    )
  }

  return (
    <ConfirmDialog
      open
      tone="primary"
      title="Order cancelled"
      target={`#${cancelled.order.order_no}`}
      message="Do you want to reprint the cancelled bill?"
      confirmLabel="Reprint bill"
      cancelLabel="No"
      onConfirm={() => setPrinting(true)}
      onClose={onDone}
    />
  )
}
