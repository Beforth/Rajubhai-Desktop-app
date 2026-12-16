import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, ChevronLeft } from 'lucide-react'

import { showToast } from '../../utils/toast'
import { useAuth } from '../../auth/AuthContext'
import { ReportsPageShell } from '../../components/layout/ReportsPageShell'
import {
  OutlineButton,
  PrimaryButton,
} from '../../components/menu/MenuActionButtons'
import { categoryStyle } from '../../components/utilitybills/categoryStyle'
import {
  createUtilityOperatorApi,
  listUtilityCategoriesApi,
  type UtilityCategory,
} from '../../services/utilityBillService'

const CUSTOM = '__custom__'

export default function AddUtilityBillOperator() {
  const navigate = useNavigate()
  const { encryptedOutletId } = useAuth()
  const [categories, setCategories] = useState<UtilityCategory[]>([])
  const [category, setCategory] = useState('')
  const [picked, setPicked] = useState('')
  const [custom, setCustom] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!encryptedOutletId) return
    listUtilityCategoriesApi(encryptedOutletId)
      .then(setCategories)
      .catch((error) =>
        showToast(error instanceof Error ? error.message : 'Failed to load categories'),
      )
  }, [encryptedOutletId])

  // "Other" is a placeholder in the suggestions: typing your own name replaces it.
  const suggestions = useMemo(
    () =>
      (categories.find((c) => c.category === category)?.operators ?? []).filter(
        (name) => name !== 'Other',
      ),
    [categories, category],
  )

  const operator = picked === CUSTOM ? custom.trim() : picked

  function goBack() {
    navigate('/management/accounting/utility-bills')
  }

  async function handleSave() {
    if (!category || !operator) {
      showToast('Please select a category and an operator')
      return
    }
    if (!encryptedOutletId) {
      showToast('No outlet selected')
      return
    }
    setSaving(true)
    try {
      await createUtilityOperatorApi(encryptedOutletId, { category, operator })
      showToast('Utility bill operator saved')
      goBack()
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to save operator')
    } finally {
      setSaving(false)
    }
  }

  return (
    <ReportsPageShell
      title="Add Utility Bill Operator"
      activeItem="acct-utility-bills"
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
      <div className="overflow-hidden rounded-xl border border-line bg-card">
        <div className="space-y-7 p-5 sm:p-6">
          <section>
            <h2 className="text-sm font-semibold text-ink">
              1. Choose a category <span className="text-primary">*</span>
            </h2>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {categories.map((item) => {
                const { icon: Icon, tile } = categoryStyle(item.category)
                const active = category === item.category
                return (
                  <button
                    key={item.category}
                    type="button"
                    onClick={() => {
                      setCategory(item.category)
                      setPicked('')
                      setCustom('')
                    }}
                    aria-pressed={active}
                    className={`relative flex flex-col items-center gap-2 rounded-xl border px-3 py-4 text-sm font-medium transition-colors ${
                      active
                        ? 'border-primary bg-primary/5 text-ink'
                        : 'border-line bg-card text-ink hover:bg-page'
                    }`}
                  >
                    {active ? (
                      <span className="absolute right-2 top-2 flex size-4 items-center justify-center rounded-full bg-primary text-white">
                        <Check size={11} strokeWidth={3} />
                      </span>
                    ) : null}
                    <span className={`flex size-11 items-center justify-center rounded-xl ${tile}`}>
                      <Icon size={20} />
                    </span>
                    {item.category}
                  </button>
                )
              })}
            </div>
          </section>

          <section className={category ? '' : 'pointer-events-none opacity-50'}>
            <h2 className="text-sm font-semibold text-ink">
              2. Choose an operator <span className="text-primary">*</span>
            </h2>
            {!category ? (
              <p className="mt-2 text-sm text-muted">Pick a category first.</p>
            ) : (
              <>
                <div className="mt-3 flex flex-wrap gap-2">
                  {suggestions.map((name) => {
                    const active = picked === name
                    return (
                      <button
                        key={name}
                        type="button"
                        onClick={() => setPicked(name)}
                        aria-pressed={active}
                        className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-sm transition-colors ${
                          active
                            ? 'border-primary bg-primary/10 font-semibold text-primary'
                            : 'border-line bg-card text-ink hover:bg-page'
                        }`}
                      >
                        {active ? <Check size={14} strokeWidth={3} /> : null}
                        {name}
                      </button>
                    )
                  })}
                  <button
                    type="button"
                    onClick={() => setPicked(CUSTOM)}
                    aria-pressed={picked === CUSTOM}
                    className={`inline-flex h-9 items-center rounded-full border border-dashed px-4 text-sm transition-colors ${
                      picked === CUSTOM
                        ? 'border-primary bg-primary/10 font-semibold text-primary'
                        : 'border-line text-muted hover:bg-page hover:text-ink'
                    }`}
                  >
                    Other (type a name)
                  </button>
                </div>
                {picked === CUSTOM ? (
                  <input
                    autoFocus
                    type="text"
                    value={custom}
                    maxLength={80}
                    onChange={(event) => setCustom(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') void handleSave()
                    }}
                    placeholder="Operator name"
                    aria-label="Operator name"
                    className="mt-3 h-10 w-full max-w-md rounded-lg border border-line bg-card px-3 text-sm text-ink outline-none placeholder:text-muted focus:border-primary"
                  />
                ) : null}
              </>
            )}
          </section>

          {category && operator ? (
            <p className="rounded-lg bg-page px-4 py-3 text-sm text-muted">
              You are adding <span className="font-semibold text-ink">{operator}</span> under{' '}
              <span className="font-semibold text-ink">{category}</span>.
            </p>
          ) : null}
        </div>

        <div className="flex justify-end gap-2 border-t border-line bg-card px-5 py-3 sm:px-6">
          <OutlineButton variant="gray" onClick={goBack}>
            Cancel
          </OutlineButton>
          <PrimaryButton
            onClick={() => void handleSave()}
            disabled={saving || !category || !operator}
          >
            {saving ? 'Saving…' : 'Save Changes'}
          </PrimaryButton>
        </div>
      </div>
    </ReportsPageShell>
  )
}
