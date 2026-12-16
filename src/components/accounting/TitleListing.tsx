import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, Plus, Search, X } from 'lucide-react'

import { useAuth } from '../../auth/AuthContext'
import { ExportExcelMenu } from '../all-orders/ExportExcelMenu'
import { SortableTh } from '../common/SortableTh'
import { PrimaryButton } from '../menu/MenuActionButtons'
import { useListQuery } from '../../hooks/useListQuery'
import {
  getTitleLinesApi,
  getTitleSummaryApi,
  type AccountingKind,
  type TitleLines,
  type TitleTotal,
} from '../../services/accountingTitleService'
import { formatExpenseDate } from '../../services/expenseService'
import { brand } from '../../theme/brand'
import { downloadCsv } from '../../utils/exportCsv'
import { showToast } from '../../utils/toast'

const PAGE_SIZE = 15

const LABELS: Record<AccountingKind, { noun: string; plural: string; totalHeading: string }> = {
  expense: { noun: 'Expense', plural: 'Expenses', totalHeading: 'Total Expense' },
  withdrawal: { noun: 'Withdrawal', plural: 'Withdrawals', totalHeading: 'Total Withdrawal' },
}

function formatAmount(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)
}

function isoDay(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

interface Range {
  from: string
  to: string
}

const QUICK_RANGES: Array<{ id: string; label: string; range: () => Range }> = [
  {
    id: 'today',
    label: 'Today',
    range: () => ({ from: isoDay(new Date()), to: isoDay(new Date()) }),
  },
  {
    id: '7d',
    label: 'Last 7 days',
    range: () => {
      const now = new Date()
      return { from: isoDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6)), to: isoDay(now) }
    },
  },
  {
    id: 'month',
    label: 'This month',
    range: () => {
      const now = new Date()
      return { from: isoDay(new Date(now.getFullYear(), now.getMonth(), 1)), to: isoDay(now) }
    },
  },
  {
    id: 'last-month',
    label: 'Last month',
    range: () => {
      const now = new Date()
      return {
        from: isoDay(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
        to: isoDay(new Date(now.getFullYear(), now.getMonth(), 0)),
      }
    },
  },
]

function StatCard({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <div className="rounded-xl border border-line bg-card px-4 py-3">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className={`mt-1 truncate text-2xl font-bold tabular-nums ${tone ?? 'text-ink'}`}>{value}</p>
      {sub ? <p className="mt-0.5 truncate text-xs text-muted">{sub}</p> : null}
    </div>
  )
}

