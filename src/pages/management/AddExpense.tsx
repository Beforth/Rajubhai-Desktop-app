import { useMemo, useState } from 'react'

import { showToast } from '../../utils/toast'
import { CalendarDays, ChevronLeft, Search } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import { ReportsPageShell } from '../../components/layout/ReportsPageShell'
import {
  OutlineButton,
  PrimaryButton,
} from '../../components/menu/MenuActionButtons'
import {
  getExpenseDayApi,
  saveExpenseDayApi,
  type ExpenseRow,
} from '../../services/expenseService'
import {
  getWithdrawalDayApi,
  saveWithdrawalDayApi,
  type WithdrawalRow,
} from '../../services/withdrawalService'
import { brand } from '../../theme/brand'

type Kind = 'expense' | 'withdrawal'

interface LoadedDay {
  date: string
  reasons: string[]
  /** Lines already saved for the day; they are kept as they are. */
  existing: Array<ExpenseRow | WithdrawalRow>
  existingTotal: number
}

function formatDisplayDate(value: string): string {
  if (!value) return ''
  const [y, m, d] = value.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

/** `YYYY-MM-DD` for today minus `offset` days (local time). */
function isoDaysAgo(offset: number): string {
  const d = new Date()
  d.setDate(d.getDate() - offset)
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

function formatAmount(value: number): string {
  return value.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

/**
 * Record a day's expenses (or withdrawals): type an amount against each title and
 * the new lines are added to whatever the day already has, never replacing it.
 */
export default function AddExpense({ kind = 'expense' }: { kind?: Kind }) {
  const navigate = useNavigate()
  const { encryptedOutletId } = useAuth()
  const noun = kind === 'expense' ? 'Expense' : 'Withdrawal'
  const [date, setDate] = useState('')
  const [loaded, setLoaded] = useState<LoadedDay | null>(null)
  const [amounts, setAmounts] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [titleSearch, setTitleSearch] = useState('')

  const totalEntered = useMemo(() => {
    return Object.values(amounts).reduce((sum, value) => {
      const num = Number(value)
      return sum + (Number.isFinite(num) && num > 0 ? num : 0)
    }, 0)
  }, [amounts])

  function goBack() {
    navigate('/management/accounting/expense-withdrawal')
  }

  async function handleLoad() {
    if (!date) {
      showToast('Please select a date')
      return
    }
    if (!encryptedOutletId) {
      showToast('No outlet selected')
      return
    }
    setBusy(true)
    try {
      const day =
        kind === 'expense'
          ? await getExpenseDayApi(encryptedOutletId, date)
          : await getWithdrawalDayApi(encryptedOutletId, date)
      setLoaded({
        date,
        reasons: day.reasons,
        existing: day.rows,
        existingTotal: day.total,
      })
      setAmounts({})
      setTitleSearch('')
      showToast(`${noun}s loaded for ${formatDisplayDate(date)}`)
    } catch (error) {
      showToast(error instanceof Error ? error.message : `Failed to load ${noun.toLowerCase()}s`)
    } finally {
      setBusy(false)
    }
  }

  async function handleSave() {
    if (!loaded || !encryptedOutletId) {
      showToast('Please load a date first')
      return
    }
    const fresh = loaded.reasons
      .map((reason) => ({ reason, amount: Number(amounts[reason]) }))
      .filter((row) => Number.isFinite(row.amount) && row.amount > 0)
    if (fresh.length === 0) {
      showToast('Enter an amount against at least one title')
      return
    }
    setBusy(true)
    try {
      if (kind === 'expense') {
        await saveExpenseDayApi(encryptedOutletId, loaded.date, [
          ...(loaded.existing as ExpenseRow[]),
          ...fresh.map(
            (row): ExpenseRow => ({
              reason: row.reason,
              amount: row.amount,
              explanation: '',
              employee: null,
              paid_from: 'cash',
            }),
          ),
        ])
      } else {
        await saveWithdrawalDayApi(encryptedOutletId, loaded.date, [
          ...(loaded.existing as WithdrawalRow[]),
          ...fresh.map(
            (row): WithdrawalRow => ({
              reason: row.reason,
              amount: row.amount,
              explanation: '',
            }),
          ),
        ])
      }
      showToast(`${noun}s saved`)
      goBack()
    } catch (error) {
      showToast(error instanceof Error ? error.message : `Failed to save ${noun.toLowerCase()}s`)
    } finally {
      setBusy(false)
    }
  }

  const visibleTitles = loaded
    ? loaded.reasons.filter((title) =>
        title.toLowerCase().includes(titleSearch.trim().toLowerCase()),
      )
    : []
  const enteredCount = Object.values(amounts).filter((value) => Number(value) > 0).length

  return (
    <ReportsPageShell
      title={`Add ${noun}`}
      activeItem="acct-expense-withdrawal"
      actions={
        <button
          type="button"
          onClick={goBack}
          className="inline-flex h-9 items-center gap-1 rounded-md border border-line bg-card px-3 text-sm font-medium text-ink hover:bg-page"
        >
          <ChevronLeft size={15} />
          Back
        </button>
      }
    >
      <div className="mb-4 rounded-xl border border-line bg-card p-5">
        <h2 className="text-sm font-semibold text-ink">
          1. Pick the date <span className="text-primary">*</span>
        </h2>
        <p className="mt-1 text-sm text-muted">
          Choose the day you want to record {noun.toLowerCase()}s for.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className="text-sm font-medium text-ink">
            <span className="sr-only">Date</span>
            <div className="relative">
              <CalendarDays
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
              />
              <input
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className="block h-10 min-w-[200px] rounded-md border border-line bg-card pl-9 pr-3 text-sm text-ink outline-none focus:border-primary"
              />
            </div>
          </label>
          {[
            { label: 'Today', offset: 0 },
            { label: 'Yesterday', offset: 1 },
          ].map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={() => setDate(isoDaysAgo(chip.offset))}
              className={`h-8 rounded-full border px-3 text-sm transition-colors ${
                date === isoDaysAgo(chip.offset)
                  ? 'border-primary bg-primary/10 font-semibold text-primary'
                  : 'border-line bg-card text-ink hover:bg-page'
              }`}
            >
              {chip.label}
            </button>
          ))}
          <PrimaryButton onClick={() => void handleLoad()} disabled={busy || !date}>
            Load
          </PrimaryButton>
        </div>
      </div>

      {loaded ? (
        <div className="overflow-hidden rounded-xl border border-line bg-card">
          <div className="border-b border-line p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-ink">
                  2. Enter the amounts · {formatDisplayDate(loaded.date)}
                </h2>
                <p className="mt-0.5 text-xs text-muted">Leave a title empty to skip it.</p>
              </div>
              <div className="relative min-w-[200px] sm:w-64">
                <Search
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
                />
                <input
                  type="text"
                  value={titleSearch}
                  onChange={(event) => setTitleSearch(event.target.value)}
                  placeholder="Search titles"
                  aria-label="Search titles"
                  className="h-9 w-full rounded-md border border-line bg-card pl-9 pr-3 text-sm text-ink outline-none placeholder:text-muted focus:border-primary"
                />
              </div>
            </div>
            {loaded.existing.length > 0 ? (
              <p className="mt-3 rounded-md bg-page px-3 py-2 text-sm text-muted">
                This date already has {loaded.existing.length} {noun.toLowerCase()}
                {loaded.existing.length === 1 ? '' : 's'} totalling {brand.currency}{' '}
                {formatAmount(loaded.existingTotal)}. They are kept; what you enter below is added to
                them.
              </p>
            ) : null}
          </div>

          <div className="max-h-[55vh] overflow-auto">
            <table className="w-full min-w-[480px] text-left text-sm">
              <thead className="sticky top-0 border-b border-line bg-page text-xs font-semibold uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-4 py-3">{noun} Title</th>
                  <th className="px-4 py-3 text-right">Amount ({brand.currency})</th>
                </tr>
              </thead>
              <tbody>
                {loaded.reasons.length === 0 ? (
                  <tr>
                    <td colSpan={2} className="px-4 py-10 text-center text-sm text-muted">
                      No titles yet. Add some in the {noun} Master first.
                    </td>
                  </tr>
                ) : visibleTitles.length === 0 ? (
                  <tr>
                    <td colSpan={2} className="px-4 py-10 text-center text-sm text-muted">
                      No titles match.
                    </td>
                  </tr>
                ) : (
                  visibleTitles.map((title) => {
                    const filled = Number(amounts[title]) > 0
                    return (
                      <tr
                        key={title}
                        className={`border-b border-line last:border-0 ${filled ? 'bg-primary/5' : ''}`}
                      >
                        <td className={`px-4 py-2.5 ${filled ? 'font-semibold text-ink' : 'text-ink'}`}>
                          {title}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            aria-label={`${title} amount`}
                            value={amounts[title] ?? ''}
                            onChange={(event) =>
                              setAmounts((prev) => ({ ...prev, [title]: event.target.value }))
                            }
                            placeholder="0.00"
                            className="ml-auto block h-9 w-36 rounded-md border border-line bg-card px-2.5 text-right text-sm tabular-nums text-ink outline-none focus:border-primary"
                          />
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-page/50 px-5 py-3">
            <p className="text-sm text-muted">
              {enteredCount} title{enteredCount === 1 ? '' : 's'} ·{' '}
              <span className="font-semibold text-ink">
                {brand.currency} {formatAmount(totalEntered)}
              </span>{' '}
              to add
            </p>
            <div className="flex gap-2">
              <OutlineButton variant="gray" onClick={goBack}>
                Cancel
              </OutlineButton>
              <PrimaryButton
                onClick={() => void handleSave()}
                disabled={busy || enteredCount === 0}
              >
                {busy ? 'Saving…' : 'Save Changes'}
              </PrimaryButton>
            </div>
          </div>
        </div>
      ) : null}
    </ReportsPageShell>
  )
}
