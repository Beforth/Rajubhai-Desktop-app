import { useEffect, useMemo, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import type { MenuItemRow } from '../../utils/menuAdapter'
import { getDietType } from '../../utils/dietType'
import {
  SelectDropdown,
  type SelectDropdownOption,
} from '../common/SelectDropdown'

interface ItemGridProps {
  items: MenuItemRow[]
  categoryFilter: string
  search: string
  shortCode: string
  onCategoryFilterChange: (value: string) => void
  onSearchChange: (value: string) => void
  onShortCodeChange: (value: string) => void
  onSearchSubmit?: () => void
  onShortCodeSubmit?: () => void
  categoryOptions: { id: string; name: string }[]
  onAddItem: (item: MenuItemRow) => void
  /** Qty already in cart keyed by menu item id. */
  selectedQtyByItemId?: Record<string, number>
  /** Show Open Item tile at the end (Favorite Items section). */
  showOpenItem?: boolean
  onOpenItemClick?: () => void
  /** Display Settings: show the price chip on each card. */
  showPrice?: boolean
  /** Display Settings: show the item picture on each card. */
  showImages?: boolean
  /** Display Settings: show the Search Item box. */
  showSearch?: boolean
  /** Display Settings: a tap adds the item (off: first tap selects, then Add). */
  autoAdd?: boolean
}

type DietType = 'veg' | 'non-veg' | 'egg'

const DIET_DOT: Record<DietType, { box: string; dot: string; label: string }> = {
  veg: { box: 'border-success', dot: 'bg-success', label: 'Veg' },
  'non-veg': { box: 'border-primary', dot: 'bg-primary', label: 'Non-veg' },
  egg: { box: 'border-secondary', dot: 'bg-secondary', label: 'Egg' },
}

function DietMark({ type }: { type: DietType }) {
  const d = DIET_DOT[type]
  return (
    <span
      aria-label={d.label}
      data-tooltip={d.label}
      className={`inline-flex size-3.5 shrink-0 items-center justify-center rounded-[3px] border ${d.box}`}
    >
      <span className={`size-1.5 rounded-full ${d.dot}`} />
    </span>
  )
}

export function ItemGrid({
  items,
  categoryFilter,
  search,
  shortCode,
  onCategoryFilterChange,
  onSearchChange,
  onShortCodeChange,
  onSearchSubmit,
  onShortCodeSubmit,
  categoryOptions,
  onAddItem,
  selectedQtyByItemId = {},
  showOpenItem = false,
  onOpenItemClick,
  showPrice = true,
  showImages = false,
  showSearch = true,
  autoAdd = true,
}: ItemGridProps) {
  const hasItems = items.length > 0
  const showEmpty = !hasItems && !showOpenItem
  const [tapFlash, setTapFlash] = useState<{ id: string; key: number } | null>(
    null,
  )

  const categoryFilterOptions = useMemo<SelectDropdownOption[]>(
    () => [
      { value: 'all', label: 'All Categories' },
      ...categoryOptions.map((cat) => ({ value: cat.id, label: cat.name })),
    ],
    [categoryOptions],
  )
  // Without auto add the first tap only picks a card; its Add button adds it.
  const [pickedId, setPickedId] = useState<string | null>(null)
  const clickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (clickTimerRef.current) clearTimeout(clickTimerRef.current)
    }
  }, [])

  function handleItemClick(item: MenuItemRow) {
    if (clickTimerRef.current) clearTimeout(clickTimerRef.current)
    setTapFlash((prev) => ({
      id: item.id,
      key: (prev?.id === item.id ? prev.key : 0) + 1,
    }))
    clickTimerRef.current = setTimeout(() => setTapFlash(null), 320)
    if (!autoAdd) {
      setPickedId(item.id)
      return
    }
    onAddItem(item)
  }

  function addPicked(item: MenuItemRow) {
    setPickedId(null)
    onAddItem(item)
  }

  return (
    <section className="flex min-w-0 flex-1 flex-col bg-page">
      {/* Search / filter bar — stacks on phone, row on tablet+ */}
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line bg-card px-3 py-3 sm:py-2.5">
        {/* Category select — hidden on phone (CategoryRail strip handles it), shown md+ */}
        <div className="hidden md:block">
          <SelectDropdown
            value={categoryFilter}
            options={categoryFilterOptions}
            onChange={onCategoryFilterChange}
            caption="Select category"
            placeholder="All Categories"
            searchPlaceholder="Search category"
            className="w-full"
            triggerClassName="h-9 min-w-[130px] w-full justify-between"
          />
        </div>
        <div className="flex w-full min-w-0 flex-1 flex-col gap-2.5 sm:min-w-[260px] sm:flex-row sm:items-center sm:gap-2">
          {showSearch ? (
          <input
            type="search"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                onSearchSubmit?.()
              }
            }}
            placeholder="Search item (Enter to add)"
            className="box-border h-12 min-h-12 w-full min-w-0 appearance-none rounded-lg border border-line bg-card px-3 py-3 text-base leading-normal text-ink outline-none placeholder:text-muted focus:border-primary sm:h-9 sm:min-h-9 sm:flex-1 sm:py-0 sm:text-sm"
          />
          ) : null}
          <input
            type="search"
            value={shortCode}
            onChange={(event) => onShortCodeChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                onShortCodeSubmit?.()
              }
            }}
            placeholder="Short Code (Enter)"
            data-vk="shortcode"
            className="box-border h-12 min-h-12 w-full min-w-0 appearance-none rounded-lg border border-line bg-card px-3 py-3 text-base leading-normal text-ink outline-none placeholder:text-muted focus:border-primary sm:h-9 sm:min-h-9 sm:flex-1 sm:py-0 sm:text-sm"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 sm:p-3">
        {!hasItems && categoryOptions.length === 0 ? (
          <p className="mb-3 rounded-lg border border-dashed border-line bg-card px-4 py-3 text-sm text-muted">
            This outlet has no menu yet. Add categories and items in Menu to start
            billing.
          </p>
        ) : null}
        {showEmpty ? (
          <div className="flex h-full min-h-[200px] items-center justify-center text-sm text-muted">
            No items match your filters
          </div>
        ) : (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2.5">
            {items.map((item) => {
              const diet = getDietType(item.tags, item.name)
              const selectedQty = selectedQtyByItemId[item.id] ?? 0
              const selected = selectedQty > 0
              const picked = !autoAdd && pickedId === item.id
              return (
                <li key={item.id} className="group relative flex">
                  <button
                    type="button"
                    disabled={!item.available}
                    onClick={() => handleItemClick(item)}
                    aria-pressed={selected}
                    className={`billing-item-card relative flex min-h-[92px] w-full flex-col justify-between gap-2 overflow-hidden rounded-xl border p-2.5 text-left shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-all disabled:cursor-not-allowed disabled:bg-page disabled:opacity-60 disabled:grayscale ${
                      selected || picked
                        ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
                        : 'border-line bg-card hover:-translate-y-px hover:border-primary/40 hover:shadow-md'
                    }`}
                  >
                    {tapFlash?.id === item.id ? (
                      <span
                        key={tapFlash.key}
                        className="billing-item-tap-flash"
                        aria-hidden
                      />
                    ) : null}
                    {showImages && item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt=""
                        loading="lazy"
                        className="-mx-2.5 -mt-2.5 h-20 w-[calc(100%+1.25rem)] max-w-none object-cover"
                      />
                    ) : null}
                    <span className="relative flex items-start justify-between gap-2">
                      <span
                        className={`min-w-0 break-words text-[13px] font-semibold leading-snug ${
                          selected ? 'text-primary' : 'text-ink'
                        }`}
                      >
                        {item.name}
                      </span>
                      <span className="mt-0.5">
                        <DietMark type={diet} />
                      </span>
                    </span>
                    <span className="relative flex items-center gap-1.5">
                      {showPrice ? (
                        <span className="rounded-md bg-accent/10 px-1.5 py-0.5 text-xs font-bold tabular-nums text-accent">
                          ₹{item.price}
                        </span>
                      ) : null}
                      {item.shortCode ? (
                        <span className="rounded-md bg-page px-1.5 py-0.5 text-[11px] font-medium text-muted">
                          {item.shortCode}
                        </span>
                      ) : null}
                      {!item.available ? (
                        <span className="rounded-md bg-line px-1.5 py-0.5 text-[11px] font-semibold text-muted">
                          Unavailable
                        </span>
                      ) : null}
                    </span>
                  </button>
                  {picked ? (
                    <button
                      type="button"
                      onClick={() => addPicked(item)}
                      className="absolute inset-x-2 bottom-2 z-10 inline-flex h-8 items-center justify-center gap-1 rounded-lg bg-primary text-xs font-bold text-white shadow hover:bg-primary-hover"
                    >
                      <Plus size={14} />
                      Add
                    </button>
                  ) : null}
                </li>
              )
            })}

            {showOpenItem ? (
              <li className="flex">
                <button
                  type="button"
                  onClick={onOpenItemClick}
                  className="relative flex min-h-[92px] w-full flex-col justify-between gap-2 overflow-hidden rounded-xl border border-line bg-card p-2.5 text-left shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-all hover:-translate-y-px hover:border-primary/40 hover:shadow-md"
                >
                  <span className="text-[13px] font-semibold leading-snug text-ink">
                    Open Item
                  </span>
                  <span className="text-[11px] text-muted">Custom name &amp; price</span>
                </button>
              </li>
            ) : null}
          </ul>
        )}
      </div>
    </section>
  )
}
