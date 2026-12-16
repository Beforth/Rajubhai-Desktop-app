import type { OnlineOrder } from '../services/onlineOrderApi'
import type { WebsiteOrder } from '../services/websiteOrderApi'

/**
 * A website / food-app order in the shape of an aggregator order, so the Online
 * Order list can show both. `platform` is `website` or `app`; payment is not exposed by the
 * server, so the card shows a plain "Total" for these.
 */
export function websiteAsOnlineOrder(order: WebsiteOrder): OnlineOrder {
  const status: OnlineOrder['status'] =
    order.status === 'received'
      ? 'received'
      : order.status === 'rejected'
        ? 'rejected'
        : order.status === 'cancelled'
          ? 'cancelled'
          : 'accepted'
  return {
    id: order.id,
    reference: order.reference,
    wera_order_id: '',
    external_order_id: order.reference,
    platform: order.platform,
    order_type: order.order_type === 'takeaway' ? 'pick-up' : 'delivery',
    payment_mode: 'online',
    prepaid: false,
    restaurant_fulfilled: true,
    status,
    received_at: order.received_at,
    ordered_at: null,
    auto_accept_at: order.auto_accept_at,
    accepted_at: order.accepted_at,
    preparation_time: order.preparation_minutes,
    food_ready_at: null,
    net_amount: order.grand_total,
    gross_amount: order.subtotal,
    discount: '0',
    customer: {
      name: order.customer_name,
      phone: order.customer_phone,
      email: '',
      address: order.address,
      delivery_area: order.landmark,
      address_instructions: '',
    },
    instructions: order.instructions,
    order_otp: '',
    is_train_order: false,
    items: order.items.map((item) => ({
      name: item.variation ? `${item.name} (${item.variation})` : item.name,
      qty: String(item.qty),
      line_total: item.line_total,
      note: item.note,
    })),
    rider: {
      name: '',
      number: '',
      status:
        order.status === 'delivered'
          ? 'delivered'
          : order.status === 'out_for_delivery'
            ? 'out for delivery'
            : '',
    },
    rejection_reason: order.reject_reason,
    cancel_reason: '',
    has_pos_order: false,
    order_id: order.order_id ?? null,
  }
}