/** Totals per title over a date range, with quick ranges, search and a lines dialog. */
export function TitleListing({
  kind,
  onAdd,
}: {
  kind: AccountingKind
  onAdd: () => void
}) {
  const { encryptedOutletId } = useAuth()
  const label = LABELS[kind]
  const [quick, setQuick] = useState('month')
  const [range, setRange] = useState<Range>(() => QUICK_RANGES[2].range())
  const [search, setSearch] = useState('')
  const [rows, setRows] = useState<TitleTotal[]>([])
  const [grandTotal, setGrandTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(1)
  const [top10Open, setTop10Open] = useState(false)
  const top10Ref = useRef<HTMLDivElement>(null)
  const [details, setDetails] = useState<{ title: string; data: TitleLines | null } | null>(null)

  const load = useCallback(async () => {
    if (!encryptedOutletId) return
    setLoading(true)
    try {
      const summary = await getTitleSummaryApi(encryptedOutletId, kind, range)
      setRows(summary.rows)
      setGrandTotal(summary.grandTotal)
    } catch (error) {
      showToast(error instanceof Error ? error.message : `Failed to load ${label.plural.toLowerCase()}`)
    } finally {
      setLoading(false)
    }
  }, [encryptedOutletId, kind, range, label.plural])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!top10Open) return
    const onPointerDown = (event: MouseEvent) => {
      if (top10Ref.current && !top10Ref.current.contains(event.target as Node)) {
        setTop10Open(false)
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [top10Open])

  const matching = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return needle ? rows.filter((row) => row.title.toLowerCase().includes(needle)) : rows
  }, [rows, search])

  const top10 = useMemo(
    () =>
      [...rows]
        .filter((row) => row.total > 0)
        .sort((a, b) => b.total - a.total)
        .slice(0, 10),
    [rows],
  )

  const stats = useMemo(() => {
    const used = rows.filter((row) => row.total > 0)
    return {
      titles: used.length,
      entries: rows.reduce((sum, row) => sum + row.count, 0),
      top: top10[0],
    }
  }, [rows, top10])

  const { sortKey, sortDir, toggleSort, visible } = useListQuery(
    matching,
    (row) => [row.title, row.total],
    (row, key) => (key === 'total' ? row.total : key === 'count' ? row.count : row.title),
  )

  const totalPages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pageRows = visible.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const fromRecord = visible.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1
  const toRecord = Math.min(currentPage * PAGE_SIZE, visible.length)

  function exportRows(list: TitleTotal[], suffix: string) {
    downloadCsv(
      `${kind}-${suffix}-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Title', 'Entries', `${label.totalHeading} (${brand.currency})`],
      list.map((row) => [row.title, row.count, row.total]),
    )
    showToast(`Exported ${list.length} rows`)
  }

  function pickQuick(id: string) {
    const preset = QUICK_RANGES.find((item) => item.id === id)
    if (!preset) return
    setQuick(id)
    setRange(preset.range())
    setPage(1)
  }

  function setCustom(patch: Partial<Range>) {
    setQuick('')
    setRange((prev) => ({ ...prev, ...patch }))
    setPage(1)
  }

  async function openDetails(title: string) {
    if (!encryptedOutletId) return
    setDetails({ title, data: null })
    try {
      const data = await getTitleLinesApi(encryptedOutletId, kind, { title, ...range })
      setDetails({ title, data })
    } catch (error) {
      setDetails(null)
      showToast(error instanceof Error ? error.message : 'Failed to load details')
    }
  }

  return (
    <>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={`${label.totalHeading} (${brand.currency})`}
          value={formatAmount(grandTotal)}
          tone="text-primary"
        />
        <StatCard label="Entries" value={String(stats.entries)} sub="in the selected dates" />
        <StatCard label="Titles used" value={String(stats.titles)} sub={`of ${rows.length} titles`} />
        <StatCard
          label="Biggest title"
          value={stats.top ? stats.top.title : '—'}
          sub={stats.top ? `${brand.currency} ${formatAmount(stats.top.total)}` : undefined}
        />
      </div>

      <div className="mb-4 space-y-3 rounded-xl border border-line bg-card p-4">
        <div className="flex flex-wrap items-center gap-2">
          {QUICK_RANGES.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => pickQuick(item.id)}
              className={`h-8 rounded-full border px-3 text-sm transition-colors ${
                quick === item.id
                  ? 'border-primary bg-primary/10 font-semibold text-primary'
                  : 'border-line bg-card text-ink hover:bg-page'
              }`}
            >
              {item.label}
            </button>
          ))}
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <div ref={top10Ref} className="relative">
              <button
                type="button"
                onClick={() => setTop10Open((prev) => !prev)}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line bg-card px-3 text-sm font-medium text-ink hover:bg-page"
              >
                Top 10
                <ChevronDown size={14} className="text-muted" />
              </button>
              {top10Open ? (
                <ul className="absolute right-0 z-40 mt-1.5 w-64 overflow-hidden rounded-xl border border-line bg-card py-1 shadow-lg">
                  {top10.length === 0 ? (
                    <li className="px-3 py-2 text-sm text-muted">No {label.plural.toLowerCase()}</li>
                  ) : (
                    top10.map((row, index) => (
                      <li
                        key={row.title}
                        className="flex items-center justify-between gap-2 px-3 py-2 text-sm text-ink"
                      >
                        <span className="truncate">
                          <span className="mr-2 text-xs text-muted">{index + 1}</span>
                          {row.title}
                        </span>
                        <span className="shrink-0 font-medium tabular-nums">{formatAmount(row.total)}</span>
                      </li>
                    ))
                  )}
                </ul>
              ) : null}
            </div>
            <ExportExcelMenu
              onExportPage={() => exportRows(pageRows, 'page')}
              onExportAll={() => exportRows(visible, 'all')}
            />
            <PrimaryButton onClick={onAdd}>
              <Plus size={15} />
              Add {label.noun}
            </PrimaryButton>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs text-muted">
            From
            <input
              type="date"
              value={range.from}
              max={range.to || undefined}
              onChange={(event) => setCustom({ from: event.target.value })}
              className="mt-1 block h-9 min-w-[150px] rounded-md border border-line bg-card px-2.5 text-sm text-ink outline-none focus:border-primary"
            />
          </label>
          <label className="text-xs text-muted">
            To
            <input
              type="date"
              value={range.to}
              min={range.from || undefined}
              onChange={(event) => setCustom({ to: event.target.value })}
              className="mt-1 block h-9 min-w-[150px] rounded-md border border-line bg-card px-2.5 text-sm text-ink outline-none focus:border-primary"
            />
          </label>
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
            />
            <input
              type="text"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setPage(1)
              }}
              placeholder="Search titles"
              aria-label="Search titles"
              className="h-9 w-full rounded-md border border-line bg-card pl-9 pr-3 text-sm text-ink outline-none placeholder:text-muted focus:border-primary"
            />
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-sm">
            <thead className="border-b border-line bg-page text-xs font-semibold uppercase tracking-wide text-muted">
              <tr>
                <SortableTh columnKey="title" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="px-4 py-3">
                  Title
                </SortableTh>
                <SortableTh columnKey="count" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} align="right" className="px-4 py-3">
                  Entries
                </SortableTh>
                <SortableTh columnKey="total" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} align="right" className="px-4 py-3">
                  {label.totalHeading} ({brand.currency})
                </SortableTh>
                <th className="w-44 px-4 py-3">Share</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-14 text-center text-sm text-muted">
                    Loading…
                  </td>
                </tr>
              ) : pageRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-14 text-center">
                    <p className="text-sm font-semibold text-ink">No {label.plural.toLowerCase()} found</p>
                    <p className="mt-1 text-xs text-muted">Try another date range or search.</p>
                  </td>
                </tr>
              ) : (
                pageRows.map((row) => {
                  const share = grandTotal > 0 ? (row.total / grandTotal) * 100 : 0
                  return (
                    <tr key={row.title} className="border-b border-line last:border-0 hover:bg-page/50">
                      <td className="px-4 py-3 font-medium text-ink">{row.title}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-muted">{row.count}</td>
                      <td className="px-4 py-3 text-right tabular-nums font-medium text-ink">
                        {formatAmount(row.total)}
                      </td>
                      <td className="px-4 py-3">
                        {row.total > 0 ? (
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-page">
                              <div
                                className="h-full rounded-full bg-primary"
                                style={{ width: `${Math.max(share, 2)}%` }}
                              />
                            </div>
                            <span className="w-10 text-right text-xs tabular-nums text-muted">
                              {share.toFixed(0)}%
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-muted">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {row.total > 0 ? (
                          <button
                            type="button"
                            onClick={() => void openDetails(row.title)}
                            className="text-sm font-medium text-primary hover:underline"
                          >
                            View details
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-page/50 px-4 py-3">
          <p className="text-sm text-muted">
            {visible.length === 0
              ? 'Showing 0 records'
              : `Showing ${fromRecord} to ${toRecord} of ${visible.length} records`}
          </p>
          <div className="flex flex-wrap items-center gap-1">
            {Array.from({ length: totalPages }, (_, index) => index + 1).map((pageNumber) => (
              <button
                key={pageNumber}
                type="button"
                onClick={() => setPage(pageNumber)}
                className={`inline-flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-sm ${
                  pageNumber === currentPage
                    ? 'bg-primary font-semibold text-white'
                    : 'border border-line bg-card text-ink hover:bg-page'
                }`}
              >
                {pageNumber}
              </button>
            ))}
          </div>
        </div>
      </div>

      {details
        ? createPortal(
            <div
              className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) setDetails(null)
              }}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-label={`${details.title} details`}
                className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-line bg-card shadow-2xl"
              >
                <header className="flex items-center justify-between border-b border-line px-4 py-3">
                  <div>
                    <h2 className="text-sm font-bold text-ink">{details.title}</h2>
                    {details.data ? (
                      <p className="text-xs text-muted">
                        {details.data.rows.length} entr{details.data.rows.length === 1 ? 'y' : 'ies'} ·{' '}
                        {brand.currency} {formatAmount(details.data.total)}
                      </p>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetails(null)}
                    aria-label="Close"
                    data-tooltip="Close"
                    className="rounded-lg p-1.5 text-muted hover:bg-page hover:text-ink"
                  >
                    <X size={18} />
                  </button>
                </header>
                <div className="min-h-0 flex-1 overflow-auto">
                  {!details.data ? (
                    <p className="px-4 py-10 text-center text-sm text-muted">Loading…</p>
                  ) : (
                    <table className="w-full min-w-[480px] text-left text-sm">
                      <thead className="border-b border-line bg-page text-xs font-semibold uppercase tracking-wide text-muted">
                        <tr>
                          <th className="px-4 py-2.5">Date</th>
                          <th className="px-4 py-2.5 text-right">Amount ({brand.currency})</th>
                          {kind === 'expense' ? <th className="px-4 py-2.5">Paid from</th> : null}
                          {kind === 'expense' ? <th className="px-4 py-2.5">Employee</th> : null}
                          <th className="px-4 py-2.5">Note</th>
                          <th className="px-4 py-2.5">By</th>
                        </tr>
                      </thead>
                      <tbody>
                        {details.data.rows.map((line, index) => (
                          <tr key={`${line.date}-${index}`} className="border-b border-line last:border-0">
                            <td className="px-4 py-2.5 text-ink">{formatExpenseDate(line.date)}</td>
                            <td className="px-4 py-2.5 text-right tabular-nums text-ink">
                              {formatAmount(line.amount)}
                            </td>
                            {kind === 'expense' ? (
                              <td className="px-4 py-2.5 text-ink">{line.paidFromLabel}</td>
                            ) : null}
                            {kind === 'expense' ? (
                              <td className="px-4 py-2.5 text-ink">{line.employee || '—'}</td>
                            ) : null}
                            <td className="px-4 py-2.5 text-muted">{line.explanation || '—'}</td>
                            <td className="px-4 py-2.5 text-muted">{line.createdBy || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  )
}
