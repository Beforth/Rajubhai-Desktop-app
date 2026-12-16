import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { showToast } from '../../utils/toast'
import { FileText, Plus, X } from 'lucide-react'
import { ReportsPageShell } from '../../components/layout/ReportsPageShell'
import { Pagination } from '../../components/common/Pagination'
import {
  OutlineButton,
  PrimaryButton,
  RowActionButton,
} from '../../components/menu/MenuActionButtons'
import { useAuth } from '../../auth/AuthContext'
import { useFinanceQuery } from '../../hooks/useFinanceQuery'
import { formatOrderListTimestamp } from '../../services/orderService'
import {
  WALLET_METHODS,
  adjustWalletApi,
  createWalletApi,
  getWalletApi,
  listWalletsApi,
  topUpWalletApi,
  type AdjustKind,
  type LedgerLine,
  type WalletMethod,
  type WalletRow,
} from '../../services/walletService'
import { brand } from '../../theme/brand'

const PAGE_SIZE = 20

const inputClass =
  'mt-1 block h-9 w-full rounded-md border border-line bg-card px-2.5 text-sm text-ink outline-none focus:border-primary'

const KIND_LABELS: Record<LedgerLine['kind'], string> = {
  topup: 'Top up',
  refund: 'Refund',
  adjustment: 'Correction',
}

function formatAmount(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong.'
}

/** A centred dialog over the page. Closes on Escape or a click on the backdrop. */
function Dialog({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
}) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`max-h-[90vh] w-full overflow-y-auto rounded-xl border border-line bg-card shadow-xl ${
          wide ? 'max-w-3xl' : 'max-w-md'
        }`}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <h2 className="text-base font-bold text-ink">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            data-tooltip="Close"
            className="inline-flex size-8 items-center justify-center rounded-md text-muted hover:bg-page hover:text-ink"
          >
            <X size={16} />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-xs text-muted">
      {label}
      {children}
    </label>
  )
}

function MethodSelect({
  value,
  onChange,
}: {
  value: WalletMethod
  onChange: (value: WalletMethod) => void
}) {
  return (
    <select
      value={value}
      onChange={(event) => onChange(event.target.value as WalletMethod)}
      className={inputClass}
    >
      {WALLET_METHODS.map((method) => (
        <option key={method.value} value={method.value}>
          {method.label}
        </option>
      ))}
    </select>
  )
}

