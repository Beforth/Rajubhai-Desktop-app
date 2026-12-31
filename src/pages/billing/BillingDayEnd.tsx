import { useCallback, useEffect, useMemo, useState } from 'react'

import { showToast } from '../../utils/toast'
import { downloadCsv } from '../../utils/exportCsv'
import { useNavigate } from 'react-router-dom'
import { Download, FileText, Search, Sun } from 'lucide-react'
import { BillingHeader } from '../../components/billing/BillingHeader'
import { ExportExcelMenu } from '../../components/all-orders/ExportExcelMenu'
import type { DayEndSummaryRow } from '../../mocks/dayEndSummaryData'
import { formatNumber } from '../../utils/format'
import {
  closeDayApi,
  downloadDayEndReportApi,
  listDayEndClosuresApi,
  liveOrdersApi,
  toDayEndSummaryRow,
} from '../../services/orderService'
import { DayEndSummaryModal } from '../../components/reports/DayEndSummaryModal'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { useAuth } from '../../auth/AuthContext'
import { useNewOrder } from '../../state/useNewOrder'

const PAGE_SIZE = 15

/** What is still open, shown before closing the day. */
interface LiveBoardsPreview {
  running: number
  kitchen: number
  tables: number
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

export default function BillingDayEnd() {
  const navigate = useNavigate()
  const { startNewOrder } = useNewOrder()
  const { encryptedOutletId } = useAuth()
  const [billNo, setBillNo] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [appliedStart, setAppliedStart] = useState('')
  const [appliedEnd, setAppliedEnd] = useState('')
  const [ignoreDates, setIgnoreDates] = useState(false)
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState<DayEndSummaryRow[]>([])
  const [viewRow, setViewRow] = useState<DayEndSummaryRow | null>(null)
  const [closing, setClosing] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [preview, setPreview] = useState<LiveBoardsPreview | null>(null)

  const loadRows = useCallback(() => {
    if (!encryptedOutletId) return
    listDayEndClosuresApi(encryptedOutletId)
      .then((dtos) => setRows(dtos.map(toDayEndSummaryRow)))
      .catch(() => setRows([]))
  }, [encryptedOutletId])

  useEffect(() => loadRows(), [loadRows])

  const filtered = useMemo(() => {
    if (ignoreDates) return rows
    return rows.filter(
      (row) =>
        (!appliedStart || row.dateKey >= appliedStart) &&
        (!appliedEnd || row.dateKey <= appliedEnd),
    )
  }, [appliedEnd, appliedStart, ignoreDates, rows])

  const totalRecords = filtered.length
  const totalPages = Math.max(1, Math.ceil(totalRecords / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pageRows = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  )
  const fromRecord = totalRecords === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1
  const toRecord = Math.min(safePage * PAGE_SIZE, totalRecords)

  function handleSearch() {
    setAppliedStart(startDate)
    setAppliedEnd(endDate)
    setIgnoreDates(false)
    setPage(1)
  }

  function handleShowAll() {
    setStartDate('')
    setEndDate('')
    setAppliedStart('')
    setAppliedEnd('')
    setIgnoreDates(true)
    setPage(1)
    showToast('Filters cleared')
  }

  function openCloseDay() {
    if (!encryptedOutletId) {
      showToast('No outlet selected')
      return
    }
    setPreview(null)
    setConfirmOpen(true)
    liveOrdersApi(encryptedOutletId)
      .then((dto) =>
        setPreview({
          running: dto.running.totalOrders,
          kitchen: dto.pending.totalOrders,
          tables: dto.tables.activeTables,
        }),
      )
      .catch(() => setPreview(null))
  }

  async function handleCloseDay() {
    if (!encryptedOutletId) return
    setClosing(true)
    try {
      const result = await closeDayApi(encryptedOutletId)
      showToast(
        `Day closed · ${new Date(result.closed_at).toLocaleString()}`,
      )
      setConfirmOpen(false)
      loadRows()
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Failed to close the day',
      )
    } finally {
      setClosing(false)
    }
  }

  async function handleDownloadReport(row: DayEndSummaryRow) {
    if (!encryptedOutletId) return
    try {
      await downloadDayEndReportApi(encryptedOutletId, row.id, row.dateKey)
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Failed to download the report',
      )
    }
  }

