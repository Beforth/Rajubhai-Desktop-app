import { useEffect, useState, type ReactNode } from 'react'

import { showToast } from '../../utils/toast'
import {
  Armchair,
  BadgePercent,
  Ban,
  CircleDollarSign,
  ClipboardList,
  Gift,
  IndianRupee,
  LayoutDashboard,
  LayoutGrid,
  ListChecks,
  Minus,
  Monitor,
  Pencil,
  Printer,
  Scale,
  Tag,
  Undo2,
  Wallet,
  XCircle,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import {
  ConfigBreadcrumb,
  ConfigFormRow,
  ConfigSaveBar,
  ConfigSectionCard,
  MutedHelp,
} from '../../components/management/ConfigSectionCard'
import { BillingHeader } from '../../components/billing/BillingHeader'
import { ReportsPageShell } from '../../components/layout/ReportsPageShell'
import { SettingsPageLoading } from '../../components/management/SettingsPageLoading'
import { useOutletSettings } from '../../services/useOutletSettings'
import { invalidateDisplaySettings } from '../../services/useDisplaySettings'
import { useNewOrder } from '../../state/useNewOrder'
import type { OutletSettingsRecord } from '../../services/outletService'
import { PrimaryButton } from '../../components/menu/MenuActionButtons'
import { brand } from '../../theme/brand'

const inputClass =
  'h-10 w-full rounded-md border border-line bg-card px-3 text-sm text-ink outline-none focus:border-primary'
const selectClass = inputClass

const PAYMENT_OPTIONS = [
  'Cash',
  'Card',
  'Due',
  'UPI',
  'Other',
  'Part Payment',
  'Not Paid',
]

const ORDER_TYPES = ['Delivery', 'Pick Up', 'Dine In'] as const

/** Icons above the bill in Billing and Captain Orders. */
const QUICK_TOOLS = [
  ['table', 'Select table'],
  ['persons', 'No. of Persons'],
  ['customer', 'Customer'],
  ['notes', 'Notes'],
  ['held_bills', 'Held bills'],
] as const

/** Favorite Items slots: a whole number from 1 to 50 (16 when blank or invalid). */
function clampFavoriteCount(raw: string): number {
  const parsed = Math.round(Number(raw))
  if (!Number.isFinite(parsed) || parsed < 1) return raw.trim() === '' ? 16 : 1
  return Math.min(parsed, 50)
}

const TIP_CALC_CODES: Record<string, string> = {
  'Core (Sub Total)': 'Core',
  'Total (Total Bill Value)': 'Total',
}

function RadioGroup({
  name,
  value,
  options,
  onChange,
}: {
  name: string
  value: string
  options: string[]
  onChange: (value: string) => void
}) {
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-2">
      {options.map((option) => (
        <label
          key={option}
          className="inline-flex cursor-pointer items-center gap-2 text-sm text-ink"
        >
          <input
            type="radio"
            name={name}
            checked={value === option}
            onChange={() => onChange(option)}
            className="size-4 cursor-pointer accent-primary"
          />
          {option}
        </label>
      ))}
    </div>
  )
}

function CheckRow({
  checked,
  onChange,
  label,
  help,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
  help?: string
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 size-4 shrink-0 cursor-pointer accent-primary"
      />
      <span>
        <span className="font-medium">{label}</span>
        {help ? <MutedHelp>{help}</MutedHelp> : null}
      </span>
    </label>
  )
}

function CheckboxList({
  options,
  values,
  onToggle,
}: {
  options: readonly string[]
  values: string[]
  onToggle: (value: string) => void
}) {
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-2">
      {options.map((option) => (
        <label
          key={option}
          className="inline-flex cursor-pointer items-center gap-2 text-sm text-ink"
        >
          <input
            type="checkbox"
            checked={values.includes(option)}
            onChange={() => onToggle(option)}
            className="size-4 cursor-pointer accent-primary"
          />
          {option}
        </label>
      ))}
    </div>
  )
}

function ReasonFields({
  labelPrefix,
  values,
  onChange,
}: {
  labelPrefix: string
  values: string[]
  onChange: (index: number, value: string) => void
}) {
  return (
    <div className="space-y-3">
      {values.map((value, index) => (
        <label key={`${labelPrefix}-${index}`} className="block text-sm text-ink">
          <span className="font-medium">
            {labelPrefix} {index + 1}
            {index === 0 ? ' :' : ' :'}
          </span>
          <input
            type="text"
            value={value}
            onChange={(event) => onChange(index, event.target.value)}
            className={`${inputClass} mt-1.5`}
          />
        </label>
      ))}
    </div>
  )
}

/**
 * Display settings. `standalone` puts the very same screen on a billing page
 * (`/billing/settings/display`) under the billing header, with its Back / Cancel /
 * Save going back to Outlet Settings in billing instead of the admin configuration.
 */
