import { useMemo, useState, type ReactNode } from 'react'

import { showToast } from '../../utils/toast'
import {
  Banknote,
  Download,
  PiggyBank,
  Receipt,
} from 'lucide-react'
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
  getFinanceExpensesApi,
  lastDaysRange,
  type ExpenseSummary,
  type FinanceExpense,
} from '../../services/financeService'

const PAGE_SIZE = 10

const EMPTY_SUMMARY: ExpenseSummary = {
  expense: { amount: 0, count: 0 },
  withdrawal: { amount: 0, count: 0 },
  cashTopUp: { amount: 0, count: 0 },
}

const NO_ROWS: FinanceExpense[] = []

/** Save the rows on screen as a CSV file. */
function downloadCsv(rows: FinanceExpense[]) {
  const quote = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`
  const lines = [
    ['Expense Date', 'Description', 'Amount', 'Category', 'Status', 'Type', 'Paid From', 'Billing User'],
    ...rows.map((r) => [
      r.expenseDate,
      r.description,
      r.amount.toFixed(2),
      r.category,
      r.status,
      r.type,
      r.paidFrom,
      r.billingUser,
    ]),
  ]
  const blob = new Blob([lines.map((line) => line.map(quote).join(',')).join('\n')], {
    type: 'text/csv;charset=utf-8',
  })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = 'expenses.csv'
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(link.href)
}

export default function FinanceExpenses() {
  const { encryptedOutletId } = useAuth()
  const defaultRange = useMemo(() => lastDaysRange(15), [])
  const [fromDate, setFromDate] = useState(defaultRange.from)
  const [toDate, setToDate] = useState(defaultRange.to)
  const [status, setStatus] = useState('Active')
  const [type, setType] = useState('All')
  const [paidFrom, setPaidFrom] = useState('')
  const [minAmount, setMinAmount] = useState('')
  const [maxAmount, setMaxAmount] = useState('')
  const [applied, setApplied] = useState({
    from: defaultRange.from,
    to: defaultRange.to,
    status: 'Active',
    type: 'All',
    paidFrom: '',
    minAmount: '',
    maxAmount: '',
  })
  const [page, setPage] = useState(1)

  const { data, loading, error, reload } = useFinanceQuery(
    encryptedOutletId
      ? () =>
          getFinanceExpensesApi(encryptedOutletId, {
            from: applied.from,
            to: applied.to,
            status: applied.status,
            type: applied.type,
            paidFrom: applied.paidFrom,
            min: applied.minAmount,
            max: applied.maxAmount,
          })
      : null,
    JSON.stringify([encryptedOutletId, applied]),
  )
  const filtered = data?.rows ?? NO_ROWS
  const summary = data?.summary ?? EMPTY_SUMMARY

  const { sortKey, sortDir, toggleSort, visible } = useListQuery(
    filtered,
    (row) => [
      row.expenseDate,
      row.description,
      row.amount,
      row.category,
      row.status,
      row.type,
      row.paidFrom,
      row.billingUser,
    ],
    (row, key) => {
      if (key === 'description') return row.description
      if (key === 'amount') return row.amount
      if (key === 'category') return row.category
      if (key === 'status') return row.status
      if (key === 'type') return row.type
      if (key === 'paidFrom') return row.paidFrom
      if (key === 'billingUser') return row.billingUser
      return row.expenseDate
    },
  )

  const totalRecords = data?.count ?? 0
  const totalPages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pageRows = visible.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  )


  function handleSearch() {
    setApplied({
      from: fromDate,
      to: toDate,
      status,
      type,
      paidFrom: paidFrom.trim(),
      minAmount: minAmount.trim(),
      maxAmount: maxAmount.trim(),
    })
    setPage(1)
  }

  function handleClear() {
    setFromDate(defaultRange.from)
    setToDate(defaultRange.to)
    setStatus('Active')
    setType('All')
    setPaidFrom('')
    setMinAmount('')
    setMaxAmount('')
    setApplied({
      from: defaultRange.from,
      to: defaultRange.to,
      status: 'Active',
      type: 'All',
      paidFrom: '',
      minAmount: '',
      maxAmount: '',
    })
    setPage(1)
  }

  return (
    <FinancePageShell activeItem="expenses">

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-lg font-bold text-ink">Expenses</h1>
        <button
          type="button"
          onClick={() => {
            if (filtered.length === 0) showToast('Nothing to download')
            else downloadCsv(filtered)
          }}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line bg-card px-3 text-sm font-medium text-ink hover:bg-page"
        >
          <Download size={15} />
          Download
        </button>
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <SummaryCard
          title="Expense"
          amount={summary.expense.amount}
          count={summary.expense.count}
          icon={<Receipt size={18} />}
          iconClass="bg-primary/10 text-primary"
        />
        <SummaryCard
          title="Withdrawal"
          amount={summary.withdrawal.amount}
          count={summary.withdrawal.count}
          icon={<Banknote size={18} />}
          iconClass="bg-secondary/40 text-deep"
        />
        <SummaryCard
          title="Cash Top up"
          amount={summary.cashTopUp.amount}
          count={summary.cashTopUp.count}
          icon={<PiggyBank size={18} />}
          iconClass="bg-success/10 text-success"
        />
      </div>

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
          <div className="min-w-[130px]">
            <label className="mb-1.5 block text-xs font-semibold text-ink">
              Status
            </label>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              className="h-9 w-full rounded-md border border-line bg-card px-2.5 text-sm outline-none focus:border-primary"
            >
              <option>All</option>
              <option>Active</option>
              <option>Inactive</option>
            </select>
          </div>
          <div className="min-w-[140px]">
            <label className="mb-1.5 block text-xs font-semibold text-ink">
              Type
            </label>
            <select
              value={type}
              onChange={(event) => setType(event.target.value)}
              className="h-9 w-full rounded-md border border-line bg-card px-2.5 text-sm outline-none focus:border-primary"
            >
              <option>All</option>
              <option>Expense</option>
              <option>Withdrawal</option>
              <option>Cash Top up</option>
            </select>
          </div>
          <div className="min-w-[140px] flex-1">
            <label className="mb-1.5 block text-xs font-semibold text-ink">
              Paid From
            </label>
            <input
              type="text"
              value={paidFrom}
              onChange={(event) => setPaidFrom(event.target.value)}
              placeholder="Paid From"
              className="h-9 w-full rounded-md border border-line bg-card px-3 text-sm outline-none focus:border-primary"
            />
          </div>
          <div className="min-w-[120px]">
            <label className="mb-1.5 block text-xs font-semibold text-ink">
              Min Amount
            </label>
            <input
              type="text"
              value={minAmount}
              onChange={(event) => setMinAmount(event.target.value)}
              placeholder="Min Amount"
              className="h-9 w-full rounded-md border border-line bg-card px-3 text-sm outline-none focus:border-primary"
            />
          </div>
          <div className="min-w-[120px]">
            <label className="mb-1.5 block text-xs font-semibold text-ink">
              Max Amount
            </label>
            <input
              type="text"
              value={maxAmount}
              onChange={(event) => setMaxAmount(event.target.value)}
              placeholder="Max Amount"
              className="h-9 w-full rounded-md border border-line bg-card px-3 text-sm outline-none focus:border-primary"
            />
          </div>
          <PrimaryButton onClick={handleSearch}>Search</PrimaryButton>
          <OutlineButton variant="gray" onClick={handleClear}>
            Clear
          </OutlineButton>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-card shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <div className="overflow-x-auto">
          <table className="min-w-[900px] w-full text-left text-sm">
            <thead className="border-b border-line bg-page text-xs font-semibold text-ink">
              <tr>
                <SortableTh
                  columnKey="expenseDate"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={toggleSort}
                  className="px-3 py-2.5"
                >
                  Expense Date
                </SortableTh>
                <SortableTh
                  columnKey="description"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={toggleSort}
                  className="px-3 py-2.5"
                >
                  Description
                </SortableTh>
                <SortableTh
                  columnKey="amount"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={toggleSort}
                  align="right"
                  className="px-3 py-2.5"
                >
                  Amount (Rs.)
                </SortableTh>
                <SortableTh
                  columnKey="category"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={toggleSort}
                  className="px-3 py-2.5"
                >
                  Category
                </SortableTh>
                <SortableTh
                  columnKey="status"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={toggleSort}
                  className="px-3 py-2.5"
                >
                  Status
                </SortableTh>
                <SortableTh
                  columnKey="type"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={toggleSort}
                  className="px-3 py-2.5"
                >
                  Type
                </SortableTh>
                <SortableTh
                  columnKey="paidFrom"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={toggleSort}
                  className="px-3 py-2.5"
                >
                  Paid From
                </SortableTh>
                <SortableTh
                  columnKey="billingUser"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={toggleSort}
                  className="px-3 py-2.5"
                >
                  Billing User
                </SortableTh>
              </tr>
            </thead>
            <tbody>
              {error ? (
                <tr>
                  <td colSpan={8} className="px-3 py-12 text-center text-sm">
                    <p className="font-semibold text-ink">{error}</p>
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
                  <td colSpan={8} className="px-3 py-12 text-center text-sm text-muted">
                    Loading expenses...
                  </td>
                </tr>
              ) : pageRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-12 text-center text-sm text-muted">
                    No expenses found for this period.
                  </td>
                </tr>
              ) : null}
              {pageRows.map((row, index) => (
                <tr
                  key={row.id}
                  className={`border-b border-line last:border-b-0 ${
                    index % 2 === 1 ? 'bg-page/50' : 'bg-card'
                  }`}
                >
                  <td className="px-3 py-2.5 text-ink">{row.expenseDate}</td>
                  <td className="px-3 py-2.5 font-medium text-ink">
                    {row.description}
                  </td>
                  <td className="px-3 py-2.5 text-right text-ink">
                    {row.amount.toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 text-ink">{row.category}</td>
                  <td className="px-3 py-2.5 text-ink">{row.status}</td>
                  <td className="px-3 py-2.5 text-ink">{row.type}</td>
                  <td className="px-3 py-2.5 text-ink">{row.paidFrom}</td>
                  <td className="px-3 py-2.5 text-muted">{row.billingUser}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-primary/5 px-4 py-3">
          <p className="text-sm text-ink">
            {visible.length === 0
              ? 'Showing 0 expenses'
              : `Showing ${(currentPage - 1) * PAGE_SIZE + 1} to ${Math.min(
                  currentPage * PAGE_SIZE,
                  visible.length,
                )} of ${totalRecords} expenses${data?.truncated ? ' (list cut short, narrow the dates)' : ''}`}
          </p>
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
            {Array.from(
              { length: Math.min(totalPages, 3) },
              (_, i) => i + 1,
            ).map((n) => (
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
            ))}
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
        </div>
      </div>
    </FinancePageShell>
  )
}

function SummaryCard({
  title,
  amount,
  count,
  icon,
  iconClass,
}: {
  title: string
  amount: number
  count: number
  icon: ReactNode
  iconClass: string
}) {
  return (
    <div
      className="rounded-xl border border-line bg-card p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
    >
      <div className="mb-3 flex items-start justify-between gap-2">
        <span
          className={`inline-flex size-9 items-center justify-center rounded-lg ${iconClass}`}
        >
          {icon}
        </span>
      </div>
      <p className="text-sm font-medium text-muted">{title}</p>
      <p className="mt-1 text-xl font-bold text-ink">
        Rs.{' '}
        {amount.toLocaleString('en-IN', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}
      </p>
      <p className="mt-1 text-xs text-muted">{count} transactions</p>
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
