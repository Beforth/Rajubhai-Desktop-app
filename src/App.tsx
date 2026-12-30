import { useEffect, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { ErrorBoundary } from './components/common/ErrorBoundary'
import { TooltipHost } from './components/common/TooltipHost'
import { ToastHost } from './components/common/ToastHost'
import { UpdateBanner } from './components/desktop/UpdateBanner'
import { AuthProvider, ProtectedRoute, useAuth } from './auth/AuthContext'
import { RoleProvider } from './state/RoleContext'
import { InventoryMastersProvider } from './state/InventoryMastersContext'
import { MenuChannelsProvider } from './state/MenuChannelsContext'
import { MenuReferenceProvider } from './state/MenuReferenceContext'
import { ChromeProvider } from './state/ChromeContext'
import { GlobalNavigationShortcuts } from './components/layout/GlobalNavigationShortcuts'
import { OnlineOrdersProvider } from './state/OnlineOrdersContext'
import { NotificationsProvider } from './state/NotificationsContext'
import Login from './pages/Login'
import EditProfile from './pages/EditProfile'
import Billing from './pages/billing/Billing'
import MenuManagement from './pages/MenuManagement'
import Feedback from './pages/Feedback'
import BillingSettings from './pages/billing/BillingSettings'
import BillingToasts from './pages/billing/BillingToasts'
import BillingCashFlow from './pages/billing/BillingCashFlow'
import NotificationListing from './pages/billing/NotificationListing'
import BillerProfiles from './pages/billing/BillerProfiles'
import InventoryManagement from './pages/configuration/InventoryManagement'
import BillingLedDisplay from './pages/billing/BillingLedDisplay'
import CustomerDisplay from './pages/customer-screen/CustomerDisplay'
import ScreenDisplay from './pages/screens/ScreenDisplay'
import ScreenManager from './pages/screens/ScreenManager'
import TableView from './pages/TableView'
import MenuOnOff from './pages/MenuOnOff'
import InventoryOldDashboard from './pages/inventory/InventoryOldDashboard'
import StockPurchase, { PurchaseOrder, PurchaseReturn } from './pages/inventory/StockPurchase'
import AddPurchase from './pages/inventory/AddPurchase'
import AddPurchaseOrder from './pages/inventory/AddPurchaseOrder'
import AddPurchaseReturn from './pages/inventory/AddPurchaseReturn'
import AvailableStock from './pages/inventory/AvailableStock'
import ClosingStock from './pages/inventory/ClosingStock'
import Sales from './pages/inventory/Sales'
import AddSales from './pages/inventory/AddSales'
import Transfer from './pages/inventory/Transfer'
import AddTransfer from './pages/inventory/AddTransfer'
import Wastage from './pages/inventory/Wastage'
import AddWastage from './pages/inventory/AddWastage'
import SalesReturn from './pages/inventory/SalesReturn'
import AddSalesReturn from './pages/inventory/AddSalesReturn'
import ProductionMaster from './pages/inventory/ProductionMaster'
import AddProduction from './pages/inventory/AddProduction'
import ProductionExecution from './pages/inventory/ProductionExecution'
import FinishedGoods from './pages/inventory/FinishedGoods'
import MakeFinishedGood from './pages/inventory/MakeFinishedGood'
import BarcodeGeneration from './pages/inventory/BarcodeGeneration'
import BarcodeConfiguration from './pages/inventory/BarcodeConfiguration'
import CurrentStockReport from './pages/inventory/CurrentStockReport'
import StockSummaryReport from './pages/inventory/StockSummaryReport'
import OrderwiseConsumptionReport from './pages/inventory/OrderwiseConsumptionReport'
import OtherReports from './pages/inventory/OtherReports'
import ConsumptionSummaryReport from './pages/inventory/ConsumptionSummaryReport'
import OpeningClosingStockReport from './pages/inventory/OpeningClosingStockReport'
import FoodCostingReport from './pages/inventory/FoodCostingReport'
import RecipeCostingReport from './pages/inventory/RecipeCostingReport'
import MaterialPurchaseReport from './pages/inventory/MaterialPurchaseReport'
import SupplierPaymentReport from './pages/inventory/SupplierPaymentReport'
import MaterialTransferReport from './pages/inventory/MaterialTransferReport'
import TransferPaymentReport from './pages/inventory/TransferPaymentReport'
import PurchaseSalesReturnReport from './pages/inventory/PurchaseSalesReturnReport'
import ManualStockEntryReport from './pages/inventory/ManualStockEntryReport'
import StockReportTimewise from './pages/inventory/StockReportTimewise'
import SalesTransferVarianceReport from './pages/inventory/SalesTransferVarianceReport'
import RaisedPoVarianceReport from './pages/inventory/RaisedPoVarianceReport'
import PurchaseOrderReceivedReport from './pages/inventory/PurchaseOrderReceivedReport'
import SemiFinishedFoodCostingReport from './pages/inventory/SemiFinishedFoodCostingReport'
import PaymentLedgerReport from './pages/inventory/PaymentLedgerReport'
import ExpiryBatchwiseInsightReport from './pages/inventory/ExpiryBatchwiseInsightReport'
import RawMaterials from './pages/inventory/RawMaterials'
import AddRawMaterial from './pages/inventory/AddRawMaterial'
import ItemRecipes from './pages/inventory/ItemRecipes'
import AddRecipe from './pages/inventory/AddRecipe'
import EditRecipe from './pages/inventory/EditRecipe'
import SuppliersThirdParty from './pages/inventory/SuppliersThirdParty'
import AddSupplier from './pages/inventory/AddSupplier'
import PurchaseBillPayments from './pages/inventory/PurchaseBillPayments'
import Units from './pages/inventory/Units'
import AddUnit from './pages/inventory/AddUnit'
import InventoryCategories from './pages/inventory/InventoryCategories'
import AddInventoryCategory from './pages/inventory/AddInventoryCategory'
import InvoiceTemplates from './pages/inventory/InvoiceTemplates'
import InvoiceTemplateFullscreen from './pages/inventory/InvoiceTemplateFullscreen'
// import FinanceMarketplace from './pages/finance/FinanceMarketplace' // Finance Marketplace hidden for now
import DisplaySettings from './pages/management/DisplaySettings'
import CalculationSettings from './pages/management/CalculationSettings'
import ConnectedServicesSettings from './pages/management/ConnectedServicesSettings'
import PrintSettings from './pages/management/PrintSettings'
import CustomerSettings from './pages/management/CustomerSettings'
import OnlineOrderConfiguration from './pages/management/OnlineOrderConfiguration'
import BillingSystemSettings from './pages/management/BillingSystemSettings'
import LogsPage from './pages/LogsPage'
import BillingAllOrders from './pages/billing/BillingAllOrders'
import BillingLiveOrders from './pages/billing/BillingLiveOrders'
import BillingKot from './pages/billing/BillingKot'
import BillingDayEnd from './pages/billing/BillingDayEnd'
import BillingPrinters from './pages/billing/BillingPrinters'
import BillingExpenses from './pages/billing/BillingExpenses'
import BillingExpenseDate from './pages/billing/BillingExpenseDate'
import BillingExpenseDetails from './pages/billing/BillingExpenseDetails'
import BillingWithdrawals from './pages/billing/BillingWithdrawals'
import BillingWithdrawalDetails from './pages/billing/BillingWithdrawalDetails'
import BillingTaxes from './pages/billing/BillingTaxes'
import BillingDiscounts from './pages/billing/BillingDiscounts'
import BillingDuePayments from './pages/billing/BillingDuePayments'
import BillingOnlineOrders from './pages/billing/BillingOnlineOrders'
import BillingAdvanceOrders from './pages/billing/BillingAdvanceOrders'
import BillingCustomOrderStatus from './pages/billing/BillingCustomOrderStatus'
import BillingDeliveryBoys from './pages/billing/BillingDeliveryBoys'
import BillingDeliveryBoyForm from './pages/billing/BillingDeliveryBoyForm'
import BillingCurrencyConversion from './pages/billing/BillingCurrencyConversion'
import BillingComingSoon from './pages/billing/BillingComingSoon'
import BillingOperations from './pages/billing/BillingOperations'
import BillingLiveView from './pages/billing/BillingLiveView'
import BillingReports from './pages/billing/BillingReports'
import AddReportNotification from './pages/reports/AddReportNotification'
import AdvanceOrdersSummaryReport from './pages/reports/AdvanceOrdersSummaryReport'
import AllRestaurantDayWiseReport from './pages/reports/AllRestaurantDayWiseReport'
import AllRestaurantSalesReport from './pages/reports/AllRestaurantSalesReport'
import AssigneeWiseSummaryReport from './pages/reports/AssigneeWiseSummaryReport'
import CancelOrderReport from './pages/reports/CancelOrderReport'
import CaptainWiseSummaryReport from './pages/reports/CaptainWiseSummaryReport'
import CategorySummaryReport from './pages/reports/CategorySummaryReport'
import CounterSummaryReport from './pages/reports/CounterSummaryReport'
import CoverSizeReport from './pages/reports/CoverSizeReport'
import DayEndSummary from './pages/reports/DayEndSummary'
import DeliveryManagement from './pages/reports/DeliveryManagement'
import DiscountedOrdersReport from './pages/reports/DiscountedOrdersReport'
import EmployeeSummaryReport from './pages/reports/EmployeeSummaryReport'
import ExecutiveSalesSummaryReport from './pages/reports/ExecutiveSalesSummaryReport'
import GroupSummaryReport from './pages/reports/GroupSummaryReport'
import InvoiceReport from './pages/reports/InvoiceReport'
import ItemInvoiceDetailsReport from './pages/reports/ItemInvoiceDetailsReport'
import ItemSummaryReport from './pages/reports/ItemSummaryReport'
import ItemWiseAllRestaurantsReport from './pages/reports/ItemWiseAllRestaurantsReport'
import ItemWiseBrandReport from './pages/reports/ItemWiseBrandReport'
import LocalitySummaryReport from './pages/reports/LocalitySummaryReport'
import LocalityWiseReport from './pages/reports/LocalityWiseReport'
import NcItemSummaryReport from './pages/reports/NcItemSummaryReport'
import OnlineOrderReport from './pages/reports/OnlineOrderReport'
import OrderSubOrderWiseReport from './pages/reports/OrderSubOrderWiseReport'
import OrderSummaryCorporateCustomers from './pages/reports/OrderSummaryCorporateCustomers'
import OrderSummaryReport from './pages/reports/OrderSummaryReport'
import OtherReportsPage from './pages/reports/OtherReports'
import OutletItemWiseReport from './pages/reports/OutletItemWiseReport'
import PaxSalesReport from './pages/reports/PaxSalesReport'
import ReportNotification from './pages/reports/ReportNotification'
import ReportsHub from './pages/reports/ReportsHub'
import SalesSummaryReport from './pages/reports/SalesSummaryReport'
import SettlementSummaryReport from './pages/reports/SettlementSummaryReport'
import TagWiseReport from './pages/reports/TagWiseReport'
import TaxSummaryReport from './pages/reports/TaxSummaryReport'
import TipSummaryReport from './pages/reports/TipSummaryReport'
import VariationSummaryReport from './pages/reports/VariationSummaryReport'
function RouteErrorBoundary({ children }: { children: ReactNode }) {
  const location = useLocation()
  const { encryptedOutletId } = useAuth()
  // Dialogs lock the page scroll while open and put it back when they close; two
  // dialogs closed in the other order leave it locked. A new page always starts
  // scrollable, so that never carries over.
  useEffect(() => {
    document.body.style.overflow = ''
  }, [location.pathname])
  return (
    // Keyed by outlet too, so a switch remounts the page and drops the previous
    // outlet's menu, selections and cart.
    <ErrorBoundary key={`${encryptedOutletId}:${location.pathname}`}>
      {children}
    </ErrorBoundary>
  )
}

/** Sends admins to /dashboard and everyone else to their first open screen. */
function HomeRedirect() {
  const { homePath } = useAuth()
  return <Navigate to={homePath()} replace />
}

export default function App() {
  return (
    <RoleProvider>
      <InventoryMastersProvider>
      <AuthProvider>
        <UpdateBanner />
        <MenuChannelsProvider>
          <MenuReferenceProvider>
          <BrowserRouter>
          <ChromeProvider>
          <OnlineOrdersProvider>
          <NotificationsProvider>
          <GlobalNavigationShortcuts />
          <TooltipHost />
          <ToastHost />
          <RouteErrorBoundary>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <EditProfile />
                </ProtectedRoute>
              }
            />
          {/* Finance Marketplace is hidden for now; restore with its import above and the sidebar item.
          */}
          <Route
            path="/billing"
            element={
              <ProtectedRoute>
                <Billing />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/all-orders"
            element={
              <ProtectedRoute>
                <BillingAllOrders />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/printers"
            element={
              <ProtectedRoute>
                <BillingPrinters />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/expenses"
            element={
              <ProtectedRoute>
                <BillingExpenses />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/expenses/add"
            element={
              <ProtectedRoute>
                <BillingExpenseDate />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/expenses/:date"
            element={
              <ProtectedRoute>
                <BillingExpenseDetails />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/withdrawals"
            element={
              <ProtectedRoute>
                <BillingWithdrawals />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/withdrawals/:date"
            element={
              <ProtectedRoute>
                <BillingWithdrawalDetails />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/menu"
            element={
              <ProtectedRoute>
                <MenuManagement standalone />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/settings/calculations"
            element={
              <ProtectedRoute>
                <CalculationSettings standalone />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/settings/connected-services"
            element={
              <ProtectedRoute>
                <ConnectedServicesSettings standalone />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/settings/print"
            element={
              <ProtectedRoute>
                <PrintSettings standalone />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/settings/customer"
            element={
              <ProtectedRoute>
                <CustomerSettings standalone />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/settings/online-order"
            element={
              <ProtectedRoute>
                <OnlineOrderConfiguration standalone />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/settings/billing-system"
            element={
              <ProtectedRoute>
                <BillingSystemSettings standalone />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/settings/display"
            element={
              <ProtectedRoute>
                <DisplaySettings standalone />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/settings/toasts"
            element={
              <ProtectedRoute>
                <BillingToasts />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/settings"
            element={
              <ProtectedRoute>
                <BillingSettings />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/menu-on-off"
            element={
              <ProtectedRoute>
                <MenuOnOff standalone />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/taxes"
            element={
              <ProtectedRoute>
                <BillingTaxes />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/discounts"
            element={
              <ProtectedRoute>
                <BillingDiscounts />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/due-payments"
            element={
              <ProtectedRoute>
                <BillingDuePayments />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/online-orders"
            element={
              <ProtectedRoute>
                <BillingOnlineOrders />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/advance-orders"
            element={
              <ProtectedRoute>
                <BillingAdvanceOrders />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/live-orders"
            element={
              <ProtectedRoute>
                <BillingLiveView />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/kot"
            element={
              <ProtectedRoute>
                <BillingKot />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/live-summary"
            element={
              <ProtectedRoute>
                <BillingLiveOrders />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/operations"
            element={
              <ProtectedRoute>
                <BillingOperations />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/custom-order-status"
            element={
              <ProtectedRoute>
                <BillingCustomOrderStatus />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/delivery-boys"
            element={
              <ProtectedRoute>
                <BillingDeliveryBoys />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/delivery-boys/new"
            element={
              <ProtectedRoute>
                <BillingDeliveryBoyForm />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/delivery-boys/:id/edit"
            element={
              <ProtectedRoute>
                <BillingDeliveryBoyForm />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/cashflow"
            element={
              <ProtectedRoute>
                <BillingCashFlow />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/cash-top-up"
            element={
              <ProtectedRoute>
                <BillingComingSoon title="Cash Top-Up" description="Add cash to the till." />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/currency-conversion"
            element={
              <ProtectedRoute>
                <BillingCurrencyConversion />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/feedback"
            element={
              <ProtectedRoute>
                <Feedback />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/biller-profiles"
            element={
              <ProtectedRoute>
                <BillerProfiles />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/led-display"
            element={
              <ProtectedRoute>
                <BillingLedDisplay />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/manual-sync"
            element={
              <ProtectedRoute>
                <BillingComingSoon
                  title="Manual Sync"
                  description="Pull the latest menu and settings now."
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/alerts"
            element={
              <ProtectedRoute>
                <NotificationListing />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/shortcuts"
            element={
              <ProtectedRoute>
                <BillingComingSoon
                  title="Shortcuts"
                  description="Keyboard shortcuts for the billing screen."
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/language-profiles"
            element={
              <ProtectedRoute>
                <BillingComingSoon
                  title="Language Profiles"
                  description="Choose the language used on bills and screens."
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/day-end"
            element={
              <ProtectedRoute>
                <BillingDayEnd />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/reports/:slug"
            element={
              <ProtectedRoute>
                <BillingReports />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory"
            element={
              <ProtectedRoute>
                <InventoryManagement />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/old"
            element={
              <ProtectedRoute>
                <InventoryOldDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/purchase"
            element={
              <ProtectedRoute>
                <StockPurchase />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/purchase/new"
            element={
              <ProtectedRoute>
                <AddPurchase />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/purchase-order"
            element={
              <ProtectedRoute>
                <PurchaseOrder />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/purchase-order/new"
            element={
              <ProtectedRoute>
                <AddPurchaseOrder />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/purchase-return"
            element={
              <ProtectedRoute>
                <PurchaseReturn />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/purchase-return/new"
            element={
              <ProtectedRoute>
                <AddPurchaseReturn />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/available-stock"
            element={
              <ProtectedRoute>
                <AvailableStock />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/closing-stock"
            element={
              <ProtectedRoute>
                <ClosingStock />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/sales"
            element={
              <ProtectedRoute>
                <Sales />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/sales/new"
            element={
              <ProtectedRoute>
                <AddSales />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/transfer"
            element={
              <ProtectedRoute>
                <Transfer />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/transfer/new"
            element={
              <ProtectedRoute>
                <AddTransfer />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/wastage"
            element={
              <ProtectedRoute>
                <Wastage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/wastage/new"
            element={
              <ProtectedRoute>
                <AddWastage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/sales-return"
            element={
              <ProtectedRoute>
                <SalesReturn />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/sales-return/new"
            element={
              <ProtectedRoute>
                <AddSalesReturn />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/production-master"
            element={
              <ProtectedRoute>
                <ProductionMaster />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/production-master/new"
            element={
              <ProtectedRoute>
                <AddProduction />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/finished-goods"
            element={
              <ProtectedRoute>
                <FinishedGoods />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/finished-goods/make"
            element={
              <ProtectedRoute>
                <MakeFinishedGood />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/production-execution"
            element={
              <ProtectedRoute>
                <ProductionExecution />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/barcode-generation"
            element={
              <ProtectedRoute>
                <BarcodeGeneration />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/barcode-generation/configuration"
            element={
              <ProtectedRoute>
                <BarcodeConfiguration />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/current-stock"
            element={
              <ProtectedRoute>
                <CurrentStockReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/stock-summary"
            element={
              <ProtectedRoute>
                <StockSummaryReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/orderwise-consumption"
            element={
              <ProtectedRoute>
                <OrderwiseConsumptionReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/other-reports"
            element={
              <ProtectedRoute>
                <OtherReports />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/other-reports/consumption-summary"
            element={
              <ProtectedRoute>
                <ConsumptionSummaryReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/other-reports/opening-closing"
            element={
              <ProtectedRoute>
                <OpeningClosingStockReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/other-reports/food-costing"
            element={
              <ProtectedRoute>
                <FoodCostingReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/other-reports/recipe-costing"
            element={
              <ProtectedRoute>
                <RecipeCostingReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/other-reports/material-purchase"
            element={
              <ProtectedRoute>
                <MaterialPurchaseReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/other-reports/supplier-payment"
            element={
              <ProtectedRoute>
                <SupplierPaymentReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/other-reports/material-transfer"
            element={
              <ProtectedRoute>
                <MaterialTransferReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/other-reports/transfer-payment"
            element={
              <ProtectedRoute>
                <TransferPaymentReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/other-reports/purchase-sales-return"
            element={
              <ProtectedRoute>
                <PurchaseSalesReturnReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/other-reports/manual-stock-entry"
            element={
              <ProtectedRoute>
                <ManualStockEntryReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/other-reports/stock-report-timewise"
            element={
              <ProtectedRoute>
                <StockReportTimewise />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/other-reports/sales-transfer-variance"
            element={
              <ProtectedRoute>
                <SalesTransferVarianceReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/other-reports/raised-po-variance"
            element={
              <ProtectedRoute>
                <RaisedPoVarianceReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/other-reports/purchase-order-received"
            element={
              <ProtectedRoute>
                <PurchaseOrderReceivedReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/other-reports/semi-finished-food-costing"
            element={
              <ProtectedRoute>
                <SemiFinishedFoodCostingReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/other-reports/payment-ledger"
            element={
              <ProtectedRoute>
                <PaymentLedgerReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/other-reports/expiry-batchwise"
            element={
              <ProtectedRoute>
                <ExpiryBatchwiseInsightReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/raw-materials"
            element={
              <ProtectedRoute>
                <RawMaterials />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/raw-materials/new"
            element={
              <ProtectedRoute>
                <AddRawMaterial />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/raw-materials/:id/edit"
            element={
              <ProtectedRoute>
                <AddRawMaterial />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/item-recipes"
            element={
              <ProtectedRoute>
                <ItemRecipes />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/item-recipes/new"
            element={
              <ProtectedRoute>
                <AddRecipe />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/item-recipes/:id/edit"
            element={
              <ProtectedRoute>
                <EditRecipe />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/suppliers"
            element={
              <ProtectedRoute>
                <SuppliersThirdParty />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/suppliers/new"
            element={
              <ProtectedRoute>
                <AddSupplier />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/purchase-bill-payments"
            element={
              <ProtectedRoute>
                <PurchaseBillPayments />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/units"
            element={
              <ProtectedRoute>
                <Units />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/units/new"
            element={
              <ProtectedRoute>
                <AddUnit />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/units/:id/edit"
            element={
              <ProtectedRoute>
                <AddUnit />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/categories"
            element={
              <ProtectedRoute>
                <InventoryCategories />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/categories/new"
            element={
              <ProtectedRoute>
                <AddInventoryCategory />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/categories/:id/edit"
            element={
              <ProtectedRoute>
                <AddInventoryCategory />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/invoice-templates"
            element={
              <ProtectedRoute>
                <InvoiceTemplates />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/inventory/invoice-templates/fullscreen/:tab"
            element={
              <ProtectedRoute>
                <InvoiceTemplateFullscreen />
              </ProtectedRoute>
            }
          />
          <Route
            path="/billing/logs"
            element={
              <ProtectedRoute>
                <LogsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/table-view"
            element={
              <ProtectedRoute>
                <TableView />
              </ProtectedRoute>
            }
          />
          <Route
            path="/screens"
            element={
              <ProtectedRoute>
                <ScreenManager />
              </ProtectedRoute>
            }
          />
          <Route
            path="/screens/:id"
            element={
              <ProtectedRoute>
                <ScreenDisplay />
              </ProtectedRoute>
            }
          />
          <Route
            path="/customer-display"
            element={
              <ProtectedRoute>
                <CustomerDisplay />
              </ProtectedRoute>
            }
          />
          <Route path="/" element={<HomeRedirect />} />
          <Route
            path="/reports/day-end-summary"
            element={
              <ProtectedRoute>
                <DayEndSummary />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/other-reports"
            element={
              <ProtectedRoute>
                <OtherReportsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/other-reports/all-restaurant-sales"
            element={
              <ProtectedRoute>
                <AllRestaurantSalesReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/other-reports/outlet-item-wise"
            element={
              <ProtectedRoute>
                <OutletItemWiseReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/other-reports/invoice-report"
            element={
              <ProtectedRoute>
                <InvoiceReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/other-reports/pax-sales-report"
            element={
              <ProtectedRoute>
                <PaxSalesReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/other-reports/order-sub-order-wise"
            element={
              <ProtectedRoute>
                <OrderSubOrderWiseReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/other-reports/all-restaurant-day-wise"
            element={
              <ProtectedRoute>
                <AllRestaurantDayWiseReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/other-reports/order-summary-corporate"
            element={
              <ProtectedRoute>
                <OrderSummaryCorporateCustomers />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/other-reports/cancel-order-report"
            element={
              <ProtectedRoute>
                <CancelOrderReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/other-reports/locality-wise"
            element={
              <ProtectedRoute>
                <LocalityWiseReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/other-reports/item-invoice-details"
            element={
              <ProtectedRoute>
                <ItemInvoiceDetailsReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/other-reports/item-wise-all-restaurants"
            element={
              <ProtectedRoute>
                <ItemWiseAllRestaurantsReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/other-reports/item-wise-brand"
            element={
              <ProtectedRoute>
                <ItemWiseBrandReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/other-reports/online-order-report"
            element={
              <ProtectedRoute>
                <OnlineOrderReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/other-reports/discounted-orders"
            element={
              <ProtectedRoute>
                <DiscountedOrdersReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/other-reports/tag-wise"
            element={
              <ProtectedRoute>
                <TagWiseReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/other-reports/advance-orders-summary"
            element={
              <ProtectedRoute>
                <AdvanceOrdersSummaryReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/report-notification"
            element={
              <ProtectedRoute>
                <ReportNotification />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/report-notification/add"
            element={
              <ProtectedRoute>
                <AddReportNotification />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/delivery-management"
            element={
              <ProtectedRoute>
                <DeliveryManagement />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports"
            element={
              <ProtectedRoute>
                <ReportsHub />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/tip-summary"
            element={
              <ProtectedRoute>
                <TipSummaryReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/locality-summary"
            element={
              <ProtectedRoute>
                <LocalitySummaryReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/captain-wise-summary"
            element={
              <ProtectedRoute>
                <CaptainWiseSummaryReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/settlement-summary"
            element={
              <ProtectedRoute>
                <SettlementSummaryReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/nc-item-summary"
            element={
              <ProtectedRoute>
                <NcItemSummaryReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/assignee-wise-summary"
            element={
              <ProtectedRoute>
                <AssigneeWiseSummaryReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/cover-size-summary"
            element={
              <ProtectedRoute>
                <CoverSizeReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/category-summary"
            element={
              <ProtectedRoute>
                <CategorySummaryReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/item-summary"
            element={
              <ProtectedRoute>
                <ItemSummaryReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/sales-summary"
            element={
              <ProtectedRoute>
                <SalesSummaryReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/order-summary"
            element={
              <ProtectedRoute>
                <OrderSummaryReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/executive-sales-summary"
            element={
              <ProtectedRoute>
                <ExecutiveSalesSummaryReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/employee-summary"
            element={
              <ProtectedRoute>
                <EmployeeSummaryReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/group-summary"
            element={
              <ProtectedRoute>
                <GroupSummaryReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/variation-summary"
            element={
              <ProtectedRoute>
                <VariationSummaryReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/tax-summary"
            element={
              <ProtectedRoute>
                <TaxSummaryReport />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/counter-summary"
            element={
              <ProtectedRoute>
                <CounterSummaryReport />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<HomeRedirect />} />
        </Routes>
        </RouteErrorBoundary>
          </NotificationsProvider>
          </OnlineOrdersProvider>
          </ChromeProvider>
      </BrowserRouter>
          </MenuReferenceProvider>
        </MenuChannelsProvider>
    </AuthProvider>
      </InventoryMastersProvider>
  </RoleProvider>
  )
}