export default function DisplaySettings({ standalone = false }: { standalone?: boolean }) {
  const navigate = useNavigate()
  const { startNewOrder } = useNewOrder()
  const [billNo, setBillNo] = useState('')

  const [layout, setLayout] = useState('Touch Screen')
  const [menuSide, setMenuSide] = useState('On the Left')
  const [defaultScreen, setDefaultScreen] = useState('Billing')
  const [orderLiveView, setOrderLiveView] = useState('Descending')
  const [kotLiveView, setKotLiveView] = useState('Ascending')
  const [addItemPosition, setAddItemPosition] = useState('In Bottom')

  const [virtualKeyboard, setVirtualKeyboard] = useState(true)
  const [vkOrderNumber, setVkOrderNumber] = useState(true)
  const [itemImages, setItemImages] = useState(false)
  const [autoAddItems, setAutoAddItems] = useState(true)
  const [vkShortCode, setVkShortCode] = useState(false)
  const [autoAddVariation, setAutoAddVariation] = useState(false)
  const [displaySearch, setDisplaySearch] = useState(true)
  const [addonMinMax, setAddonMinMax] = useState(false)
  const [displayItemPrice, setDisplayItemPrice] = useState(true)
  const [favoriteItemsCount, setFavoriteItemsCount] = useState('16')
  const [favoriteItemsAuto, setFavoriteItemsAuto] = useState(true)
  const [displaySettleAmount, setDisplaySettleAmount] = useState(true)
  const [settleMandatory, setSettleMandatory] = useState(false)
  const [allowLowerSettle, setAllowLowerSettle] = useState(true)

  const [showTip, setShowTip] = useState(true)
  const [tipSelection, setTipSelection] = useState('None')
  const [tipValue, setTipValue] = useState('')
  const [tipCalcOn, setTipCalcOn] = useState('Total (Total Bill Value)')

  const [showCwt, setShowCwt] = useState(true)
  const [taxAreaOpen, setTaxAreaOpen] = useState(false)
  const [showKotDetails, setShowKotDetails] = useState(true)
  const [mergeEbill, setMergeEbill] = useState(false)
  const [personsMandatory, setPersonsMandatory] = useState(false)
  const [showAddonQty, setShowAddonQty] = useState(true)
  const [printerErrors, setPrinterErrors] = useState(true)
  const [customPaymentMandatory, setCustomPaymentMandatory] = useState(false)
  const [noDecimalQty, setNoDecimalQty] = useState(false)
  const [categoryScheduling, setCategoryScheduling] = useState(false)
  const [suggestedItems, setSuggestedItems] = useState(true)
  const [hiddenQuickTools, setHiddenQuickTools] = useState<string[]>([])

  const [assignValidation, setAssignValidation] = useState<string[]>([])
  const [markCompleted, setMarkCompleted] = useState<string[]>(['Dine In'])

  const [itemSorting, setItemSorting] = useState('A-Z')
  const [showTableStartBy, setShowTableStartBy] = useState(false)
  const [displayMenu, setDisplayMenu] = useState('None')
  const [openEditAfterPrint, setOpenEditAfterPrint] = useState(false)
  const [orderTypeSelection, setOrderTypeSelection] = useState<string[]>([])
  const [autoOpenSettlement, setAutoOpenSettlement] = useState(false)

  const [defaultOrderType, setDefaultOrderType] = useState('DINE IN')
  const [defaultPaymentType, setDefaultPaymentType] = useState('Other')
  const [defaultCustomPayment, setDefaultCustomPayment] = useState('UPI')
  const [defaultTableNo, setDefaultTableNo] = useState('')
  const [pettyCash, setPettyCash] = useState('2000')
  const [itemQuantityPresets, setItemQuantityPresets] = useState('1,2,3,5,10')
  const [itemPricePresets, setItemPricePresets] = useState('5,10,25,50,100')
  const [defaultQuantity, setDefaultQuantity] = useState('1')
  const [finalizeOrder, setFinalizeOrder] = useState(false)

  const [payOpt1, setPayOpt1] = useState('Cash')
  const [payOpt2, setPayOpt2] = useState('Card')
  const [payOpt3, setPayOpt3] = useState('Due')
  const [payOpt4, setPayOpt4] = useState('Other')

  const [deliveryName, setDeliveryName] = useState('PARCEL')
  const [deliveryEnabled, setDeliveryEnabled] = useState(true)
  const [pickupName, setPickupName] = useState('DINE IN')
  const [pickupEnabled, setPickupEnabled] = useState(true)
  const [dineInName, setDineInName] = useState('Dine In')
  const [dineInEnabled, setDineInEnabled] = useState(true)
  const [extraSectionEnabled, setExtraSectionEnabled] = useState(false)

  const [lockActiveTable, setLockActiveTable] = useState('Save & Print')
  const [releaseTableOn, setReleaseTableOn] = useState('Settle & Save')
  const [releaseSectionOn, setReleaseSectionOn] = useState('Settle & Save')

  const [discountLabel, setDiscountLabel] = useState('Coupon Code')
  const [discountButtonText, setDiscountButtonText] = useState('Apply')
  const [showLeaveNoDiscount, setShowLeaveNoDiscount] = useState(true)
  const [discountAreaOpen, setDiscountAreaOpen] = useState(false)
  const [orderWiseInfo, setOrderWiseInfo] = useState(false)

  const [negativeQtyReason, setNegativeQtyReason] = useState('')
  const [allowNegativeQty, setAllowNegativeQty] = useState(false)

  const [cancelReasons, setCancelReasons] = useState(['', '', '', ''])
  const [releaseKotsOnCancel, setReleaseKotsOnCancel] = useState(false)
  const [cancelOtpEmails, setCancelOtpEmails] = useState('')

  const [editReasons, setEditReasons] = useState(['', '', '', ''])
  const [editOtpEmails, setEditOtpEmails] = useState('')

  const [compReasons, setCompReasons] = useState(['', '', '', ''])
  const [compOtpEmails, setCompOtpEmails] = useState('')

  const [returnReasons, setReturnReasons] = useState(['', '', '', ''])
  const [returnOtpEmails, setReturnOtpEmails] = useState('')

  const [settlementReasonRequired, setSettlementReasonRequired] =
    useState(false)
  const [specialDiscountOtp, setSpecialDiscountOtp] = useState('')

  const [ncReasons, setNcReasons] = useState(['', '', '', ''])
  const [kotCancelReasons, setKotCancelReasons] = useState(['', '', '', ''])

  const { loading, data, save } = useOutletSettings('display')
  const reasonsOtp = useOutletSettings('reasons-otp')

  const loadedRef = { current: false }
  useEffect(() => {
    if (!data || loadedRef.current) return
    loadedRef.current = true
    const value = data
    if (value.layout_type) setLayout(String(value.layout_type))
    if (value.menu_position) setMenuSide(String(value.menu_position))
    if (value.default_screen) setDefaultScreen(String(value.default_screen))
    if (value.order_live_view) setOrderLiveView(String(value.order_live_view))
    if (value.kot_live_view) setKotLiveView(String(value.kot_live_view))
    if (value.new_item_cart_position)
      setAddItemPosition(String(value.new_item_cart_position))
    if (value.enable_virtual_keyboard_touch != null)
      setVirtualKeyboard(Boolean(value.enable_virtual_keyboard_touch))
    if (value.open_vk_on_order_number != null)
      setVkOrderNumber(Boolean(value.open_vk_on_order_number))
    if (value.display_item_images != null)
      setItemImages(Boolean(value.display_item_images))
    if (value.auto_add_items_on_select != null)
      setAutoAddItems(Boolean(value.auto_add_items_on_select))
    if (value.open_vk_shortcode_search != null)
      setVkShortCode(Boolean(value.open_vk_shortcode_search))
    if (value.auto_add_from_variation_popup != null)
      setAutoAddVariation(Boolean(value.auto_add_from_variation_popup))
    if (value.display_search_item != null)
      setDisplaySearch(Boolean(value.display_search_item))
    if (value.addon_min_max_validation != null)
      setAddonMinMax(Boolean(value.addon_min_max_validation))
    if (value.display_item_price != null)
      setDisplayItemPrice(Boolean(value.display_item_price))
    if (value.favorite_items_count != null)
      setFavoriteItemsCount(String(value.favorite_items_count))
    if (value.favorite_items_auto != null)
      setFavoriteItemsAuto(Boolean(value.favorite_items_auto))
    if (value.display_settle_amount_box != null)
      setDisplaySettleAmount(Boolean(value.display_settle_amount_box))
    if (value.settle_amount_mandatory != null)
      setSettleMandatory(Boolean(value.settle_amount_mandatory))
    if (value.allow_lower_settlement != null)
      setAllowLowerSettle(Boolean(value.allow_lower_settlement))
    if (value.show_tip != null) setShowTip(Boolean(value.show_tip))
    if (value.tip_selection) setTipSelection(String(value.tip_selection))
    if (value.tip_value != null) setTipValue(String(value.tip_value))
    if (value.tip_calculation_on) {
      const stored = String(value.tip_calculation_on)
      setTipCalcOn(
        Object.entries(TIP_CALC_CODES).find(([, code]) => code === stored)?.[0] ??
          stored,
      )
    }
    if (value.show_cwt_bifurcation != null)
      setShowCwt(Boolean(value.show_cwt_bifurcation))
    if (value.tax_area_open_by_default != null)
      setTaxAreaOpen(Boolean(value.tax_area_open_by_default))
    if (value.show_kot_details_on_view_merge != null)
      setShowKotDetails(Boolean(value.show_kot_details_on_view_merge))
    if (value.merge_ebill_print_bill != null)
      setMergeEbill(Boolean(value.merge_ebill_print_bill))
    if (value.no_of_persons_mandatory != null)
      setPersonsMandatory(Boolean(value.no_of_persons_mandatory))
    if (value.show_addon_qty_multiplication != null)
      setShowAddonQty(Boolean(value.show_addon_qty_multiplication))
    if (value.display_printer_status_errors != null)
      setPrinterErrors(Boolean(value.display_printer_status_errors))
    if (value.custom_payment_info_mandatory != null)
      setCustomPaymentMandatory(Boolean(value.custom_payment_info_mandatory))
    if (value.disable_decimal_item_qty != null)
      setNoDecimalQty(Boolean(value.disable_decimal_item_qty))
    if (value.consider_category_scheduling_offline != null)
      setCategoryScheduling(Boolean(value.consider_category_scheduling_offline))
    if (value.show_suggested_items != null)
      setSuggestedItems(Boolean(value.show_suggested_items))
    if (Array.isArray(value.hidden_quick_tools))
      setHiddenQuickTools(value.hidden_quick_tools as string[])
    if (Array.isArray(value.assign_to_validation_types))
      setAssignValidation(value.assign_to_validation_types as string[])
    if (Array.isArray(value.order_kot_completed_types))
      setMarkCompleted(value.order_kot_completed_types as string[])
    if (value.item_sorting) setItemSorting(String(value.item_sorting))
    if (value.show_table_started_by_info != null)
      setShowTableStartBy(Boolean(value.show_table_started_by_info))
    if (value.display_menu) setDisplayMenu(String(value.display_menu))
    if (value.open_edit_mode_after_save_print != null)
      setOpenEditAfterPrint(Boolean(value.open_edit_mode_after_save_print))
    if (Array.isArray(value.order_type_selection_types))
      setOrderTypeSelection(value.order_type_selection_types as string[])
    if (value.auto_open_settlement_popup != null)
      setAutoOpenSettlement(Boolean(value.auto_open_settlement_popup))
    if (value.default_order_type) setDefaultOrderType(String(value.default_order_type))
    if (value.default_payment_type)
      setDefaultPaymentType(String(value.default_payment_type))
    if (value.default_custom_payment_type)
      setDefaultCustomPayment(String(value.default_custom_payment_type))
    if (value.default_table_no != null)
      setDefaultTableNo(String(value.default_table_no))
    if (value.default_petty_cash_amount != null)
      setPettyCash(String(value.default_petty_cash_amount))
    if (value.item_quantities != null)
      setItemQuantityPresets(String(value.item_quantities))
    if (value.item_prices != null) setItemPricePresets(String(value.item_prices))
    if (value.default_quantity != null)
      setDefaultQuantity(String(value.default_quantity))
    if (value.finalize_order != null)
      setFinalizeOrder(Boolean(value.finalize_order))
    if (value.payment_option_1 != null) setPayOpt1(String(value.payment_option_1))
    if (value.payment_option_2 != null) setPayOpt2(String(value.payment_option_2))
    if (value.payment_option_3 != null) setPayOpt3(String(value.payment_option_3))
    if (value.payment_option_4 != null) setPayOpt4(String(value.payment_option_4))
    if (value.section_delivery_name != null)
      setDeliveryName(String(value.section_delivery_name))
    if (value.section_delivery_enabled != null)
      setDeliveryEnabled(Boolean(value.section_delivery_enabled))
    if (value.section_pickup_name != null)
      setPickupName(String(value.section_pickup_name))
    if (value.section_pickup_enabled != null)
      setPickupEnabled(Boolean(value.section_pickup_enabled))
    if (value.section_dinein_name != null)
      setDineInName(String(value.section_dinein_name))
    if (value.section_dinein_enabled != null)
      setDineInEnabled(Boolean(value.section_dinein_enabled))
    if (value.section_extra_enabled != null)
      setExtraSectionEnabled(Boolean(value.section_extra_enabled))
    if (value.lock_active_table) setLockActiveTable(String(value.lock_active_table))
    if (value.release_table_on) setReleaseTableOn(String(value.release_table_on))
    if (value.release_recent_section_on)
      setReleaseSectionOn(String(value.release_recent_section_on))
    if (value.discount_label != null) setDiscountLabel(String(value.discount_label))
    if (value.discount_calculate_button_text != null)
      setDiscountButtonText(String(value.discount_calculate_button_text))
    if (value.display_no_discount_option != null)
      setShowLeaveNoDiscount(Boolean(value.display_no_discount_option))
    if (value.discount_area_open_by_default != null)
      setDiscountAreaOpen(Boolean(value.discount_area_open_by_default))
    if (value.enable_order_wise_info != null)
      setOrderWiseInfo(Boolean(value.enable_order_wise_info))
    if (Array.isArray(value.negative_quantity_reasons) && value.negative_quantity_reasons.length > 0)
      setNegativeQtyReason(String(value.negative_quantity_reasons[0]))
    if (value.allow_negative_quantity != null)
      setAllowNegativeQty(Boolean(value.allow_negative_quantity))
    if (value.release_kots_on_cancel != null)
      setReleaseKotsOnCancel(Boolean(value.release_kots_on_cancel))
    if (value.settle_amount_reason_required != null)
      setSettlementReasonRequired(Boolean(value.settle_amount_reason_required))
  }, [data])

  const reasonsLoadedRef = { current: false }
  useEffect(() => {
    if (!reasonsOtp.data || reasonsLoadedRef.current) return
    reasonsLoadedRef.current = true
    const reasons = (reasonsOtp.data.reasons ?? {}) as Record<string, unknown>
    const otpEmails = (reasonsOtp.data.otp_emails ??
      {}) as Record<string, unknown>

    function pad(list: unknown, size: number): string[] {
      const arr = Array.isArray(list)
        ? list.map((item) => String(item ?? ''))
        : []
      return Array.from({ length: size }, (_, index) => arr[index] ?? '')
    }
    function emails(list: unknown): string {
      if (!Array.isArray(list)) return ''
      return list.map((item) => String(item ?? '')).join(', ')
    }

    setCancelReasons(pad(reasons['order_cancel'], 4))
    setEditReasons(pad(reasons['order_edit'], 4))
    setCompReasons(pad(reasons['complimentary'], 4))
    setReturnReasons(pad(reasons['sales_return'], 4))
    setNcReasons(pad(reasons['item_price_change'], 4))
    setKotCancelReasons(pad(reasons['kot_cancel'], 4))

    setCancelOtpEmails(emails(otpEmails['order_cancel']))
    setEditOtpEmails(emails(otpEmails['order_edit']))
    setCompOtpEmails(emails(otpEmails['complimentary']))
    setReturnOtpEmails(emails(otpEmails['sales_return']))
    setSpecialDiscountOtp(emails(otpEmails['special_discount']))
  }, [reasonsOtp.data])


  function goBack() {
    navigate(standalone ? '/billing/settings' : '/management/configuration/outlet')
  }

  function billingShell(body: ReactNode) {
    return (
      <div className="flex h-dvh flex-col overflow-hidden bg-page">
        <BillingHeader
          billNo={billNo}
          onBillNoChange={setBillNo}
          onNewOrder={() => startNewOrder()}
          onViewKot={() => navigate('/billing?kot=1')}
        />
        <div className="border-b border-line bg-card px-5 py-3">
          <ConfigBreadcrumb onNavigate={goBack} parent="Outlet Settings" current="Display" />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">{body}</div>
      </div>
    )
  }

  function toggleList(
    list: string[],
    value: string,
    setter: (next: string[]) => void,
  ) {
    setter(
      list.includes(value)
        ? list.filter((item) => item !== value)
        : [...list, value],
    )
  }

  function updateReasons(
    setter: (next: string[]) => void,
    values: string[],
    index: number,
    value: string,
  ) {
    const next = [...values]
    next[index] = value
    setter(next)
  }

  async function handleSave() {
    if (!discountButtonText.trim()) {
      showToast('Discount Calculate Button Text is required')
      return
    }
    if (deliveryEnabled && !deliveryName.trim()) {
      showToast('Delivery name is required')
      return
    }

    function splitEmails(value: string): string[] {
      return value
        .split(',')
        .map((email) => email.trim())
        .filter((email) => email.length > 0)
    }

    const reasonsPayload: OutletSettingsRecord = {
      reasons: {
        order_cancel: cancelReasons,
        order_edit: editReasons,
        complimentary: compReasons,
        sales_return: returnReasons,
        item_price_change: ncReasons,
        kot_cancel: kotCancelReasons,
      },
      otp_emails: {
        order_cancel: splitEmails(cancelOtpEmails),
        order_edit: splitEmails(editOtpEmails),
        complimentary: splitEmails(compOtpEmails),
        sales_return: splitEmails(returnOtpEmails),
        special_discount: splitEmails(specialDiscountOtp),
      },
    }

    const payload: OutletSettingsRecord = {
      layout_type: layout,
      menu_position: menuSide,
      default_screen: defaultScreen,
      order_live_view: orderLiveView,
      kot_live_view: kotLiveView,
      new_item_cart_position: addItemPosition,
      enable_virtual_keyboard_touch: virtualKeyboard,
      open_vk_on_order_number: vkOrderNumber,
      display_item_images: itemImages,
      auto_add_items_on_select: autoAddItems,
      open_vk_shortcode_search: vkShortCode,
      auto_add_from_variation_popup: autoAddVariation,
      display_search_item: displaySearch,
      addon_min_max_validation: addonMinMax,
      display_item_price: displayItemPrice,
      favorite_items_count: clampFavoriteCount(favoriteItemsCount),
      favorite_items_auto: favoriteItemsAuto,
      display_settle_amount_box: displaySettleAmount,
      settle_amount_mandatory: settleMandatory,
      allow_lower_settlement: allowLowerSettle,
      show_tip: showTip,
      tip_selection: tipSelection,
      tip_value: tipValue,
      tip_calculation_on: TIP_CALC_CODES[tipCalcOn] ?? tipCalcOn,
      show_cwt_bifurcation: showCwt,
      tax_area_open_by_default: taxAreaOpen,
      show_kot_details_on_view_merge: showKotDetails,
      merge_ebill_print_bill: mergeEbill,
      no_of_persons_mandatory: personsMandatory,
      show_addon_qty_multiplication: showAddonQty,
      display_printer_status_errors: printerErrors,
      custom_payment_info_mandatory: customPaymentMandatory,
      disable_decimal_item_qty: noDecimalQty,
      consider_category_scheduling_offline: categoryScheduling,
      show_suggested_items: suggestedItems,
      hidden_quick_tools: hiddenQuickTools,
      assign_to_validation_types: assignValidation,
      order_kot_completed_types: markCompleted,
      item_sorting: itemSorting,
      show_table_started_by_info: showTableStartBy,
      display_menu: displayMenu,
      open_edit_mode_after_save_print: openEditAfterPrint,
      order_type_selection_types: orderTypeSelection,
      auto_open_settlement_popup: autoOpenSettlement,
      default_order_type: defaultOrderType,
      default_payment_type: defaultPaymentType,
      default_custom_payment_type: defaultCustomPayment,
      default_table_no: defaultTableNo,
      default_petty_cash_amount: pettyCash,
      item_quantities: itemQuantityPresets,
      item_prices: itemPricePresets,
      default_quantity: defaultQuantity,
      finalize_order: finalizeOrder,
      payment_option_1: payOpt1,
      payment_option_2: payOpt2,
      payment_option_3: payOpt3,
      payment_option_4: payOpt4,
      section_delivery_name: deliveryName,
      section_delivery_enabled: deliveryEnabled,
      section_pickup_name: pickupName,
      section_pickup_enabled: pickupEnabled,
      section_dinein_name: dineInName,
      section_dinein_enabled: dineInEnabled,
      section_extra_enabled: extraSectionEnabled,
      lock_active_table: lockActiveTable,
      release_table_on: releaseTableOn,
      release_recent_section_on: releaseSectionOn,
      discount_label: discountLabel,
      discount_calculate_button_text: discountButtonText,
      display_no_discount_option: showLeaveNoDiscount,
      discount_area_open_by_default: discountAreaOpen,
      enable_order_wise_info: orderWiseInfo,
      negative_quantity_reasons: negativeQtyReason.trim()
        ? [negativeQtyReason.trim()]
        : [],
      allow_negative_quantity: allowNegativeQty,
      release_kots_on_cancel: releaseKotsOnCancel,
      settle_amount_reason_required: settlementReasonRequired,
    }
    try {
      await save(payload)
      await reasonsOtp.save(reasonsPayload)
      invalidateDisplaySettings()
      showToast('Display settings saved')
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Failed to save display settings',
      )
    }
  }

  if (loading && !data) {
    return standalone ? (
      billingShell(
        <div className="py-12 text-center text-sm text-muted">Loading settings…</div>,
      )
    ) : (
      <SettingsPageLoading />
    )
  }

  const content = (
    <>

      <p className="-mt-1 mb-5 text-sm text-muted">
        The following settings can be used to configure the billing screen and
        its components.
      </p>

      <ConfigSectionCard
        icon={<LayoutDashboard size={16} />}
        title="Display Settings"
        description="The following setting defines the default value for the components of billing screen."
      >
        <div className="space-y-4">
          <ConfigFormRow label="Layout for Billing Screen">
            <>
              <RadioGroup
                name="layout"
                value={layout}
                options={['Keyboard', 'Touch Screen']}
                onChange={setLayout}
              />
              <MutedHelp>
                Configure the type of display between a touch based or keyboard
                based.
              </MutedHelp>
            </>
          </ConfigFormRow>

          <ConfigFormRow label="Display preference for the Menu">
            <>
              <RadioGroup
                name="menu-side"
                value={menuSide}
                options={['On the Left', 'On the Right']}
                onChange={setMenuSide}
              />
              <MutedHelp>Note: Only for Touch Screen</MutedHelp>
            </>
          </ConfigFormRow>

          <ConfigFormRow label="Default Screen to Display">
            <>
              <RadioGroup
                name="default-screen"
                value={defaultScreen}
                options={['Billing', 'Table Management']}
                onChange={setDefaultScreen}
              />
              <MutedHelp>
                Choose which Layout to get display while opening the POS.
              </MutedHelp>
            </>
          </ConfigFormRow>

          <ConfigFormRow label="Order Live View">
            <>
              <RadioGroup
                name="order-live"
                value={orderLiveView}
                options={['Ascending', 'Descending']}
                onChange={setOrderLiveView}
              />
              <MutedHelp>
                This settings describe how would the orders be displayed in
                Order live view.
              </MutedHelp>
            </>
          </ConfigFormRow>

          <ConfigFormRow label="KOT Live View">
            <>
              <RadioGroup
                name="kot-live"
                value={kotLiveView}
                options={['Ascending', 'Descending']}
                onChange={setKotLiveView}
              />
              <MutedHelp>
                This settings describe how would the orders be displayed in KOT
                live view.
              </MutedHelp>
            </>
          </ConfigFormRow>

          <ConfigFormRow label="Add New Item In Cart">
            <RadioGroup
              name="add-item"
              value={addItemPosition}
              options={['In Bottom', 'On Top']}
              onChange={setAddItemPosition}
            />
          </ConfigFormRow>
        </div>
      </ConfigSectionCard>

      <ConfigSectionCard
        icon={<Monitor size={16} />}
        title="Billing Display Settings"
      >
        <div className="space-y-3">
          <CheckRow
            checked={virtualKeyboard}
            onChange={setVirtualKeyboard}
            label="Enable virtual keyboard in touch"
          />
          <CheckRow
            checked={vkOrderNumber}
            onChange={setVkOrderNumber}
            label="Open virtual keyboard while entering order number in online order food ready text box"
          />
          <CheckRow
            checked={itemImages}
            onChange={setItemImages}
            label="Display item images on the billing screen"
          />
          <CheckRow
            checked={autoAddItems}
            onChange={setAutoAddItems}
            label="Auto add items to billing screen on select"
          />
          <CheckRow
            checked={vkShortCode}
            onChange={setVkShortCode}
            label="Open virtual keyboard for short code search on billing screen"
            help="Only applicable when virtual keyboard is enabled."
          />
          <CheckRow
            checked={autoAddVariation}
            onChange={setAutoAddVariation}
            label="Auto add items to billing screen from variation/addon popup"
          />
          <CheckRow
            checked={displaySearch}
            onChange={setDisplaySearch}
            label="Display Search Item option on billing screen (Only for Touch view)"
          />
          <CheckRow
            checked={addonMinMax}
            onChange={setAddonMinMax}
            label="Addon Min-Max Validation"
          />
          <CheckRow
            checked={displayItemPrice}
            onChange={setDisplayItemPrice}
            label="Display item price"
          />
          <ConfigFormRow label="Favorite items shown">
            <input
              type="number"
              min={1}
              max={50}
              step={1}
              inputMode="numeric"
              value={favoriteItemsCount}
              onChange={(e) => setFavoriteItemsCount(e.target.value)}
              onBlur={() =>
                setFavoriteItemsCount(String(clampFavoriteCount(favoriteItemsCount)))
              }
              className={`${inputClass} max-w-32`}
              aria-label="Favorite items shown"
            />
            <MutedHelp>
              Slots in the Favorite Items section of Billing and Captain
              Orders (1 to 50). Items marked as favorite come first; your best
              sellers fill the rest automatically.
            </MutedHelp>
          </ConfigFormRow>
          <CheckRow
            checked={favoriteItemsAuto}
            onChange={setFavoriteItemsAuto}
            label="Automatically add best sellers to Favorite Items"
            help="On: items you mark as favorite come first and best sellers fill the remaining slots. Off: only items you mark by hand are shown."
          />
          <CheckRow
            checked={displaySettleAmount}
            onChange={setDisplaySettleAmount}
            label="Display settle amount Textbox"
          />
          <CheckRow
            checked={settleMandatory}
            onChange={setSettleMandatory}
            label="Make settlement amount mandatory"
            help="Applicable for billers with settlement rights."
          />
          <CheckRow
            checked={allowLowerSettle}
            onChange={setAllowLowerSettle}
            label="Allow user to settle an order with a lower amount"
          />
        </div>
      </ConfigSectionCard>

      <ConfigSectionCard
        icon={<LayoutGrid size={16} />}
        title="Billing Quick Tools"
        description="Choose which icons show above the bill in Billing and Captain Orders. Untick to hide."
      >
        <div className="space-y-3">
          {QUICK_TOOLS.map(([id, label]) => (
            <CheckRow
              key={id}
              checked={!hiddenQuickTools.includes(id)}
              onChange={() => toggleList(hiddenQuickTools, id, setHiddenQuickTools)}
              label={label}
              help={
                id === 'persons'
                  ? 'Stays visible while No. of Persons Mandatory is on.'
                  : undefined
              }
            />
          ))}
        </div>
      </ConfigSectionCard>

      <ConfigSectionCard
        icon={<CircleDollarSign size={16} />}
        title="Tip Configuration"
      >
        <div className="space-y-4">
          <CheckRow checked={showTip} onChange={setShowTip} label="Show Tip" />
          <ConfigFormRow label="Set Tip selection as">
            <>
              <RadioGroup
                name="tip-selection"
                value={tipSelection}
                options={['None', 'Percentage', 'Fixed']}
                onChange={setTipSelection}
              />
              <MutedHelp>For customer tip selection in a Kiosk.</MutedHelp>
            </>
          </ConfigFormRow>
          <ConfigFormRow label="Set Tip value" align="center">
            <input
              type="text"
              value={tipValue}
              onChange={(event) => setTipValue(event.target.value)}
              className={`${inputClass} max-w-xs`}
              placeholder="Comma separated values"
            />
          </ConfigFormRow>
          <ConfigFormRow label="Tip calculation on">
            <RadioGroup
              name="tip-calc"
              value={tipCalcOn}
              options={['Core (Sub Total)', 'Total (Total Bill Value)']}
              onChange={setTipCalcOn}
            />
          </ConfigFormRow>
        </div>
      </ConfigSectionCard>

      <ConfigSectionCard
        icon={<Printer size={16} />}
        title="Display & Printing Preferences"
      >
        <div className="space-y-4">
          <div className="space-y-3">
            <CheckRow
              checked={showCwt}
              onChange={setShowCwt}
              label="Show CWT (Category Wise Taxes) Bifurcation On Billing Screen"
            />
            <CheckRow
              checked={taxAreaOpen}
              onChange={setTaxAreaOpen}
              label="By default make tax area open"
              help="Enables default display of the tax area on the billing screen."
            />
            <CheckRow
              checked={showKotDetails}
              onChange={setShowKotDetails}
              label="Show KOT details (KOT ID and Time) while View/Merge KOT"
            />
            <CheckRow
              checked={mergeEbill}
              onChange={setMergeEbill}
              label="Merge ebill and print bill"
              help="Sends an e-bill when the bill is printed."
            />
            <CheckRow
              checked={personsMandatory}
              onChange={setPersonsMandatory}
              label="No. of Persons Mandatory"
            />
            <CheckRow
              checked={showAddonQty}
              onChange={setShowAddonQty}
              label="Show Addon Quantity with the total item quantity (multiplication) to prepare in Bill"
            />
            <CheckRow
              checked={printerErrors}
              onChange={setPrinterErrors}
              label="Display errors while checking printer status"
            />
            <CheckRow
              checked={customPaymentMandatory}
              onChange={setCustomPaymentMandatory}
              label="Custom Payment Information Mandatory"
            />
            <CheckRow
              checked={noDecimalQty}
              onChange={setNoDecimalQty}
              label="Do not allow the biller to punch item quantity in decimal"
            />
            <CheckRow
              checked={categoryScheduling}
              onChange={setCategoryScheduling}
              label="Consider category scheduling for offline billing"
            />
            <CheckRow
              checked={suggestedItems}
              onChange={setSuggestedItems}
              label="Show suggested items against the item selected on billing"
            />
          </div>

          <ConfigFormRow label="Assign to validation on billing screen">
            <CheckboxList
              options={ORDER_TYPES}
              values={assignValidation}
              onToggle={(value) =>
                toggleList(assignValidation, value, setAssignValidation)
              }
            />
          </ConfigFormRow>

          <ConfigFormRow label="Mark Order and KOT as completed once the bill is settled">
            <CheckboxList
              options={ORDER_TYPES}
              values={markCompleted}
              onToggle={(value) =>
                toggleList(markCompleted, value, setMarkCompleted)
              }
            />
          </ConfigFormRow>

          <ConfigFormRow label="Item Sorting" align="center">
            <select
              value={itemSorting}
              onChange={(event) => setItemSorting(event.target.value)}
              className={`${selectClass} max-w-xs`}
            >
              {['A-Z', 'Z-A', 'Category', 'Custom'].map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </ConfigFormRow>

          <CheckRow
            checked={showTableStartBy}
            onChange={setShowTableStartBy}
            label="Show table start by / bill created by information on billing screen (Touch Screen)"
          />

          <ConfigFormRow label="Display Menu">
            <RadioGroup
              name="display-menu"
              value={displayMenu}
              options={['None', 'Group Wise']}
              onChange={setDisplayMenu}
            />
          </ConfigFormRow>

          <CheckRow
            checked={openEditAfterPrint}
            onChange={setOpenEditAfterPrint}
            label="Open order in Edit Mode after Save & Print (Everytime)"
          />

          <ConfigFormRow label="Order Type Selection">
            <CheckboxList
              options={ORDER_TYPES}
              values={orderTypeSelection}
              onToggle={(value) =>
                toggleList(orderTypeSelection, value, setOrderTypeSelection)
              }
            />
          </ConfigFormRow>

          <CheckRow
            checked={autoOpenSettlement}
            onChange={setAutoOpenSettlement}
            label="Auto Open Settlement Popup"
          />
        </div>
      </ConfigSectionCard>

      <ConfigSectionCard
        icon={<ListChecks size={16} />}
        title="Default Values"
      >
        <div className="space-y-4">
          <ConfigFormRow label="Default Order Type" align="center">
            <select
              value={defaultOrderType}
              onChange={(event) => setDefaultOrderType(event.target.value)}
              className={`${selectClass} max-w-xs`}
            >
              {['DINE IN', 'Delivery', 'Pick Up', 'Takeaway'].map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </ConfigFormRow>
          <ConfigFormRow label="Default Payment Type" align="center">
            <select
              value={defaultPaymentType}
              onChange={(event) => setDefaultPaymentType(event.target.value)}
              className={`${selectClass} max-w-xs`}
            >
              {PAYMENT_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </ConfigFormRow>
          <ConfigFormRow label="Default Custom Payment Type" align="center">
            <select
              value={defaultCustomPayment}
              onChange={(event) =>
                setDefaultCustomPayment(event.target.value)
              }
              className={`${selectClass} max-w-xs`}
            >
              {['UPI', 'HDFC UPI', 'Card', 'Other'].map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </ConfigFormRow>
          <ConfigFormRow label="Default Table No." align="center">
            <input
              type="text"
              value={defaultTableNo}
              onChange={(event) => setDefaultTableNo(event.target.value)}
              className={`${inputClass} max-w-xs`}
            />
          </ConfigFormRow>
          <ConfigFormRow label={`Default Petty Cash Amount (${brand.currency})`} align="center">
            <>
              <input
                type="text"
                value={pettyCash}
                onChange={(event) => setPettyCash(event.target.value)}
                className={`${inputClass} max-w-xs`}
              />
              <MutedHelp>
                This would be the amount of petty cash that would be populated
                unless another amount is entered.
              </MutedHelp>
            </>
          </ConfigFormRow>
          <ConfigFormRow label="Item Quantity" align="center">
            <>
              <input
                type="text"
                value={itemQuantityPresets}
                onChange={(event) => setItemQuantityPresets(event.target.value)}
                className={`${inputClass} max-w-xs`}
              />
              <MutedHelp>(Comma separated numeric values only.)</MutedHelp>
            </>
          </ConfigFormRow>
          <ConfigFormRow label="Item Price" align="center">
            <>
              <input
                type="text"
                value={itemPricePresets}
                onChange={(event) => setItemPricePresets(event.target.value)}
                className={`${inputClass} max-w-xs`}
              />
              <MutedHelp>(Comma separated numeric values only.)</MutedHelp>
            </>
          </ConfigFormRow>
          <ConfigFormRow label="Default Quantity" align="center">
            <>
              <input
                type="text"
                value={defaultQuantity}
                onChange={(event) => setDefaultQuantity(event.target.value)}
                className={`${inputClass} max-w-xs`}
              />
              <MutedHelp>
                Default Quantity while adding item to cart. Leave it blank if
                the quantity would be entered manually by the user (In Keyboard
                Layout).
              </MutedHelp>
            </>
          </ConfigFormRow>
          <CheckRow
            checked={finalizeOrder}
            onChange={setFinalizeOrder}
            label="Finalize Order"
          />
        </div>
      </ConfigSectionCard>

      <ConfigSectionCard
        icon={<Wallet size={16} />}
        title="Payment Options In Billing Screen"
        description="The selected payment options would be displayed by default in the billing screen, the remaining payment options would be displayed by clicking More."
      >
        <div className="space-y-4">
          {([
            ['Payment Option 1', payOpt1, setPayOpt1],
            ['Payment Option 2', payOpt2, setPayOpt2],
            ['Payment Option 3', payOpt3, setPayOpt3],
            ['Payment Option 4', payOpt4, setPayOpt4],
          ] as const).map(([label, value, setter]) => (
            <ConfigFormRow key={label} label={label} align="center">
              <select
                value={value}
                onChange={(event) => setter(event.target.value)}
                className={`${selectClass} max-w-xs`}
              >
                {PAYMENT_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </ConfigFormRow>
          ))}
        </div>
      </ConfigSectionCard>

      <ConfigSectionCard
        icon={<LayoutGrid size={16} />}
        title="Section Configuration"
        description="The following settings are used to configure the settings related to different sections of the billing screen."
      >
        <div className="space-y-4">
          <ConfigFormRow label="Delivery" required>
            <>
              <input
                type="text"
                value={deliveryName}
                onChange={(event) => setDeliveryName(event.target.value)}
                className={`${inputClass} max-w-md`}
              />
              <MutedHelp>
                Above name will be reflected on the billing screen in place of
                Home Delivery. Best seen with 8 characters.
              </MutedHelp>
              <div className="pt-1">
                <CheckRow
                  checked={deliveryEnabled}
                  onChange={setDeliveryEnabled}
                  label="Enable this option in the billing screen"
                />
              </div>
            </>
          </ConfigFormRow>

          <ConfigFormRow label="Pick Up" required>
            <>
              <input
                type="text"
                value={pickupName}
                onChange={(event) => setPickupName(event.target.value)}
                className={`${inputClass} max-w-md`}
              />
              <MutedHelp>
                Assign a name to see on the Pickup section. Best seen with 8
                characters.
              </MutedHelp>
              <div className="pt-1">
                <CheckRow
                  checked={pickupEnabled}
                  onChange={setPickupEnabled}
                  label="Enable this option in the billing screen"
                />
              </div>
            </>
          </ConfigFormRow>

          <ConfigFormRow label="Dine In" required>
            <>
              <input
                type="text"
                value={dineInName}
                onChange={(event) => setDineInName(event.target.value)}
                className={`${inputClass} max-w-md`}
              />
              <MutedHelp>
                Assign a name for the Dine In section on the billing UI.
              </MutedHelp>
              <div className="pt-1">
                <CheckRow
                  checked={dineInEnabled}
                  onChange={setDineInEnabled}
                  label="Enable this option in the billing screen"
                />
              </div>
            </>
          </ConfigFormRow>

          <CheckRow
            checked={extraSectionEnabled}
            onChange={setExtraSectionEnabled}
            label="Enable this option in the billing screen"
            help="Additional custom section slot."
          />
        </div>
      </ConfigSectionCard>

      <ConfigSectionCard
        icon={<Armchair size={16} />}
        title="Table Settlement"
      >
        <div className="space-y-4">
          <MutedHelp>
            Note:- This configuration will only work with 105.1.0.0 and above.
          </MutedHelp>
          <ConfigFormRow label="Lock Active Table">
            <RadioGroup
              name="lock-table"
              value={lockActiveTable}
              options={['Save & Print', 'Settle & Save', 'None']}
              onChange={setLockActiveTable}
            />
          </ConfigFormRow>
          <ConfigFormRow label="Release Table On">
            <RadioGroup
              name="release-table"
              value={releaseTableOn}
              options={['Print Bill', 'Settle & Save']}
              onChange={setReleaseTableOn}
            />
          </ConfigFormRow>
          <ConfigFormRow label="Release Recent Section On">
            <RadioGroup
              name="release-section"
              value={releaseSectionOn}
              options={['Print Bill', 'Settle & Save']}
              onChange={setReleaseSectionOn}
            />
          </ConfigFormRow>
        </div>
      </ConfigSectionCard>

      <ConfigSectionCard
        icon={<Tag size={16} />}
        title="Discount Section"
      >
        <div className="space-y-4">
          <ConfigFormRow label="Discount Label" align="center">
            <>
              <input
                type="text"
                value={discountLabel}
                onChange={(event) => setDiscountLabel(event.target.value)}
                className={`${inputClass} max-w-md`}
              />
              <MutedHelp>
                This setting would describe what the discount would be displayed
                as.
              </MutedHelp>
            </>
          </ConfigFormRow>
          <ConfigFormRow label="Discount Calculate Button Text" required align="center">
            <input
              type="text"
              value={discountButtonText}
              onChange={(event) => setDiscountButtonText(event.target.value)}
              className={`${inputClass} max-w-xs`}
            />
          </ConfigFormRow>
          <div className="space-y-3">
            <CheckRow
              checked={showLeaveNoDiscount}
              onChange={setShowLeaveNoDiscount}
              label="Display 'Leave as it is. (No Discount)' on Discount Screen?"
            />
            <CheckRow
              checked={discountAreaOpen}
              onChange={setDiscountAreaOpen}
              label="By default make discount area open"
              help="This settings enables default display of discount area in billing screen."
            />
          </div>
        </div>
      </ConfigSectionCard>

      <ConfigSectionCard
        icon={<ClipboardList size={16} />}
        title="Order Wise Information"
      >
        <CheckRow
          checked={orderWiseInfo}
          onChange={setOrderWiseInfo}
          label="Enable Order wise information"
          help="Configure how order-specific info is captured."
        />
      </ConfigSectionCard>

      <ConfigSectionCard
        icon={<Minus size={16} />}
        title="Negative Quantity Settings"
      >
        <div className="space-y-4">
          <ConfigFormRow label="Negative Quantity Reason">
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={negativeQtyReason}
                onChange={(event) => setNegativeQtyReason(event.target.value)}
                className={`${inputClass} max-w-md flex-1`}
              />
              <PrimaryButton
                onClick={() => {
                  if (!negativeQtyReason.trim()) {
                    showToast('Enter a reason first')
                    return
                  }
                  showToast('Negative quantity reason added')
                  setNegativeQtyReason('')
                }}
              >
                Add
              </PrimaryButton>
            </div>
          </ConfigFormRow>
          <CheckRow
            checked={allowNegativeQty}
            onChange={setAllowNegativeQty}
            label="Allow negative quantity."
          />
        </div>
      </ConfigSectionCard>

      <ConfigSectionCard
        icon={<Ban size={16} />}
        title="Order Cancel Reason Settings"
        description="The following settings pertains to configuring the order cancel settings in the billing screen."
      >
        <div className="space-y-4">
          <ReasonFields
            labelPrefix="Order Cancel Reason"
            values={cancelReasons}
            onChange={(index, value) =>
              updateReasons(setCancelReasons, cancelReasons, index, value)
            }
          />
          <CheckRow
            checked={releaseKotsOnCancel}
            onChange={setReleaseKotsOnCancel}
            label="Show Biller an option to release used KOTs while cancelling a bill. (within same day KOTs only.) (So, biller can create new Bill using the older KOTs.)"
          />
          <ConfigFormRow label="Order Cancel OTP" align="center">
            <>
              <input
                type="text"
                value={cancelOtpEmails}
                onChange={(event) => setCancelOtpEmails(event.target.value)}
                className={`${inputClass} max-w-md`}
              />
              <MutedHelp>
                Enter Email ID through which you will receive OTP while cancel
                order. You can add more than one with , separated.
              </MutedHelp>
            </>
          </ConfigFormRow>
        </div>
      </ConfigSectionCard>

      <ConfigSectionCard
        icon={<Pencil size={16} />}
        title="Order Edit Reason Settings"
        description="The following settings pertains to configuring the order edit settings in the billing screen"
      >
        <div className="space-y-4">
          <ReasonFields
            labelPrefix="Order edit Reason"
            values={editReasons}
            onChange={(index, value) =>
              updateReasons(setEditReasons, editReasons, index, value)
            }
          />
          <ConfigFormRow label="Order edit OTP" align="center">
            <>
              <input
                type="text"
                value={editOtpEmails}
                onChange={(event) => setEditOtpEmails(event.target.value)}
                className={`${inputClass} max-w-md`}
              />
              <MutedHelp>
                Enter Email ID through which you will receive OTP while edit
                order after print. You can add more than one with , separated.
              </MutedHelp>
            </>
          </ConfigFormRow>
        </div>
      </ConfigSectionCard>

      <ConfigSectionCard
        icon={<Gift size={16} />}
        title="Order Complimentary Reason Settings"
        description="The following settings pertains to configuring the order complimentary settings in the billing screen."
      >
        <div className="space-y-4">
          <ReasonFields
            labelPrefix="Order complimentary Reason"
            values={compReasons}
            onChange={(index, value) =>
              updateReasons(setCompReasons, compReasons, index, value)
            }
          />
          <ConfigFormRow label="Order Complimentary OTP" align="center">
            <>
              <input
                type="text"
                value={compOtpEmails}
                onChange={(event) => setCompOtpEmails(event.target.value)}
                className={`${inputClass} max-w-md`}
              />
              <MutedHelp>
                Enter Email ID through which you will receive OTP while
                complimentary order. You can add more than one with , separated.
              </MutedHelp>
            </>
          </ConfigFormRow>
        </div>
      </ConfigSectionCard>

      <ConfigSectionCard
        icon={<Undo2 size={16} />}
        title="Order Sales Return Reason Settings"
        description="The following settings pertains to configuring the order sales return settings in the billing screen."
      >
        <div className="space-y-4">
          <ReasonFields
            labelPrefix="Order sales return Reason"
            values={returnReasons}
            onChange={(index, value) =>
              updateReasons(setReturnReasons, returnReasons, index, value)
            }
          />
          <ConfigFormRow label="Order Sales Return OTP" align="center">
            <>
              <input
                type="text"
                value={returnOtpEmails}
                onChange={(event) => setReturnOtpEmails(event.target.value)}
                className={`${inputClass} max-w-md`}
              />
              <MutedHelp>
                Enter Email ID through which you will receive OTP while sales
                return order. You can add more than one with , separated.
              </MutedHelp>
            </>
          </ConfigFormRow>
        </div>
      </ConfigSectionCard>

      <ConfigSectionCard
        icon={<Scale size={16} />}
        title="Lower / Higher Order Settlement Amount Reason Settings"
        description="The following settings pertains to configuring the order settlement settings in the billing screen."
      >
        <CheckRow
          checked={settlementReasonRequired}
          onChange={setSettlementReasonRequired}
          label="Reason for settling order amount other than the invoice total."
        />
      </ConfigSectionCard>

      <ConfigSectionCard
        icon={<BadgePercent size={16} />}
        title="Special Order Discount Settings"
      >
        <ConfigFormRow label="Special Discount OTP" align="center">
          <>
            <input
              type="text"
              value={specialDiscountOtp}
              onChange={(event) => setSpecialDiscountOtp(event.target.value)}
              className={`${inputClass} max-w-md`}
            />
            <MutedHelp>
              Enter Email ID through which you will receive OTP while Special
              order discount. You can add more than one with , separated.
            </MutedHelp>
          </>
        </ConfigFormRow>
      </ConfigSectionCard>

      <ConfigSectionCard
        icon={<IndianRupee size={16} />}
        title="Item price change (NC) Reason Settings"
      >
        <ReasonFields
          labelPrefix="Item price change (NC) Reason"
          values={ncReasons}
          onChange={(index, value) =>
            updateReasons(setNcReasons, ncReasons, index, value)
          }
        />
      </ConfigSectionCard>

      <ConfigSectionCard
        icon={<XCircle size={16} />}
        title="KOT Cancel Reason Settings"
        description="The following settings pertains to configuring the KOT cancel settings in the billing screen."
      >
        <ReasonFields
          labelPrefix="KOT cancel Reason"
          values={kotCancelReasons}
          onChange={(index, value) =>
            updateReasons(
              setKotCancelReasons,
              kotCancelReasons,
              index,
              value,
            )
          }
        />
      </ConfigSectionCard>

      <ConfigSaveBar onCancel={goBack} onSave={handleSave} />
    </>
  )

  if (standalone) return billingShell(content)

  return (
    <ReportsPageShell title={<ConfigBreadcrumb onNavigate={goBack} current="Display" />} activeItem="config-outlet">
      {content}
    </ReportsPageShell>
  )
}
