import { useState, type ReactNode } from 'react'

import { showToast } from '../../utils/toast'
import {
  ArrowUpRight,
  Building2,
  Calendar,
  CreditCard,
  FileText,
  Globe2,
  HandCoins,
  Info,
  Landmark,
  Lock,
  QrCode,
  RefreshCw,
  TriangleAlert,
  Wallet,
} from 'lucide-react'
import {
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Bar,
  BarChart,
  CartesianGrid,
} from 'recharts'
import { FinancePageShell } from '../../components/layout/FinancePageShell'
import { useAuth } from '../../auth/AuthContext'
import { useFinanceQuery } from '../../hooks/useFinanceQuery'
import {
  getFinanceCashApi,
  getFinanceOnlineReconApi,
  getFinanceSummaryApi,
  getFinanceTrendsApi,
  presetRange,
  type FinanceKpi,
  type FinanceSummary,
} from '../../services/financeService'
import { formatINR, formatNumber } from '../../utils/format'

type FinanceTab = 'card-upi' | 'cash' | 'online-recon'

const DATE_OPTIONS = ['Today', 'Yesterday', 'Last 7 Days', 'This Month']

const TREND_SERIES = [
  { key: 'Cash', color: 'var(--color-success)' },
  { key: 'Online', color: 'var(--color-accent)' },
  { key: 'Other', color: 'var(--color-muted)' },
  { key: 'Card', color: 'var(--color-deep)' },
  { key: 'UPI', color: 'var(--color-primary)' },
  { key: 'Wallet', color: 'var(--color-danger)' },
  { key: 'Due', color: 'var(--color-secondary)' },
] as const

const SLICE_COLORS: Record<string, string> = {
  cash: 'var(--color-success)',
  online: 'var(--color-accent)',
  other: 'var(--color-muted)',
  card: 'var(--color-deep)',
  upi: 'var(--color-primary)',
  wallet: 'var(--color-danger)',
  due: 'var(--color-secondary)',
}

/** Shown (as dashes) while the first answer is on its way. */
const PLACEHOLDER_KPIS: FinanceKpi[] = [
  { id: 'total', label: 'Total', tone: 'total', amount: null, bills: null },
  { id: 'card-upi', label: 'Card/UPI', tone: 'card', amount: null, bills: null },
  { id: 'wallets', label: 'Wallets', tone: 'wallet', amount: null, bills: null },
  { id: 'cash', label: 'Cash', tone: 'cash', amount: null, bills: null },
  { id: 'online', label: 'Online', tone: 'online', amount: null, bills: null },
  { id: 'due', label: 'Due', tone: 'due', amount: null, bills: null },
  { id: 'others', label: 'Others', tone: 'other', amount: null, bills: null },
]

const NO_DEDUCTIONS: FinanceSummary['deductions'] = { charges: 0, tax: 0, discount: 0, tips: 0 }

const KPI_ICONS: Record<string, ReactNode> = {
  total: <FileText size={18} />,
  card: <CreditCard size={18} />,
  wallet: <Wallet size={18} />,
  cash: <HandCoins size={18} />,
  online: <Globe2 size={18} />,
  due: <HandCoins size={18} />,
  other: <Building2 size={18} />,
}

const KPI_TONES: Record<string, string> = {
  total: 'bg-primary/10 text-primary',
  card: 'bg-accent/15 text-accent',
  wallet: 'bg-secondary/40 text-deep',
  cash: 'bg-success/10 text-success',
  online: 'bg-accent/15 text-accent',
  due: 'bg-accent/15 text-accent',
  other: 'bg-page text-muted',
}

