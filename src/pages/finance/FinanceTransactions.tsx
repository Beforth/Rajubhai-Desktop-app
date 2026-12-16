import { useMemo, useState } from 'react'

import { showToast } from '../../utils/toast'
import { Download, FileText, Search } from 'lucide-react'
import { FinancePageShell } from '../../components/layout/FinancePageShell'
import { SortableTh } from '../../components/common/SortableTh'
import { useListQuery } from '../../hooks/useListQuery'
import {
  OutlineButton,
  PrimaryButton,
} from '../../components/menu/MenuActionButtons'
import { useAuth } from '../../auth/AuthContext'
import { useFinanceQuery } from '../../hooks/useFinanceQuery'
import {
  downloadFinanceTransactionsApi,
  getFinanceTransactionsApi,
  lastDaysRange,
  type FinanceTransaction,
  type TransactionQuery,
  type TransactionTab,
} from '../../services/financeService'
import { formatNumber } from '../../utils/format'

const PAGE_SIZE = 10

const MAIN_TABS: { id: TransactionTab; label: string }[] = [
  { id: 'all', label: 'All Orders' },
  { id: 'cash', label: 'Cash' },
  { id: 'card-upi', label: 'Card/UPI' },
  { id: 'wallet', label: 'Wallet' },
  { id: 'online', label: 'Online/Others' },
]

const CARD_SUB_TABS = [
  { id: 'edc', label: 'EDC Payments' },
  { id: 'qr', label: 'QR Payments' },
  { id: 'non-integrated', label: 'Non-integrated' },
] as const

const ONLINE_SUB_TABS = [
  { id: 'online', label: 'Online' },
  { id: 'others', label: 'Others' },
] as const

const NO_ROWS: FinanceTransaction[] = []

