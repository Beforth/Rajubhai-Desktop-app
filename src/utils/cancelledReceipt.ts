import type { OrderDto } from '../services/orderService'
import type { TaxBreakdownLine } from './taxEngine'

/**
 * Builds the printable cancelled bill from the server order. The order stores
 * one tax total, so it is shown as a single line — forward when it was added on
 * top of the amount, backward (included) otherwise; round-off is whatever makes
 * the printed total match the order's grand total.
 */
export function cancelledReceipt(order: OrderDto) {
  const mine = Number(order.my_amount || 0)
  const tax = Number(order.tax || 0)
  const discount = Number(order.discount || 0)
  const grand = Number(order.grand_total || 0)
  const forward = tax > 0 && Math.abs(grand - (mine - discount + tax)) < 1
  const taxBreakdown: TaxBreakdownLine[] =
    tax > 0
      ? [{ label: 'Tax', amount: tax, mode: forward ? 'forward' : 'backward', rate: 0 }]
      : []
  const roundOff =
    Math.round((grand - (mine - discount + (forward ? tax : 0))) * 100) / 100
  const created = new Date(order.created_at)
  return {
    meta: {
      billNo: order.bill_no || order.order_no,
      date: created.toLocaleDateString('en-IN'),
      time: created.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }),
      orderType: order.order_type_label || order.order_type,
      cashier: order.settlement_by,
      customerName: order.customer_name,
    },
    items: order.items.map((item) => ({
      name: item.name,
      note: item.note || undefined,
      qty: Number(item.qty || 0),
      rate: Number(item.unit_price || 0),
    })),
    charges: { taxBreakdown, roundOff, discount },
    paymentMode: order.payment_type || '—',
  }
}
