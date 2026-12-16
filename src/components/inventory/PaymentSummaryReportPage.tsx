import { Fragment, useCallback, useEffect, useRef, useState } from 'react'

import { showToast } from '../../utils/toast'
import { downloadCsv } from '../../utils/exportCsv'
import { ChevronDown, ChevronRight, Download, X } from 'lucide-react'
import { InventoryPageShell } from '../layout/InventoryPageShell'
import { SearchableSelect } from './SearchableSelect'
import { ReportEmptyState } from './ReportUnavailableNotice'
import { useAuth } from '../../auth/AuthContext'
import { ApiError } from '../../services/apiClient'
import {
  INV_REPORT_PERMISSION,
  type PaymentSummaryReport,
} from '../../services/inventoryService'

const todayIso = () => new Date().toISOString().slice(0, 10)
// Default window: the last 90 days, so a fresh page isn't empty just because
// the latest documents are from earlier in the previous month.
const defaultFromIso = () =>
  new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

const num = (value: string) => {
  const n = parseFloat(value)
  return Number.isFinite(n) ? n : 0
}
const fmtMoney = (value: number) =>
  value.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })

const DATE_INPUT =
  'h-9 rounded-md border border-line bg-card px-2 text-sm text-ink outline-none focus:border-primary'

/** Thin bar showing how much of the total has been paid. */
function PaidBar({ total, paid }: { total: number; paid: number }) {
  const pct = total > 0 ? Math.min(100, Math.max(0, (paid / total) * 100)) : 0
  return (
    <div className="ml-auto flex w-32 items-center gap-2">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-page">
        <div
          className="h-full rounded-full bg-success"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="w-9 text-right text-xs tabular-nums text-muted">
        {Math.round(pct)}%
      </span>
    </div>
  )
}

function PendingPill({ value }: { value: number }) {
  if (value <= 0.0005) {
    return (
      <span className="inline-block rounded-full bg-success/10 px-2 py-0.5 text-xs font-semibold text-success">
        Settled
      </span>
    )
  }
  return (
    <span className="inline-block rounded-full bg-danger/10 px-2 py-0.5 text-xs font-semibold tabular-nums text-danger">
      ₹{fmtMoney(value)}
    </span>
  )
}

