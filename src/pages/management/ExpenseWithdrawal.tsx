import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowDownToLine, Receipt, Wallet, type LucideIcon } from 'lucide-react'

import { ReportsPageShell } from '../../components/layout/ReportsPageShell'
import { TitleListing } from '../../components/accounting/TitleListing'
import { TitleMaster } from '../../components/accounting/TitleMaster'

type Section = 'expense' | 'withdrawal' | 'cash-topup'
type View = 'listing' | 'master'

const SECTIONS: Array<{ id: Section; label: string; icon: LucideIcon; hint: string }> = [
  { id: 'expense', label: 'Expenses', icon: Receipt, hint: 'Money spent on running the outlet' },
  { id: 'withdrawal', label: 'Withdrawals', icon: ArrowDownToLine, hint: 'Cash taken out of the till' },
  { id: 'cash-topup', label: 'Cash Top-Up', icon: Wallet, hint: 'Cash added to the till' },
]

const VIEWS: Array<{ id: View; label: string }> = [
  { id: 'listing', label: 'Listing' },
  { id: 'master', label: 'Master' },
]

export default function ExpenseWithdrawal() {
  const navigate = useNavigate()
  const [section, setSection] = useState<Section>('expense')
  const [view, setView] = useState<View>('listing')
  const current = SECTIONS.find((item) => item.id === section)!

  return (
    <ReportsPageShell
      title="Expense Management"
      activeItem="acct-expense-withdrawal"
    >
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {SECTIONS.map((item) => {
          const Icon = item.icon
          const active = section === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              aria-pressed={active}
              className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                active
                  ? 'border-primary bg-primary/5'
                  : 'border-line bg-card hover:bg-page'
              }`}
            >
              <span
                className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${
                  active ? 'bg-primary text-white' : 'bg-page text-muted'
                }`}
              >
                <Icon size={18} />
              </span>
              <span className="min-w-0">
                <span className={`block text-sm font-semibold ${active ? 'text-primary' : 'text-ink'}`}>
                  {item.label}
                </span>
                <span className="block truncate text-xs text-muted">{item.hint}</span>
              </span>
            </button>
          )
        })}
      </div>

      <div className="mb-4 inline-flex rounded-lg border border-line bg-page p-0.5">
        {VIEWS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setView(item.id)}
            className={`h-8 rounded-md px-4 text-sm font-medium transition-colors ${
              view === item.id ? 'bg-card text-ink shadow-sm' : 'text-muted hover:text-ink'
            }`}
          >
            {current.label} {item.label}
          </button>
        ))}
      </div>

      {section === 'cash-topup' ? (
        <div className="rounded-xl border border-dashed border-line bg-card px-6 py-16 text-center">
          <span className="mx-auto mb-3 flex size-14 items-center justify-center rounded-full bg-page">
            <Wallet size={26} className="text-muted/60" />
          </span>
          <p className="text-base font-semibold text-ink">Cash Top-Up {view === 'listing' ? 'Listing' : 'Master'}</p>
          <p className="mt-1 text-sm text-muted">This section will be available soon.</p>
        </div>
      ) : view === 'listing' ? (
        <TitleListing
          key={section}
          kind={section}
          onAdd={() =>
            navigate(
              section === 'expense'
                ? '/management/accounting/expense-withdrawal/add'
                : '/management/accounting/expense-withdrawal/add-withdrawal',
            )
          }
        />
      ) : (
        <TitleMaster key={section} kind={section} />
      )}
    </ReportsPageShell>
  )
}