export default function FinanceTransactions() {
  const [tab, setTab] = useState<TransactionTab>('all')
  const [cardSub, setCardSub] =
    useState<(typeof CARD_SUB_TABS)[number]['id']>('non-integrated')
  const [onlineSub, setOnlineSub] =
    useState<(typeof ONLINE_SUB_TABS)[number]['id']>('online')
  const { encryptedOutletId } = useAuth()
  const defaultRange = useMemo(() => lastDaysRange(15), [])
  const [fromDate, setFromDate] = useState(defaultRange.from)
  const [toDate, setToDate] = useState(defaultRange.to)
  const [billStatus, setBillStatus] = useState('Success')
  const [orderType, setOrderType] = useState('All')
  const [subOrderType, setSubOrderType] = useState('All')
  const [paymentType, setPaymentType] = useState('All')
  const [billNo, setBillNo] = useState('')
  const [appliedFrom, setAppliedFrom] = useState(defaultRange.from)
  const [appliedTo, setAppliedTo] = useState(defaultRange.to)
  const [appliedBillNo, setAppliedBillNo] = useState('')
  const [appliedStatus, setAppliedStatus] = useState('Success')
  const [appliedOrderType, setAppliedOrderType] = useState('All')
  const [appliedSubOrderType, setAppliedSubOrderType] = useState('All')
  const [appliedPaymentType, setAppliedPaymentType] = useState('All')
  const [page, setPage] = useState(1)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [downloading, setDownloading] = useState(false)

  const showClassicFilters = tab === 'all' || tab === 'cash'
  const showSearchBar = tab === 'card-upi' || tab === 'wallet' || tab === 'online'

  // Every tab shows real bills from the API; the server does the filtering so
  // the counts and amounts are for all matching bills, not just this page.
  const query: TransactionQuery = {
    from: appliedFrom,
    to: appliedTo,
    tab,
    sub: tab === 'card-upi' ? cardSub : tab === 'online' ? onlineSub : undefined,
    status: appliedStatus,
    orderType: appliedOrderType,
    subOrderType: appliedSubOrderType,
    paymentType: appliedPaymentType,
    billNo: appliedBillNo,
  }
  const { data, loading, error, reload } = useFinanceQuery(
    encryptedOutletId ? () => getFinanceTransactionsApi(encryptedOutletId, query) : null,
    JSON.stringify([encryptedOutletId, query]),
  )
  const rowsForTable = data?.rows ?? NO_ROWS
  const displayTotal = data?.count ?? 0

  async function handleDownload() {
    if (!encryptedOutletId || downloading) return
    setDownloading(true)
    try {
      await downloadFinanceTransactionsApi(encryptedOutletId, query)
    } catch (downloadError) {
      showToast(downloadError instanceof Error ? downloadError.message : 'The download failed.')
    } finally {
      setDownloading(false)
    }
  }

  const { sortKey, sortDir, toggleSort, visible } = useListQuery(
    rowsForTable,
    (row) => [
      row.billNo,
      row.orderType,
      row.subOrderType,
      row.paymentType,
      row.tax,
      row.discount,
      row.total,
      row.tip,
      row.status,
      row.createdOn,
      row.orderDate,
      row.serviceProvider,
    ],
    (row, key) => {
      if (key === 'orderType') return row.orderType
      if (key === 'subOrderType') return row.subOrderType
      if (key === 'paymentType') return row.paymentType
      if (key === 'tax') return row.tax
      if (key === 'discount') return row.discount
      if (key === 'total') return row.total
      if (key === 'tip') return row.tip
      if (key === 'status') return row.status
      if (key === 'createdOn') return row.createdOn
      if (key === 'orderDate') return row.orderDate ?? row.createdOn
      if (key === 'serviceProvider') return row.serviceProvider
      return row.billNo
    },
  )

  const totalPages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE) || 1)
  const currentPage = Math.min(page, totalPages)
  const pageRows = visible.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  )


  function handleSearch() {
    setAppliedFrom(fromDate)
    setAppliedTo(toDate)
    setAppliedBillNo(billNo.trim())
    setAppliedStatus(billStatus)
    setAppliedOrderType(orderType)
    setAppliedSubOrderType(subOrderType)
    setAppliedPaymentType(paymentType)
    setPage(1)
  }

  function handleClear() {
    setFromDate(defaultRange.from)
    setToDate(defaultRange.to)
    setAppliedFrom(defaultRange.from)
    setAppliedTo(defaultRange.to)
    setBillStatus(tab === 'all' ? 'Success' : 'All')
    setOrderType('All')
    setSubOrderType('All')
    setPaymentType('All')
    setBillNo('')
    setAppliedBillNo('')
    setAppliedStatus(tab === 'all' ? 'Success' : 'All')
    setAppliedOrderType('All')
    setAppliedSubOrderType('All')
    setAppliedPaymentType('All')
    setPage(1)
  }

  function changeTab(next: TransactionTab) {
    setTab(next)
    setPage(1)
    setBillStatus(next === 'all' ? 'Success' : 'All')
    setAppliedStatus(next === 'all' ? 'Success' : 'All')
    if (next === 'online') setOnlineSub('online')
    if (next === 'card-upi') setCardSub('non-integrated')
  }

  return (
    <FinancePageShell activeItem="transactions">

      <div className="mb-3 flex flex-wrap items-end justify-between gap-3 border-b border-line">
        <div className="flex flex-wrap gap-1">
          {MAIN_TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => changeTab(item.id)}
              className={`relative px-3 py-2.5 text-sm font-medium transition-colors ${
                tab === item.id
                  ? 'text-primary after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-primary'
                  : 'text-muted hover:text-ink'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => void handleDownload()}
          disabled={downloading}
          className="mb-2 inline-flex h-9 items-center gap-1.5 rounded-md border border-line bg-card px-3 text-sm font-medium text-ink hover:bg-page disabled:opacity-60"
        >
          <Download size={15} />
          {downloading ? 'Downloading...' : 'Download'}
        </button>
      </div>

      {tab === 'card-upi' ? (
        <div className="mb-3 flex flex-wrap gap-1 border-b border-line">
          {CARD_SUB_TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setCardSub(item.id)
                setPage(1)
              }}
              className={`relative px-3 py-2 text-sm font-medium ${
                cardSub === item.id
                  ? 'text-ink after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-ink'
                  : 'text-muted hover:text-ink'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}

      {tab === 'online' ? (
        <div className="mb-3 flex flex-wrap gap-1 border-b border-line">
          {ONLINE_SUB_TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setOnlineSub(item.id)
                setPage(1)
              }}
              className={`relative px-3 py-2 text-sm font-medium ${
                onlineSub === item.id
                  ? 'text-ink after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-ink'
                  : 'text-muted hover:text-ink'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}

      {showClassicFilters ? (
        <div className="mb-4 rounded-xl border border-line bg-page/60 p-4">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink">
                From
              </label>
              <input
                type="date"
                value={fromDate}
                onChange={(event) => setFromDate(event.target.value)}
                className="h-9 rounded-md border border-line bg-card px-2.5 text-sm outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink">
                To
              </label>
              <input
                type="date"
                value={toDate}
                onChange={(event) => setToDate(event.target.value)}
                className="h-9 rounded-md border border-line bg-card px-2.5 text-sm outline-none focus:border-primary"
              />
            </div>
            <FilterSelect
              label="Bill Status"
              value={billStatus}
              options={['All', 'Success', 'Cancelled']}
              onChange={setBillStatus}
            />
            <FilterSelect
              label="Order Type"
              value={orderType}
              options={['All', 'Dine In', 'Delivery', 'Pick Up']}
              onChange={setOrderType}
            />
            <FilterSelect
              label="Sub Order Type"
              value={subOrderType}
              options={['All', ...(data?.subOrderTypes ?? [])]}
              onChange={setSubOrderType}
            />
            {tab === 'all' ? (
              <FilterSelect
                label="Payment Type"
                value={paymentType}
                options={['All', ...(data?.paymentTypes ?? [])]}
                onChange={setPaymentType}
              />
            ) : null}
            <div className="min-w-[160px] flex-1">
              <label className="mb-1.5 block text-xs font-semibold text-ink">
                Bill Number
              </label>
              <input
                type="text"
                value={billNo}
                onChange={(event) => setBillNo(event.target.value)}
                placeholder="Enter Bill No"
                className="h-9 w-full rounded-md border border-line bg-card px-3 text-sm outline-none focus:border-primary"
              />
            </div>
            <PrimaryButton onClick={handleSearch}>Search</PrimaryButton>
            <OutlineButton variant="gray" onClick={handleClear}>
              Clear
            </OutlineButton>
          </div>
        </div>
      ) : null}

      {showSearchBar ? (
        <div className="mb-4">
          <button
            type="button"
            onClick={() => setFiltersOpen((prev) => !prev)}
            className="flex h-11 w-full items-center gap-2 rounded-xl border border-line bg-card px-3 text-left text-sm text-muted shadow-[0_1px_2px_rgba(0,0,0,0.04)] hover:bg-page"
          >
            <Search size={16} />
            <span className="flex-1">Search and filters</span>
            <span className="text-xs">{filtersOpen ? 'Hide' : 'Show'}</span>
          </button>
          {filtersOpen ? (
            <div className="mt-2 rounded-xl border border-line bg-card p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-[180px] flex-1">
                  <label className="mb-1.5 block text-xs font-semibold text-ink">
                    Bill Number
                  </label>
                  <input
                    type="text"
                    value={billNo}
                    onChange={(event) => setBillNo(event.target.value)}
                    placeholder="Enter Bill No"
                    className="h-9 w-full rounded-md border border-line bg-card px-3 text-sm outline-none focus:border-primary"
                  />
                </div>
                <PrimaryButton onClick={handleSearch}>Search</PrimaryButton>
                <OutlineButton variant="gray" onClick={handleClear}>
                  Clear
                </OutlineButton>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-line bg-card shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <div className="overflow-x-auto">
          <table className="min-w-[980px] w-full text-left text-sm">
            <thead className="border-b border-line bg-page text-xs font-semibold text-ink">
              <tr>
                {tab === 'card-upi' ? (
                  <>
                    <SortableTh columnKey="billNo" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="px-3 py-2.5">Bill No</SortableTh>
                    <SortableTh columnKey="orderDate" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="px-3 py-2.5">Order Date</SortableTh>
                    <th className="px-3 py-2.5">Txn Unique ID</th>
                    <th className="px-3 py-2.5">TID</th>
                    <SortableTh columnKey="serviceProvider" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="px-3 py-2.5">Service Provider</SortableTh>
                    <SortableTh columnKey="paymentType" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="px-3 py-2.5">Payment Method</SortableTh>
                    <th className="px-3 py-2.5">Card Brand</th>
                    <SortableTh columnKey="tax" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} align="right" className="px-3 py-2.5">Tax (Rs.)</SortableTh>
                    <SortableTh columnKey="discount" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} align="right" className="px-3 py-2.5">Discount (Rs.)</SortableTh>
                    <SortableTh columnKey="total" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} align="right" className="px-3 py-2.5">Bill Amount (Rs.)</SortableTh>
                    <SortableTh columnKey="tip" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} align="right" className="px-3 py-2.5">Tip (Rs.)</SortableTh>
                    <th className="px-3 py-2.5 text-right">Provider Charges (Rs.)</th>
                    <th className="px-3 py-2.5 text-right">Settled Amount (Rs.)</th>
                    <SortableTh columnKey="status" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="px-3 py-2.5">Bill Status</SortableTh>
                    <th className="px-3 py-2.5">Txn Status</th>
                    <th className="px-3 py-2.5">Txn Modified Date</th>
                  </>
                ) : tab === 'wallet' || tab === 'online' ? (
                  <>
                    <SortableTh columnKey="billNo" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="px-3 py-2.5">Bill No</SortableTh>
                    <SortableTh columnKey="orderDate" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="px-3 py-2.5">Order Date</SortableTh>
                    <SortableTh columnKey="orderType" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="px-3 py-2.5">Order Type</SortableTh>
                    <SortableTh columnKey="subOrderType" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="px-3 py-2.5">Sub Order Type</SortableTh>
                    <SortableTh columnKey="paymentType" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="px-3 py-2.5">Payment Type</SortableTh>
                    <SortableTh columnKey="serviceProvider" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="px-3 py-2.5">Service Provider</SortableTh>
                    <SortableTh columnKey="tax" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} align="right" className="px-3 py-2.5">Tax (Rs.)</SortableTh>
                    <SortableTh columnKey="discount" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} align="right" className="px-3 py-2.5">Discount (Rs.)</SortableTh>
                    <SortableTh columnKey="total" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} align="right" className="px-3 py-2.5">Bill Amount (Rs.)</SortableTh>
                    <SortableTh columnKey="tip" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} align="right" className="px-3 py-2.5">Tip (Rs.)</SortableTh>
                    <SortableTh columnKey="status" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="px-3 py-2.5">Bill Status</SortableTh>
                  </>
                ) : (
                  <>
                    <SortableTh columnKey="billNo" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="px-3 py-2.5">Bill No</SortableTh>
                    <SortableTh columnKey="orderType" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="px-3 py-2.5">Order Type</SortableTh>
                    <SortableTh columnKey="subOrderType" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="px-3 py-2.5">Sub Order Type</SortableTh>
                    <SortableTh columnKey="paymentType" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="px-3 py-2.5">Payment Type</SortableTh>
                    <SortableTh columnKey="tax" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} align="right" className="px-3 py-2.5">Tax (Rs.)</SortableTh>
                    <SortableTh columnKey="discount" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} align="right" className="px-3 py-2.5">Discount (Rs.)</SortableTh>
                    <SortableTh columnKey="total" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} align="right" className="px-3 py-2.5">Total (Rs.)</SortableTh>
                    <SortableTh columnKey="tip" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} align="right" className="px-3 py-2.5">Tip (Rs.)</SortableTh>
                    <SortableTh columnKey="status" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="px-3 py-2.5">Status</SortableTh>
                    <SortableTh columnKey="createdOn" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="px-3 py-2.5">Created On</SortableTh>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {error ? (
                <tr>
                  <td colSpan={16} className="px-3 py-16 text-center">
                    <p className="text-sm font-semibold text-ink">{error}</p>
                    <button
                      type="button"
                      onClick={reload}
                      className="mt-3 inline-flex h-9 items-center rounded-md border border-line bg-card px-3 text-sm font-medium text-ink hover:bg-page"
                    >
                      Try again
                    </button>
                  </td>
                </tr>
              ) : loading && !data ? (
                <tr>
                  <td colSpan={16} className="px-3 py-16 text-center text-sm text-muted">
                    Loading transactions...
                  </td>
                </tr>
              ) : pageRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={16}
                    className="px-3 py-16 text-center"
                  >
                    <span className="mx-auto mb-3 inline-flex text-muted">
                      <FileText size={48} className="text-muted/45" />
                    </span>
                    <p className="text-sm font-semibold text-ink">
                      No Transaction Data Available
                    </p>
                    {tab === 'card-upi' && cardSub !== 'non-integrated' ? (
                      <p className="mt-1 text-xs text-muted">
                        Card machine and QR payments are not connected yet. Card and UPI
                        bills are under Non-integrated.
                      </p>
                    ) : null}
                  </td>
                </tr>
              ) : tab === 'card-upi' ? (
                pageRows.map((row, index) => (
                  <tr
                    key={row.id}
                    className={`border-b border-line last:border-b-0 ${
                      index % 2 === 1 ? 'bg-page/50' : 'bg-card'
                    }`}
                  >
                    <td className="px-3 py-2.5">
                      <button
                        type="button"
                        onClick={() => showToast(`Opening bill ${row.billNo}`)}
                        className="font-medium text-primary hover:underline"
                      >
                        {row.billNo}
                      </button>
                    </td>
                    <td className="px-3 py-2.5 text-ink">{row.orderDate}</td>
                    <td className="px-3 py-2.5 text-muted">—</td>
                    <td className="px-3 py-2.5 text-muted">—</td>
                    <td className="px-3 py-2.5 text-muted">{row.serviceProvider || '—'}</td>
                    <td className="px-3 py-2.5 text-ink">{row.paymentType}</td>
                    <td className="px-3 py-2.5 text-muted">—</td>
                    <td className="px-3 py-2.5 text-right text-ink">{formatNumber(row.tax)}</td>
                    <td className="px-3 py-2.5 text-right text-ink">{formatNumber(row.discount)}</td>
                    <td className="px-3 py-2.5 text-right font-medium text-ink">{formatNumber(row.total)}</td>
                    <td className="px-3 py-2.5 text-right text-ink">{formatNumber(row.tip)}</td>
                    <td className="px-3 py-2.5 text-right text-muted">—</td>
                    <td className="px-3 py-2.5 text-right text-muted">—</td>
                    <td className="px-3 py-2.5 text-ink">{row.status}</td>
                    <td className="px-3 py-2.5 text-muted">—</td>
                    <td className="px-3 py-2.5 text-muted">—</td>
                  </tr>
                ))
              ) : tab === 'wallet' || tab === 'online' ? (
                pageRows.map((row, index) => (
                  <tr
                    key={row.id}
                    className={`border-b border-line last:border-b-0 ${
                      index % 2 === 1 ? 'bg-page/50' : 'bg-card'
                    }`}
                  >
                    <td className="px-3 py-2.5">
                      <button
                        type="button"
                        onClick={() => showToast(`Opening bill ${row.billNo}`)}
                        className="font-medium text-primary hover:underline"
                      >
                        {row.billNo}
                      </button>
                    </td>
                    <td className="px-3 py-2.5 text-ink">
                      {row.orderDate ?? row.createdOn}
                    </td>
                    <td className="px-3 py-2.5 text-ink">{row.orderType}</td>
                    <td className="px-3 py-2.5 text-ink">{row.subOrderType}</td>
                    <td className="px-3 py-2.5 text-ink">{row.paymentType}</td>
                    <td className="px-3 py-2.5 text-muted">
                      {row.serviceProvider || '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right text-ink">
                      {formatNumber(row.tax)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-ink">
                      {formatNumber(row.discount)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-medium text-ink">
                      {formatNumber(row.total)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-ink">
                      {formatNumber(row.tip)}
                    </td>
                    <td className="px-3 py-2.5 text-ink">{row.status}</td>
                  </tr>
                ))
              ) : (
                pageRows.map((row, index) => (
                  <tr
                    key={row.id}
                    className={`border-b border-line last:border-b-0 ${
                      index % 2 === 1 ? 'bg-page/50' : 'bg-card'
                    }`}
                  >
                    <td className="px-3 py-2.5">
                      <button
                        type="button"
                        onClick={() => showToast(`Opening bill ${row.billNo}`)}
                        className="font-medium text-primary hover:underline"
                      >
                        {row.billNo}
                      </button>
                    </td>
                    <td className="px-3 py-2.5 text-ink">{row.orderType}</td>
                    <td className="px-3 py-2.5 text-ink">{row.subOrderType}</td>
                    <td className="px-3 py-2.5 text-ink">{row.paymentType}</td>
                    <td className="px-3 py-2.5 text-right text-ink">
                      {formatNumber(row.tax)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-ink">
                      {formatNumber(row.discount)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-medium text-ink">
                      {formatNumber(row.total)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-ink">
                      {formatNumber(row.tip)}
                    </td>
                    <td className="px-3 py-2.5 text-ink">{row.status}</td>
                    <td className="px-3 py-2.5 text-ink">{row.createdOn}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-primary/5 px-4 py-3">
          <p className="text-sm text-ink">
            {rowsForTable.length === 0
              ? 'Showing 0 transactions'
              : `Showing ${(currentPage - 1) * PAGE_SIZE + 1} to ${Math.min(
                  currentPage * PAGE_SIZE,
                  rowsForTable.length,
                )} of ${displayTotal} transactions${
                  data ? ` · Rs. ${formatNumber(data.totals[tab])}` : ''
                }${data?.truncated ? ' (list cut short, narrow the dates)' : ''}`}
          </p>
          {rowsForTable.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1">
              <PagerButton
                label="First"
                disabled={currentPage <= 1}
                onClick={() => setPage(1)}
              />
              <PagerButton
                label="Previous"
                disabled={currentPage <= 1}
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
              />
              {Array.from({ length: Math.min(totalPages, 3) }, (_, i) => i + 1).map(
                (n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setPage(n)}
                    className={`flex size-8 items-center justify-center rounded-md border text-sm font-medium ${
                      currentPage === n
                        ? 'border-primary bg-primary text-white'
                        : 'border-line bg-card text-ink hover:bg-page'
                    }`}
                  >
                    {n}
                  </button>
                ),
              )}
              <PagerButton
                label="Next"
                disabled={currentPage >= totalPages}
                onClick={() =>
                  setPage((prev) => Math.min(totalPages, prev + 1))
                }
              />
              <PagerButton
                label="Last"
                disabled={currentPage >= totalPages}
                onClick={() => setPage(totalPages)}
              />
            </div>
          ) : null}
        </div>
      </div>
    </FinancePageShell>
  )
}

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: string[]
  onChange: (value: string) => void
}) {
  return (
    <div className="min-w-[140px]">
      <label className="mb-1.5 block text-xs font-semibold text-ink">
        {label}
      </label>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-9 w-full rounded-md border border-line bg-card px-2.5 text-sm outline-none focus:border-primary"
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </div>
  )
}

function PagerButton({
  label,
  disabled,
  onClick,
}: {
  label: string
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="h-8 rounded-md border border-line px-2.5 text-sm font-medium text-ink hover:bg-page disabled:opacity-40"
    >
      {label}
    </button>
  )
}
