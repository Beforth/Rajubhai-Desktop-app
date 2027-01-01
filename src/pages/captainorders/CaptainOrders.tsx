import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { useAuth } from '../../auth/AuthContext'
import { SETTLE_CODENAME } from '../../auth/routePermissions'
import { showToast } from '../../utils/toast'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useNewOrder } from '../../state/useNewOrder'
import { CaptainOrdersHeader } from '../../components/captainorders/CaptainOrdersHeader'
import {
  BillPanel,
  type BillChargesSnapshot,
  type CartLine,
  type CustomerDetails,
  type OrderType,
  type PaymentMethod,
} from '../../components/captainorders/BillPanel'
import { AlertDialog } from '../../components/captainorders/AlertDialog'
import { CategoryRail } from '../../components/captainorders/CategoryRail'
import { ItemGrid } from '../../components/captainorders/ItemGrid'
import { KotView } from '../../components/captainorders/KotView'
import { FinalBillCustomerModal } from '../../components/captainorders/FinalBillCustomerModal'
import { DummyBillModal, type DummyBillData } from '../../components/captainorders/DummyBillModal'

import { OpenItemModal } from '../../components/captainorders/OpenItemModal'
import { ItemOptionsModal } from '../../components/billing/ItemOptionsModal'
import { matchMenuItemId, type PricedSelection, lineChoices, type LineChoices } from '../../utils/itemOptions'
import { OtherPaymentModal, type OtherPaymentDetails } from '../../components/captainorders/OtherPaymentModal'
import { OrderNotesModal } from '../../components/captainorders/OrderNotesModal'
import { DraftBillsModal } from '../../components/captainorders/DraftBillsModal'
import { PartPaymentView } from '../../components/captainorders/PartPaymentView'
import { SplitBillModal } from '../../components/captainorders/SplitBillModal'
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
  openOrderApi,
  kotEventToTicket,
  listDraftBillsApi,
  markKotReadyApi,
  reprintOrderApi,
  saveDraftBillApi,
  settleOrderApi,
  splitOrderApi,
  updateDraftBillApi,
  updateOrderApi,
  type CreateKotPayload,
  type KotEventData,
  type KotOrderType,
  type OrderDto,
  updateKotApi,
} from '../../services/orderService'
import { isServerBackedKotId } from '../../utils/kotListStore'
import {
  getItemInitials,
  itemNameMatchesQuery,
  matchesShortCode,
  resolveByShortCode,
} from '../../utils/itemSearch'
import { recordCoverSize } from '../../utils/coverSizeStore'
import {
  toDraftBillPayload,
  toDraftBill,
  nextHoldToken,
  type DraftBill,
} from '../../utils/draftBillStore'
import {
  appendKotTicket,
  getTableSession,
  loadAllKotTickets,
  markTablePrinted,
  removeKotTicket,
  replaceKotTickets,
  saveAllKotTickets,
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
import {
  computeTax,
  DEFAULT_TAX_SETTINGS,
  type TaxableItem,
  type TaxBreakdownLine,
  type TaxSettings,
} from '../../utils/taxEngine'
import { useOutletSettings } from '../../services/useOutletSettings'
import { useFavoriteItems } from '../../state/useFavoriteItems'
import { useMenuOnRight } from '../../state/useMenuOnRight'
import { subscribeToRail } from '../../services/liveRailClient'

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

function paymentTypeLabel(method: PaymentMethod, otherType?: string): string {
  switch (method) {
    case 'cash':
      return 'Cash'
    case 'card':
      return 'Card'
    case 'due':
      return 'Due'
    case 'part':
      return 'Part'
    case 'other':
    default:
      return otherType?.trim() || 'Other'
  }
}

function isCustomerComplete(customer: CustomerDetails) {
  return (
    customer.mobile.trim().length >= 10 &&
    customer.name.trim().length > 0 &&
    customer.address.trim().length > 0 &&
    customer.locality.trim().length > 0
  )
}

function customerFieldErrors(customer: CustomerDetails) {
  return {
    mobile: customer.mobile.trim().length < 10,
    name: customer.name.trim().length === 0,
    address: customer.address.trim().length === 0,
    locality: customer.locality.trim().length === 0,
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

export default function CaptainOrders() {
  const navigate = useNavigate()
  const { startNewOrder } = useNewOrder()
  const { user, encryptedOutletId, token, hasPermission } = useAuth()
  const billerName = user?.name?.trim() || user?.identifier?.trim() || ''
  const [searchParams] = useSearchParams()
  const [billNo, setBillNo] = useState('')

  const {
    items: menuItems,
    categories: menuReferenceCategories,
    status: menuStatus,
    error: menuError,
    categoriesStatus: menuCategoriesStatus,
    categoriesError: menuCategoriesError,
    reload: reloadMenu,
  } = useBillingMenu()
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
  const taxSource = useMemo(() => {
    const map = new Map<string, TaxableItem>()
    for (const item of menuItems) {
      map.set(item.id, { taxes: item.taxes ?? [], ignoreTax: item.ignoreTax ?? false })
    }
    return map
  }, [menuItems])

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

  async function sendKotViaApi(ticket: KotTicket): Promise<KotTicket> {
    if (!encryptedOutletId) {
      throw new Error('No outlet selected — open Captain Orders from the sidebar')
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
      customer_name: params.customerName.trim(),
      customer_phone: params.customerPhone.trim(),
      payment_type: params.paymentLabel,
      source: 'captain',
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
    if (ot === 'delivery' || ot === 'pick-up' || ot === 'dine-in' || ot === 'other') {
      return ot
    }
    return 'dine-in'
  })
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
  const [mobilePane, setMobilePane] = useState<'menu' | 'bill'>('menu')
  const [kotTickets, setKotTickets] = useState<KotTicket[]>(() =>
    loadAllKotTickets(),
  )
  const [finalBillOpen, setFinalBillOpen] = useState(false)
  const [finalBillAction, setFinalBillAction] = useState<
    'Save' | 'Save & Print' | 'Save & eBill'
  >('Save & Print')
  const [dummyBillOpen, setDummyBillOpen] = useState(false)
  const [dummyBill, setDummyBill] = useState<DummyBillData | null>(null)
  /**
   * The open server order this cart belongs to — set when a Live Orders card is
   * opened and when a counter bill is printed. Settle & Save updates and
   * settles that order instead of creating a new bill; the cart is only
   * cleared once the money step closes it (print-then-settle, §21).
   */
  const [resumeOrderId, setResumeOrderId] = useState<string | null>(null)
  // The cart as a reopened bill was loaded, to tell what was taken off it.
  const openedBill = useRef<{ orderId: string; lines: CartLine[] } | null>(null)
  const [otherPaymentOpen, setOtherPaymentOpen] = useState(false)
  const [otherPayment, setOtherPayment] = useState<OtherPaymentDetails | null>(
    null,
  )
  const [paymentBeforeOther, setPaymentBeforeOther] =
    useState<PaymentMethod>('cash')
  const [settlementAmount, setSettlementAmount] = useState<number | null>(null)
  /** Delivery extras captured when Save / Save & Print is clicked. */
  const [pendingCharges, setPendingCharges] =
    useState<BillChargesSnapshot | null>(null)
  const [draftsOpen, setDraftsOpen] = useState(false)
  const [draftCount, setDraftCount] = useState(0)
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null)
  const holdingRef = useRef(false)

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

  useEffect(() => {
    if (!encryptedOutletId || !token) return

    const handleKotRemoved = (id: string) => {
      removeKotTicket(id)
      setKotTickets(loadAllKotTickets())
    }

    return subscribeToRail({
      outletId: encryptedOutletId,
      token,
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
  }, [encryptedOutletId, token])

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
    if (ot === 'delivery' || ot === 'pick-up' || ot === 'dine-in' || ot === 'other') {
      setOrderType(ot)
    }
    if (searchParams.get('kot') === '1') {
      setKotViewOpen(true)
    }
  }, [searchParams, tablesById])

  /** Deep-link from the KOT list Actions → pin that KOT on the bill. */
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
      if (!ticket) {
        try {
          const dto = await getKotApi(encryptedOutletId!, id)
          if (cancelled) return
          ticket = kotEventToTicket(dto)
          setKotTickets(upsertKotTicketFromServer(ticket))
        } catch (error) {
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
      if (cancelled || !ticket) return

      // A ticket on a paid bill is finished business here: the KOT view hides it
      // and the bill leaves it out, so opening it would show an empty cart.
      if (ticket.billed) {
        if (toastedOpenKotRef.current !== id) {
          toastedOpenKotRef.current = id
          showToast(`KOT ${ticket.kotNo} is on a paid bill, so there is nothing to open`)
        }
        setKotViewOpen(false)
        navigate('/captain-orders', { replace: true })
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
      navigate('/captain-orders', { replace: true })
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
      setResumeOrderId(order.id)
      if (toastedOpenOrderRef.current !== id) {
        toastedOpenOrderRef.current = id
        showToast(`Opened order ${order.order_no} in billing`)
      }
      navigate('/captain-orders', { replace: true })
    }

    void openOrderInBilling(openOrderId)
    return () => {
      cancelled = true
    }
  }, [openOrderId, encryptedOutletId, menuLoading, navigate])

  // Manual favorites first, then best sellers fill the outlet's favorite slots.
  const { favoriteIds } = useFavoriteItems(menuItems)
  // Display settings: menu on the right of the bill (Touch Screen layout only).
  const menuOnRight = useMenuOnRight()

  const filteredItems = useMemo(() => {
    // A typed short code looks across the whole menu, not just the open category.
    const codeLookup = shortCode.trim() !== ''
    return menuItems.filter((item) => {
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
  }, [railCategoryId, dropdownCategory, search, shortCode, favoriteIds, menuItems])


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
      return [
        ...prev,
        {
          id: `line-${item.id}-${Date.now()}`,
          itemId: item.id,
          name: priced.name,
          ...lineChoices(priced),
          price: priced.price,
          qty: 1,
          optionKey: priced.key,
        },
      ]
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
      return [
        ...prev,
        {
          id: `line-${item.id}-${Date.now()}`,
          itemId: item.id,
          name: item.name,
          price: item.price,
          qty: 1,
        },
      ]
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
      return [
        ...prev,
        {
          id: `line-${itemId}-${Date.now()}`,
          itemId,
          name: item.name,
          price: item.price,
          qty: 1,
        },
      ]
    })
    showToast(`Added ${item.name}`)
  }

  function quickAddFromSearch() {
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
          Math.round(
            (subtotal -
              (charges?.discount ?? 0) +
              (charges?.taxAddedToTotal ?? 0) +
              (charges?.roundOff ?? 0)) *
              100,
          ) / 100,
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
      showToast(
        !sent
          ? 'Bill and kitchen tickets updated'
          : `KOT ${sent.kotNo} sent${print ? ' · Print started' : ''}`,
      )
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
        : ticket.id === pinnedKotId
          ? resumeOrderId
          : null) ??
      null
    const billTickets = withoutItem(kotTickets).filter(
      (t) =>
        !t.billed &&
        (onTable
          ? t.tableId === ticket.tableId
          : t.id === ticketId || (orderId !== null && t.orderId === orderId)),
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

  function ensureBillNo() {
    if (billNo.trim()) return billNo.trim()
    const next = String(800 + Math.floor(Math.random() * 199) + 1)
    setBillNo(next)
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
      setPaymentBeforeOther(payment === 'other' ? 'cash' : payment)
      setOtherPaymentOpen(true)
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
      return
    }
    setPayment(method)
    setPartPaymentOpen(false)
    setCustomerFormOpen(false)
    setShowCustomerErrors(false)
    setCustomerErrors({})
    setOtherPayment(null)
  }

  function clearBillForNextCustomer() {
    setLines([])
    setOrderNote('')
    setPinnedKotId(null)
    setFocusKotNo(null)
    setOrderType('dine-in')
    setPayment('cash')
    setTableId('')
    setGuests(0)
    setComplimentary(false)
    setItsPaid(false)
    setLoyalty(false)
    setFeedbackSms(false)
    setCustomer(EMPTY_CUSTOMER)
    setCustomerErrors({})
    setShowCustomerErrors(false)
    setCustomerFormOpen(false)
    setSettlementAmount(null)
    setOtherPayment(null)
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
      showToast('No outlet selected — open Captain Orders from the sidebar')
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
          // The held bill this cart came from is gone: hold it again as a new one.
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

  function newOrder() {
    startNewOrder({
      captain: true,
      onNavigate: () => {
        setPinnedKotId(null)
        setFocusKotNo(null)
        setResumeOrderId(null)
        clearBillForNextCustomer()
      },
    })
  }

  const tableKotTickets = useMemo(
    () => ticketsForTable(kotTickets, tableId),
    [kotTickets, tableId],
  )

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
    // the KOT view hides it, so the bill must not keep adding it up either.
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

    if (pinnedKotId) {
      const pinned = kotTickets.find((t) => t.id === pinnedKotId)
      return pinned && !pinned.billed ? [toSummary(pinned)] : []
    }
    return []
  }, [hasTableSelected, tableKotTickets, pinnedKotId, kotTickets])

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

  // Table KOTs (and a KOT pinned from Kot View) fold into the bill total.
  const billTotal =
    hasTableSelected || pinnedKotId
      ? currentLinesTotal + kotTotal
      : currentLinesTotal

  const payableTotal =
    pendingCharges?.settlementTotal ?? settlementAmount ?? billTotal

  const cartItemCount = useMemo(
    () => lines.reduce((sum, line) => sum + line.qty, 0),
    [lines],
  )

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
    return {
      id: `kot-${kotKey}-${kotNo}-${Date.now()}`,
      kotNo,
      tableId: tableId || 'no-table',
      tableNo: displayTableNo,
      orderType,
      source: 'captain',
      biller: billerName,
      persons: guests > 0 ? guests : table?.persons ?? 0,
      createdAt: Date.now(),
      status: 'active',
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
      items = kotsSnapshot.flatMap((kot) =>
        kot.items.map((item) => ({
          name: item.name,
          ...lineChoices(item),
          qty: item.qty,
          price: item.price,
          kotNo: kot.kotNo,
        })),
      )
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
        showToast('No outlet selected — open Captain Orders from the sidebar')
        return
      }
      const outletId = encryptedOutletId
      try {
        const order = await createOrderApi(outletId, {
          order_type: orderTypeForApi(orderType),
          order_type_label: labelForOrderType(orderType),
          customer_name: customerInfo.name.trim(),
          customer_phone: customerInfo.phone.trim(),
          payment_type: paymentTypeLabel(payment, otherPayment?.type),
          source: 'captain',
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
        if (billedKotIds.length > 0) {
          await adoptOrderKotsApi(outletId, order.id, billedKotIds)
        }
        // Allocate the invoice number now — settle would otherwise be the only
        // allocator, and this bill may be printed before anyone pays.
        const withBillNo = await allocateBillNoApi(
          outletId,
          order.id,
          orderTypeForApi(orderType),
        )
        printedBillNo = withBillNo.bill_no ? Number(withBillNo.bill_no) : null
        // Plain `Save` must leave the order `saved` so All Orders shows Saved
        // rather than Printed; the table branch guards this the same way.
        if (action === 'Save & Print' || action === 'Save & eBill') {
          await reprintOrderApi(outletId, order.id)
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

    if (printedOrderId) setResumeOrderId(printedOrderId)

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
        paymentLabel: paymentTypeLabel(payment, otherPayment?.type),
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
      }
      setDummyBill(nextBill)
      setDummyBillOpen(true)
      showToast(
        action === 'Save & eBill'
          ? `eBill #${billNoValue} generated · table printed`
          : `Bill #${billNoValue} ready to print · table printed`,
      )
      return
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
      showToast('No outlet selected — open Captain Orders from the sidebar')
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
      // Opened from a Live Orders board (or printed here): settle THAT order.
      // The cart stays editable, so any change to the lines is written back
      // before the money step — a new bill would leave the original stranded.
      // A pinned KOT is billed too: after a print the cart lines are still
      // there, but the ticket's items only live in tableKotSummary.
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
      try {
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
          payment_type: paymentTypeLabel(payment, otherPayment?.type),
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
                source: 'captain',
                table_id: '',
                table_no: '',
                guests: guests > 0 ? guests : 0,
                customer_name: customer.name.trim(),
                item_count: unsent.length,
                items: unsent.map((item) => ({
                  name: item.name,
                  ...lineChoices(item),
                  qty: item.qty,
                  unit_price: item.price,
                  total_price: Math.round(item.price * item.qty * 100) / 100,
                })),
              },
            ]
          : []
      try {
        await createAndSettleServerOrder({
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
          grandTotal: Math.round((amount + due) * 100) / 100,
          receivedAmount: amount,
          tip: money?.tip,
          customerName: customer.name,
          customerPhone: customer.mobile,
          paymentLabel: paymentTypeLabel(payment, otherPayment?.type),
          kots,
          adoptKotIds: tableKotSummary
            .map((kot) => kot.id)
            .filter((id) => !id.startsWith('kot-')),
        })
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
        tickets: kotsSnapshot,
        tax: kotTaxTotals(kotsSnapshot),
        paymentLabel: paymentTypeLabel(payment, otherPayment?.type),
        customerName: customer.name,
        customerPhone: customer.mobile,
        settlementBy: billerName || undefined,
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
    navigate('/captain-orders/all-orders')
  }

  async function startFinalBill(action: 'Save' | 'Save & Print' | 'Save & eBill') {
    if (!hasTableSelected) {
      if (lines.length === 0 && tableKotSummary.length === 0) {
        showToast('Add items before saving the bill')
        return
      }
      if (payment === 'due' && !isCustomerComplete(customer)) {
        setCustomerFormOpen(true)
        setShowCustomerErrors(true)
        setCustomerErrors(customerFieldErrors(customer))
        showToast('Customer details are compulsory for Due payment')
        return
      }
      setFinalBillAction(action)
      setFinalBillOpen(true)
      return
    }

    const hasKots = tableKotSummary.length > 0
    if (!hasKots && lines.length === 0) {
      showToast('Add items or send a KOT before saving the bill')
      return
    }
    if (payment === 'due' && !isCustomerComplete(customer)) {
      setCustomerFormOpen(true)
      setShowCustomerErrors(true)
      setCustomerErrors(customerFieldErrors(customer))
      showToast('Customer details are compulsory for Due payment')
      return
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
          return
        }
      }
    }

    setFinalBillAction(action)
    setFinalBillOpen(true)
  }

  // One save at a time. Saving takes several requests, and on a slow connection
  // the cart stays on screen meanwhile, so every extra tap used to punch the
  // order or KOT again. A lock older than SAVE_LOCK_MS is ignored so a stuck
  // request can never leave the buttons dead.
  const SAVE_LOCK_MS = 20_000
  const actionLock = useRef(0)
  const [actionBusy, setActionBusy] = useState(false)

  async function withActionLock(run: () => Promise<unknown>) {
    if (actionLock.current && Date.now() - actionLock.current < SAVE_LOCK_MS) return
    actionLock.current = Date.now()
    setActionBusy(true)
    try {
      await run()
    } finally {
      actionLock.current = 0
      setActionBusy(false)
    }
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

  function handleAction(action: string, charges?: BillChargesSnapshot) {
    // Keyboard shortcuts act without the name box losing focus.
    void saveNameToKots()
    return withActionLock(() => runAction(action, charges))
  }

  async function runAction(
    action: string,
    charges?: BillChargesSnapshot,
  ) {
// A printed or Live Orders bill already exists on the server. Plain Save
    // would create a second order and strand it, so it is refused; the print
    // actions are fine, because printing an existing bill is a reprint.
    if (resumeOrderId && action === 'Save') {
      showToast('This cart is an open order - use Settle & Save to close it')
      return
    }
    if (
      resumeOrderId &&
      (action === 'Save & Print' || action === 'Save & eBill')
    ) {
      if (!encryptedOutletId) {
        showToast('No outlet selected — open Captain from the sidebar')
        return
      }
      try {
        const order = await allocateBillNoApi(
          encryptedOutletId,
          resumeOrderId,
          orderTypeForApi(orderType),
        )
        await reprintOrderApi(encryptedOutletId, resumeOrderId)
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
        showToast('Customer details are compulsory for Due payment')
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
      // The name belonged to that counter order — the next one starts blank.
      if (!hasTableSelected && !resumeOrderId && !pinnedKotId) setCustomer(EMPTY_CUSTOMER)
      const destLabel = saved.tableNo ? `${saved.tableNo}` : labelForOrderType(saved.orderType)
      showToast(
        action === 'KOT & Print'
          ? `${destLabel} · KOT ${saved.kotNo} sent · Print started`
          : `${destLabel} · KOT ${saved.kotNo} sent`,
      )
      if (hasTableSelected) {
        navigate('/table-view')
      }
      return
    }

    if (action === 'Save' || action === 'Save & Print' || action === 'Save & eBill') {
      setPendingCharges(charges ?? null)
      await startFinalBill(action)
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

      <CaptainOrdersHeader
        billNo={billNo}
        onBillNoChange={setBillNo}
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
        />
      ) : null}

      <OpenItemModal
        open={openItemModalOpen}
        onClose={() => setOpenItemModalOpen(false)}
        onSave={addOpenItem}
      />

      <OtherPaymentModal
        open={otherPaymentOpen}
        initial={otherPayment ?? undefined}
        onNo={() => {
          setOtherPaymentOpen(false)
          if (payment !== 'other') {
            setPayment(paymentBeforeOther)
          }
        }}
        onYes={(details) => {
          setOtherPayment(details)
          setPayment('other')
          setOtherPaymentOpen(false)
          setPartPaymentOpen(false)
          showToast(`Other payment · ${details.type}`)
        }}
      />

      <FinalBillCustomerModal
        open={finalBillOpen}
        kotCount={tableKotSummary.length}
        total={payableTotal}
        tableNo={selectedTableNo}
        confirmLabel={
          finalBillAction === 'Save & eBill'
            ? 'Generate eBill'
            : finalBillAction === 'Save'
              ? 'Save Bill'
              : 'Generate Bill'
        }
        initial={{ name: customer.name, phone: customer.mobile }}
        onClose={() => {
          setFinalBillOpen(false)
          setPendingCharges(null)
        }}
        busy={actionBusy}
        onConfirm={(info) =>
          withActionLock(() => settleTableBill(finalBillAction, info))
        }
      />

      <DummyBillModal
        open={dummyBillOpen}
        bill={dummyBill}
        onClose={() => {
          setDummyBillOpen(false)
          setDummyBill(null)
        }}
      />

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
                    payment_type: paymentTypeLabel(payment, otherPayment?.type),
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
          ensureBillNo()
          const summary = amounts.map((a) => `₹${a.toFixed(2)}`).join(' + ')
          const label =
            mode === 'portion'
              ? 'Portion'
              : mode === 'percentage'
                ? 'Percentage'
                : 'Item'
          showToast(`Bill split (${label}): ${summary}${serverNote}`)
        }}
      />

      {partPaymentOpen ? (
        <PartPaymentView
          billNo={billNo}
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
          tickets={kotTickets}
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
            setFocusKotNo(ticket.kotNo)
            setKotViewOpen(false)
            setMobilePane('bill')
            showToast(
              nextTableId
                ? `Opened KOT ${ticket.kotNo} · Table ${ticket.tableNo}`
                : `Opened KOT ${ticket.kotNo}`,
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
            setKotTickets((prev) => {
              const next = prev.filter((t) => t.id !== id)
              replaceKotTickets(next)
              return next
            })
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
              showToast('No outlet selected — open Captain Orders from the sidebar')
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
            navigate('/captain-orders/all-orders')
          }}
        />
      ) : (
      <div
        className={`flex min-h-0 flex-1 flex-col ${
          menuOnRight ? 'lg:flex-row-reverse' : 'lg:flex-row'
        }`}
      >
        {/* Mobile / tablet: Menu | Bill switcher */}
        <div className="flex shrink-0 gap-1 border-b border-line bg-card p-2 lg:hidden">
          <button
            type="button"
            onClick={() => setMobilePane('menu')}
            className={`h-10 flex-1 rounded-lg text-sm font-semibold transition-colors ${
              mobilePane === 'menu'
                ? 'bg-primary text-white'
                : 'bg-page text-ink hover:bg-page/80'
            }`}
          >
            Menu
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('bill')}
            className={`relative h-10 flex-1 rounded-lg text-sm font-semibold transition-colors ${
              mobilePane === 'bill'
                ? 'bg-primary text-white'
                : 'bg-page text-ink hover:bg-page/80'
            }`}
          >
            Bill
            {cartItemCount > 0 ? (
              <span
                className={`ml-1.5 inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold ${
                  mobilePane === 'bill'
                    ? 'bg-white/20 text-white'
                    : 'bg-primary/15 text-primary'
                }`}
              >
                {cartItemCount}
              </span>
            ) : null}
          </button>
        </div>

        <div
          className={`relative min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-card shadow-[0_1px_0_rgba(0,0,0,0.03)] ${
            mobilePane === 'menu' ? 'flex' : 'hidden'
          } lg:flex`}
        >
          <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
            {menuLoading ? (
              <div className="flex min-h-0 min-w-0 flex-1 items-center justify-center bg-page text-sm text-muted">
                Loading menu…
              </div>
            ) : menuFailed ? (
              <div className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center gap-3 bg-page p-6 text-center">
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
            {/* Desktop category rail */}
            <div className="hidden lg:flex">
              <CategoryRail
                categories={railCategories}
                activeId={railCategoryId}
                onSelect={(id) => {
                  setRailCategoryId(id)
                  setDropdownCategory('all')
                }}
              />
            </div>

            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              {/* Mobile / tablet horizontal categories */}
              <div className="shrink-0 border-b border-line bg-card lg:hidden">
                <div className="flex gap-1.5 overflow-x-auto px-2 py-2 [scrollbar-width:thin]">
                  {railCategories.map((cat) => {
                    const active = cat.id === railCategoryId
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setRailCategoryId(cat.id)
                          setDropdownCategory('all')
                        }}
                        className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-primary text-white'
                            : cat.id === 'favorites'
                              ? 'bg-primary/10 text-primary'
                              : 'bg-page text-ink hover:bg-page/80'
                        }`}
                      >
                        {cat.name}
                      </button>
                    )
                  })}
                </div>
              </div>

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
                selectedQtyByItemId={selectedQtyByItemId}
                showOpenItem={railCategoryId === FAVORITES_ID}
                onOpenItemClick={() => setOpenItemModalOpen(true)}
              />
            </div>
              </>
            )}
          </div>

          {/* Mobile sticky cart bar */}
          <div className="shrink-0 border-t border-line bg-card p-2 lg:hidden">
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs text-muted">
                  {cartItemCount} item{cartItemCount === 1 ? '' : 's'}
                </p>
                <p className="text-sm font-bold text-ink">
                  ₹{payableTotal.toFixed(2)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleAction('KOT')}
                className="h-10 rounded-lg border border-line bg-card px-3 text-sm font-semibold text-ink hover:bg-page"
              >
                KOT
              </button>
              <button
                type="button"
                onClick={() => setMobilePane('bill')}
                className="h-10 rounded-lg bg-primary px-3 text-sm font-semibold text-white hover:bg-primary-hover"
              >
                View Bill
              </button>
            </div>
          </div>
        </div>

        <div
          onBlur={() => void saveNameToKots()}
          className={`min-h-0 w-full shrink-0 flex-col overflow-hidden lg:flex lg:w-[440px] xl:w-[480px] ${
            mobilePane === 'bill' ? 'flex flex-1' : 'hidden'
          }`}
        >
          <BillPanel
              canSettle={hasPermission(SETTLE_CODENAME)}
            lines={lines}
            menuOnRight={menuOnRight}
            tableKots={tableKotSummary}
            focusKotNo={focusKotNo}
            taxSource={taxSource}
            taxSettings={calcTaxSettings}
            orderType={orderType}
            payment={payment}
            tableId={tableId}
            tables={billingTableRows}
            guests={guests}
            complimentary={complimentary}
            itsPaid={itsPaid}
            loyalty={loyalty}
            feedbackSms={feedbackSms}
            customer={customer}
            customerFormOpen={customerFormOpen}
            customerErrors={showCustomerErrors ? customerErrors : undefined}
            onOrderTypeChange={setOrderType}
            onPaymentChange={handlePaymentChange}
            onTableIdChange={(id) => {
              setTableId(id)
              setPinnedKotId(null)
              setFocusKotNo(null)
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
            onSettleSave={(amount, due, charges) =>
              withActionLock(() => finalizeTableSettlement(amount, due, charges))
            }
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

    </div>
  )
}
