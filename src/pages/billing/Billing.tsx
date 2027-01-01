import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { useAuth } from '../../auth/AuthContext'
import { showToast } from '../../utils/toast'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useNewOrder } from '../../state/useNewOrder'
import { BillingHeader } from '../../components/billing/BillingHeader'
import {
  BillPanel,
  type BillChargesSnapshot,
  type CartLine,
  type CustomerDetails,
  type OrderType,
  type PaymentMethod,
} from '../../components/billing/BillPanel'
import { AlertDialog } from '../../components/billing/AlertDialog'
import { CancelOrderReasonModal } from '../../components/billing/CancelOrderReasonModal'
import { CancelKotModal } from '../../components/billing/CancelKotModal'
import { CancelledBillPrompt } from '../../components/billing/CancelledBillPrompt'
import { CategoryRail } from '../../components/billing/CategoryRail'
import { ItemGrid } from '../../components/billing/ItemGrid'
import { VirtualKeyboard } from '../../components/common/VirtualKeyboard'
import { KotView } from '../../components/billing/KotView'
import type { DummyBillData } from '../../components/billing/DummyBillModal'

import { OpenItemModal } from '../../components/billing/OpenItemModal'
import { ItemOptionsModal } from '../../components/billing/ItemOptionsModal'
import { matchMenuItemId, type PricedSelection, lineChoices, type LineChoices } from '../../utils/itemOptions'
import {
  OTHER_PAYMENT_TYPES,
  type OtherPaymentDetails,
  type OtherPaymentType,
} from '../../components/billing/OtherPaymentModal'
import { OrderNotesModal } from '../../components/billing/OrderNotesModal'
import { DraftBillsModal } from '../../components/billing/DraftBillsModal'
import { PartPaymentView } from '../../components/billing/PartPaymentView'
import { SplitBillModal } from '../../components/billing/SplitBillModal'
import { KOTPrintTemplate } from '../../components/billing/KOTPrintTemplate'
import {
  BillReceipt,
  type ReceiptCharges,
  type ReceiptItem,
  type ReceiptMeta,
} from '../../components/billing/BillReceipt'
import {
  type MenuItemRow,
  useBillingMenu,
} from '../../utils/menuAdapter'
import { useDiningTables } from '../../utils/diningTables'
import {
  labelForOrderType,
  kotTicketAmount,
  nextKotNoForTable,
  ticketsForTable,
  type KotTicket,
  type KotViewOrderType,
} from '../../mocks/kotViewData'
import {
  adoptOrderKotsApi,
  allocateBillNoApi,
  createKotApi,
  type KotDto,
  createOrderApi,
  deleteDraftBillApi,
  getKotApi,
  getAdvanceOrderApi,
  completeAdvanceOrderApi,
  openOrderApi,
  listOrdersApi,
  kotEventToTicket,
  listDraftBillsApi,
  markKotReadyApi,
  reprintOrderApi,
  saveDraftBillApi,
  HELD_BILLS_EVENT,
  settleOrderApi,
  cancelOrderApi,
  splitOrderApi,
  updateDraftBillApi,
  updateOrderApi,
  type AdvanceOrderDto,
  type CreateKotPayload,
  type KotEventData,
  type KotOrderType,
  type OrderDto,
  updateKotApi,
} from '../../services/orderService'
import { isServerBackedKotId } from '../../utils/kotListStore'
import { billingUrlForOrder } from '../../utils/billingLinks'
import {
  getItemInitials,
  itemNameMatchesQuery,
  matchesShortCode,
  resolveByShortCode,
} from '../../utils/itemSearch'
import { recordCoverSize } from '../../utils/coverSizeStore'
import { randomDisplayToken } from '../customer-screen/customerDisplayData'
import {
  toDraftBill,
  toDraftBillPayload,
  nextHoldToken,
  type DraftBill,
} from '../../utils/draftBillStore'
import {
  appendKotTicket,
  getTableSession,
  loadAllKotTickets,
  loadWalkInKotIds,
  markTablePrinted,
  removeKotTicket,
  replaceKotTickets,
  saveAllKotTickets,
  saveWalkInKotIds,
  settleTableSession,
  upsertKotTicketFromServer,
} from '../../utils/tableStatusStore'
import {
  notifyStockWarnings,
  removeSentItem,
  sendKotForOrder,
  syncKitchenWithBill,
  settleKotOrder,
  type KotTaxTotals,
} from '../../services/kotOrderFlow'
import { useSubOrderTypes } from '../../services/useSubOrderTypes'
import { subscribeToRail } from '../../services/liveRailClient'
import {
  isKotDismissed,
  markKotDismissed,
} from '../../utils/kotDismissStore'
import { syncKotStoreFromServer } from '../../utils/kotStoreSync'
import {
  computeTax,
  DEFAULT_TAX_SETTINGS,
  OpenItemAwareTaxSource,
  type TaxBreakdownLine,
  type TaxSettings,
} from '../../utils/taxEngine'
import { useOutletSettings } from '../../services/useOutletSettings'
import { useFavoriteItems } from '../../state/useFavoriteItems'
import { useMenuReference } from '../../state/MenuReferenceContext'
import { useDisplaySettings } from '../../services/useDisplaySettings'
import { useMenuOnRight } from '../../state/useMenuOnRight'

const FAVORITES_ID = 'favorites'
const ALL_CATEGORIES_ID = 'all-categories'

const EMPTY_CUSTOMER: CustomerDetails = {
  mobile: '',
  name: '',
  address: '',
  locality: '',
  gstNo: '',
}

const KOT_ORDER_TYPE_UPPER: Record<KotViewOrderType, KotOrderType> = {
  'dine-in': 'DINE IN',
  delivery: 'DELIVERY',
  'pick-up': 'PICK UP',
  other: 'OTHER',
}

/** How often the KOT view re-reconciles with the server's open tickets. */
// The live rail pushes KOT changes and a reconnect re-syncs, so this is only a
// slow safety net: each run pages through every KOT since Day End.
const KOT_SYNC_INTERVAL_MS = 120_000

function orderTypeForApi(orderType: OrderType): 'dine-in' | 'delivery' | 'pick-up' {
  switch (orderType) {
    case 'delivery':
      return 'delivery'
    case 'pick-up':
      return 'pick-up'
    case 'other':
      return 'pick-up'
    case 'dine-in':
    default:
      return 'dine-in'
  }
}

function paymentTypeLabel(
  method: PaymentMethod,
  otherType?: string,
  cardOption?: string,
): string {
  switch (method) {
    case 'cash':
      return 'Cash'
    case 'card':
      // The bank / card type picked in billing travels with the payment: "Card - HDFC".
      return cardOption?.trim() ? `Card - ${cardOption.trim()}` : 'Card'
    case 'due':
      return 'Due'
    case 'part':
      return 'Part'
    case 'other':
    default:
      return otherType?.trim() || 'Other'
  }
}

function normalizeCustomerMobile(value: string): string {
  let digits = value.replace(/\D/g, '')
  if (digits.startsWith('91') && digits.length > 10) {
    digits = digits.slice(2)
  }
  return digits.slice(0, 10)
}

// Name and mobile are optional; when given they must still be well-formed.
function isCustomerComplete(customer: CustomerDetails) {
  const errors = customerFieldErrors(customer)
  return !errors.mobile && !errors.name
}

function customerFieldErrors(customer: CustomerDetails) {
  const nameLen = customer.name.trim().length
  const mobileLen = normalizeCustomerMobile(customer.mobile).length
  return {
    mobile: mobileLen !== 0 && mobileLen !== 10,
    name: nameLen !== 0 && (nameLen < 3 || nameLen > 12),
  }
}

function findBySearchQuery(
  items: MenuItemRow[],
  query: string,
): MenuItemRow | null {
  const q = query.trim()
  if (!q) return null

  const matches = items.filter(
    (item) => item.available && itemNameMatchesQuery(item.name, q),
  )
  if (matches.length === 0) return null
  if (matches.length === 1) return matches[0]

  const initialsQuery = q.toLowerCase().replace(/[^a-z0-9]/g, '')
  if (initialsQuery.length >= 2) {
    const exactInitial = matches.find(
      (item) => getItemInitials(item.name) === initialsQuery,
    )
    if (exactInitial) return exactInitial
  }

  const exactName = matches.find(
    (item) => item.name.toLowerCase() === q.toLowerCase(),
  )
  if (exactName) return exactName

  return matches[0]
}

interface SplitReceipt {
  meta: ReceiptMeta
  items: ReceiptItem[]
  charges: ReceiptCharges
  paymentMode: string
}