  function exportRows(rowsToExport: readonly DayEndSummaryRow[], suffix: string) {
    downloadCsv(
      `billing-day-end-${suffix}-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Date', 'Orders', 'Total'],
      rowsToExport.map((row) => [
        row.createdDate,
        row.orders,
        row.total,
      ]),
    )
    showToast(`Exported ${rowsToExport.length} rows`)
  }

  function handleExport() {
    const header = 'Date,Orders,Total'
    const lines = [
      header,
      ...filtered.map(
        (r) => `${r.createdDate},${r.orders},${r.total}`,
      ),
    ]
    const blob = new Blob([lines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'day-end-summary.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-page">
      <BillingHeader
        billNo={billNo}
        onBillNoChange={setBillNo}
        onNewOrder={() => startNewOrder()}
        onViewKot={() => navigate('/billing?kot=1')}
      />


      <main className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-lg font-bold text-ink">Day End Summary</h1>
          <div className="flex items-center gap-2">
            <ExportExcelMenu
              onExportPage={() => exportRows(pageRows, 'page')}
              onExportAll={() => exportRows(filtered, 'all')}
            />
            <button
              type="button"
              onClick={openCloseDay}
              disabled={closing}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-primary bg-primary px-3 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
            >
              <Sun size={14} className="text-white" />
              {closing ? 'Closing…' : 'Close Day'}
            </button>
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-card px-3 text-sm font-medium text-ink hover:bg-page"
            >
              <Download size={14} className="text-muted" />
              Export CSV
            </button>
          </div>
        </div>

        <div className="mb-4 rounded-xl border border-line bg-card p-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-xs text-muted">
              Start Date
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="h-9 rounded-lg border border-line bg-page px-2 text-sm text-ink outline-none focus:border-primary"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted">
              End Date
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="h-9 rounded-lg border border-line bg-page px-2 text-sm text-ink outline-none focus:border-primary"
              />
            </label>
            <button
              type="button"
              onClick={handleSearch}
              className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover"
            >
              <Search size={14} className="mr-1.5" />
              Search
            </button>
            <button
              type="button"
              onClick={handleShowAll}
              className="inline-flex h-9 items-center rounded-lg border border-line bg-card px-4 text-sm font-medium text-ink hover:bg-page"
            >
              Clear Filter
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-line bg-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[500px] border-collapse text-sm">
              <thead>
                <tr className="bg-page/60">
                  <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-muted">
                    Date
                  </th>
                  <th className="px-4 py-2.5 text-center text-[11px] font-bold uppercase tracking-wider text-muted">
                    Orders
                  </th>
                  <th className="px-4 py-2.5 text-right text-[11px] font-bold uppercase tracking-wider text-muted">
                    Total
                  </th>
                  <th className="px-4 py-2.5 text-center text-[11px] font-bold uppercase tracking-wider text-muted">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {pageRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-12 text-center text-sm text-muted"
                    >
                      No day end records found for the selected dates.
                    </td>
                  </tr>
                ) : (
                  pageRows.map((row) => (
                    <tr key={row.id} className="hover:bg-page/40">
                      <td className="px-4 py-2.5 font-medium text-ink">
                        {row.createdDate}
                      </td>
                      <td className="px-4 py-2.5 text-center tabular-nums text-ink">
                        {formatNumber(row.orders)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-accent">
                        ₹{formatNumber(row.total)}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewRow(row)}
                            className="inline-flex size-7 items-center justify-center rounded-lg text-muted hover:bg-page hover:text-ink"
                            aria-label="View summary"
                            data-tooltip="View summary"
                          >
                            <FileText size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadReport(row)}
                            className="inline-flex size-7 items-center justify-center rounded-lg text-muted hover:bg-page hover:text-ink"
                            aria-label="Download Excel report"
                            data-tooltip="Download Excel report"
                          >
                            <Download size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {totalRecords > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-2.5">
              <span className="text-xs text-muted">
                Showing {fromRecord} to {toRecord} of {totalRecords} records
              </span>
              <div className="flex items-center gap-1">
                {Array.from(
                  { length: Math.min(totalPages, 3) },
                  (_, i) => i + 1,
                )
                  .filter((n) => {
                    if (totalPages <= 3) return true
                    if (safePage <= 2) return n <= 3
                    if (safePage >= totalPages - 1) return n >= totalPages - 2
                    return Math.abs(n - safePage) <= 1
                  })
                  .map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setPage(n)}
                      className={`h-8 min-w-[32px] rounded-lg px-2 text-xs font-medium ${
                        n === safePage
                          ? 'bg-primary text-white'
                          : 'border border-line bg-card text-ink hover:bg-page'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="h-8 rounded-lg border border-line bg-card px-3 text-xs font-medium text-ink hover:bg-page disabled:opacity-40"
                >
                  Next
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage(totalPages)}
                  className="h-8 rounded-lg border border-line bg-card px-3 text-xs font-medium text-ink hover:bg-page disabled:opacity-40"
                >
                  Last
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </main>

      <ConfirmDialog
        open={confirmOpen}
        title="Close the day?"
        message="Day End saves the day's summary. KOT numbers and Live Orders start again by themselves at your outlet's Closing Hours."
        consequences={
          preview
            ? [
                `Bills waiting for payment: ${plural(preview.running, 'unpaid order')}`,
                `Food in the kitchen: ${plural(preview.kitchen, 'open ticket')}`,
                `Tables in use: ${plural(preview.tables, 'running table')}`,
              ]
            : ['Checking Live Orders…']
        }
        note="Unpaid bills and tables stay open. Only unpaid ones from before yesterday leave Live Orders; they stay in All Orders, Due Payments and the KOT register."
        confirmLabel="Close Day"
        tone="primary"
        loading={closing}
        onConfirm={handleCloseDay}
        onClose={() => setConfirmOpen(false)}
      />

      <DayEndSummaryModal
        open={Boolean(viewRow)}
        row={viewRow}
        outletId={encryptedOutletId ?? ''}
        onClose={() => setViewRow(null)}
      />
    </div>
  )
}