function DateSelect({
  value,
  onChange,
}: {
  value: string
  onChange: (value: string) => void
}) {
  return (
    <label className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line bg-card px-2.5 text-sm text-ink">
      <Calendar size={14} className="text-muted" />
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="cursor-pointer bg-transparent outline-none"
      >
        {DATE_OPTIONS.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </label>
  )
}

function InfoTip({ text }: { text: string }) {
  return (
    <span title={text} className="inline-flex text-muted">
      <Info size={13} />
    </span>
  )
}

function TrendTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean
  payload?: Array<{
    name?: string
    value?: number
    color?: string
  }>
  label?: string
}) {
  if (!active || !payload?.length) return null

  const sorted = [...payload].sort(
    (a, b) => Number(b.value ?? 0) - Number(a.value ?? 0),
  )

  return (
    <div className="min-w-[160px] rounded-lg border border-line bg-card px-3 py-2.5 shadow-lg">
      <p className="mb-2 text-xs font-semibold text-ink">{label}</p>
      <ul className="space-y-1.5">
        {sorted.map((entry) => (
          <li
            key={String(entry.name)}
            className="flex items-center justify-between gap-4 text-xs"
          >
            <span className="inline-flex items-center gap-1.5 text-muted">
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              {entry.name}
            </span>
            <span className="font-semibold tabular-nums text-ink">
              {formatINR(Number(entry.value ?? 0))}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function TrendLegend({
  payload,
}: {
  payload?: Array<{ value?: string; color?: string }>
}) {
  if (!payload?.length) return null

  return (
    <ul className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
      {payload.map((entry) => (
        <li
          key={String(entry.value)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted"
        >
          <span
            className="size-2.5 rounded-full"
            style={{ backgroundColor: entry.color }}
          />
          {entry.value}
        </li>
      ))}
    </ul>
  )
}

function UnlockCard({
  title,
  description,
}: {
  title: string
  description: string
}) {
  return (
    <div className="flex min-h-[180px] flex-1 flex-col items-start rounded-xl border border-line bg-card p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <span className="mb-3 inline-flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Lock size={18} />
      </span>
      <p className="text-sm font-bold text-ink">{title}</p>
      <p className="mt-1.5 flex-1 text-xs leading-relaxed text-muted">
        {description}
      </p>
      <button
        type="button"
        className="mt-4 inline-flex h-9 items-center rounded-md bg-primary px-3 text-sm font-semibold text-white hover:bg-primary-hover"
      >
        I&apos;m Interested
      </button>
    </div>
  )
}

export default function FinanceDashboard() {
  const { encryptedOutletId } = useAuth()
  const [range, setRange] = useState('Today')
  const [trendRange, setTrendRange] = useState('Last 6 Months')
  const [cardDate, setCardDate] = useState('Today')
  const [digitalDate, setDigitalDate] = useState('Today')
  const [cashDate, setCashDate] = useState('Today')
  const [reconDate, setReconDate] = useState('Today')
  const [activeTab, setActiveTab] = useState<FinanceTab>('card-upi')

  // Real numbers from the Finance API. The cash and online tabs load when opened.
  const summaryRange = presetRange(range)
  const cashRange = presetRange(cashDate)
  const reconRange = presetRange(reconDate)
  const trendMonths = trendRange === 'Last 6 Months' ? 6 : 12
  const summaryQ = useFinanceQuery(
    encryptedOutletId ? () => getFinanceSummaryApi(encryptedOutletId, summaryRange) : null,
    JSON.stringify([encryptedOutletId, summaryRange]),
  )
  const trendsQ = useFinanceQuery(
    encryptedOutletId ? () => getFinanceTrendsApi(encryptedOutletId, trendMonths) : null,
    JSON.stringify([encryptedOutletId, trendMonths]),
  )
  const cashQ = useFinanceQuery(
    encryptedOutletId && activeTab === 'cash' ? () => getFinanceCashApi(encryptedOutletId, cashRange) : null,
    JSON.stringify([encryptedOutletId, cashRange]),
  )
  const reconQ = useFinanceQuery(
    encryptedOutletId && activeTab === 'online-recon'
      ? () => getFinanceOnlineReconApi(encryptedOutletId, reconRange)
      : null,
    JSON.stringify([encryptedOutletId, reconRange]),
  )
  const kpis = summaryQ.data?.kpis ?? PLACEHOLDER_KPIS
  const distribution = (summaryQ.data?.distribution ?? []).map((slice) => ({
    ...slice,
    color: SLICE_COLORS[slice.key] ?? 'var(--color-muted)',
  }))
  const deductions = summaryQ.data?.deductions ?? NO_DEDUCTIONS
  const cash = cashQ.data
  const loadError = summaryQ.error ?? trendsQ.error ?? null

  function refreshAll() {
    summaryQ.reload()
    trendsQ.reload()
    cashQ.reload()
    reconQ.reload()
    showToast('Refreshing...')
  }


  return (
    <FinancePageShell activeItem="dashboard">

      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-ink">Dashboard</h1>
          <p className="mt-0.5 text-sm text-muted">
            Track your business financial performance in real-time.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs text-muted">Latest data retrieved just now</p>
          <button
            type="button"
            aria-label="Refresh"
            data-tooltip="Refresh"
            onClick={refreshAll}
            className="inline-flex size-9 items-center justify-center rounded-md border border-line bg-card text-ink hover:bg-page"
          >
            <RefreshCw size={15} />
          </button>
          <DateSelect value={range} onChange={setRange} />
        </div>
      </div>

      {loadError ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-card px-4 py-3 text-sm text-ink">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={refreshAll}
            className="inline-flex h-8 items-center rounded-md border border-line bg-card px-3 text-sm font-medium text-ink hover:bg-page"
          >
            Try again
          </button>
        </div>
      ) : null}

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi) => (
          <div
            key={kpi.id}
            className="rounded-xl border border-line bg-card p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
          >
            <div className="mb-3 flex items-start justify-between gap-2">
              <span
                className={`inline-flex size-9 items-center justify-center rounded-lg ${KPI_TONES[kpi.tone]}`}
              >
                {KPI_ICONS[kpi.tone]}
              </span>
              <InfoTip text={`${kpi.label} collection for selected period`} />
            </div>
            <p className="text-xs font-medium text-muted">{kpi.label}</p>
            {kpi.amount == null ? (
              <p className="mt-1 text-2xl font-bold text-muted">—</p>
            ) : (
              <p className="mt-1 flex flex-wrap items-baseline gap-1.5 text-2xl font-bold text-ink">
                {formatNumber(kpi.amount)}
                <ArrowUpRight size={16} className="text-success" />
                {kpi.bills != null ? (
                  <span className="text-xs font-medium text-muted">
                    ({kpi.bills} Bills)
                  </span>
                ) : null}
              </p>
            )}
          </div>
        ))}
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-line bg-card p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <h2 className="mb-3 text-sm font-bold text-ink">
            Payment Distribution
          </h2>
          <div className="h-[260px]">
            {distribution.length === 0 ? (
              <p className="flex h-full items-center justify-center text-sm text-muted">
                {summaryQ.loading ? 'Loading...' : 'No payments in this period.'}
              </p>
            ) : (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={distribution}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={60}
                  outerRadius={90}
                  paddingAngle={2}
                >
                  {distribution.map((slice) => (
                    <Cell key={slice.name} fill={slice.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value, _name, item) => {
                    const amount = (
                      item?.payload as { amount?: number } | undefined
                    )?.amount
                    return [
                      `${Number(value).toFixed(1)}%${amount != null ? ` · ${formatINR(amount)}` : ''}`,
                      String(item?.name ?? ''),
                    ]
                  }}
                />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
            )}
          </div>
          <div className="mt-2 space-y-1 text-xs text-muted">
            {distribution.map((slice) => (
              <div key={slice.name} className="flex justify-between gap-2">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: slice.color }}
                  />
                  {slice.name}
                </span>
                <span>
                  {slice.value.toFixed(1)}% · {formatINR(slice.amount)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-line bg-card p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-ink">
              Month Wise Payment Trends
            </h2>
            <select
              value={trendRange}
              onChange={(event) => setTrendRange(event.target.value)}
              className="h-8 rounded-md border border-line bg-card px-2.5 text-xs font-medium text-ink outline-none"
            >
              <option>Last 6 Months</option>
              <option>Last 12 Months</option>
            </select>
          </div>
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={trendsQ.data ?? []}
                margin={{ top: 8, right: 8, left: 4, bottom: 0 }}
              >
                <CartesianGrid
                  vertical={false}
                  strokeDasharray="4 6"
                  stroke="var(--color-line)"
                />
                <XAxis
                  dataKey="month"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11, fill: 'var(--color-muted)' }}
                  tickMargin={10}
                  tickFormatter={(value) =>
                    String(value).replace(/ 20/, ` '`)
                  }
                />
                <YAxis
                  width={44}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11, fill: 'var(--color-muted)' }}
                  tickFormatter={(value) => {
                    const n = Number(value)
                    if (n >= 100000) return `₹${(n / 100000).toFixed(1)}L`
                    if (n >= 1000) return `₹${(n / 1000).toFixed(0)}k`
                    return `₹${n}`
                  }}
                />
                <Tooltip
                  cursor={{
                    stroke: 'var(--color-muted)',
                    strokeWidth: 1,
                    strokeDasharray: '4 4',
                  }}
                  content={<TrendTooltip />}
                />
                <Legend content={<TrendLegend />} />
                {TREND_SERIES.map((series) => (
                  <Line
                    key={series.key}
                    type="monotone"
                    dataKey={series.key}
                    stroke={series.color}
                    strokeWidth={2.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    dot={{
                      r: 3.5,
                      fill: series.color,
                      strokeWidth: 0,
                    }}
                    activeDot={{
                      r: 5.5,
                      fill: series.color,
                      stroke: 'var(--color-card)',
                      strokeWidth: 2,
                    }}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="mb-4 rounded-xl border border-line bg-card p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <h2 className="mb-3 text-sm font-bold text-ink">Deductions & Tips</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: 'Charges', value: deductions.charges },
            { label: 'Tax', value: deductions.tax },
            { label: 'Discount', value: deductions.discount },
            { label: 'Tips', value: deductions.tips },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-lg border border-line bg-page/60 p-3"
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="inline-flex size-8 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <ReceiptIcon />
                </span>
                <InfoTip text={item.label} />
              </div>
              <p className="text-xs font-medium text-muted">{item.label}</p>
              <p className="mt-1 text-lg font-bold text-ink">
                {formatNumber(item.value)}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className="mb-3 border-b border-line">
        <div className="flex flex-wrap gap-1">
          {(
            [
              { id: 'card-upi', label: 'Card/UPI' },
              { id: 'cash', label: 'Cash' },
              { id: 'online-recon', label: 'Online Order Reconciliation' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`relative px-3 py-2.5 text-sm font-medium transition-colors ${
                activeTab === tab.id
                  ? 'text-primary after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-primary'
                  : 'text-muted hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === 'card-upi' ? (
        <div className="space-y-4">
          <section className="rounded-xl border border-line bg-card p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-ink">
                  Card & UPI Payouts
                </h2>
                <p className="mt-0.5 text-xs text-muted">
                  Total transactions processed through Card, Wallet, and any
                  custom payment types.
                </p>
              </div>
              <DateSelect value={cardDate} onChange={setCardDate} />
            </div>

            <div className="mb-5 flex flex-wrap items-stretch justify-center gap-3 lg:gap-4">
              <div className="flex w-full max-w-[220px] flex-col gap-3">
                <FlowCard
                  icon={<CreditCard size={18} />}
                  title="EDC Transaction Amount"
                  empty
                />
                <FlowCard
                  icon={<QrCode size={18} />}
                  title="UPI Transaction Amount"
                  empty
                />
              </div>
              <div className="hidden items-center text-muted lg:flex">→</div>
              <div className="flex w-full max-w-[220px] items-center">
                <FlowCard
                  icon={<HandCoins size={18} />}
                  title="Provider Charges"
                  empty
                />
              </div>
              <div className="hidden items-center text-muted lg:flex">→</div>
              <div className="flex w-full max-w-[220px] items-center">
                <FlowCard
                  icon={<Landmark size={18} />}
                  title="Aggregate Payout"
                  empty
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <UnlockCard
                title="Unlock insights with Swipe-machine integration"
                description="Integrate your swipe machine to see all your payouts in one place and get clearer, more accurate insights instantly."
              />
              <UnlockCard
                title="Unlock insights with Swipe-machine integration"
                description="Integrate your swipe machine to see all your payouts in one place and get clearer, more accurate insights instantly."
              />
            </div>
          </section>

          <section className="rounded-xl border border-line bg-card p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
            <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-ink">
                  More Digital Payments
                </h2>
                <p className="mt-0.5 text-xs text-muted">
                  Total sales from all other custom payment types created in
                  your outlet.
                </p>
              </div>
              <DateSelect value={digitalDate} onChange={setDigitalDate} />
            </div>
            <div className="flex min-h-[140px] flex-col items-center justify-center rounded-lg border border-dashed border-line bg-page/50 px-4 py-8 text-center">
              <FileText size={40} className="mb-2 text-muted/50" />
              <p className="text-sm font-semibold text-ink">
                No Digital Payment Transactions Found
              </p>
            </div>
          </section>
        </div>
      ) : null}

      {activeTab === 'cash' ? (
        <div className="space-y-4">
          <section className="rounded-xl border border-line bg-card p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-ink">Cash</h2>
                <p className="mt-0.5 text-xs text-muted">
                  Total cash transactions bifurcation as per your day end
                  records.
                </p>
              </div>
              <DateSelect value={cashDate} onChange={setCashDate} />
            </div>
            {cashQ.error ? (
              <p className="mb-3 text-sm text-ink">
                {cashQ.error}{' '}
                <button type="button" onClick={cashQ.reload} className="font-medium text-primary hover:underline">
                  Try again
                </button>
              </p>
            ) : null}

            <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <CashStatCard
                title="Opening Balance"
                value={cash?.openingCash ?? null}
                meta="Not recorded yet"
                tone="blue"
              />
              <CashStatCard
                title="Total Bills"
                value={cash?.cashBills.amount ?? null}
                meta={cash ? `${cash.cashBills.count} Transactions` : 'Loading...'}
                tone="blue"
              />
              <CashStatCard
                title="Closing Balance"
                value={cash?.closingCash ?? null}
                meta="Not recorded yet"
                tone="green"
              />
              <CashStatCard
                title="Net Cash In Hand"
                value={cash?.netCash ?? null}
                meta={
                  cash
                    ? `Bills - expenses (Rs. ${formatNumber(cash.cashExpenses)}) - withdrawals (Rs. ${formatNumber(cash.withdrawals)}) as of ${cash.asOf}`
                    : 'Loading...'
                }
                tone="danger"
                warn
              />
            </div>

            <h3 className="mb-3 text-sm font-bold text-ink">
              Weekly Cash Utilization Trend
            </h3>
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cash?.weekly ?? []}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--color-line)"
                  />
                  <XAxis dataKey="slot" tick={{ fontSize: 11 }} />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    tickFormatter={(value) =>
                      Number(value) >= 100000
                        ? `₹${(Number(value) / 100000).toFixed(0)}L`
                        : `₹${(Number(value) / 1000).toFixed(0)}k`
                    }
                  />
                  <Tooltip formatter={(value) => formatINR(Number(value))} />
                  <Legend />
                  <Bar
                    dataKey="lastWeek"
                    name="Last Week"
                    fill="var(--color-line)"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="currentWeek"
                    name="Current Week"
                    fill="var(--color-accent)"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      ) : null}

      {activeTab === 'online-recon' ? (
        <section className="rounded-xl border border-line bg-card p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-ink">
                Online Order Reconciliation
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                Online order reconciliation for all integrated Zomato and Swiggy
                outlets.
              </p>
            </div>
            <DateSelect value={reconDate} onChange={setReconDate} />
          </div>

          <div className="space-y-3">
            {reconQ.error ? (
              <p className="text-sm text-ink">
                {reconQ.error}{' '}
                <button type="button" onClick={reconQ.reload} className="font-medium text-primary hover:underline">
                  Try again
                </button>
              </p>
            ) : reconQ.loading && !reconQ.data ? (
              <p className="text-sm text-muted">Loading...</p>
            ) : (reconQ.data ?? []).length === 0 ? (
              <p className="text-sm text-muted">No Zomato or Swiggy orders in this period.</p>
            ) : (
              (reconQ.data ?? []).map((platform) => (
                <div
                  key={platform.id}
                  className="flex flex-wrap items-center gap-4 rounded-xl border border-line bg-page/40 px-4 py-3"
                >
                  <div className="min-w-[110px]">
                    <p className="text-sm font-bold text-ink">{platform.name}</p>
                    <p className="text-xs text-muted">{platform.outlets} Outlets</p>
                  </div>
                  <p className="text-sm text-ink">
                    Total Orders: <span className="font-semibold">{platform.orders}</span>
                  </p>
                  <p className="text-sm font-semibold text-ink">{formatINR(platform.amount)}</p>
                  <p className="min-w-0 flex-1 text-xs text-muted">
                    Accepted orders and their value. Platform payouts and settlement details are not
                    connected yet.
                  </p>
                </div>
              ))
            )}
          </div>
        </section>
      ) : null}
    </FinancePageShell>
  )
}

function ReceiptIcon() {
  return <FileText size={15} />
}

function FlowCard({
  icon,
  title,
  empty,
}: {
  icon: ReactNode
  title: string
  empty?: boolean
}) {
  return (
    <div className="w-full rounded-xl border border-line bg-card p-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <div className="mb-2 flex items-start justify-between gap-2">
        <span className="inline-flex size-8 items-center justify-center rounded-md bg-accent/15 text-accent">
          {icon}
        </span>
        <InfoTip text={title} />
      </div>
      <p className="text-xs font-semibold text-ink">{title}</p>
      <p className="mt-2 text-lg font-bold text-muted">—</p>
      {empty ? (
        <p className="mt-1 text-[11px] text-muted">No Transaction Found.</p>
      ) : null}
    </div>
  )
}

function CashStatCard({
  title,
  value,
  meta,
  tone,
  warn,
}: {
  title: string
  value: number | null
  meta: string
  tone: 'blue' | 'green' | 'danger'
  warn?: boolean
}) {
  const toneClass =
    tone === 'green'
      ? 'bg-success/10 text-success'
      : tone === 'danger'
        ? 'bg-primary/10 text-primary'
        : 'bg-accent/15 text-accent'

  return (
    <div className="rounded-xl border border-line bg-card p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <div className="mb-2 flex items-start justify-between gap-2">
        <span
          className={`inline-flex size-9 items-center justify-center rounded-lg ${toneClass}`}
        >
          {warn ? <TriangleAlert size={16} /> : <FileText size={16} />}
        </span>
        <InfoTip text={title} />
      </div>
      <p className="text-xs font-medium text-muted">{title}</p>
      <p className="mt-1 text-lg font-bold text-ink">
        {value == null ? '—' : `Rs. ${formatNumber(value)}`}
      </p>
      <p className="mt-1 text-[11px] text-muted">{meta}</p>
    </div>
  )
}