export default function Billing() {
  const navigate = useNavigate()
  const { startNewOrder } = useNewOrder()
  const { user, encryptedOutletId, token } = useAuth()
  const billerName = user?.name?.trim() || user?.identifier?.trim() || ''
  const [searchParams] = useSearchParams()
  // The header's Bill No box: only what the biller types to look a bill up.
  const [billNo, setBillNo] = useState('')
  // A provisional number for bills saved before the server hands out the real one.
  // Kept apart from the search box so a save never writes into it.
  const [draftBillNo, setDraftBillNo] = useState('')

  const {
    items: menuItems,
    categories: menuReferenceCategories,
    status: menuStatus,
    error: menuError,
    categoriesStatus: menuCategoriesStatus,
    categoriesError: menuCategoriesError,
    reload: reloadMenu,
  } = useBillingMenu()
  // Items in a category named "Chaat" print on their own KOT slip.
  const chaatItemIds = useMemo(() => {
    const catIds = new Set(
      menuReferenceCategories.filter((c) => /chaat/i.test(c.name)).map((c) => c.id),
    )
    return new Set(menuItems.filter((i) => catIds.has(i.categoryId)).map((i) => i.id))
  }, [menuItems, menuReferenceCategories])
  // Items and reference categories are two independent fetches, and the rail is
  // built from the categories list. Gating on the items status alone let a
  // pending or failed categories fetch render as a plausible-looking
  // "Favorite Items / All Categories" rail with no error and no retry, so both
  // must settle before the rail is trusted.
  const menuLoading =
    menuStatus === 'loading' ||
    menuCategoriesStatus === 'idle' ||
    menuCategoriesStatus === 'loading'
  const menuFailed = menuStatus === 'error' || menuCategoriesStatus === 'error'
  const menuFailureMessage = menuStatus === 'error' ? menuError : menuCategoriesError
  const { tables: billingTableRows, tablesById } = useDiningTables()

  // Outlet tax switches (tax-before-discount, tax-on-charges, …). The engine
  // falls back to its documented defaults while this loads or when the group
  // has not been saved yet, so billing never blocks on settings.
  const { data: calcSettings } = useOutletSettings('calculations')
  const calcTaxSettings = useMemo<Partial<TaxSettings>>(() => {
    const record = calcSettings as Record<string, unknown> | null
    if (!record) return {}
    return {
      taxBeforeDiscount: Boolean(record.tax_before_discount),
      backwardTaxAfterDiscount: Boolean(record.backward_tax_after_discount),
      taxOnDeliveryCharge: Boolean(record.tax_on_delivery_charge),
      taxOnContainerCharge: Boolean(record.tax_on_container_charge),
    }
  }, [calcSettings])

  /** Menu rows keyed by item id — the tax slabs the engine prices lines with. */
  const { taxes: outletTaxes } = useMenuReference(['taxes'])
  const display = useDisplaySettings()
  const { cartPosition } = display
  const taxSource = useMemo(() => {
    // An open item has no menu row, so it is taxed with the outlet's own taxes.
    const map = new OpenItemAwareTaxSource(
      outletTaxes.filter((tax) => tax.is_active),
    )
    for (const item of menuItems) {
      map.set(item.id, { taxes: item.taxes ?? [], ignoreTax: item.ignoreTax ?? false })
    }
    return map
  }, [menuItems, outletTaxes])

  const menuCategories = useMemo(
    () =>
      menuReferenceCategories.filter(
        (cat) =>
          cat.is_active && menuItems.some((item) => item.categoryId === cat.id),
      ),
    [menuReferenceCategories, menuItems],
  )

  const railCategories = useMemo(
    () => [
      { id: FAVORITES_ID, name: 'Favorite Items' },
      { id: ALL_CATEGORIES_ID, name: 'All Categories' },
      ...menuCategories.map((cat) => ({ id: cat.id, name: cat.name })),
    ],
    [menuCategories],
  )

  /** Price a set of KOT tickets with the shared tax engine, so the running
   *  order, the printed bill and the money step use one set of totals.
   *  Memoised so it can be handed to `KotView` as a stable prop — the KOT
   *  settle total is derived from it. */
  const kotTaxTotals = useCallback(
    (tickets: KotTicket[]): KotTaxTotals => {
      const result = computeTax(
        tickets.flatMap((ticket) =>
          ticket.items
            .filter((item) => Boolean(item.itemId))
            .map((item) => ({
              itemId: item.itemId as string,
              price: item.price,
              qty: item.qty,
            })),
        ),
        taxSource,
        { settings: { ...DEFAULT_TAX_SETTINGS, ...calcTaxSettings } },
      )
      return {
        tax: result.total,
        taxBreakdown: result.breakdown,
        addedToTotal: result.addedToTotal,
      }
    },
    [taxSource, calcTaxSettings],
  )

  function kotPayloadFromTicket(ticket: KotTicket): CreateKotPayload {
    return {
      order_type: KOT_ORDER_TYPE_UPPER[ticket.orderType] ?? 'OTHER',
      source: ticket.source,
      table_id: ticket.tableId === 'no-table' ? '' : ticket.tableId,
      table_no: ticket.tableId === 'no-table' ? '' : ticket.tableNo,
      guests: ticket.persons ?? 0,
      customer_name: ticket.customerName?.trim() || '',
      // A KOT sent from a resumed draft consumes that draft server-side, so it
      // leaves the drafts list instead of lingering as a resumable copy.
      draft_id: activeDraftId ?? undefined,
      item_count: ticket.items.length,
      items: ticket.items.map((item) => ({
        item_id: item.itemId,
        name: item.name,
        ...lineChoices(item),
        note: item.note,
        qty: item.qty,
        unit_price: item.price,
        total_price: Math.round(item.price * item.qty * 100) / 100,
      })),
    }
  }

  async function sendKotViaApi(ticket: KotTicket): Promise<KotTicket> {
    if (!encryptedOutletId) {
      throw new Error('No outlet selected — open Billing from the sidebar')
    }
    // Captured before the send: the payload stamps the draft on the KOT, so
    // once the ticket lands the draft is gone from the list and is no longer
    // the active one.
    const draftId = activeDraftId
    let sent: KotTicket
    if (ticket.tableId === 'no-table') {
      const saved = await createKotApi(encryptedOutletId, kotPayloadFromTicket(ticket))
      sent = { ...ticket, id: saved.id, kotNo: saved.kot_no }
      notifyStockWarnings(saved.stock_warnings)
    } else {
      const result = await sendKotForOrder({
        outletId: encryptedOutletId,
        tableId: ticket.tableId,
        ticket,
        payload: kotPayloadFromTicket(ticket),
        orderType: orderTypeForApi(ticket.orderType),
        orderTypeLabel: labelForOrderType(ticket.orderType),
        subOrderType: subOrderTypeFor(orderTypeForApi(ticket.orderType)),
        allTableTickets: [...tableKotTickets, ticket],
        tax: kotTaxTotals([...tableKotTickets, ticket]),
      })
      sent = result.ticket
      notifyStockWarnings(result.stockWarnings)
    }
    if (draftId) {
      setActiveDraftId(null)
      void refreshDraftCount()
    }
    return sent
  }

  /** Sub order types the biller may pick for an order type (blank = none). */
  function subOrderTypesFor(apiOrderType: string) {
    return activeSubOrderTypes.filter(
      (row) => row.order_types.length === 0 || row.order_types.includes(apiOrderType as never),
    )
  }

  /** The chosen sub order type, or undefined when it does not fit `apiOrderType`. */
  function subOrderTypeFor(apiOrderType: string): string | undefined {
    return subOrderTypesFor(apiOrderType).find((row) => row.name === subOrderType)?.name
  }

  async function createAndSettleServerOrder(params: {
    orderType: KotViewOrderType
    items: (LineChoices & { name: string; qty: number; price: number })[]
    subtotal: number
    tax: number
    /** Per-tax amounts so the server can re-add the forward slice if it recomputes. */
    taxBreakdown: TaxBreakdownLine[]
    roundOff: number
    discount: number
    grandTotal: number
    /** Tendered cash (may be lower than grandTotal → the balance books as due). */
    receivedAmount: number
    tip?: number
    customerName: string
    customerPhone: string
    paymentLabel: string
    /** Optional KOT entries created with the order (server-side KOT-on-order). */
    kots?: CreateKotPayload[]
    /** Server-backed KOT ids to re-parent onto this paid order before settling. */
    adoptKotIds?: string[]
  }): Promise<OrderDto> {
    if (!encryptedOutletId) throw new Error('No outlet selected')
    const items = params.items.map((item) => ({
      name: item.name,
      ...lineChoices(item),
      qty: item.qty,
      unit_price: item.price,
      total_price: Math.round(item.price * item.qty * 100) / 100,
    }))
    const order = await createOrderApi(encryptedOutletId, {
      order_type: orderTypeForApi(params.orderType),
      order_type_label: labelForOrderType(params.orderType),
      sub_order_type: subOrderTypeFor(orderTypeForApi(params.orderType)),
      customer_name: params.customerName.trim(),
      customer_phone: params.customerPhone.trim(),
      payment_type: params.paymentLabel,
      source: 'billing',
      my_amount: params.subtotal,
      tax: params.tax,
      tax_breakdown: params.taxBreakdown,
      round_off: params.roundOff,
      discount: params.discount,
      grand_total: params.grandTotal,
      items,
      kots: params.kots,
    })
    if (params.adoptKotIds && params.adoptKotIds.length > 0) {
      await adoptOrderKotsApi(encryptedOutletId, order.id, params.adoptKotIds)
    }
    await settleOrderApi(encryptedOutletId, order.id, {
      payment_type: params.paymentLabel,
      my_amount: params.subtotal,
      tax: params.tax,
      tax_breakdown: params.taxBreakdown,
      round_off: params.roundOff,
      discount: params.discount,
      grand_total: params.grandTotal,
      received_amount: params.receivedAmount,
      tip: params.tip && params.tip > 0 ? params.tip : undefined,
      settlement_by: billerName || undefined,
    })
    return order
  }

  const [railCategoryId, setRailCategoryId] = useState(FAVORITES_ID)
  const [dropdownCategory, setDropdownCategory] = useState('all')

  // The selected category must always exist in the rail. A category can vanish
  // from the list (deactivated, or its last item removed), which would
  // otherwise leave the grid filtered to nothing with no active rail pill.
  useEffect(() => {
    if (
      railCategoryId !== FAVORITES_ID &&
      railCategoryId !== ALL_CATEGORIES_ID &&
      !railCategories.some((cat) => cat.id === railCategoryId)
    ) {
      setRailCategoryId(FAVORITES_ID)
    }
  }, [railCategories, railCategoryId])
  const [search, setSearch] = useState('')
  const [shortCode, setShortCode] = useState('')
  const [lines, setLines] = useState<CartLine[]>([])
  const [orderType, setOrderType] = useState<OrderType>(() => {
    const ot = searchParams.get('orderType')
    if (ot === 'pick-up' || ot === 'dine-in') {
      return ot
    }
    return 'dine-in'
  })
  const [subOrderType, setSubOrderType] = useState('')
  const activeSubOrderTypes = useSubOrderTypes()
  const [payment, setPayment] = useState<PaymentMethod>('cash')
  const [tableId, setTableId] = useState(() => searchParams.get('tableId') ?? '')
  const [guests, setGuests] = useState(() => {
    const p = Number(searchParams.get('persons'))
    return Number.isFinite(p) && p > 0 ? Math.floor(p) : 0
  })
  const [complimentary, setComplimentary] = useState(false)
  const [itsPaid, setItsPaid] = useState(false)
  const [loyalty, setLoyalty] = useState(false)
  const [feedbackSms, setFeedbackSms] = useState(false)
  const [splitOpen, setSplitOpen] = useState(false)
  /** Charges captured when Split was clicked — each split bill takes its share. */
  const [splitCharges, setSplitCharges] = useState<BillChargesSnapshot | null>(
    null,
  )
  /** Split bills saved with the Split dialog; Save & eBill prints them. */
  const [splitBills, setSplitBills] = useState<SplitReceipt[]>([])
  /** Split bills being printed; the first is on screen, closing it shows the next. */
  const [splitPrintQueue, setSplitPrintQueue] = useState<SplitReceipt[]>([])
  // Editing the cart after a split makes the saved shares stale.
  useEffect(() => {
    setSplitBills([])
  }, [lines])
  const [partPaymentOpen, setPartPaymentOpen] = useState(false)
  const [dueAlertOpen, setDueAlertOpen] = useState(false)
  const [customerFormOpen, setCustomerFormOpen] = useState(false)
  const [customer, setCustomer] = useState<CustomerDetails>(EMPTY_CUSTOMER)
  const [customerErrors, setCustomerErrors] = useState<
    Partial<Record<keyof CustomerDetails, boolean>>
  >({})
  const [showCustomerErrors, setShowCustomerErrors] = useState(false)
  const [notesOpen, setNotesOpen] = useState(false)
  const [orderNote, setOrderNote] = useState('')
  const [openItemModalOpen, setOpenItemModalOpen] = useState(false)
  const [kotViewOpen, setKotViewOpen] = useState(
    () => searchParams.get('kot') === '1',
  )
  const [focusKotNo, setFocusKotNo] = useState<number | null>(null)
  /** KOT opened from Kot View — always shown on the bill even without a table. */
  const [pinnedKotId, setPinnedKotId] = useState<string | null>(null)
  /**
   * Walk-in (no table) billable KOT session: every KOT sent in the current
   * counter sale, in order, so print/settle bills them together. Persisted —
   * a mid-session reload must not drop tickets from the bill (table sessions
   * survive reloads the same way).
   */
  const [walkInKotIds, setWalkInKotIds] = useState<string[]>(() =>
    loadWalkInKotIds(),
  )
  useEffect(() => {
    saveWalkInKotIds(walkInKotIds)
  }, [walkInKotIds])
  const [kotTickets, setKotTickets] = useState<KotTicket[]>(() =>
    loadAllKotTickets(),
  )
  /** Walk-in KOTs sent since this screen opened (the remembered ones may be old). */
  const sessionKotIds = useRef(new Set<string>())

  /**
   * KOTs the board shows. A settled ticket is hidden (`billed`) — the kitchen
   * still cooks it. Dismissed KOTs stay in the shared store and on the server
   * (register, kitchen, customer routes keep them) but are hidden from this
   * terminal's KOT view for good.
   */
  const kotViewTickets = useMemo(
    () =>
      kotTickets.filter(
        (ticket) => !isKotDismissed(ticket.id) && !ticket.billed,
      ),
    [kotTickets],
  )
  const [finalBillOpen, setFinalBillOpen] = useState(false)
  const [finalBillAction, setFinalBillAction] = useState<
    'Save' | 'Save & Print' | 'Save & eBill'
  >('Save & Print')
  const [dummyBillOpen, setDummyBillOpen] = useState(false)
  const [dummyBill, setDummyBill] = useState<DummyBillData | null>(null)
  const [autoPrintBill, setAutoPrintBill] = useState(false)
  /**
   * The open server order this cart belongs to — set when a Live Orders card is
   * opened and when a counter bill is printed. Settle & Save updates and
   * settles that order instead of creating a new bill; the cart is only
   * cleared once the money step closes it (print-then-settle, §21).
   */
  const [resumeOrderId, setResumeOrderId] = useState<string | null>(null)
  // The cart as a reopened bill was loaded, to tell what was taken off it.
  const openedBill = useRef<{ orderId: string; lines: CartLine[] } | null>(null)
  const [resumeOrderNo, setResumeOrderNo] = useState('')
  const [cancelBillOpen, setCancelBillOpen] = useState(false)
  const [cancelKotOpen, setCancelKotOpen] = useState(false)
  const [cancellingBill, setCancellingBill] = useState(false)
  const [cancelledBill, setCancelledBill] = useState<{ order: OrderDto; reason: string } | null>(null)
  /**
   * An advance booking opened from Advance Order: its items are in the cart and
   * its advance is already paid, so only the balance is collected. Settling it
   * closes the booking.
   */
  const [advanceBooking, setAdvanceBooking] = useState<{
    id: string
    advNo: string
    advance: number
  } | null>(null)
  /** Order opened from Live/All Orders that is already paid — It's Paid shows ticked. */
  const [paidOrderId, setPaidOrderId] = useState<string | null>(null)
  // The card option (HDFC ...) chosen for a Card payment; '' = none.
  const [cardOption, setCardOption] = useState('')
  const [otherPayment, setOtherPayment] = useState<OtherPaymentDetails | null>(
    null,
  )
  const [settlementAmount, setSettlementAmount] = useState<number | null>(null)
  /** Delivery extras captured when Save & Print / eBill is clicked. */
  const [pendingCharges, setPendingCharges] =
    useState<BillChargesSnapshot | null>(null)
  const [draftsOpen, setDraftsOpen] = useState(false)
  const [draftCount, setDraftCount] = useState(0)
  useEffect(() => {
    const update = (event: Event) => setDraftCount((event as CustomEvent<number>).detail)
    window.addEventListener(HELD_BILLS_EVENT, update)
    return () => window.removeEventListener(HELD_BILLS_EVENT, update)
  }, [])
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null)
  const holdingRef = useRef(false)
  const [printTicket, setPrintTicket] = useState<KotTicket | null>(null)
  const [autoPrintKot, setAutoPrintKot] = useState(false)
  /** When Save & Print sends a KOT, print the kitchen ticket first then this bill. */
  const [pendingBillAfterKot, setPendingBillAfterKot] = useState<DummyBillData | null>(null)
  /**
   * Save & Print: the bill number is allocated over the network after the KOT starts printing,
   * and in the desktop app the KOT can finish first. The KOT waits for this before it closes.
   */
  const billAfterKotRef = useRef<{
    promise: Promise<DummyBillData>
    resolve: (bill: DummyBillData) => void
  } | null>(null)

  useEffect(() => {
    if (!encryptedOutletId) return
    let cancelled = false
    listDraftBillsApi(encryptedOutletId)
      .then((rows) => {
        if (!cancelled) setDraftCount(rows.length)
      })
      .catch(() => {
        if (!cancelled) setDraftCount(0)
      })
    return () => {
      cancelled = true
    }
  }, [encryptedOutletId])

  /**
   * Reconcile the KOT view with the server's open tickets. Run after a rail
   * (re)connect — the rail has no backlog, so a ticket closed while this screen
   * was disconnected would otherwise linger locally and read as a ticket "from
   * nowhere".
   */
  const reconcileKotTickets = useCallback(() => {
    if (!encryptedOutletId) return
    void syncKotStoreFromServer(encryptedOutletId).then((changed) => {
      if (changed) setKotTickets(loadAllKotTickets())
    })
  }, [encryptedOutletId])

  useEffect(() => {
    if (!encryptedOutletId || !token) return

    const handleKotRemoved = (id: string) => {
      removeKotTicket(id)
      setKotTickets(loadAllKotTickets())
    }

    return subscribeToRail({
      outletId: encryptedOutletId,
      token,
      onStatus: (status) => {
        if (status === 'open') reconcileKotTickets()
      },
      onEvent: (event, data) => {
        if (event === 'kot.prep' || event === 'kot.modified') {
          upsertKotTicketFromServer(kotEventToTicket(data as KotEventData))
          setKotTickets(loadAllKotTickets())
          return
        }
        if (event === 'kot.deleted') {
          handleKotRemoved((data as { id: string }).id)
          return
        }
        if (event === 'kot.cancelled' || event === 'kot.used_in_bill') {
          handleKotRemoved((data as KotEventData).id)
        }
      },
    })
  }, [encryptedOutletId, token, reconcileKotTickets])

  /**
   * Keep the KOT view a live projection of the server's open tickets: on mount
   * and every KOT_SYNC_INTERVAL_MS, tickets closed elsewhere are pruned and
   * genuinely-open ones filled in. No date scope — live work carries across
   * midnight (STANDARDS §22).
   */
  useEffect(() => {
    if (!encryptedOutletId) return
    reconcileKotTickets()
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') reconcileKotTickets()
    }, KOT_SYNC_INTERVAL_MS)
    return () => window.clearInterval(interval)
  }, [encryptedOutletId, reconcileKotTickets])

  useEffect(() => {
    const nextTableId = searchParams.get('tableId')
    if (nextTableId) {
      setTableId(nextTableId)
      const table = tablesById[nextTableId]
      const personsParam = Number(searchParams.get('persons'))
      if (Number.isFinite(personsParam) && personsParam > 0) {
        setGuests(Math.floor(personsParam))
      } else if (table) {
        setGuests(table.persons)
      }
    }
    const ot = searchParams.get('orderType')
    if (ot === 'pick-up' || ot === 'dine-in') {
      setOrderType(ot)
    }
    if (searchParams.get('kot') === '1') {
      setKotViewOpen(true)
    }
  }, [searchParams, tablesById])

  /** Deep-link from KOT list Actions → pin that KOT on the bill. */
  // The deep links below read these through a ref: depending on them restarted the
  // request every time the menu or tables refreshed, so a bill took ages to open.
  const loaded = useRef({ menuItems, tablesById })
  useEffect(() => {
    loaded.current = { menuItems, tablesById }
  })

  const openKotId = searchParams.get('openKot')
  const openKotTableIdFromUrl = searchParams.get('tableId')
  const toastedOpenKotRef = useRef<string | null>(null)
  useEffect(() => {
    if (!openKotId || !encryptedOutletId) return

    let cancelled = false

    async function openKotInBilling(id: string) {
      // Yield so React Strict Mode's dev remount can cancel the first run cleanly.
      await Promise.resolve()
      if (cancelled) return

      let ticket = loadAllKotTickets().find((row) => row.id === id) ?? null
      // The cached copy may predate the bill being settled, so ask the server.
      if (!ticket || isServerBackedKotId(id)) {
        try {
          const dto = await getKotApi(encryptedOutletId!, id)
          if (cancelled) return
          ticket = kotEventToTicket(dto)
          setKotTickets(upsertKotTicketFromServer(ticket))
        } catch (error) {
          if (!ticket) {
            if (!cancelled) {
              showToast(
                error instanceof Error
                  ? error.message
                  : 'Could not open KOT in billing',
              )
            }
            return
          }
        }
      }
      if (cancelled || !ticket) return

      // A ticket on a settled bill reopens that bill, so "It's Paid" shows as
      // saved and saving again cannot record the sale twice.
      if (ticket.billed && ticket.orderId) {
        setKotViewOpen(false)
        navigate(billingUrlForOrder(ticket.orderId), { replace: true })
        return
      }

      // A ticket on a paid bill is not pinned (it would be billed twice); its
      // items are loaded into the cart so the cashier can see — and re-order —
      // what was served.
      if (ticket.billed) {
        const paidTicket = ticket
        setOrderType(paidTicket.orderType)
        setLines(
          paidTicket.items.map((item, index) => ({
            id: `paid-${paidTicket.id}-${index}`,
            itemId: item.itemId ?? matchMenuItemId(item.name, loaded.current.menuItems),
            name: item.name,
            ...lineChoices(item),
            price: item.price,
            qty: item.qty,
            note: item.note || undefined,
          })),
        )
        if (paidTicket.customerName) {
          setCustomer((prev) =>
            prev.name.trim()
              ? prev
              : { ...prev, name: paidTicket.customerName ?? '' },
          )
        }
        setKotViewOpen(false)
        navigate('/billing', { replace: true })
        return
      }

      setOrderType(ticket.orderType)
      let nextTableId = ''
      if (ticket.tableId && ticket.tableId !== 'no-table') {
        nextTableId = ticket.tableId
      } else if (openKotTableIdFromUrl) {
        nextTableId = openKotTableIdFromUrl
      } else if (ticket.tableNo) {
        const match = Object.values(loaded.current.tablesById).find(
          (row) =>
            row.tableNo === ticket!.tableNo ||
            String(row.tableNo) === String(ticket!.tableNo),
        )
        if (match) nextTableId = match.id
      }
      if (nextTableId) {
        setTableId(nextTableId)
        if (ticket.persons > 0) setGuests(ticket.persons)
      }
      if (ticket.customerName) {
        setCustomer((prev) =>
          prev.name.trim()
            ? prev
            : { ...prev, name: ticket!.customerName ?? '' },
        )
      }
      setPinnedKotId(ticket.id)
      // Walk-in: the opened ticket joins the billable session so its items
      // land on the same bill as every KOT sent after it.
      if (!nextTableId) appendWalkInKotId(ticket.id)
      setFocusKotNo(ticket.kotNo)
      setKotViewOpen(false)
      if (toastedOpenKotRef.current !== id) {
        toastedOpenKotRef.current = id
        showToast(
          nextTableId
            ? `Opened KOT ${ticket.kotNo} · Table ${ticket.tableNo}`
            : `Opened KOT ${ticket.kotNo} in billing`,
        )
      }
      navigate('/billing', { replace: true })
    }

    void openKotInBilling(openKotId)
    return () => {
      cancelled = true
    }
  }, [
    openKotId,
    openKotTableIdFromUrl,
    encryptedOutletId,
    navigate,
  ])

  /** Deep-link from the header's On Hold drawer -> resume that held (draft) bill. */
  const resumeDraftId = searchParams.get('resumeDraft')
  useEffect(() => {
    if (!resumeDraftId || !encryptedOutletId) return
    let cancelled = false
    listDraftBillsApi(encryptedOutletId)
      .then((rows) => {
        if (cancelled) return
        const draft = rows.map(toDraftBill).find((row) => row.id === resumeDraftId)
        if (draft) resumeDraft(draft)
        else showToast('That held bill is no longer available')
      })
      .catch(() => {
        if (!cancelled) showToast('Could not open the held bill')
      })
      .finally(() => {
        if (!cancelled) navigate('/billing', { replace: true })
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumeDraftId, encryptedOutletId])

  /** Deep-link from Advance Order → load that booking into the cart to settle it. */
  const openAdvanceId = searchParams.get('openAdvance')
  useEffect(() => {
    if (!openAdvanceId || !encryptedOutletId || menuLoading) return

    let cancelled = false

    async function openAdvanceInBilling(id: string) {
      // Yield so React Strict Mode's dev remount can cancel the first run cleanly.
      await Promise.resolve()
      if (cancelled) return

      let booking: AdvanceOrderDto
      try {
        booking = await getAdvanceOrderApi(encryptedOutletId!, id)
      } catch (error) {
        if (!cancelled) {
          showToast(
            error instanceof Error
              ? error.message
              : 'Could not open the advance order in billing',
          )
        }
        return
      }
      if (cancelled) return
      if (booking.status !== 'booked' && booking.status !== 'confirmed') {
        showToast(`Advance order ${booking.adv_order_no} is ${booking.status}`)
        navigate('/billing', { replace: true })
        return
      }

      setLines(
        booking.items.map((item, index) => ({
          id: `advance-${booking.id}-${index}`,
          itemId: matchMenuItemId(item.name, menuItems),
          name: item.name,
          ...lineChoices(item),
          price: Number(item.unit_price || 0),
          qty: Number(item.qty || 0),
          note: item.note || undefined,
        })),
      )
      if (booking.order_type === 'delivery' || booking.order_type === 'pick-up') {
        setOrderType(booking.order_type)
      } else {
        setOrderType('dine-in')
      }
      setCustomer((prev) => ({
        ...prev,
        name: booking.customer_name || '',
        mobile: booking.customer_phone || '',
      }))
      setPinnedKotId(null)
      setFocusKotNo(null)
      clearWalkInKotSession()
      setResumeOrderId(null)
      setAdvanceBooking({
        id: booking.id,
        advNo: booking.adv_order_no,
        advance: Number(booking.advance_amount || 0),
      })
      showToast(`Opened advance order ${booking.adv_order_no} in billing`)
      navigate('/billing', { replace: true })
    }

    void openAdvanceInBilling(openAdvanceId)
    return () => {
      cancelled = true
    }
  }, [openAdvanceId, encryptedOutletId, menuItems, menuLoading, navigate])

  /** Deep-link from Live Orders → load that order into the cart to settle it. */
  const openOrderId = searchParams.get('openOrder')
  const toastedOpenOrderRef = useRef<string | null>(null)
  useEffect(() => {
    if (!openOrderId || !encryptedOutletId || menuLoading) return

    let cancelled = false

    async function openOrderInBilling(id: string) {
      // Yield so React Strict Mode's dev remount can cancel the first run cleanly.
      await Promise.resolve()
      if (cancelled) return

      let order: OrderDto
      try {
        order = await openOrderApi(encryptedOutletId!, id)
      } catch (error) {
        if (!cancelled) {
          showToast(
            error instanceof Error
              ? error.message
              : 'Could not open the order in billing',
          )
        }
        return
      }
      if (cancelled) return
      if (order.status === 'cancelled') {
        showToast(`Order ${order.order_no} is cancelled and cannot be opened in billing`)
        navigate('/billing', { replace: true })
        return
      }

      // Order items are a name/qty/price snapshot with no menu FK, so the menu
      // row is matched by name to recover the tax slabs the bill panel prices
      // lines with. An unmatched item still bills, just untaxed.
      const opened: CartLine[] = order.items.map((item, index) => ({
          id: `order-${order.id}-${index}`,
          itemId: matchMenuItemId(item.name, loaded.current.menuItems),
          name: item.name,
          ...lineChoices(item),
          price: Number(item.unit_price || 0),
          qty: Number(item.qty || 0),
          note: item.note || undefined,
        }))
      setLines(opened)
      openedBill.current = { orderId: order.id, lines: opened }
      if (
        order.order_type === 'delivery' ||
        order.order_type === 'pick-up'
      ) {
        setOrderType(order.order_type)
      } else {
        setOrderType('dine-in')
      }
      setCustomer((prev) =>
        prev.name.trim()
          ? prev
          : {
              ...prev,
              name: order.customer_name || '',
              mobile: order.customer_phone || '',
            },
      )
      setPinnedKotId(null)
      setFocusKotNo(null)
      clearWalkInKotSession()
      setResumeOrderId(order.id)
      setResumeOrderNo(order.order_no)
      const alreadyPaid = order.status === 'paid'
      setPaidOrderId(alreadyPaid ? order.id : null)
      setItsPaid(alreadyPaid)
      if (toastedOpenOrderRef.current !== id) {
        toastedOpenOrderRef.current = id
        showToast(`Opened order ${order.order_no} in billing`)
      }
      navigate('/billing', { replace: true })
    }

    void openOrderInBilling(openOrderId)
    return () => {
      cancelled = true
    }
  }, [openOrderId, encryptedOutletId, menuLoading, navigate])

  // Display settings: menu on the right of the bill (Touch Screen layout only).
  const menuOnRight = useMenuOnRight()
  // Manual favorites first, then best sellers fill the outlet's favorite slots.
  const { favoriteIds } = useFavoriteItems(menuItems)

  const filteredItems = useMemo(() => {
    // A typed short code looks across the whole menu, not just the open category.
    const codeLookup = shortCode.trim() !== ''
    const byName = (a: MenuItemRow, b: MenuItemRow) => a.name.localeCompare(b.name)
    const sorted = [...menuItems]
    // Display Settings > Item Sorting; Custom keeps the menu's own rank order.
    if (display.itemSorting === 'A-Z') sorted.sort(byName)
    else if (display.itemSorting === 'Z-A') sorted.sort((a, b) => byName(b, a))
    else if (display.itemSorting === 'Category')
      sorted.sort((a, b) => a.categoryId.localeCompare(b.categoryId) || byName(a, b))
    else sorted.sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0))
    return sorted.filter((item) => {
      if (codeLookup) {
        if (!matchesShortCode(item, shortCode)) return false
        if (search.trim() && !itemNameMatchesQuery(item.name, search)) return false
        return true
      }
      if (railCategoryId === FAVORITES_ID) {
        if (!favoriteIds.has(item.id)) return false
      } else if (railCategoryId === ALL_CATEGORIES_ID) {
        // show every item across all sub-categories
      } else if (item.categoryId !== railCategoryId) {
        return false
      }
      if (dropdownCategory !== 'all' && item.categoryId !== dropdownCategory) {
        return false
      }
      if (search.trim()) {
        if (!itemNameMatchesQuery(item.name, search)) return false
      }
      return true
    })
  }, [railCategoryId, dropdownCategory, search, shortCode, favoriteIds, menuItems, display.itemSorting])


  // An item with variations / add-ons waits here for the cashier's choices.
  const [optionsItem, setOptionsItem] = useState<MenuItemRow | null>(null)

  function addConfiguredItem(item: MenuItemRow, priced: PricedSelection) {
    setLines((prev) => {
      const existing = prev.find(
        (line) => line.itemId === item.id && line.optionKey === priced.key,
      )
      if (existing) {
        return prev.map((line) =>
          line.id === existing.id ? { ...line, qty: line.qty + 1 } : line,
        )
      }
      const newLine = {
        id: `line-${item.id}-${Date.now()}`,
        itemId: item.id,
        name: priced.name,
        ...lineChoices(priced),
        price: priced.price,
        qty: 1,
        optionKey: priced.key,
      }
      return cartPosition === 'top' ? [newLine, ...prev] : [...prev, newLine]
    })
    setOptionsItem(null)
    showToast(`Added ${priced.name}`)
  }

  function addItem(item: MenuItemRow) {
    if (!item.available) return
    if (item.options) {
      setOptionsItem(item)
      return
    }
    setLines((prev) => {
      const existing = prev.find(
        (line) => line.itemId === item.id && !line.optionKey,
      )
      if (existing) {
        return prev.map((line) =>
          line.id === existing.id ? { ...line, qty: line.qty + 1 } : line,
        )
      }
      const newLine = {
        id: `line-${item.id}-${Date.now()}`,
        itemId: item.id,
        name: item.name,
        price: item.price,
        qty: 1,
      }
      return cartPosition === 'top' ? [newLine, ...prev] : [...prev, newLine]
    })
  }

  function addOpenItem(item: { name: string; price: number }) {
    const itemId = `open-${item.name.toLowerCase()}-${item.price}`
    setLines((prev) => {
      const existing = prev.find((line) => line.itemId === itemId)
      if (existing) {
        return prev.map((line) =>
          line.id === existing.id ? { ...line, qty: line.qty + 1 } : line,
        )
      }
      const newLine = {
        id: `line-${itemId}-${Date.now()}`,
        itemId,
        name: item.name,
        price: item.price,
        qty: 1,
      }
      return cartPosition === 'top' ? [newLine, ...prev] : [...prev, newLine]
    })
    showToast(`Added ${item.name}`)
  }

  function quickAddFromSearch() {
    const q = search.trim().toLowerCase()
    if (q === 'oi') {
      setSearch('')
      setOpenItemModalOpen(true)
      return
    }
    const item = findBySearchQuery(menuItems, search)
    if (!item) {
      showToast('No matching item found')
      return
    }
    addItem(item)
    setSearch('')
    showToast(`Added ${item.name}`)
  }

  function quickAddFromShortCode() {
    const input = shortCode.trim()
    if (input === '00') {
      setShortCode('')
      setOpenItemModalOpen(true)
      return
    }
    const { item, matches } = resolveByShortCode(menuItems, shortCode)
    if (!item) {
      if (matches.length > 1) {
        showToast(`Multiple items match "${shortCode.trim()}"`)
      } else {
        showToast('No item for this short code')
      }
      return
    }
    addItem(item)
    setShortCode('')
    showToast(`Added ${item.name}`)
  }

  // A KOT opened from Live Orders has no bill yet: Cancel on the action row cancels that KOT
  // (a loaded order cancels the order instead, below).
  const pinnedKot = pinnedKotId ? (kotTickets.find((t) => t.id === pinnedKotId) ?? null) : null

  /**
   * After a reopened bill is saved: take what was removed off its kitchen
   * tickets. Returns the cart lines the kitchen has not had.
   */
  async function syncReopenedKitchen(orderId: string, kots: KotDto[] = []) {
    const opened =
      openedBill.current?.orderId === orderId ? openedBill.current.lines : lines
    const unsent = await syncKitchenWithBill(encryptedOutletId!, {
      kots,
      opened,
      cart: lines,
      billed: tableKotSummary.flatMap((kot) => kot.items),
    })
    openedBill.current = { orderId, lines }
    return unsent
  }

  /** KOT on a reopened bill: same order, old tickets corrected, only new items sent. */
  async function sendReopenedKot(
    orderId: string,
    print: boolean,
    charges?: BillChargesSnapshot,
  ) {
    if (!encryptedOutletId) return
    const items = [...lines, ...tableKotSummary.flatMap((kot) => kot.items)].map(
      (line) => ({
        name: line.name,
        ...lineChoices(line),
        note: line.note,
        qty: line.qty,
        unit_price: line.price,
        total_price: Math.round(line.price * line.qty * 100) / 100,
      }),
    )
    const subtotal = items.reduce((sum, item) => sum + item.total_price, 0)
    try {
      const order = await updateOrderApi(encryptedOutletId, orderId, {
        action: 'edit',
        customer_name: customer.name.trim(),
        customer_phone: customer.mobile.trim(),
        my_amount: subtotal,
        tax: charges?.tax ?? 0,
        tax_breakdown: charges?.taxBreakdown ?? [],
        round_off: charges?.roundOff ?? 0,
        discount: charges?.discount ?? 0,
        grand_total:
          charges && Number.isFinite(charges.billTotal) ? charges.billTotal : subtotal,
        items,
      })
      const unsent = await syncReopenedKitchen(orderId, order.kots)
      const ticket = createKotFromLines(unsent, orderNote)
      let sent: KotTicket | null = null
      if (ticket) {
        const dto = await createKotApi(encryptedOutletId, kotPayloadFromTicket(ticket))
        notifyStockWarnings(dto.stock_warnings)
        await adoptOrderKotsApi(encryptedOutletId, orderId, [dto.id])
        sent = { ...ticket, id: dto.id, kotNo: dto.kot_no, orderId }
        setKotTickets(appendKotTicket(sent))
      }
      setOrderNote('')
      // A paid bill is finished with; an open one stays on screen to be settled.
      if (orderId === paidOrderId) {
        setLines([])
        clearWalkInKotSession()
        setCustomer(EMPTY_CUSTOMER)
        setResumeOrderId(null)
        setPaidOrderId(null)
        setItsPaid(false)
      }
      if (sent && print) {
        setAutoPrintKot(true)
        setPrintTicket(sent)
      }
      showToast(sent ? `KOT ${sent.kotNo} sent` : 'Bill and kitchen tickets updated')
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to send KOT')
    }
  }

  /** Remove an item already sent to the kitchen, once a reason is given. */
  async function removeKotItem({
    ticketId,
    itemId,
    reason,
  }: {
    ticketId: string
    itemId: string
    reason: string
  }) {
    const ticket = kotTickets.find((t) => t.id === ticketId)
    const itemIndex = ticket?.items.findIndex((item) => item.id === itemId) ?? -1
    if (!ticket || itemIndex < 0 || !encryptedOutletId) return
    const items = ticket.items.filter((_, index) => index !== itemIndex)
    const withoutItem = (tickets: KotTicket[]) =>
      tickets
        .map((t) => (t.id === ticketId ? { ...t, items } : t))
        .filter((t) => t.items.length > 0)
    const onTable = ticket.tableId !== 'no-table'
    const orderId =
      ticket.orderId ??
      (onTable
        ? getTableSession(ticket.tableId)?.orderId
        : walkInKotIds.includes(ticket.id)
          ? resumeOrderId
          : null) ??
      null
    const billTickets = withoutItem(kotTickets).filter(
      (t) =>
        !t.billed &&
        (onTable
          ? t.tableId === ticket.tableId
          : t.id === ticketId ||
              walkInKotIds.includes(t.id) ||
              (orderId !== null && t.orderId === orderId)),
    )
    let result: Awaited<ReturnType<typeof removeSentItem>>
    try {
      result = await removeSentItem({
        outletId: encryptedOutletId,
        ticket,
        itemIndex,
        orderId,
        billTickets,
        tax: kotTaxTotals(billTickets),
        reason,
      })
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not remove the item')
      return
    }
    setKotTickets((prev) => {
      const next = withoutItem(prev)
      replaceKotTickets(next)
      return next
    })
    if (result === 'bill-cancelled' && orderId === resumeOrderId) setResumeOrderId(null)
    showToast(
      result === 'stale-bill'
        ? 'Removed from the kitchen, but the bill was not updated'
        : `Item removed · ${reason}`,
    )
  }

  async function cancelKot(id: string, reason: string) {
    if (!encryptedOutletId) return
  // Cancelling a KOT has to happen on the server too. Only hiding it here would
  // leave it cooking on the kitchen screen and out of the dashboard's Leakage
  // "Cancelled" count. A ticket the server never saw (a `kot-...` id) has
  // nothing to cancel there.
    try {
      if (isServerBackedKotId(id)) {
        await updateKotApi(encryptedOutletId, id, { status: 'Cancelled', reason })
      }
      removeKotTicket(id)
      setKotTickets(loadAllKotTickets())
      showToast('KOT cancelled')
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Could not cancel the KOT',
      )
    }
  }

  function changeQty(lineId: string, qty: number) {
    if (qty < 1) {
      setLines((prev) => prev.filter((line) => line.id !== lineId))
      return
    }
    setLines((prev) =>
      prev.map((line) => (line.id === lineId ? { ...line, qty } : line)),
    )
  }

  function changeLineNote(lineId: string, note: string) {
    setLines((prev) =>
      prev.map((line) => (line.id === lineId ? { ...line, note } : line)),
    )
  }

  /** Header Bill No box: find the bill with that number and open it to settle or reprint. */
  async function openBillByNumber(value: string) {
    const wanted = value.trim()
    if (!wanted) return
    if (!encryptedOutletId) {
      showToast('No outlet selected — open Billing from the sidebar')
      return
    }
    if (lines.length > 0) {
      showToast('Save or clear the current cart before opening another bill')
      return
    }
    try {
      const page = await listOrdersApi(encryptedOutletId, {
        search: wanted,
        page_size: 100,
      })
      // The search is a "contains" match, so 12 also finds 112: open only the exact number.
      const exact = page.results.filter(
        (order) => (order.bill_no ?? '').trim().toLowerCase() === wanted.toLowerCase(),
      )
      if (exact.length === 0) {
        showToast(`No bill found with number ${wanted}`)
        return
      }
      if (exact.length > 1) {
        showToast(`${exact.length} bills share number ${wanted} — open All Orders to pick one`)
        return
      }
      setBillNo('')
      navigate(`/billing?openOrder=${encodeURIComponent(exact[0].id)}`)
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not search for the bill')
    }
  }

  function ensureBillNo() {
    if (draftBillNo) return draftBillNo
    const next = String(800 + Math.floor(Math.random() * 199) + 1)
    setDraftBillNo(next)
    return next
  }

  function openPartPayment() {
    if (billTotal <= 0) {
      showToast('Add items before part payment')
      setPayment('cash')
      return
    }
    ensureBillNo()
    setPayment('part')
    setPartPaymentOpen(true)
  }

  function handlePaymentChange(method: PaymentMethod) {
    if (method === 'part') {
      openPartPayment()
      return
    }
    if (method === 'other') {
      // The platform is picked in the Other Payment popup (BillPanel).
      setPayment('other')
      setPartPaymentOpen(false)
      setOtherPayment((prev) => prev ?? { type: OTHER_PAYMENT_TYPES[0], note: '' })
      return
    }
    if (method === 'due') {
      if (!customer.mobile.trim()) {
        setDueAlertOpen(true)
        return
      }
      if (!isCustomerComplete(customer)) {
        setPayment('due')
        setCustomerFormOpen(true)
        setShowCustomerErrors(true)
        setCustomerErrors(customerFieldErrors(customer))
        showToast('Please fill all compulsory customer fields')
        return
      }
      setPayment('due')
      setPartPaymentOpen(false)
      setOtherPayment(null)
      setCardOption('')
      return
    }
    setPayment(method)
    setPartPaymentOpen(false)
    setCustomerFormOpen(false)
    setShowCustomerErrors(false)
    setCustomerErrors({})
    setOtherPayment(null)
    setCardOption('')
  }

  function appendWalkInKotId(id: string) {
    sessionKotIds.current.add(id)
    setWalkInKotIds((prev) => (prev.includes(id) ? prev : [...prev, id]))
  }

  function clearWalkInKotSession() {
    setWalkInKotIds([])
  }

  function clearBillForNextCustomer() {
    setLines([])
    setOrderNote('')
    setPinnedKotId(null)
    setFocusKotNo(null)
    clearWalkInKotSession()
    setOrderType('dine-in')
    setSubOrderType('')
    setPayment('cash')
    setTableId('')
    setGuests(0)
    setComplimentary(false)
    setItsPaid(false)
    setAdvanceBooking(null)
    setLoyalty(false)
    setFeedbackSms(false)
    setCustomer(EMPTY_CUSTOMER)
    setCustomerErrors({})
    setShowCustomerErrors(false)
    setCustomerFormOpen(false)
    setSettlementAmount(null)
    setOtherPayment(null)
    setCardOption('')
    setActiveDraftId(null)
    setResumeOrderId(null)
  }

  // Emptying the cart of a resumed held bill (Delete All, or removing the last item)
  // discards it: drop the held copy and the customer / note it carried, so the next
  // hold starts clean and the held list no longer shows it.
  useEffect(() => {
    if (lines.length > 0 || !activeDraftId) return
    if (encryptedOutletId) {
      deleteDraftBillApi(encryptedOutletId, activeDraftId)
        .catch(() => undefined)
        .finally(() => void refreshDraftCount())
    }
    setActiveDraftId(null)
    setCustomer(EMPTY_CUSTOMER)
    setCustomerErrors({})
    setShowCustomerErrors(false)
    setOrderNote('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines.length, activeDraftId])

  async function refreshDraftCount() {
    if (!encryptedOutletId) return
    try {
      const rows = await listDraftBillsApi(encryptedOutletId)
      setDraftCount(rows.length)
    } catch {
      setDraftCount(0)
    }
  }

  async function startSaveDraft() {
    if (lines.length === 0) {
      showToast('Add items before putting a bill on hold')
      return
    }
    if (!encryptedOutletId) {
      showToast('No outlet selected — open Billing from the sidebar')
      return
    }
    // A second tap while saving would hold the same bill twice.
    if (holdingRef.current) return
    holdingRef.current = true
    // A bill held again keeps its token.
    const held = (await listDraftBillsApi(encryptedOutletId).catch(() => [])).map(toDraftBill)
    const tokenNo = held.find((draft) => draft.id === activeDraftId)?.tokenNo ?? nextHoldToken(held)
    const payload = toDraftBillPayload({
      tokenNo,
      tableId,
      tableNo: selectedTableNo,
      guests,
      orderType,
      payment,
      lines,
      orderNote,
      customer,
    })
    const createDraft = () =>
      saveDraftBillApi(encryptedOutletId, {
        ...payload,
        client_key: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      })
    try {
      let saved
      if (activeDraftId) {
        try {
          saved = await updateDraftBillApi(encryptedOutletId, activeDraftId, payload)
        } catch (error) {
          // The held bill this cart came from is gone (deleted from the Held Bills
          // list, or resumed and billed elsewhere): hold it again as a new one.
          if (!(error instanceof Error) || !/not found/i.test(error.message)) throw error
          saved = await createDraft()
        }
      } else {
        saved = await createDraft()
      }
      setActiveDraftId(saved.id)
      await refreshDraftCount()
      clearBillForNextCustomer()
      const name = customer.name.trim()
      showToast(`Bill put on hold${name ? ` for ${name}` : ''} — token ${tokenNo}`)
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Failed to put the bill on hold',
      )
    } finally {
      holdingRef.current = false
    }
  }

  function resumeDraft(draft: DraftBill) {
    setLines(draft.lines)
    setTableId(draft.tableId)
    setGuests(draft.guests)
    setOrderType(draft.orderType)
    setPayment(draft.payment === 'part' ? 'cash' : draft.payment)
    setOrderNote(draft.orderNote)
    setCustomer(draft.customer)
    setActiveDraftId(draft.id)
    setDraftsOpen(false)
    setPartPaymentOpen(false)
    setKotViewOpen(false)
    setResumeOrderId(null)
    showToast(
      draft.tableNo !== 'No table'
        ? `Held bill resumed · Table ${draft.tableNo}`
        : 'Held bill resumed',
    )
  }

  // The bill is saved with the customer details already on the panel — no
  // extra name/phone prompt. `finalBillOpen` is only the trigger now, set after
  // the charges snapshot has been committed to state.
  useEffect(() => {
    if (!finalBillOpen) return
    setFinalBillOpen(false)
    void settleTableBill(finalBillAction, {
      name: customer.name,
      phone: customer.mobile,
    }).finally(() => {
      keepActionLock.current = false
      unlockActions()
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fires once per trigger
  }, [finalBillOpen])

  function newOrder() {
    // The cart is cleared only once a destination is chosen (the No Table /
    // Table popup can be dismissed), and by hand because going to No Table
    // lands on this same screen, which would otherwise keep the old bill.
    // From the KOT view the destination is this same route, so the view is
    // closed by hand or the button would appear to do nothing.
    startNewOrder({
      onNavigate: () => {
        clearBillForNextCustomer()
        setKotViewOpen(false)
      },
    })
  }

  const tableKotTickets = useMemo(
    () => ticketsForTable(kotTickets, tableId),
    [kotTickets, tableId],
  )

  // Forget walk-in tickets that were paid elsewhere. Only tickets we can see
  // *and* that are billed are dropped: a just-sent KOT may be in the session
  // a beat before it reaches `kotTickets`, and must not be pruned.
  useEffect(() => {
    const paid = new Set(kotTickets.filter((t) => t.billed).map((t) => t.id))
    if (paid.size === 0) return
    setWalkInKotIds((prev) =>
      prev.some((id) => paid.has(id)) ? prev.filter((id) => !paid.has(id)) : prev,
    )
    setPinnedKotId((prev) => (prev && paid.has(prev) ? null : prev))
  }, [kotTickets])

  // The counter sale's tickets are remembered across reloads, but a ticket that
  // was sent in an earlier visit and has since been given its own bill (printed,
  // not yet paid) belongs to THAT bill. Carrying it into a fresh bill showed a
  // total over an empty cart. While a printed bill is being settled here
  // (`resumeOrderId`) its tickets stay.
  useEffect(() => {
    if (resumeOrderId) return
    const stale = new Set(
      kotTickets
        .filter(
          (t) =>
            t.billNo &&
            walkInKotIds.includes(t.id) &&
            !sessionKotIds.current.has(t.id),
        )
        .map((t) => t.id),
    )
    if (stale.size === 0) return
    setWalkInKotIds((prev) => prev.filter((id) => !stale.has(id)))
  }, [kotTickets, walkInKotIds, resumeOrderId])

  const hasTableSelected = Boolean(tableId)

  const tableKotSummary = useMemo(() => {
    const toSummary = (t: KotTicket) => ({
      id: t.id,
      kotNo: t.kotNo,
      amount: kotTicketAmount(t),
      createdAt: t.createdAt,
      persons: t.persons,
      items: t.items.map((item) => ({
        id: item.id,
        // Carried through so the bill panel can price KOT lines with the same
        // tax engine as the live cart — a table bill is mostly KOT lines.
        itemId: item.itemId,
        name: item.name,
        ...lineChoices(item),
        qty: item.qty,
        price: item.price,
        note: item.note,
      })),
    })

    // A ticket whose bill is already paid (`billed`) is finished business:
    // the KOT view hides it, so the bill must not keep adding it up either —
    // that was the amount that appeared with an empty cart.
    if (hasTableSelected) {
      const base = tableKotTickets.filter((t) => !t.billed).map(toSummary)
      if (
        pinnedKotId &&
        !base.some((row) => row.id === pinnedKotId)
      ) {
        const pinned = kotTickets.find((t) => t.id === pinnedKotId)
        if (pinned && !pinned.billed) return [...base, toSummary(pinned)]
      }
      return base
    }

    // Walk-in: every KOT sent in this counter sale shares one bill. Session
    // ids persist across reloads; the pin alone used to bill a single ticket
    // and strand the rest as their own bills.
    const sessionTickets = walkInKotIds
      .map((id) => kotTickets.find((t) => t.id === id))
      .filter((t): t is KotTicket => Boolean(t) && !t?.billed)
    if (sessionTickets.length > 0) {
      return sessionTickets.map(toSummary)
    }
    if (pinnedKotId) {
      const pinned = kotTickets.find((t) => t.id === pinnedKotId)
      return pinned && !pinned.billed ? [toSummary(pinned)] : []
    }
    return []
  }, [
    hasTableSelected,
    tableKotTickets,
    pinnedKotId,
    walkInKotIds,
    kotTickets,
  ])

  const currentLinesTotal = useMemo(
    () => lines.reduce((sum, line) => sum + line.price * line.qty, 0),
    [lines],
  )

  const selectedQtyByItemId = useMemo(() => {
    const map: Record<string, number> = {}
    for (const line of lines) {
      map[line.itemId] = (map[line.itemId] ?? 0) + line.qty
    }
    return map
  }, [lines])

  const kotTotal = useMemo(
    () => tableKotSummary.reduce((sum, k) => sum + k.amount, 0),
    [tableKotSummary],
  )

  // Table KOTs (and the walk-in KOT session) fold into the bill total.
  const billTotal =
    hasTableSelected || pinnedKotId || walkInKotIds.length > 0
      ? currentLinesTotal + kotTotal
      : currentLinesTotal

  const payableTotal =
    pendingCharges?.settlementTotal ?? settlementAmount ?? billTotal

  const selectedTableNo =
    tablesById[tableId]?.tableNo ?? 'No table'

  useEffect(() => {
    setSettlementAmount(null)
  }, [billTotal])

  function createKotFromLines(
    sourceLines: CartLine[],
    note?: string,
  ): KotTicket | null {
    if (sourceLines.length === 0) return null
    const table = tablesById[tableId]
    const kotKey = tableId || `order-${orderType}-${Date.now()}`
    const kotNo = nextKotNoForTable(kotTickets, kotKey)
    const displayTableNo =
      table?.tableNo ??
      (orderType === 'delivery'
        ? 'Delivery'
        : orderType === 'pick-up'
          ? 'Parcel'
          : orderType === 'other'
            ? 'Other'
            : 'Counter')
    const displayToken = randomDisplayToken(
      kotTickets.map((ticket) => ticket.displayToken).filter((n): n is number => n != null),
    )
    return {
      id: `kot-${kotKey}-${kotNo}-${Date.now()}`,
      kotNo,
      displayToken,
      tableId: tableId || 'no-table',
      tableNo: displayTableNo,
      orderType,
      source: 'billing',
      biller: billerName,
      persons: guests > 0 ? guests : table?.persons ?? 0,
      createdAt: Date.now(),
      status: 'active',
      customerName: customer.name.trim() || undefined,
      note: note?.trim() || undefined,
      items: sourceLines.map((line) => ({
        id: line.id,
        itemId: line.itemId,
        name: line.name,
        ...lineChoices(line),
        qty: line.qty,
        price: line.price,
        note: line.note,
      })),
    }
  }

  async function settleTableBill(
    action: 'Save' | 'Save & Print' | 'Save & eBill',
    customerInfo: { name: string; phone: string },
  ) {
    const bill = ensureBillNo()
    const kotKey = tableId || 'no-table'
    let printedOrderId: string | null = null
    let printedBillNo: number | null = null
    // True once Save & eBill has handed the whole cart to the kitchen: the
    // screen starts fresh, so this bill must not stay "open" for a reprint.
    let cartHandedOff = false
    // True once "It's Paid" closed the order on the server.
    let paidNow = false

    let items: (LineChoices & {
      name: string
      qty: number
      price: number
      kotNo?: number
    })[]
    let kotCount: number

    const kotsSnapshot = tableKotSummary
    const kotItems = kotsSnapshot.flatMap((kot) =>
      kot.items.map((item) => ({
        name: item.name,
        ...lineChoices(item),
        qty: item.qty,
        price: item.price,
        kotNo: kot.kotNo,
      })),
    )
    kotCount = kotsSnapshot.length

    if (!hasTableSelected) {
      // No table: bill the cart plus any KOT pinned from Kot View. The cart
      // lines stay on screen — Settle & Save clears them (see resumeOrderId).
      items = [
        ...lines.map((line) => ({
          name: line.name,
          ...lineChoices(line),
          qty: line.qty,
          price: line.price,
        })),
        ...kotItems,
      ]
    } else {
      items = kotItems
      const coverPersons =
        guests > 0
          ? guests
          : Math.max(0, ...kotsSnapshot.map((k) => k.persons), 0)

      // Print / eBill → green (printed). Keep KOTs until settlement.
      if (action === 'Save & Print' || action === 'Save & eBill') {
        markTablePrinted(kotKey)
        // The table's order was created `saved` by its first KOT, so printing
        // the bill has to move it to `printed` server-side — otherwise Running
        // Orders keeps showing a saved order and the served tickets on this
        // bill never flip to Printed. Best-effort: the receipt prints either way.
        const sessionOrderId = getTableSession(tableId)?.orderId
        if (encryptedOutletId && sessionOrderId) {
          try {
            const ticketIds = kotsSnapshot
              .map((kot) => kot.id)
              .filter((id) => !id.startsWith('kot-'))
            if (ticketIds.length > 0) {
              await adoptOrderKotsApi(encryptedOutletId, sessionOrderId, ticketIds)
            }
            await reprintOrderApi(encryptedOutletId, sessionOrderId)
          } catch {
            // Keep the local printed flag — allocation below is best-effort too.
          }
        }
      }
      // Do not clear table KOTs here — settlement clears to blank.
      setLines([])
      setOrderNote('')

      // Stash cover size persons on session via guests for later settlement
      if (coverPersons > 0) {
        setGuests(coverPersons)
      }
    }

    if (!hasTableSelected && guests > 0) {
      recordCoverSize(guests, selectedTableNo)
    }

    const subtotal = items.reduce((sum, item) => sum + item.price * item.qty, 0)
    // Bill panel priced tax over the same cart (live lines + sent KOTs), so the
    // print bill reuses it: only the forward slice is added to the subtotal,
    // which keeps Round Off to settlement rounding rather than a tax residual.
    const tax = pendingCharges?.tax ?? 0
    const taxAddedToTotal = pendingCharges?.taxAddedToTotal ?? 0
    const taxBreakdown = pendingCharges?.taxBreakdown ?? []
    const isDelivery = orderType === 'delivery'
    const deliveryCharge = isDelivery ? (pendingCharges?.deliveryCharge ?? 0) : 0
    const containerCharge = isDelivery
      ? (pendingCharges?.containerCharge ?? 0)
      : 0
    const customerPaidAmt = isDelivery ? (pendingCharges?.customerPaid ?? 0) : 0
    const tipAmt = isDelivery ? (pendingCharges?.tip ?? 0) : 0
    const discountAmt = pendingCharges?.discount ?? 0
    const roundOffAmt = pendingCharges?.roundOff ?? 0
    const computedTotal =
      Math.round(
        (subtotal -
          discountAmt +
          taxAddedToTotal +
          deliveryCharge +
          containerCharge +
          roundOffAmt) *
          100,
      ) / 100

    // The bill's money is `computedTotal`. `settlementTotal` in the snapshot
    // is the tendered cash — it belongs in received_amount at settle time,
    // never in grand_total or on the printed receipt.

    // A counter print must not settle: the cart stays editable and Settle &
    // Save closes this same order later (print-then-settle, §21). So create
    // the order — and only for the print actions `reprint` it, which promotes
    // saved → printed and bumps print_count. Plain `Save` stops at `saved`.
    if (!hasTableSelected) {
      if (!encryptedOutletId) {
        showToast('No outlet selected — open Billing from the sidebar')
        return
      }
      const outletId = encryptedOutletId
      // Save & eBill's kitchen ticket gets its number from its own request,
      // which needs no order id, so it is sent alongside the order and the KOT
      // prints after that single round trip instead of after the whole save.
      const sendKotEarly = action === 'Save & eBill' && lines.length > 0
      const earlyKot: Promise<KotTicket | null> | null = sendKotEarly
        ? (async () => {
            const ticket = createKotFromLines(lines, orderNote)
            if (!ticket) return null
            try {
              const saved = await sendKotViaApi(ticket)
              setKotTickets(appendKotTicket(saved))
              appendWalkInKotId(saved.id)
              setLines([])
              setOrderNote('')
              cartHandedOff = true
              setAutoPrintKot(true)
              setPrintTicket({
                ...saved,
                customerName: customerInfo.name.trim() || saved.customerName,
              })
              // Said when the KOT starts printing, not after the rest of the save.
              showToast(`eBill · KOT ${saved.kotNo} sent · printing KOT`)
              return saved
            } catch (kotError) {
              showToast(
                kotError instanceof Error
                  ? `The KOT failed: ${kotError.message}`
                  : 'The KOT failed',
              )
              return null
            }
          })()
        : null
      try {
        const order = await createOrderApi(outletId, {
          order_type: orderTypeForApi(orderType),
          order_type_label: labelForOrderType(orderType),
          sub_order_type: subOrderTypeFor(orderTypeForApi(orderType)),
          customer_name: customerInfo.name.trim(),
          customer_phone: customerInfo.phone.trim(),
          payment_type: paymentTypeLabel(payment, otherPayment?.type, cardOption),
          source: 'billing',
          my_amount: subtotal,
          tax,
          tax_breakdown: taxBreakdown,
          round_off: roundOffAmt,
          discount: discountAmt,
          grand_total: computedTotal,
          items: items.map((item) => ({
            name: item.name,
            ...lineChoices(item),
            qty: item.qty,
            unit_price: item.price,
            total_price: Math.round(item.price * item.qty * 100) / 100,
          })),
        })
        printedOrderId = order.id
        // The billed kitchen ticket was created before this bill existed, so
        // attach it — otherwise it lingers as its own Running Orders row and
        // the kitchen keeps serving a ticket that is already on a printed bill.
        const billedKotIds = tableKotSummary
          .map((kot) => kot.id)
          .filter((id) => !id.startsWith('kot-'))
        // The next requests only need `order.id`, so they run side by side with
        // the KOT send below instead of one after another (each round trip is
        // slow on a remote server). Bill number then reprint stay in order: the
        // reprint event carries the number.
        const adoptBilled =
          billedKotIds.length > 0
            ? adoptOrderKotsApi(outletId, order.id, billedKotIds)
            : Promise.resolve()
        // Allocate the invoice number now — settle would otherwise be the only
        // allocator, and this bill may be printed before anyone pays.
        const billNoAndPrint = allocateBillNoApi(
          outletId,
          order.id,
          orderTypeForApi(orderType),
        ).then(async (withBillNo) => {
          printedBillNo = withBillNo.bill_no ? Number(withBillNo.bill_no) : null
          // Plain `Save` must leave the order `saved` so All Orders shows Saved
          // rather than Printed; the table branch guards this the same way.
          if (action === 'Save & Print' || action === 'Save & eBill') {
            await reprintOrderApi(outletId, order.id)
          }
        })
        // Awaited below; these keep a failure from surfacing as unhandled
        // while the KOT step is still running.
        adoptBilled.catch(() => undefined)
        billNoAndPrint.catch(() => undefined)
        // The eBill KOT (sent above, before the order existed) joins the bill.
        const adoptEarlyKot = earlyKot
          ? earlyKot
              .then(async (saved) => {
                if (saved && !saved.id.startsWith('kot-')) {
                  await adoptOrderKotsApi(outletId, order.id, [saved.id])
                }
              })
              .catch(() => {
                showToast('KOT sent, but it could not be attached to the bill')
              })
          : Promise.resolve()
        // A bill now exists for the advance booking opened in Billing: close
        // the booking (the server records its advance as received on the bill).
        // Best-effort, so a failure here does not undo the saved bill.
        if (advanceBooking) {
          try {
            await completeAdvanceOrderApi(outletId, advanceBooking.id, order.id)
          } catch {
            showToast(
              `Bill saved, but advance order ${advanceBooking.advNo} could not be closed`,
            )
          }
          setAdvanceBooking(null)
        }
        // Save & Print / Save & eBill also send the cart to the kitchen and
        // empty it. The ticket joins this bill's KOT session, so the later
        // settle still bills it (the cart no longer holds those lines).
        if (action === 'Save & Print' && lines.length > 0) {
          const ticket = createKotFromLines(lines, orderNote)
          if (ticket) {
            try {
              const saved = await sendKotViaApi(ticket)
              setKotTickets(appendKotTicket(saved))
              appendWalkInKotId(saved.id)
              if (!saved.id.startsWith('kot-')) {
                await adoptOrderKotsApi(outletId, order.id, [saved.id])
              }
              setLines([])
              setOrderNote('')
              cartHandedOff = true
              // The kitchen ticket prints first, before the bill (the bill is
              // queued to print after the KOT closes). eBill's KOT is sent above.
              let resolve!: (bill: DummyBillData) => void
              const promise = new Promise<DummyBillData>((r) => {
                resolve = r
              })
              billAfterKotRef.current = { promise, resolve }
              setAutoPrintKot(true)
              setPrintTicket({
                ...saved,
                customerName: customerInfo.name.trim() || saved.customerName,
              })
              // Said when the KOT starts printing, not after the rest of the save.
              showToast(`KOT ${saved.kotNo} sent · printing KOT, then bill`)
            } catch (kotError) {
              showToast(
                kotError instanceof Error
                  ? `Bill saved, but the KOT failed: ${kotError.message}`
                  : 'Bill saved, but the KOT failed',
              )
            }
          }
        }
        // Bill number must exist before settling.
        await Promise.all([adoptBilled, billNoAndPrint, adoptEarlyKot])
        // "It's Paid": close the order as paid in full with the chosen method.
        if (itsPaid) {
          try {
            await settleOrderApi(outletId, order.id, {
              payment_type: paymentTypeLabel(payment, otherPayment?.type, cardOption),
              my_amount: subtotal,
              tax,
              tax_breakdown: taxBreakdown,
              round_off: roundOffAmt,
              discount: discountAmt,
              grand_total: computedTotal,
              received_amount: computedTotal,
              settlement_by: billerName || undefined,
            })
            paidNow = true
            setItsPaid(false)
          } catch (payError) {
            showToast(
              payError instanceof Error
                ? `Bill saved, but marking it paid failed: ${payError.message}`
                : 'Bill saved, but marking it paid failed',
            )
          }
        }
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'Failed to save the bill',
        )
        return
      }
    }

    setFinalBillOpen(false)
    setKotViewOpen(false)
    setSettlementAmount(null)
    setPendingCharges(null)
    setCustomer((prev) => ({
      ...prev,
      name: customerInfo.name,
      mobile: customerInfo.phone,
    }))
    if (activeDraftId) {
      if (encryptedOutletId) {
        deleteDraftBillApi(encryptedOutletId, activeDraftId).catch(() => undefined)
      }
      setActiveDraftId(null)
      refreshDraftCount()
    }

    if (cartHandedOff) {
      clearWalkInKotSession()
      setPinnedKotId(null)
      setFocusKotNo(null)
      setCustomer(EMPTY_CUSTOMER)
    } else if (paidNow) {
      // Paid and closed — nothing left to resume, so the cart starts over.
      setLines([])
      setOrderNote('')
      setCustomer(EMPTY_CUSTOMER)
    } else if (printedOrderId) {
      setResumeOrderId(printedOrderId)
    }

    if (action === 'Save & Print' || action === 'Save & eBill') {
      let billNoValue = String(bill)
      if (printedBillNo) {
        billNoValue = String(printedBillNo)
      } else if (encryptedOutletId) {
        const session = getTableSession(tableId)
        if (session?.orderId) {
          try {
            const order = await allocateBillNoApi(
              encryptedOutletId,
              session.orderId,
              orderTypeForApi(orderType),
            )
            if (order.bill_no) billNoValue = String(order.bill_no)
          } catch {
            // Keep the local counter — allocation is best-effort at print time.
          }
        }
      }
      const nextBill: DummyBillData = {
        billNo: billNoValue,
        mode: action === 'Save & eBill' ? 'ebill' : 'print',
        tableNo: selectedTableNo,
        customerName: customerInfo.name,
        customerPhone: customerInfo.phone,
        paymentLabel: paymentTypeLabel(payment, otherPayment?.type, cardOption),
        createdAt: Date.now(),
        items,
        kotCount,
        subtotal,
        tax,
        taxBreakdown,
        total: computedTotal,
        roundOff: roundOffAmt,
        discount: discountAmt,
        orderType,
        deliveryCharge,
        containerCharge,
        customerPaid: customerPaidAmt,
        tip: tipAmt,
        isPaid: paidNow,
      }
      // A saved split prints its bills on eBill, one per share.
      if (action === 'Save & eBill' && splitBills.length > 0) {
        setSplitPrintQueue(splitBills)
        setSplitBills([])
      }
      if (action === 'Save & Print') {
        // Save & Print: when a KOT was sent for this bill, print the kitchen
        // ticket first, then print the bill.
        if (cartHandedOff) {
          setPendingBillAfterKot(nextBill)
          billAfterKotRef.current?.resolve(nextBill)
          showToast(`Bill #${billNoValue} saved · prints after the KOT`)
        } else {
          setDummyBill(nextBill)
          setAutoPrintBill(true)
          setDummyBillOpen(true)
          showToast(`Bill #${billNoValue} · printing bill`)
        }
        return
      }
      if (action === 'Save & eBill') {
        showToast(
          cartHandedOff
            ? `eBill #${billNoValue} saved`
            : `eBill #${billNoValue} generated · saved`,
        )
        return
      }
    }

    showToast(
      `Bill #${bill} · Table ${selectedTableNo} · ${kotCount} KOT${kotCount === 1 ? '' : 's'} merged · saved`,
    )
  }

  async function finalizeTableSettlement(
    amount: number,
    due = 0,
    charges?: BillChargesSnapshot,
  ) {
    if (!encryptedOutletId) {
      showToast('No outlet selected — open Billing from the sidebar')
      return
    }
    // A due balance must be filed under a named, reachable customer.
    if (due > 0 && !isCustomerComplete(customer)) {
      setCustomerFormOpen(true)
      setShowCustomerErrors(true)
      setCustomerErrors(customerFieldErrors(customer))
      showToast('Enter a valid customer name (3–12 letters) and 10-digit mobile')
      return
    }
    const money = charges ?? pendingCharges
    const tax = money?.tax ?? 0
    const taxBreakdown = money?.taxBreakdown ?? []
    const discountAmt = money?.discount ?? 0
    const roundOffAmt = money?.roundOff ?? 0
    const kotItems = tableKotSummary.flatMap((kot) =>
      kot.items.map((item) => ({
        name: item.name,
        ...lineChoices(item),
        qty: item.qty,
        price: item.price,
      })),
    )

    if (resumeOrderId) {
      // Opened from a Live Orders board: settle THAT order. The cart stays
      // editable, so any change to the lines is written back before the money
      // step — a new bill would leave the original stranded. A printed counter
      // bill (and one opened from Live Orders) bills the pinned KOT too: after
      // a print the cart lines are still there, but the ticket's items only
      // live in tableKotSummary.
      const billedKots = tableKotSummary
      const items = [
        ...lines.map((line) => ({
          name: line.name,
          ...lineChoices(line),
          qty: line.qty,
          unit_price: line.price,
          total_price: Math.round(line.price * line.qty * 100) / 100,
        })),
        ...billedKots.flatMap((kot) =>
          kot.items.map((item) => ({
            name: item.name,
            ...lineChoices(item),
            qty: item.qty,
            unit_price: item.price,
            total_price: Math.round(item.price * item.qty * 100) / 100,
          })),
        ),
      ]
      if (items.length === 0) {
        showToast('Add items before settling')
        return
      }
      const subtotal = items.reduce((sum, item) => sum + item.unit_price * item.qty, 0)
      // `amount` is the tendered cash, so the bill itself is amount + due. Only
      // received_amount carries the short payment — grand_total must keep the
      // full amount or the order's balance_due would be wiped (§5).
      const billTotal = Math.round((amount + due) * 100) / 100
      const billedKotIds = billedKots
        .map((kot) => kot.id)
        .filter((id) => !id.startsWith('kot-'))
      try {
        // Attach every KOT on this bill first — a walk-in session KOT sent
        // after the print would otherwise settle with the money but stay
        // orphaned and surface as a second bill.
        if (billedKotIds.length > 0) {
          await adoptOrderKotsApi(
            encryptedOutletId,
            resumeOrderId,
            billedKotIds,
          )
        }
        const edited = await updateOrderApi(encryptedOutletId, resumeOrderId, {
          action: 'edit',
          customer_name: customer.name.trim(),
          customer_phone: customer.mobile.trim(),
          my_amount: subtotal,
          tax,
          tax_breakdown: taxBreakdown,
          round_off: roundOffAmt,
          discount: discountAmt,
          grand_total: billTotal,
          items,
        })
        await syncReopenedKitchen(resumeOrderId, edited.kots).catch(() =>
          showToast('The kitchen ticket was not updated'),
        )
        await settleOrderApi(encryptedOutletId, resumeOrderId, {
          payment_type: paymentTypeLabel(payment, otherPayment?.type, cardOption),
          my_amount: subtotal,
          tax,
          tax_breakdown: taxBreakdown,
          round_off: roundOffAmt,
          discount: discountAmt,
          grand_total: billTotal,
          received_amount: amount,
          tip: money?.tip && money.tip > 0 ? money.tip : undefined,
          settlement_by: billerName || undefined,
        })
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'Failed to settle the order',
        )
        return
      }
      // The billed KOTs are now on a paid order — drop them from KOT view, or
      // a pinned ticket would survive into the next bill and be billed twice.
      if (billedKots.length > 0) {
        const billedIds = new Set(billedKots.map((kot) => kot.id))
        const remaining = kotTickets.filter((t) => !billedIds.has(t.id))
        if (remaining.length !== kotTickets.length) {
          saveAllKotTickets(remaining)
          setKotTickets(remaining)
        }
        setPinnedKotId(null)
        setFocusKotNo(null)
        clearWalkInKotSession()
      }
      setLines([])
      setOrderNote('')
      setSettlementAmount(null)
      setPendingCharges(null)
      setResumeOrderId(null)
      setCustomer(EMPTY_CUSTOMER)
      if (activeDraftId) {
        deleteDraftBillApi(encryptedOutletId, activeDraftId).catch(() => undefined)
        setActiveDraftId(null)
        refreshDraftCount()
      }
      showToast(
        `Order settled ₹${amount}${due > 0 ? ` · Due ₹${due}` : ''}`,
      )
      return
    }

    if (!hasTableSelected) {
      // Counter sale: persist it as a paid order and push a pending kitchen
      // ticket for the unsent cart lines so Kitchen still sees the sale.
      const items = [
        ...lines.map((line) => ({
          name: line.name,
          ...lineChoices(line),
          qty: line.qty,
          price: line.price,
        })),
        ...kotItems,
      ]
      if (items.length === 0) {
        showToast('Add items before settling')
        return
      }
      const subtotal = items.reduce((sum, item) => sum + item.price * item.qty, 0)
      const unsent = lines.map((line) => ({
        itemId: line.itemId,
        name: line.name,
        ...lineChoices(line),
        qty: line.qty,
        price: line.price,
      }))
      const kots: CreateKotPayload[] =
        unsent.length > 0
          ? [
              {
                order_type: KOT_ORDER_TYPE_UPPER[orderType] ?? 'OTHER',
                source: 'billing',
                table_id: '',
                table_no: '',
                guests: guests > 0 ? guests : 0,
                customer_name: customer.name.trim(),
                item_count: unsent.length,
                items: unsent.map((item) => ({
                  item_id: item.itemId,
                  name: item.name,
                  ...lineChoices(item),
                  qty: item.qty,
                  unit_price: item.price,
                  total_price: Math.round(item.price * item.qty * 100) / 100,
                })),
              },
            ]
          : []
      // An advance booking was part-paid up front: the bill is the balance
      // tendered now plus that advance, and the advance counts as received.
      const advanceCredit = advanceBooking
        ? Math.min(advanceBooking.advance, money?.billTotal ?? advanceBooking.advance)
        : 0
      try {
        const settledOrder = await createAndSettleServerOrder({
          orderType,
          items,
          subtotal,
          tax,
          taxBreakdown,
          roundOff: roundOffAmt,
          discount: discountAmt,
          // `amount` is the tendered cash, so the bill itself is amount + due.
          // Sending the tender as grand_total would make it equal
          // received_amount and wipe balance_due, so the due would never
          // reach the customer ledger (§5) - the toast below would promise a
          // due the API never booked.
          grandTotal: Math.round((amount + due + advanceCredit) * 100) / 100,
          receivedAmount: Math.round((amount + advanceCredit) * 100) / 100,
          tip: money?.tip,
          customerName: customer.name,
          customerPhone: customer.mobile,
          paymentLabel: paymentTypeLabel(payment, otherPayment?.type, cardOption),
          kots,
          adoptKotIds: tableKotSummary
            .map((kot) => kot.id)
            .filter((id) => !id.startsWith('kot-')),
        })
        for (const kot of settledOrder.kots ?? []) {
          notifyStockWarnings(kot.stock_warnings)
        }
        if (advanceBooking) {
          // The bill is settled; closing the booking is best-effort, so a
          // failure here must not look like the payment failed.
          try {
            await completeAdvanceOrderApi(
              encryptedOutletId,
              advanceBooking.id,
              settledOrder.id,
            )
          } catch {
            showToast(
              `Bill settled, but advance order ${advanceBooking.advNo} could not be closed`,
            )
          }
          setAdvanceBooking(null)
        }
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'Failed to save the bill',
        )
        return
      }
      const billedIds = new Set(tableKotSummary.map((kot) => kot.id))
      const remaining = kotTickets.filter((t) => !billedIds.has(t.id))
      if (remaining.length !== kotTickets.length) {
        saveAllKotTickets(remaining)
        setKotTickets(remaining)
      }
      setPinnedKotId(null)
      setFocusKotNo(null)
      clearWalkInKotSession()
      setSettlementAmount(null)
      setPendingCharges(null)
      setLines([])
      setOrderNote('')
      setCustomer(EMPTY_CUSTOMER)
      if (activeDraftId) {
        deleteDraftBillApi(encryptedOutletId, activeDraftId).catch(() => undefined)
        setActiveDraftId(null)
        refreshDraftCount()
      }
      showToast(
        `Settled ₹${amount} · sent to kitchen${due > 0 ? ` · Due ₹${due}` : ''}`,
      )
      return
    }

    // Table sale: send any unsent cart lines as a KOT first, then settle the
    // table order. KOTs stay pending so Kitchen still sees the paid order.
    let kotsSnapshot = ticketsForTable(kotTickets, tableId)
    if (lines.length > 0) {
      const ticket = createKotFromLines(lines, orderNote)
      if (ticket) {
        try {
          const saved = await sendKotViaApi(ticket)
          kotsSnapshot = [...kotsSnapshot, saved]
        } catch (error) {
          showToast(
            error instanceof Error ? error.message : 'Failed to send KOT',
          )
          return
        }
      }
    }
    const coverPersons =
      guests > 0
        ? guests
        : Math.max(0, ...kotsSnapshot.map((k) => k.persons), 0)
    if (coverPersons > 0) {
      recordCoverSize(coverPersons, selectedTableNo)
    }
    try {
      const session = getTableSession(tableId)
      await settleKotOrder({
        outletId: encryptedOutletId,
        orderId: session?.orderId ?? null,
        orderType: orderTypeForApi(orderType),
        orderTypeLabel: labelForOrderType(orderType),
        subOrderType: subOrderTypeFor(orderTypeForApi(orderType)),
        tickets: kotsSnapshot,
        tax: kotTaxTotals(kotsSnapshot),
        paymentLabel: paymentTypeLabel(payment, otherPayment?.type, cardOption),
        customerName: customer.name,
        customerPhone: customer.mobile,
        settlementBy: billerName || undefined,
        tip: pendingCharges?.tip,
        grandTotal: amount,
      })
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Failed to settle the order',
      )
      return
    }
    const remaining = kotTickets.filter((t) => t.tableId !== tableId)
    settleTableSession(tableId, remaining)
    setKotTickets(remaining)
    setLines([])
    setOrderNote('')
    setSettlementAmount(null)
    setGuests(0)
    setTableId('')
    setCustomer(EMPTY_CUSTOMER)
    if (activeDraftId) {
      deleteDraftBillApi(encryptedOutletId, activeDraftId).catch(() => undefined)
      setActiveDraftId(null)
      refreshDraftCount()
    }
    showToast(
      `Settled ₹${amount} · sent to kitchen${due > 0 ? ` · Due ₹${due}` : ''}`,
    )
  }

  /** True when the save step was handed off (the bill is being saved), false when it stopped early. */
  async function startFinalBill(
    action: 'Save' | 'Save & Print' | 'Save & eBill',
  ): Promise<boolean> {
    if (!hasTableSelected) {
      if (lines.length === 0 && tableKotSummary.length === 0) {
        showToast('Add items before saving the bill')
        return false
      }
      if (payment === 'due' && !isCustomerComplete(customer)) {
        setCustomerFormOpen(true)
        setShowCustomerErrors(true)
        setCustomerErrors(customerFieldErrors(customer))
        showToast('Enter a valid customer name (3–12 letters) and 10-digit mobile')
        return false
      }
      setFinalBillAction(action)
      setFinalBillOpen(true)
      return true
    }

    const hasKots = tableKotSummary.length > 0
    if (!hasKots && lines.length === 0) {
      showToast('Add items or send a KOT before saving the bill')
      return false
    }
    if (payment === 'due' && !isCustomerComplete(customer)) {
      setCustomerFormOpen(true)
      setShowCustomerErrors(true)
      setCustomerErrors(customerFieldErrors(customer))
      showToast('Enter a valid customer name (3–12 letters) and 10-digit mobile')
      return false
    }

    // Include any unsent items as the next KOT before merging the bill.
    if (lines.length > 0) {
      const ticket = createKotFromLines(lines, orderNote)
      if (ticket) {
        try {
          const saved = await sendKotViaApi(ticket)
          const next = appendKotTicket(saved)
          setKotTickets(next)
          setLines([])
          setOrderNote('')
        } catch (error) {
          showToast(
            error instanceof Error ? error.message : 'Failed to send KOT',
          )
          return false
        }
      }
    }

    setFinalBillAction(action)
    setFinalBillOpen(true)

    return true
  }

  // One save at a time. Saving takes several requests, and on a slow connection
  // the cart stays on screen meanwhile, so every extra tap used to punch the
  // order again. A lock older than SAVE_LOCK_MS is ignored so a stuck request can
  // never leave the buttons dead.
  const SAVE_LOCK_MS = 20_000
  const actionLock = useRef(0)
  const keepActionLock = useRef(false)
  const [actionBusy, setActionBusy] = useState(false)

  function lockActions(): boolean {
    if (actionLock.current && Date.now() - actionLock.current < SAVE_LOCK_MS) {
      return false
    }
    actionLock.current = Date.now()
    setActionBusy(true)
    return true
  }

  function unlockActions() {
    actionLock.current = 0
    setActionBusy(false)
  }

  // A name typed after the KOT went out is copied onto this bill's tickets, so a
  // reprint carries it. Only a typed name: one left on screen from another bill
  // must not land on these.
  const nameTyped = useRef(false)
  async function saveNameToKots() {
    const name = customer.name.trim()
    if (!nameTyped.current || !name || !encryptedOutletId) return
    nameTyped.current = false
    const onBill = new Set(tableKotSummary.map((kot) => kot.id))
    const targets = kotTickets.filter(
      (t) =>
        (onBill.has(t.id) || (resumeOrderId !== null && t.orderId === resumeOrderId)) &&
        !t.id.startsWith('kot-') &&
        t.customerName !== name,
    )
    if (targets.length === 0) return
    // Shown at once, so an immediate reprint has it.
    for (const ticket of targets) {
      setKotTickets(upsertKotTicketFromServer({ ...ticket, customerName: name }))
    }
    try {
      await Promise.all(
        targets.map((t) =>
          updateKotApi(encryptedOutletId, t.id, { customer_name: name }),
        ),
      )
    } catch {
      showToast('The name could not be saved to the KOT')
    }
  }

  async function handleAction(action: string, charges?: BillChargesSnapshot) {
    if (!lockActions()) return
    keepActionLock.current = false
    // Keyboard shortcuts act without the name box losing focus.
    void saveNameToKots()
    try {
      await runAction(action, charges)
    } finally {
      // A fresh Save keeps the lock until the bill is actually saved (see the
      // finalBillOpen effect); everything else is done once runAction returns.
      if (!keepActionLock.current) unlockActions()
    }
  }

  /** "It's Paid" + Save: settle in one go, under the same lock. */
  async function settleSaveOnce(amount: number, due = 0, charges?: BillChargesSnapshot) {
    if (!lockActions()) return
    try {
      await finalizeTableSettlement(amount, due, charges)
    } finally {
      unlockActions()
    }
  }

  async function runAction(
    action: string,
    charges?: BillChargesSnapshot,
  ) {
    // Display Settings > No. of Persons Mandatory (dine-in, before anything is sent).
    if (
      display.personsMandatory &&
      orderType === 'dine-in' &&
      !resumeOrderId &&
      lines.length > 0 &&
      guests <= 0 &&
      (tablesById[tableId]?.persons ?? 0) <= 0 &&
      ['Save', 'Save & Print', 'Save & eBill', 'KOT', 'KOT & Print'].includes(action)
    ) {
      showToast('Enter the number of persons before saving')
      return
    }
    // A printed or Live Orders bill already exists on the server. Plain Save
    // would create a second order and strand it, so it is refused; the print
    // actions are fine, because printing an existing bill is a reprint.
    if (resumeOrderId && action === 'Save') {
      showToast('This cart is an open order — use Settle & Save to close it')
      return
    }
    if (
      resumeOrderId &&
      (action === 'Save & Print' || action === 'Save & eBill')
    ) {
      if (!encryptedOutletId) {
        showToast('No outlet selected — open Billing from the sidebar')
        return
      }
      // "It's Paid" on an already-punched bill closes that bill as paid — it
      // must not print it a second time.
      if (itsPaid && charges && resumeOrderId !== paidOrderId) {
        setItsPaid(false)
        const payable = Number.isFinite(charges.billTotal)
          ? charges.billTotal
          : charges.settlementTotal
        await finalizeTableSettlement(payable, 0, charges)
        return
      }
      try {
        // The cart of a reopened bill stays editable, so items added after it
        // was opened are written back to the order before it is printed —
        // otherwise the printed bill and All Orders would not show them.
        const billedKots = tableKotSummary
        const syncItems = [
          ...lines.map((line) => ({
            name: line.name,
            ...lineChoices(line),
            qty: line.qty,
            unit_price: line.price,
            total_price: Math.round(line.price * line.qty * 100) / 100,
          })),
          ...billedKots.flatMap((kot) =>
            kot.items.map((item) => ({
              name: item.name,
              ...lineChoices(item),
              qty: item.qty,
              unit_price: item.price,
              total_price: Math.round(item.price * item.qty * 100) / 100,
            })),
          ),
        ]
        const syncSubtotal = syncItems.reduce(
          (sum, item) => sum + item.unit_price * item.qty,
          0,
        )
        // Only what the kitchen has not had goes on an eBill ticket.
        let unsent = lines
        if (charges && syncItems.length > 0) {
          const billedKotIds = billedKots
            .map((kot) => kot.id)
            .filter((id) => !id.startsWith('kot-'))
          if (billedKotIds.length > 0) {
            await adoptOrderKotsApi(encryptedOutletId, resumeOrderId, billedKotIds)
          }
          const edited = await updateOrderApi(encryptedOutletId, resumeOrderId, {
            action: 'edit',
            customer_name: customer.name.trim(),
            customer_phone: customer.mobile.trim(),
            my_amount: syncSubtotal,
            tax: charges.tax,
            tax_breakdown: charges.taxBreakdown,
            round_off: charges.roundOff,
            discount: charges.discount,
            grand_total: Number.isFinite(charges.billTotal)
              ? charges.billTotal
              : syncSubtotal,
            items: syncItems,
          })
          unsent = await syncReopenedKitchen(resumeOrderId, edited.kots)
        }
        const order = await allocateBillNoApi(
          encryptedOutletId,
          resumeOrderId,
          orderTypeForApi(orderType),
        )
        await reprintOrderApi(encryptedOutletId, resumeOrderId)
        if (action === 'Save & eBill' && splitBills.length > 0) {
          setSplitPrintQueue(splitBills)
          setSplitBills([])
        }
        // eBill prints the kitchen ticket, not the bill: send the cart as a
        // KOT on this order (same as a fresh counter eBill) instead of
        // announcing a reprint.
        if (action === 'Save & eBill' && unsent.length > 0) {
          const ticket = createKotFromLines(unsent, orderNote)
          if (ticket) {
            const saved = await sendKotViaApi(ticket)
            setKotTickets(appendKotTicket(saved))
            if (!saved.id.startsWith('kot-')) {
              await adoptOrderKotsApi(encryptedOutletId, resumeOrderId, [saved.id])
            }
            setLines([])
            setOrderNote('')
            clearWalkInKotSession()
            setPinnedKotId(null)
            setFocusKotNo(null)
            setCustomer(EMPTY_CUSTOMER)
            setResumeOrderId(null)
            setAutoPrintKot(true)
            setPrintTicket({
              ...saved,
              customerName: customer.name.trim() || saved.customerName,
            })
            showToast(`eBill · KOT ${saved.kotNo} sent · printing`)
            return
          }
        }
        if (action === 'Save & Print') {
          const nextBill: DummyBillData = {
            billNo: String(order.bill_no ?? ''),
            mode: 'print',
            tableNo: selectedTableNo,
            customerName: customer.name.trim(),
            customerPhone: customer.mobile.trim(),
            paymentLabel: paymentTypeLabel(payment, otherPayment?.type, cardOption),
            createdAt: Date.now(),
            items: syncItems.map((item) => ({
              name: item.name,
              ...lineChoices(item),
              qty: item.qty,
              price: item.unit_price,
            })),
            kotCount: billedKots.length,
            subtotal: syncSubtotal,
            tax: charges?.tax ?? 0,
            taxBreakdown: charges?.taxBreakdown ?? [],
            total: Number.isFinite(charges?.billTotal) ? charges!.billTotal : syncSubtotal,
            roundOff: charges?.roundOff ?? 0,
            discount: charges?.discount ?? 0,
            orderType,
            deliveryCharge: charges?.deliveryCharge,
            containerCharge: charges?.containerCharge,
            customerPaid: charges?.customerPaid,
            tip: charges?.tip,
            isPaid: itsPaid && resumeOrderId === paidOrderId,
          }
          setDummyBill(nextBill)
          setAutoPrintBill(true)
          setDummyBillOpen(true)
          showToast(`Bill #${order.bill_no ?? ''} · printing bill`)
          return
        }
        showToast(
          `Bill #${order.bill_no ?? ''} ready to reprint · order ${order.order_no}`,
        )
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'Failed to reprint the bill',
        )
      }
      return
    }
    if (action === 'Split') {
      if (billTotal <= 0) {
        showToast('Add items before splitting the bill')
        return
      }
      setSplitCharges(charges ?? null)
      setSplitOpen(true)
      return
    }

    if (action === 'KOT' || action === 'KOT & Print') {
      if (lines.length === 0) {
        showToast('Add items before sending KOT')
        return
      }
      if (payment === 'due' && !isCustomerComplete(customer)) {
        setCustomerFormOpen(true)
        setShowCustomerErrors(true)
        setCustomerErrors(customerFieldErrors(customer))
        showToast('Enter a valid customer name (3–12 letters) and 10-digit mobile')
        return
      }

      if (resumeOrderId) {
        await sendReopenedKot(resumeOrderId, action === 'KOT & Print', charges)
        return
      }

      const ticket = createKotFromLines(lines, orderNote)
      if (!ticket) return

      let saved: KotTicket
      try {
        saved = await sendKotViaApi(ticket)
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'Failed to send KOT')
        return
      }

      const next = appendKotTicket(saved)
      setKotTickets(next)
      setLines([])
      setOrderNote('')
      if (!hasTableSelected) {
        // A plain counter KOT is settled from the KOT screen, so Billing starts
        // fresh: nothing sent here is merged into this screen's Total, which
        // reads 0 until new items are added. A ticket opened from the KOT
        // screen is dropped too, or its amount would still show.
        clearWalkInKotSession()
        setPinnedKotId(null)
        setFocusKotNo(null)
        // The name belonged to that order — the next one starts blank.
        setCustomer(EMPTY_CUSTOMER)
      }
      if (action === 'KOT & Print') {
        setAutoPrintKot(true)
        setPrintTicket(saved)
      }
      const destLabel = saved.tableNo ? `${saved.tableNo}` : labelForOrderType(saved.orderType)
      showToast(
        action === 'KOT & Print'
          ? `${destLabel} · KOT ${saved.kotNo} sent · printing`
          : `${destLabel} · KOT ${saved.kotNo} sent`,
      )
      if (hasTableSelected && action !== 'KOT & Print') {
        navigate('/table-view')
      }
      return
    }

    if (action === 'Save') {
      if (lines.length === 0) {
        showToast('Add items before saving')
        return
      }
      if (payment === 'due' && !isCustomerComplete(customer)) {
        setCustomerFormOpen(true)
        setShowCustomerErrors(true)
        setCustomerErrors(customerFieldErrors(customer))
        showToast('Enter a valid customer name (3–12 letters) and 10-digit mobile')
        return
      }

      // Keep charges across startFinalBill (which may clear cart lines / billTotal).
      setPendingCharges(charges ?? null)
      keepActionLock.current = await startFinalBill(action)
      return
    }

    if (action === 'Save & Print' || action === 'Save & eBill') {
      // Keep charges across startFinalBill (which may clear cart lines / billTotal).
      setPendingCharges(charges ?? null)
      keepActionLock.current = await startFinalBill(action)
      return
    }

    if (action === 'Hold') {
      startSaveDraft()
      return
    }

    showToast(`${action} — coming soon`)
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-page">

      <BillingHeader
        billNo={billNo}
        onBillNoChange={setBillNo}
        onBillNoSubmit={(value) => void openBillByNumber(value)}
        onNewOrder={newOrder}
        onViewKot={() => setKotViewOpen(true)}
      />

      <AlertDialog
        open={dueAlertOpen}
        message="Customer phone is mandatory."
        onClose={() => setDueAlertOpen(false)}
        onOk={() => {
          setDueAlertOpen(false)
          setPayment('due')
          setCustomerFormOpen(true)
          setShowCustomerErrors(true)
          setCustomerErrors(customerFieldErrors(customer))
        }}
      />

      <OrderNotesModal
        open={notesOpen}
        value={orderNote}
        onClose={() => setNotesOpen(false)}
        onSave={(comment) => {
          setOrderNote(comment)
          setNotesOpen(false)
          showToast(
            comment ? 'Order notes saved' : 'Order notes cleared',
          )
        }}
      />

      {optionsItem ? (
        <ItemOptionsModal
          item={optionsItem}
          onClose={() => setOptionsItem(null)}
          onConfirm={(priced) => addConfiguredItem(optionsItem, priced)}
          checkAddonLimits={display.addonMinMax}
          autoAdd={display.autoAddFromPopup}
        />
      ) : null}

      <VirtualKeyboard />

      <OpenItemModal
        open={openItemModalOpen}
        onClose={() => setOpenItemModalOpen(false)}
        onSave={addOpenItem}
      />

      {dummyBillOpen && dummyBill ? (
        <BillReceipt
          autoPrint={autoPrintBill}
          meta={{
            billNo: String(dummyBill.billNo),
            date: new Date(dummyBill.createdAt).toLocaleDateString('en-IN'),
            time: new Date(dummyBill.createdAt).toLocaleTimeString('en-IN', {
              hour: '2-digit',
              minute: '2-digit',
              hour12: true,
            }),
            orderType:
              hasTableSelected && selectedTableNo
                ? `${labelForOrderType(orderType)} · ${selectedTableNo}`
                : labelForOrderType(orderType),
            cashier: billerName,
            customerName: dummyBill.customerName,
          }}
          items={dummyBill.items.map((item) => ({
            name: item.name,
            note: item.kotNo != null ? `KOT ${item.kotNo}` : undefined,
            qty: item.qty,
            rate: item.price,
          }))}
          charges={{
            taxBreakdown: dummyBill.taxBreakdown ?? [],
            roundOff: dummyBill.roundOff ?? 0,
            discount: dummyBill.discount ?? 0,
            deliveryCharge: dummyBill.deliveryCharge,
            containerCharge: dummyBill.containerCharge,
            customerPaid: dummyBill.customerPaid,
            tip: dummyBill.tip,
            showDeliveryExtras: dummyBill.orderType === 'delivery',
          }}
          paymentMode={dummyBill.paymentLabel}
          paid={dummyBill.isPaid}
          onClose={() => {
            setDummyBillOpen(false)
            setDummyBill(null)
            setAutoPrintBill(false)
          }}
        />
      ) : null}

      <SplitBillModal
        open={splitOpen}
        total={payableTotal}
        lines={lines}
        onClose={() => setSplitOpen(false)}
        onSave={async ({ mode, amounts, itemGroups }) => {
          let serverNote = ''
          if (
            mode === 'item' &&
            itemGroups &&
            itemGroups.length >= 2 &&
            hasTableSelected &&
            encryptedOutletId
          ) {
            const session = getTableSession(tableId)
            if (session?.orderId) {
              try {
                await splitOrderApi(
                  encryptedOutletId,
                  session.orderId,
                  itemGroups.map((group) => ({
                    order_type: orderTypeForApi(orderType),
                    order_type_label: labelForOrderType(orderType),
                    customer_name: customer.name,
                    customer_phone: customer.mobile,
                    payment_type: paymentTypeLabel(payment, otherPayment?.type, cardOption),
                    items: lines
                      .filter((line) => group.includes(line.id))
                      .map((line) => ({
                        name: line.name,
                        ...lineChoices(line),
                        note: line.note,
                        qty: line.qty,
                        unit_price: line.price,
                        total_price:
                          Math.round(line.price * line.qty * 100) / 100,
                      })),
                  })),
                )
                serverNote = ` · split into ${itemGroups.length} server orders`
              } catch (error) {
                showToast(
                  error instanceof Error
                    ? error.message
                    : 'Failed to split the bill',
                )
                return
              }
            }
          }
          setSplitOpen(false)
          const splitBillNo = ensureBillNo()
          // One printed bill per share: every share carries the same fraction
          // of the taxes, discount and charges as of the bill it was cut from.
          const round2 = (n: number) => Math.round(n * 100) / 100
          const kotRows = tableKotSummary.flatMap((kot) =>
            kot.items.map((item) => ({
              name: item.name,
              ...lineChoices(item),
              qty: item.qty,
              price: item.price,
            })),
          )
          const allRows = [...lines, ...kotRows]
          const billSubtotal = allRows.reduce(
            (sum, row) => sum + row.price * row.qty,
            0,
          )
          if (billSubtotal > 0 && payableTotal > 0) {
            const shares =
              mode === 'item' && itemGroups
                ? itemGroups.map((group) => {
                    const rows = lines.filter((line) => group.includes(line.id))
                    const sub = rows.reduce(
                      (sum, row) => sum + row.price * row.qty,
                      0,
                    )
                    return { rows, ratio: sub / billSubtotal, scaleRows: false }
                  })
                : amounts.map((amount) => ({
                    rows: allRows,
                    ratio: amount / payableTotal,
                    scaleRows: true,
                  }))
            const c = splitCharges
            const when = new Date()
            const label = hasTableSelected && selectedTableNo
              ? `${labelForOrderType(orderType)} · ${selectedTableNo}`
              : labelForOrderType(orderType)
            setSplitBills(
              shares.map((share, index) => ({
                meta: {
                  billNo: `${splitBillNo}-${index + 1}`,
                  date: when.toLocaleDateString('en-IN'),
                  time: when.toLocaleTimeString('en-IN', {
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: true,
                  }),
                  orderType: `${label} · Split ${index + 1}/${shares.length}`,
                  cashier: billerName,
                  customerName: customer.name,
                },
                items: share.rows.map((row) => ({
                  name: row.name,
                  qty: row.qty,
                  rate: share.scaleRows
                    ? round2(row.price * share.ratio)
                    : row.price,
                })),
                charges: {
                  taxBreakdown: (c?.taxBreakdown ?? []).map((row) => ({
                    ...row,
                    amount: round2(row.amount * share.ratio),
                  })),
                  roundOff: round2((c?.roundOff ?? 0) * share.ratio),
                  discount: round2((c?.discount ?? 0) * share.ratio),
                  deliveryCharge: round2((c?.deliveryCharge ?? 0) * share.ratio),
                  containerCharge: round2(
                    (c?.containerCharge ?? 0) * share.ratio,
                  ),
                  customerPaid: round2((c?.customerPaid ?? 0) * share.ratio),
                  tip: round2((c?.tip ?? 0) * share.ratio),
                  showDeliveryExtras: orderType === 'delivery',
                },
                paymentMode: paymentTypeLabel(payment, otherPayment?.type, cardOption),
              })),
            )
          }
          const summary = amounts.map((a) => `₹${a.toFixed(2)}`).join(' + ')
          const label =
            mode === 'portion'
              ? 'Portion'
              : mode === 'percentage'
                ? 'Percentage'
                : 'Item'
          showToast(
            `Bill split saved (${label}): ${summary}${serverNote} · Save & eBill to print`,
          )
        }}
      />

      {partPaymentOpen ? (
        <PartPaymentView
          billNo={draftBillNo}
          payableAmount={payableTotal}
          onBackToOrder={() => {
            setPartPaymentOpen(false)
            setPayment('cash')
          }}
          onNewOrder={newOrder}
          onPrint={() => {
            setPartPaymentOpen(false)
            startFinalBill('Save & Print')
          }}
        />
      ) : kotViewOpen ? (
        <KotView
          tickets={kotViewTickets}
          priceTickets={kotTaxTotals}
          onBack={() => setKotViewOpen(false)}
          onOpenInBilling={(ticket) => {
            setOrderType(ticket.orderType)
            let nextTableId = ''
            if (ticket.tableId && ticket.tableId !== 'no-table') {
              nextTableId = ticket.tableId
            } else if (ticket.tableNo) {
              const match = billingTableRows.find(
                (row) =>
                  row.tableNo === ticket.tableNo ||
                  String(row.tableNo) === String(ticket.tableNo),
              )
              if (match) nextTableId = match.id
            }
            if (nextTableId) {
              setTableId(nextTableId)
              if (ticket.persons > 0) setGuests(ticket.persons)
            }
            if (ticket.customerName) {
              setCustomer((prev) =>
                prev.name.trim()
                  ? prev
                  : { ...prev, name: ticket.customerName ?? '' },
              )
            }
            setPinnedKotId(ticket.id)
            if (!nextTableId) appendWalkInKotId(ticket.id)
            setFocusKotNo(ticket.kotNo)
            setKotViewOpen(false)
            showToast(
              nextTableId
                ? `Opened KOT ${ticket.kotNo} · Table ${ticket.tableNo}`
                : `Opened KOT ${ticket.kotNo} in billing`,
            )
          }}
          onFoodReady={async (id) => {
            const ticket = kotTickets.find((t) => t.id === id)
            if (!ticket || ticket.status === 'ready') return
            try {
              if (encryptedOutletId && !ticket.id.startsWith('kot-')) {
                await markKotReadyApi(encryptedOutletId, ticket.id)
              }
              setKotTickets((prev) => {
                const next = prev.map((t) =>
                  t.id === id ? { ...t, status: 'ready' as const } : t,
                )
                replaceKotTickets(next)
                return next
              })
              showToast('Marked as Food Is Ready')
            } catch (error) {
              showToast(
                error instanceof Error
                  ? error.message
                  : 'Failed to mark KOT as ready',
              )
            }
          }}
          onCancelKot={cancelKot}
          onDismiss={(id) => {
            markKotDismissed(id)
            setKotTickets((prev) => prev.filter((t) => t.id !== id))
            showToast('KOT dismissed')
          }}
          onSettleSave={async ({ tableId: settledTableId, ticketIds, result }) => {
            const settled = kotTickets.filter((t) => ticketIds.includes(t.id))
            const coverPersons = Math.max(
              0,
              ...settled.map((t) => t.persons),
              0,
            )
            const tableLabel = settled[0]?.tableNo ?? 'NT'
            if (coverPersons > 0) {
              recordCoverSize(coverPersons, tableLabel)
            }
            if (!encryptedOutletId) {
              showToast('No outlet selected — open Billing from the sidebar')
              return
            }
            try {
              const session =
                settledTableId && settledTableId !== 'no-table'
                  ? getTableSession(settledTableId)
                  : null
              await settleKotOrder({
                outletId: encryptedOutletId,
                orderId: session?.orderId ?? null,
                orderType: orderTypeForApi(
                  settled[0]?.orderType ?? 'dine-in',
                ),
                orderTypeLabel: labelForOrderType(
                  settled[0]?.orderType ?? 'dine-in',
                ),
                tickets: settled,
                tax: kotTaxTotals(settled),
                paymentLabel: paymentTypeLabel(
                  result.payment,
                  result.otherType,
                ),
                customerName: result.customerName || settled[0]?.customerName || '',
                customerPhone: result.customerPhone,
                settlementBy: billerName || undefined,
                tip: result.tip,
                grandTotal: result.settlementAmount,
              })
            } catch (error) {
              showToast(
                error instanceof Error ? error.message : 'Failed to settle the order',
              )
              return
            }
            const remaining = kotTickets.filter(
              (t) => !ticketIds.includes(t.id),
            )
            if (settledTableId && settledTableId !== 'no-table') {
              settleTableSession(settledTableId, remaining)
            } else {
              replaceKotTickets(remaining)
            }
            setKotTickets(remaining)
            if (settledTableId === tableId || settledTableId === 'no-table') {
              setLines([])
              setOrderNote('')
            }
            setPayment(result.payment)
            showToast(
              `Settled ₹${result.settlementAmount} · ${result.payment}${
                result.returnToCustomer > 0
                  ? ` · Return ₹${result.returnToCustomer}`
                  : ''
              }${result.due > 0 ? ` · Due ₹${result.due}` : ''}`,
            )
          }}
        />
      ) : (
      <div
        className={`flex min-h-0 flex-1 flex-col lg:p-0 ${
          menuOnRight ? 'lg:flex-row-reverse' : 'lg:flex-row'
        }`}
      >
        <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden bg-card shadow-[0_1px_0_rgba(0,0,0,0.03)]">
        {menuLoading ? (
          <div className="flex flex-1 items-center justify-center bg-page text-sm text-muted">
            Loading menu…
          </div>
        ) : menuFailed ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-page p-6 text-center">
            <p className="text-sm font-semibold text-ink">
              Could not load the menu
            </p>
            <p className="max-w-sm text-xs text-muted">{menuFailureMessage}</p>
            <button
              type="button"
              onClick={() => void reloadMenu()}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-hover"
            >
              Retry
            </button>
          </div>
        ) : (
          <>
            <CategoryRail
              categories={railCategories}
              activeId={railCategoryId}
              onSelect={(id) => {
                setRailCategoryId(id)
                setDropdownCategory('all')
              }}
            />
            <ItemGrid
              items={filteredItems}
              categoryFilter={dropdownCategory}
              search={search}
              shortCode={shortCode}
              onCategoryFilterChange={setDropdownCategory}
              onSearchChange={setSearch}
              onShortCodeChange={setShortCode}
              onSearchSubmit={quickAddFromSearch}
              onShortCodeSubmit={quickAddFromShortCode}
              categoryOptions={menuCategories.map((c) => ({
                id: c.id,
                name: c.name,
              }))}
              onAddItem={addItem}
              showPrice={display.displayItemPrice}
              showImages={display.itemImages}
              showSearch={!display.touchLayout || display.displaySearch}
              autoAdd={display.autoAddItems}
              selectedQtyByItemId={selectedQtyByItemId}
              showOpenItem={
                railCategoryId === FAVORITES_ID ||
                shortCode.trim() === '00' ||
                search.trim().toLowerCase() === 'oi'
              }
              onOpenItemClick={() => setOpenItemModalOpen(true)}
            />
          </>
        )}
      </div>

      <div className="contents" onBlur={() => void saveNameToKots()}>
        <BillPanel
          onCancelOrder={
            resumeOrderId
              ? () => setCancelBillOpen(true)
              : pinnedKot
                ? () => setCancelKotOpen(true)
                : undefined
          }
          lines={lines}
          menuOnRight={menuOnRight}
            tableKots={tableKotSummary}
            focusKotNo={focusKotNo}
            hideSentKotRows={!hasTableSelected}
            taxSource={taxSource}
            taxSettings={calcTaxSettings}
            orderType={orderType}
            payment={payment}
            tableId={tableId}
            tables={billingTableRows}
            guests={guests}
            complimentary={complimentary}
            itsPaid={itsPaid}
            advancePaid={advanceBooking?.advance ?? 0}
            advanceNo={advanceBooking?.advNo}
            loyalty={loyalty}
            feedbackSms={feedbackSms}
            customer={customer}
            customerFormOpen={customerFormOpen}
            customerErrors={showCustomerErrors ? customerErrors : undefined}
            onOrderTypeChange={setOrderType}
            subOrderTypes={subOrderTypesFor(orderTypeForApi(orderType)).map((row) => row.name)}
            subOrderType={subOrderTypeFor(orderTypeForApi(orderType)) ?? ''}
            onSubOrderTypeChange={setSubOrderType}
            onPaymentChange={handlePaymentChange}
            otherPaymentType={otherPayment?.type}
            cardOption={cardOption}
            onCardOptionChange={setCardOption}
            otherPaymentNote={otherPayment?.note}
            onOtherPaymentTypeChange={(type: OtherPaymentType, note?: string) =>
              setOtherPayment({ type, note: note ?? otherPayment?.note ?? '' })
            }
            onTableIdChange={(id) => {
              setTableId(id)
              setPinnedKotId(null)
              setFocusKotNo(null)
              // Picking a real table abandons the walk-in KOT session; simply
              // re-picking "No table" keeps it so its tickets stay on the bill.
              if (id) clearWalkInKotSession()
            }}
            onGuestsChange={setGuests}
            onComplimentaryChange={setComplimentary}
            onItsPaidChange={setItsPaid}
            onLoyaltyChange={setLoyalty}
            onFeedbackSmsChange={setFeedbackSms}
            onQtyChange={changeQty}
            onRemoveLine={(id) =>
              setLines((prev) => prev.filter((line) => line.id !== id))
            }
            onLineNoteChange={changeLineNote}
            onRemoveKotItem={(payload) => void removeKotItem(payload)}
            onClearItems={() => {
              if (lines.length === 0) return
              setLines([])
              showToast('All items removed')
            }}
            onSettleSave={settleSaveOnce}
            actionsBusy={actionBusy}
            onAction={handleAction}
            onCustomerChange={(next) => {
              if (next.name !== customer.name) nameTyped.current = true
              setCustomer(next)
              if (showCustomerErrors) {
                setCustomerErrors(customerFieldErrors(next))
              }
            }}
            onCustomerFormOpenChange={setCustomerFormOpen}
            onNotesClick={() => setNotesOpen(true)}
            hasOrderNote={Boolean(orderNote.trim())}
            onOpenDrafts={() => {
              refreshDraftCount()
              setDraftsOpen(true)
            }}
            // A held bill that is open in the cart has been taken off hold, so it
            // is not counted until it is put back on hold.
            draftCount={Math.max(0, draftCount - (activeDraftId ? 1 : 0))}
          />
      </div>
      </div>
      )}

      <DraftBillsModal
        open={draftsOpen}
        outletId={encryptedOutletId ?? ''}
        onClose={() => {
          setDraftsOpen(false)
          refreshDraftCount()
        }}
        onResume={resumeDraft}
        onDraftsChange={setDraftCount}
      />

      {splitPrintQueue.length > 0 ? (
        <BillReceipt
          autoPrint
          key={splitPrintQueue[0].meta.billNo}
          meta={splitPrintQueue[0].meta}
          items={splitPrintQueue[0].items}
          charges={splitPrintQueue[0].charges}
          paymentMode={splitPrintQueue[0].paymentMode}
          onClose={() => setSplitPrintQueue((prev) => prev.slice(1))}
        />
      ) : null}

      <CancelOrderReasonModal
        open={cancelBillOpen}
        orderNo={resumeOrderNo}
        loading={cancellingBill}
        onClose={() => setCancelBillOpen(false)}
        onConfirm={async (reason) => {
          if (!resumeOrderId || !encryptedOutletId) return
          setCancellingBill(true)
          try {
            const cancelled = await cancelOrderApi(encryptedOutletId, resumeOrderId, reason)
            showToast('Order cancelled')
            // The cancelled bill prints right after the cancellation.
            setCancelledBill({ order: cancelled, reason })
            setCancelBillOpen(false)
            clearBillForNextCustomer()
            navigate('/billing', { replace: true })
          } catch (error) {
            showToast(error instanceof Error ? error.message : 'Failed to cancel order')
          } finally {
            setCancellingBill(false)
          }
        }}
      />

      <CancelKotModal
        open={cancelKotOpen && Boolean(pinnedKot)}
        kotNo={pinnedKot?.kotNo ?? 0}
        onClose={() => setCancelKotOpen(false)}
        onConfirm={async (reason) => {
          if (!pinnedKot) return
          const id = pinnedKot.id
          await cancelKot(id, reason)
          // cancelKot removes the ticket only when it worked; a failure keeps it and its toast.
          if (loadAllKotTickets().some((t) => t.id === id)) return
          setCancelKotOpen(false)
          clearWalkInKotSession()
          setPinnedKotId(null)
          setFocusKotNo(null)
          setCustomer(EMPTY_CUSTOMER)
        }}
      />

      <CancelledBillPrompt cancelled={cancelledBill} onDone={() => setCancelledBill(null)} />

      {printTicket && (
        <KOTPrintTemplate
          autoPrint={autoPrintKot}
          separateItemIds={chaatItemIds}
          separateLabel="CHAAT"
          ticket={printTicket}
          onClose={() => {
            setPrintTicket(null)
            setAutoPrintKot(false)
            const openBill = (bill: DummyBillData) => {
              setPendingBillAfterKot(null)
              setDummyBill(bill)
              setAutoPrintBill(true)
              setDummyBillOpen(true)
            }
            // Keep the marker set until the bill data arrives: it is resolved by the Save &
            // Print code, which may still be waiting on the server when the KOT finishes.
            const waiting = billAfterKotRef.current
            if (waiting) {
              void waiting.promise.then((bill) => {
                if (billAfterKotRef.current === waiting) billAfterKotRef.current = null
                openBill(bill)
              })
            } else if (pendingBillAfterKot) openBill(pendingBillAfterKot)
          }}
        />
      )}
    </div>
  )
}