function ExportMenu({
  onExportPage,
  onExportAll,
}: {
  onExportPage: () => void
  onExportAll: () => void
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  const items = [
    { label: 'Export Current Page', onClick: onExportPage },
    { label: 'Export All', onClick: onExportAll },
  ]

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-3 text-sm font-medium text-white hover:bg-primary-hover"
      >
        <Download size={15} />
        Export
        <ChevronDown size={14} />
      </button>
      {open ? (
        <ul className="absolute right-0 z-40 mt-1.5 min-w-[180px] overflow-hidden rounded-md border border-line bg-card py-1 shadow-lg">
          {items.map((item) => (
            <li key={item.label}>
              <button
                type="button"
                onClick={() => {
                  item.onClick()
                  setOpen(false)
                }}
                className="w-full px-3 py-2 text-left text-sm text-ink hover:bg-page"
              >
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

/** One report page: parties with total / paid / pending, payments in a detail row. */
export function PaymentSummaryReportPage({
  title,
  partyFilterLabel,
  partyColumn,
  totalColumn,
  fileName,
  emptyTitle,
  load,
}: {
  title: string
  partyFilterLabel: string
  partyColumn: string
  totalColumn: string
  fileName: string
  emptyTitle: string
  load: (
    outletId: string,
    params: { search?: string; dateFrom: string; dateTo: string },
  ) => Promise<PaymentSummaryReport>
}) {
  const { encryptedOutletId, hasPermission } = useAuth()
  const canRead = hasPermission(INV_REPORT_PERMISSION)
  const [party, setParty] = useState('All')
  const [fromDate, setFromDate] = useState(defaultFromIso)
  const [toDate, setToDate] = useState(todayIso)
  const [applied, setApplied] = useState({
    party: 'All',
    fromDate: defaultFromIso(),
    toDate: todayIso(),
  })
  const [report, setReport] = useState<PaymentSummaryReport>({
    rows: [],
    totals: { total: '0', paid: '0', pending: '0' },
  })
  const [partyNames, setPartyNames] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())

  const fetchReport = useCallback(async () => {
    if (!encryptedOutletId || !canRead) return
    setLoading(true)
    try {
      const data = await load(encryptedOutletId, {
        search: applied.party === 'All' ? undefined : applied.party,
        dateFrom: applied.fromDate,
        dateTo: applied.toDate,
      })
      setReport(data)
      if (applied.party === 'All') {
        setPartyNames(data.rows.map((row) => row.party_name))
      }
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : `Unable to load ${title}`)
    } finally {
      setLoading(false)
    }
  }, [encryptedOutletId, canRead, applied, load, title])

  useEffect(() => {
    void fetchReport()
  }, [fetchReport])

  function handleSearch() {
    setApplied({ party, fromDate, toDate })
  }

  function handleClear() {
    setParty('All')
    setFromDate(defaultFromIso())
    setToDate(todayIso())
    setApplied({ party: 'All', fromDate: defaultFromIso(), toDate: todayIso() })
  }

  function toggle(name: string) {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })
  }

  function exportRows(suffix: 'page' | 'all') {
    const lines: (string | number)[][] = []
    for (const row of report.rows) {
      let balance = Number.parseFloat(row.total) || 0
      if (row.payments.length === 0) {
        lines.push(['', row.party_name, '', 0, balance])
      }
      for (const payment of row.payments) {
        balance -= Number.parseFloat(payment.amount) || 0
        lines.push([
          payment.date,
          row.party_name,
          payment.method,
          payment.amount,
          balance.toFixed(3),
        ])
      }
    }
    downloadCsv(
      `${fileName}-${suffix}-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Date', partyColumn, 'Payment Mode', 'Paid Amount (₹)', 'Balance (₹)'],
      lines,
    )
    showToast(`Exported ${lines.length} rows`)
  }

  const rangeLabel =
    applied.fromDate === applied.toDate
      ? applied.fromDate
      : `${applied.fromDate} → ${applied.toDate}`

  return (
    <InventoryPageShell activeItem="other-reports">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-ink">{title}</h1>
          <p className="mt-0.5 text-sm text-muted">{rangeLabel}</p>
        </div>
        <ExportMenu
          onExportPage={() => exportRows('page')}
          onExportAll={() => exportRows('all')}
        />
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-line bg-card p-2">
        <div className="min-w-[200px] flex-1">
          <SearchableSelect
            label=""
            value={party}
            options={['All', ...partyNames]}
            placeholder={`All ${partyFilterLabel.toLowerCase()}`}
            searchPlaceholder="Search"
            includePlaceholderOption={false}
            onChange={setParty}
          />
        </div>
        <div className="flex items-center gap-1.5">
          <input
            type="date"
            value={fromDate}
            max={toDate}
            aria-label="From date"
            onChange={(event) => setFromDate(event.target.value)}
            className={DATE_INPUT}
          />
          <span className="text-sm text-muted">to</span>
          <input
            type="date"
            value={toDate}
            min={fromDate}
            aria-label="To date"
            onChange={(event) => setToDate(event.target.value)}
            className={DATE_INPUT}
          />
        </div>
        <button
          type="button"
          onClick={handleSearch}
          className="h-9 rounded-md bg-ink px-4 text-sm font-medium text-card hover:opacity-90"
        >
          Apply
        </button>
        <button
          type="button"
          onClick={handleClear}
          className="inline-flex h-9 items-center gap-1 rounded-md px-2.5 text-sm font-medium text-muted hover:bg-page hover:text-ink"
        >
          <X size={14} />
          Reset
        </button>
      </div>

      {report.rows.length === 0 ? (
        loading ? (
          <p className="py-16 text-center text-sm text-muted">Loading report…</p>
        ) : (
          <ReportEmptyState title={emptyTitle} />
        )
      ) : (
        <div className="overflow-hidden rounded-lg border border-line bg-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-page text-xs uppercase tracking-wide text-muted">
                  <th className="w-10 px-3 py-2.5" />
                  <th className="px-2 py-2.5 font-semibold">{partyColumn}</th>
                  <th className="px-3 py-2.5 text-right font-semibold">
                    {totalColumn}
                  </th>
                  <th className="px-3 py-2.5 text-right font-semibold">
                    Paid (₹)
                  </th>
                  <th className="px-3 py-2.5 text-right font-semibold">
                    Progress
                  </th>
                  <th className="px-4 py-2.5 text-right font-semibold">Pending</th>
                </tr>
              </thead>
              <tbody>
                {report.rows.map((row) => {
                  const isOpen = expanded.has(row.party_name)
                  return (
                    <Fragment key={row.party_name}>
                      <tr
                        onClick={() => toggle(row.party_name)}
                        className={`cursor-pointer border-b border-line hover:bg-page/60 ${
                          isOpen ? 'bg-page/60' : ''
                        }`}
                      >
                        <td className="px-3 py-2.5">
                          <button
                            type="button"
                            aria-label={`${isOpen ? 'Hide' : 'Show'} payments of ${row.party_name}`}
                            data-tooltip={isOpen ? 'Hide payments' : 'Show payments'}
                            aria-expanded={isOpen}
                            onClick={(event) => {
                              event.stopPropagation()
                              toggle(row.party_name)
                            }}
                            className="inline-flex size-6 items-center justify-center rounded text-muted hover:bg-page"
                          >
                            {isOpen ? (
                              <ChevronDown size={14} />
                            ) : (
                              <ChevronRight size={14} />
                            )}
                          </button>
                        </td>
                        <td className="px-2 py-2.5 font-medium text-ink">
                          {row.party_name}
                          <span className="ml-2 text-xs font-normal text-muted">
                            {row.payments.length}{' '}
                            {row.payments.length === 1 ? 'payment' : 'payments'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-ink">
                          {fmtMoney(num(row.total))}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-ink">
                          {fmtMoney(num(row.paid))}
                        </td>
                        <td className="px-3 py-2.5">
                          <PaidBar total={num(row.total)} paid={num(row.paid)} />
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <PendingPill value={num(row.pending)} />
                        </td>
                      </tr>
                      {isOpen ? (
                        <tr className="border-b border-line bg-page/40">
                          <td />
                          <td colSpan={5} className="px-2 py-3 pr-4">
                            {row.payments.length === 0 ? (
                              <p className="text-xs text-muted">
                                No payments made yet.
                              </p>
                            ) : (
                              <table className="w-full max-w-xl text-xs">
                                <thead className="text-muted">
                                  <tr>
                                    <th className="py-1 text-left font-semibold">
                                      Date
                                    </th>
                                    <th className="py-1 text-left font-semibold">
                                      Mode
                                    </th>
                                    <th className="py-1 text-left font-semibold">
                                      Document
                                    </th>
                                    <th className="py-1 text-right font-semibold">
                                      Amount (₹)
                                    </th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {row.payments.map((payment, paymentIndex) => (
                                    <tr
                                      key={paymentIndex}
                                      className="border-t border-line"
                                    >
                                      <td className="py-1.5 text-ink">
                                        {payment.date}
                                      </td>
                                      <td className="py-1.5 text-ink">
                                        {payment.method}
                                      </td>
                                      <td className="py-1.5 text-muted">
                                        {payment.document_number || '-'}
                                      </td>
                                      <td className="py-1.5 text-right tabular-nums text-ink">
                                        {fmtMoney(num(payment.amount))}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            )}
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  )
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-line bg-page text-sm font-semibold text-ink">
                  <td />
                  <td className="px-2 py-2.5">
                    Total · {report.rows.length.toLocaleString('en-IN')}{' '}
                    {report.rows.length === 1 ? 'party' : 'parties'}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {fmtMoney(num(report.totals.total))}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {fmtMoney(num(report.totals.paid))}
                  </td>
                  <td />
                  <td className="px-4 py-2.5 text-right">
                    <PendingPill value={num(report.totals.pending)} />
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </InventoryPageShell>
  )
}
