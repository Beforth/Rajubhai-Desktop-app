import { Fragment, useEffect, useState } from 'react'
import { useAuth } from '../../auth/AuthContext'
import {
  LoadState,
  ReportFilterBar,
  ReportShell,
} from '../../components/reports/ReportShell'
import { reportSubtitle } from '../../components/reports/reportStyles'
import {
  fetchOrderSummaryApi,
  type OrderSummaryResult,
} from '../../services/reportService'
import { downloadCsv } from '../../utils/exportCsv'
import { todayIso } from '../../utils/reportDates'
import { showToast } from '../../utils/toast'

/** "₹ 2200.96" — the symbol, a space, plain two-decimal digits. */
function money(value: string | number): string {
  const n = Number(value)
  return Number.isFinite(n) ? `₹ ${n.toFixed(2)}` : String(value)
}

/** "2026-10-21" → "21-10-2026". */
function dmy(iso: string): string {
  const [y, m, d] = iso.split('-')
  return y && m && d ? `${d}-${m}-${y}` : iso
}

const CELL = 'border border-line px-3 py-3.5 text-sm text-ink'

function SectionTitle({ children }: { children: string }) {
  return <h2 className="mb-2 px-1 text-sm font-bold text-ink">{children}</h2>
}

/** Label on the left, value on the right, both in bordered cells. */
function PairTable({ rows }: { rows: Pair[] }) {
  return (
    <table className="w-full table-fixed border-collapse bg-card">
      <tbody>
        {rows.map((row) => (
          <tr key={row.label}>
            <td className={`${CELL} w-1/2 ${row.bold ? 'font-bold' : ''}`}>{row.label} :</td>
            <td className={`${CELL} text-right ${row.bold ? 'font-bold' : ''}`}>{row.value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

const HEAD = `${CELL} bg-page font-medium text-muted`

interface Pair {
  label: string
  value: string
  bold?: boolean
}

export default function ExecutiveSalesSummaryReport() {
  const { encryptedOutletId } = useAuth()
  const [from, setFrom] = useState(todayIso)
  const [to, setTo] = useState(todayIso)
  const [data, setData] = useState<OrderSummaryResult | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!encryptedOutletId || !from || !to) return
    let cancelled = false
    setLoading(true)
    setError('')
    fetchOrderSummaryApi(encryptedOutletId, { from, to })
      .then((result) => {
        if (!cancelled) setData(result)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setData(null)
        setError(err instanceof Error ? err.message : 'Could not load the report')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [encryptedOutletId, from, to])

  function setRange(nextFrom: string, nextTo: string) {
    setFrom(nextFrom)
    setTo(nextTo)
  }

  const invoiceRange =
    data && (data.success.invoice_from || data.success.invoice_to)
      ? `${data.success.invoice_from} - ${data.success.invoice_to}`
      : '-'

  const successRows: Pair[] = data
    ? [
        { label: 'Count', value: String(data.success.orders) },
        { label: 'Invoice Nos.', value: invoiceRange },
        ...data.success.lines.map((line) => ({
          label: line.label,
          value: money(line.amount),
          bold: line.label === 'Grand Total',
        })),
      ]
    : []
  const cancelledRows: Pair[] = data
    ? [
        { label: 'Count', value: String(data.cancelled.count) },
        { label: 'Amount', value: money(data.cancelled.amount) },
      ]
    : []
  const performanceRows: Pair[] = data
    ? [
        {
          label: 'Average Per Customer',
          value: money(data.performance.avg_per_customer),
        },
        { label: 'Average Per Bill', value: money(data.performance.avg_per_bill) },
        {
          label: 'Average Discount Per Order',
          value: money(data.performance.avg_discount_per_order),
        },
      ]
    : []

  function exportCsv() {
    if (!data) {
      showToast('Nothing to export')
      return
    }
    const rows = [
      ...successRows.map((r) => ['Success Orders', r.label, r.value]),
      ...cancelledRows.map((r) => ['Cancelled Orders', r.label, r.value]),
      ...performanceRows.map((r) => ['Performance Indicator', r.label, r.value]),
      ...data.order_types.flatMap((r) => [
        ['Order Type', `${r.type} - Count`, String(r.count)],
        ['Order Type', `${r.type} - Total`, r.total],
        ['Order Type', `${r.type} - Net Sales`, r.net],
      ]),
      ...data.payments.map((r) => ['Payment Mode', r.mode, r.total]),
      ...data.web_orders.map((r) => ['Web Orders', `${r.source} - ${r.orders} orders`, r.total]),
      ['Advance Orders', 'Count', String(data.advance.count)],
      ['Advance Orders', 'Advance Received Amount', data.advance.received],
      ['Advance Orders', 'Total', data.advance.total],
      ...data.online.rows.flatMap((r) => [
        ['Online Orders', `${r.source} - My Amount`, r.my_amount],
        ['Online Orders', `${r.source} - Total`, r.total],
        ['Online Orders', `${r.source} - Orders`, String(r.orders)],
      ]),
    ]
    downloadCsv(`executive-sales_${from}_${to}.csv`, ['Section', 'Label', 'Value'], rows)
  }

  return (
    <ReportShell title="Executive Sales Summary" subtitle={reportSubtitle(from, to, undefined, data?.window)}>
      <ReportFilterBar from={from} to={to} onRange={setRange} onExport={exportCsv} />

      {loading && !data ? (
        <LoadState loading error="" />
      ) : error ? (
        <LoadState loading={false} error={error} />
      ) : data ? (
        <>
          <div className="rounded-lg border border-primary/20 bg-primary/5 px-5 py-4 text-sm text-muted">
            Executive Sales Report : From {dmy(from)} to {dmy(to)}
          </div>

          <section>
            <SectionTitle>Success Orders</SectionTitle>
            <PairTable rows={successRows} />
          </section>

          <section>
            <SectionTitle>Cancelled Orders</SectionTitle>
            <PairTable rows={cancelledRows} />
          </section>

          <section>
            <SectionTitle>Performance Indicator</SectionTitle>
            <PairTable rows={performanceRows} />
          </section>

          <section>
            <SectionTitle>Order Type</SectionTitle>
            <table className="w-full table-fixed border-collapse bg-card">
              <thead>
                <tr>
                  <th className={HEAD} />
                  <th className={`${HEAD} w-1/5 text-right`}>Count</th>
                  <th className={`${HEAD} w-1/5 text-right`}>Total (₹)</th>
                  <th className={`${HEAD} w-1/5 text-right`}>Net Sales (₹)</th>
                </tr>
              </thead>
              <tbody>
                {data.order_types.length === 0 ? (
                  <tr>
                    <td colSpan={4} className={CELL}>
                      Records not available
                    </td>
                  </tr>
                ) : (
                  data.order_types.map((row) => (
                    <tr key={row.type}>
                      <td className={CELL}>{row.type}</td>
                      <td className={`${CELL} text-right`}>{row.count}</td>
                      <td className={`${CELL} text-right`}>{row.total}</td>
                      <td className={`${CELL} text-right`}>{row.net}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </section>

          <section>
            <SectionTitle>Payment Mode</SectionTitle>
            <table className="w-full table-fixed border-collapse bg-card">
              <thead>
                <tr>
                  <th className={HEAD} />
                  <th className={`${HEAD} w-1/3 text-right`}>Total (₹)</th>
                </tr>
              </thead>
              <tbody>
                {data.payments.length === 0 ? (
                  <tr>
                    <td colSpan={2} className={CELL}>
                      Records not available
                    </td>
                  </tr>
                ) : (
                  data.payments.map((row) => (
                    <tr key={row.mode}>
                      <td className={CELL}>{row.mode}</td>
                      <td className={`${CELL} text-right`}>{row.total}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </section>

          <section>
            <SectionTitle>Online Orders</SectionTitle>
            <table className="w-full table-fixed border-collapse bg-card">
              <thead>
                <tr>
                  <th className={`${HEAD} text-left`}>Payment Type</th>
                  <th className={`${HEAD} w-1/5 text-right`}>My Amount (₹)</th>
                  <th className={`${HEAD} w-1/5 text-right`}>Total (₹)</th>
                  <th className={`${HEAD} w-1/5 text-right`}>Orders</th>
                </tr>
              </thead>
              <tbody>
                {data.online.rows.length === 0 ? (
                  <tr>
                    <td colSpan={4} className={CELL}>
                      Records not available
                    </td>
                  </tr>
                ) : (
                  <>
                    {data.online.rows.map((row) => (
                      <Fragment key={row.source}>
                        <tr>
                          <td colSpan={4} className={`${CELL} font-bold`}>
                            {row.source}
                          </td>
                        </tr>
                        <tr>
                          <td className={CELL}>Online:</td>
                          <td className={`${CELL} text-right`}>{row.my_amount}</td>
                          <td className={`${CELL} text-right`}>{row.total}</td>
                          <td className={`${CELL} text-right`}>{row.orders}</td>
                        </tr>
                        <tr>
                          <td className={`${CELL} font-bold`}>Sub Total:</td>
                          <td className={`${CELL} text-right font-bold`}>{row.my_amount}</td>
                          <td className={`${CELL} text-right font-bold`}>{row.total}</td>
                          <td className={`${CELL} text-right font-bold`}>{row.orders}</td>
                        </tr>
                      </Fragment>
                    ))}
                    <tr className="bg-page">
                      <td className={`${CELL} font-bold`}>Total:</td>
                      <td className={`${CELL} text-right font-bold`}>{data.online.total.my_amount}</td>
                      <td className={`${CELL} text-right font-bold`}>{data.online.total.total}</td>
                      <td className={`${CELL} text-right font-bold`}>{data.online.total.orders}</td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          </section>

          <section>
            <SectionTitle>Web created orders [online orders]</SectionTitle>
            <table className="w-full table-fixed border-collapse bg-card">
              <thead>
                <tr>
                  <th className={`${HEAD} text-left`}>Order From</th>
                  <th className={`${HEAD} w-1/4 text-right`}>Total (₹)</th>
                  <th className={`${HEAD} w-1/4 text-right`}>Orders</th>
                </tr>
              </thead>
              <tbody>
                {data.web_orders.length === 0 ? (
                  <tr>
                    <td colSpan={3} className={CELL}>
                      Records not available
                    </td>
                  </tr>
                ) : (
                  data.web_orders.map((row) => (
                    <tr key={row.source}>
                      <td className={CELL}>{row.source}</td>
                      <td className={`${CELL} text-right`}>{row.total}</td>
                      <td className={`${CELL} text-right`}>{row.orders}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </section>

          <section>
            <SectionTitle>Advance Order Summary</SectionTitle>
            <PairTable
              rows={[
                { label: 'Count', value: String(data.advance.count) },
                { label: 'Completed', value: String(data.advance.completed) },
                { label: 'Advance Received Amount', value: money(data.advance.received) },
                { label: 'Total', value: money(data.advance.total) },
              ]}
            />
          </section>
        </>
      ) : null}
    </ReportShell>
  )
}