function NewWalletDialog({
  outletId,
  onClose,
  onCreated,
}: {
  outletId: string
  onClose: () => void
  onCreated: () => void
}) {
  const [mobile, setMobile] = useState('')
  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<WalletMethod>('cash')
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    try {
      await createWalletApi(outletId, { mobileNo: mobile, name, amount, method })
      showToast('Wallet created')
      onCreated()
      onClose()
    } catch (error) {
      showToast(errorText(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog title="New Wallet" onClose={onClose}>
      <form onSubmit={(event) => void submit(event)} className="space-y-3">
        <Field label="Customer Mobile No. *">
          <input
            type="tel"
            value={mobile}
            maxLength={14}
            onChange={(event) => setMobile(event.target.value)}
            className={inputClass}
            autoFocus
            required
          />
        </Field>
        <Field label="Customer Name">
          <input
            type="text"
            value={name}
            maxLength={120}
            onChange={(event) => setName(event.target.value)}
            className={inputClass}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={`Opening Amount (${brand.currency})`}>
            <input
              type="number"
              min="0"
              step="0.01"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              className={inputClass}
              placeholder="Optional"
            />
          </Field>
          <Field label="Paid By">
            <MethodSelect value={method} onChange={setMethod} />
          </Field>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <OutlineButton variant="gray" onClick={onClose}>
            Cancel
          </OutlineButton>
          <PrimaryButton type="submit" disabled={saving}>
            {saving ? 'Creating...' : 'Create Wallet'}
          </PrimaryButton>
        </div>
      </form>
    </Dialog>
  )
}

function LedgerTable({ lines }: { lines: LedgerLine[] }) {
  if (lines.length === 0) {
    return <p className="py-6 text-center text-sm text-muted">No transactions yet.</p>
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-line">
      <table className="w-full min-w-[560px] text-left text-sm">
        <thead className="border-b border-line bg-page text-xs font-semibold text-muted">
          <tr>
            <th className="px-3 py-2">Date</th>
            <th className="px-3 py-2">Type</th>
            <th className="px-3 py-2 text-right">Amount</th>
            <th className="px-3 py-2 text-right">Balance</th>
            <th className="px-3 py-2">Note</th>
            <th className="px-3 py-2">By</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line) => (
            <tr key={line.id} className="border-b border-line last:border-0">
              <td className="whitespace-nowrap px-3 py-2 text-muted">
                {formatOrderListTimestamp(line.createdAt)}
              </td>
              <td className="px-3 py-2 text-ink">
                {KIND_LABELS[line.kind]}
                {line.method ? <span className="text-muted"> ({line.method})</span> : null}
              </td>
              <td
                className={`px-3 py-2 text-right font-medium tabular-nums ${
                  line.amount < 0 ? 'text-accent' : 'text-success'
                }`}
              >
                {line.amount > 0 ? '+' : ''}
                {formatAmount(line.amount)}
              </td>
              <td className="px-3 py-2 text-right tabular-nums text-ink">
                {formatAmount(line.balanceAfter)}
              </td>
              <td className="px-3 py-2 text-ink">{line.note || '—'}</td>
              <td className="px-3 py-2 text-muted">{line.createdBy || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function WalletDetailsDialog({
  outletId,
  wallet,
  onClose,
  onChanged,
}: {
  outletId: string
  wallet: WalletRow
  onClose: () => void
  onChanged: () => void
}) {
  const detail = useFinanceQuery(() => getWalletApi(outletId, wallet.id), `${outletId}:${wallet.id}`)
  const [mode, setMode] = useState<'topup' | 'adjust' | null>(null)
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<WalletMethod>('cash')
  const [kind, setKind] = useState<AdjustKind>('refund')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  const current = detail.data ?? wallet

  function open(next: 'topup' | 'adjust') {
    setMode(next)
    setAmount('')
    setNote('')
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving || !mode) return
    setSaving(true)
    try {
      if (mode === 'topup') {
        await topUpWalletApi(outletId, wallet.id, { amount, method, note })
        showToast('Wallet topped up')
      } else {
        await adjustWalletApi(outletId, wallet.id, { kind, amount, note, method })
        showToast(kind === 'refund' ? 'Refund recorded' : 'Correction recorded')
      }
      setMode(null)
      detail.reload()
      onChanged()
    } catch (error) {
      showToast(errorText(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog title={`Wallet ${wallet.mobileNo}`} onClose={onClose} wide>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs text-muted">{wallet.name || 'No name saved'}</p>
          <p className="text-2xl font-bold tabular-nums text-ink">
            {brand.currency} {formatAmount(current.remaining)}
          </p>
          <p className="text-xs text-muted">Remaining balance</p>
        </div>
        <div className="flex gap-2">
          <PrimaryButton onClick={() => open('topup')}>Top Up</PrimaryButton>
          <OutlineButton onClick={() => open('adjust')}>Refund / Correct</OutlineButton>
        </div>
      </div>

      {mode ? (
        <form
          onSubmit={(event) => void submit(event)}
          className="mb-4 grid gap-3 rounded-lg border border-line bg-page/60 p-4 sm:grid-cols-2"
        >
          {mode === 'adjust' ? (
            <Field label="What are you doing?">
              <select
                value={kind}
                onChange={(event) => setKind(event.target.value as AdjustKind)}
                className={inputClass}
              >
                <option value="refund">Refund money to the customer</option>
                <option value="add">Correction: add to the balance</option>
                <option value="remove">Correction: take off the balance</option>
              </select>
            </Field>
          ) : null}
          <Field label={`Amount (${brand.currency}) *`}>
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              className={inputClass}
              autoFocus
              required
            />
          </Field>
          {mode === 'topup' || kind === 'refund' ? (
            <Field label={mode === 'topup' ? 'Paid By' : 'Returned By'}>
              <MethodSelect value={method} onChange={setMethod} />
            </Field>
          ) : null}
          <Field label={mode === 'adjust' ? 'Reason *' : 'Note'}>
            <input
              type="text"
              value={note}
              maxLength={255}
              onChange={(event) => setNote(event.target.value)}
              className={inputClass}
              required={mode === 'adjust'}
            />
          </Field>
          <div className="flex items-end justify-end gap-2 sm:col-span-2">
            <OutlineButton variant="gray" onClick={() => setMode(null)}>
              Cancel
            </OutlineButton>
            <PrimaryButton type="submit" disabled={saving}>
              {saving ? 'Saving...' : mode === 'topup' ? 'Add Money' : 'Save'}
            </PrimaryButton>
          </div>
        </form>
      ) : null}

      {detail.error ? (
        <p className="py-6 text-center text-sm text-ink">
          {detail.error}{' '}
          <button type="button" onClick={detail.reload} className="font-medium text-primary hover:underline">
            Try again
          </button>
        </p>
      ) : detail.loading && !detail.data ? (
        <p className="py-6 text-center text-sm text-muted">Loading...</p>
      ) : (
        <>
          <LedgerTable lines={detail.data?.transactions ?? []} />
          {detail.data?.truncated ? (
            <p className="mt-2 text-xs text-muted">Showing the latest transactions only.</p>
          ) : null}
        </>
      )}
    </Dialog>
  )
}

export default function VirtualWallet() {
  const { encryptedOutletId } = useAuth()
  const [mobileNo, setMobileNo] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [applied, setApplied] = useState({ mobile: '', from: '', to: '' })
  const [page, setPage] = useState(1)
  const [creating, setCreating] = useState(false)
  const [viewing, setViewing] = useState<WalletRow | null>(null)

  const list = useFinanceQuery(
    encryptedOutletId
      ? () =>
          listWalletsApi(encryptedOutletId, {
            mobile: applied.mobile,
            from: applied.from,
            to: applied.to,
            page,
            pageSize: PAGE_SIZE,
          })
      : null,
    JSON.stringify([encryptedOutletId, applied, page]),
  )
  const rows = useMemo(() => list.data?.rows ?? [], [list.data])
  const remainingTotal = list.data?.totals.remaining ?? 0

  function handleSearch() {
    setApplied({ mobile: mobileNo, from: startDate, to: endDate })
    setPage(1)
  }

  function handleShowAll() {
    setMobileNo('')
    setStartDate('')
    setEndDate('')
    setApplied({ mobile: '', from: '', to: '' })
    setPage(1)
  }

  return (
    <ReportsPageShell
      title="Virtual Wallet"
      activeItem="acct-virtual-wallet"
      actions={
        <PrimaryButton onClick={() => setCreating(true)}>
          <span className="inline-flex items-center gap-1.5">
            <Plus size={15} />
            New Wallet
          </span>
        </PrimaryButton>
      }
    >
      <div className="mb-4 flex flex-wrap items-end gap-3 rounded-xl border border-line bg-card p-4">
        <label className="min-w-[180px] flex-1 text-xs text-muted sm:max-w-[220px]">
          Customer Mobile No.
          <input
            type="text"
            value={mobileNo}
            onChange={(event) => setMobileNo(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') handleSearch()
            }}
            className={inputClass}
          />
        </label>
        <label className="text-xs text-muted">
          Start Date
          <input
            type="date"
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
            className={`${inputClass} min-w-[150px]`}
          />
        </label>
        <label className="text-xs text-muted">
          End Date
          <input
            type="date"
            value={endDate}
            onChange={(event) => setEndDate(event.target.value)}
            className={`${inputClass} min-w-[150px]`}
          />
        </label>
        <PrimaryButton onClick={handleSearch}>Search</PrimaryButton>
        <OutlineButton onClick={handleShowAll}>Clear Filter</OutlineButton>
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-line bg-primary/5 text-sm font-semibold text-ink">
              <tr>
                <th className="px-4 py-3">Mobile No.</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3 text-center">
                  Remaining Amount ({brand.currency}) ({formatAmount(remainingTotal)})
                </th>
                <th className="px-4 py-3 text-center">Created</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {list.error ? (
                <tr>
                  <td colSpan={5} className="px-4 py-16 text-center text-sm text-ink">
                    {list.error}{' '}
                    <button
                      type="button"
                      onClick={list.reload}
                      className="font-medium text-primary hover:underline"
                    >
                      Try again
                    </button>
                  </td>
                </tr>
              ) : list.loading && !list.data ? (
                <tr>
                  <td colSpan={5} className="px-4 py-16 text-center text-sm text-muted">
                    Loading wallets...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-16 text-center text-sm text-muted">
                    No wallet records found.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.id} className="border-b border-line last:border-0 hover:bg-page/50">
                    <td className="px-4 py-3 text-ink">{row.mobileNo}</td>
                    <td className="px-4 py-3 text-ink">{row.name || '—'}</td>
                    <td className="px-4 py-3 text-center tabular-nums text-ink">
                      {formatAmount(row.remaining)}
                    </td>
                    <td className="px-4 py-3 text-center text-ink">
                      {formatOrderListTimestamp(row.created)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end">
                        <RowActionButton boxed label="View details" onClick={() => setViewing(row)}>
                          <FileText size={15} strokeWidth={1.75} />
                        </RowActionButton>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="border-t border-line bg-page/60 px-4 py-3">
          <p className="text-sm text-muted">
            {rows.length === 0
              ? 'Showing 0 records'
              : `Showing ${(page - 1) * PAGE_SIZE + 1} to ${(page - 1) * PAGE_SIZE + rows.length} of ${
                  list.data?.count ?? rows.length
                } records`}
          </p>
        </div>
      </div>

      <Pagination page={page} pageSize={PAGE_SIZE} total={list.data?.count ?? 0} onPageChange={setPage} />

      {creating && encryptedOutletId ? (
        <NewWalletDialog
          outletId={encryptedOutletId}
          onClose={() => setCreating(false)}
          onCreated={list.reload}
        />
      ) : null}
      {viewing && encryptedOutletId ? (
        <WalletDetailsDialog
          outletId={encryptedOutletId}
          wallet={viewing}
          onClose={() => setViewing(null)}
          onChanged={list.reload}
        />
      ) : null}
    </ReportsPageShell>
  )
}
