import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { showToast } from '../utils/toast'
import { ChevronLeft, Search } from 'lucide-react'
import { Badge } from '../components/common/Badge'
import { BillingHeader } from '../components/billing/BillingHeader'
import { MenuPageShell } from '../components/layout/MenuPageShell'
import { useAuth } from '../auth/AuthContext'
import { useMenuChannels } from '../state/MenuChannelsContext'
import { useNewOrder } from '../state/useNewOrder'
import { listCategoriesApi, updateItemApi } from '../services/menuService'
import { fetchAllItemsCached, fetchCategoryItemsCached, invalidateMenuItems } from '../state/menuItemsCache'
import type { Category, Item, ItemAvailability } from '../types/menu'

type Platform = 'pos' | 'website' | 'app' | 'swiggy' | 'zomato'

const PLATFORM_TABS: { id: Platform; label: string }[] = [
  { id: 'pos', label: 'POS' },
  { id: 'website', label: 'Website' },
  { id: 'app', label: 'App' },
  { id: 'swiggy', label: 'Swiggy' },
  { id: 'zomato', label: 'Zomato' },
]

const PLATFORM_LABEL: Record<Platform, string> = {
  pos: 'POS',
  website: 'Website',
  app: 'App',
  swiggy: 'Swiggy',
  zomato: 'Zomato',
}

const PLATFORM_SLUG: Record<Platform, string> = {
  pos: 'base',
  // Website and app sell at home-delivery prices; their switches are item fields.
  website: 'home-delivery',
  app: 'home-delivery',
  swiggy: 'swiggy',
  zomato: 'zomato',
}

/** Platforms switched by a field on the item instead of per-channel availability. */
const ITEM_SWITCH: Partial<Record<Platform, 'show_on_website' | 'show_on_app'>> = {
  website: 'show_on_website',
  app: 'show_on_app',
}

/** Category rail entry that lists the whole menu. */
const ALL_ITEMS = '__all__'

interface MenuItemRow {
  id: string
  name: string
  shortCode: string
  price: number
  prices: Record<Platform, number>
  available: Record<Platform, boolean>
  /** Switched off on the home-delivery menu, which hides it from website and app. */
  offOnDelivery: boolean
}

function Toggle({
  checked,
  onToggle,
  label,
}: {
  checked: boolean
  onToggle: () => void
  label: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className={`menu-on-off-toggle ${checked ? 'is-on' : 'is-off'}`}
    >
      <span className="menu-on-off-toggle-knob" />
    </button>
  )
}

function toRow(item: Item): MenuItemRow {
  const availability = item.availability ?? []
  const avail = (slug: string): boolean => {
    const entry = availability.find((a) => a.channel_slug === slug)
    return entry != null ? entry.is_available : true
  }
  const priceFor = (slug: string): number => {
    const entry = item.area_prices?.find((a) => a.channel_slug === slug)
    if (entry) {
      const n = Number(entry.price)
      if (Number.isFinite(n)) return n
    }
    const base = Number(item.base_price)
    return Number.isFinite(base) ? base : 0
  }
  return {
    id: item.id,
    name: item.name,
    shortCode: item.short_code,
    price: priceFor('base'),
    prices: {
      pos: priceFor('base'),
      website: priceFor('home-delivery'),
      app: priceFor('home-delivery'),
      swiggy: priceFor('swiggy'),
      zomato: priceFor('zomato'),
    },
    available: {
      pos: avail('base'),
      website: item.show_on_website ?? true,
      app: item.show_on_app ?? true,
      swiggy: avail('swiggy'),
      zomato: avail('zomato'),
    },
    offOnDelivery: !avail('home-delivery'),
  }
}

/**
 * Menu On/Off. In the Menu section it sits inside the menu shell; `standalone`
 * puts the very same screen on a billing page (`/billing/menu-on-off`), so the
 * counter can use it without ever entering the Menu section.
 */
export default function MenuOnOff({ standalone = false }: { standalone?: boolean }) {
  const navigate = useNavigate()
  const { startNewOrder } = useNewOrder()
  const [billNo, setBillNo] = useState('')
  const { encryptedOutletId } = useAuth()
  const { channels } = useMenuChannels()

  const [categories, setCategories] = useState<Category[]>([])
  const [categoryId, setCategoryId] = useState('')
  const [items, setItems] = useState<MenuItemRow[]>([])
  const [rawItems, setRawItems] = useState<Map<string, Item>>(new Map())
  const [search, setSearch] = useState('')
  const [activePlatforms, setActivePlatforms] = useState<Platform[]>([
    'pos',
    'website',
    'app',
    'swiggy',
    'zomato',
  ])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!encryptedOutletId) return
    let cancelled = false
    listCategoriesApi(encryptedOutletId)
      .then((cats) => {
        if (cancelled) return
        setCategories(cats)
        const stillExists = cats.some((cat) => cat.id === categoryId)
        if (cats.length > 0 && !stillExists) {
          setCategoryId(cats[0].id)
        }
      })
      .catch(() => {})
    return () => { cancelled = true }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [encryptedOutletId])

  // The whole menu loads slower than one category: a late answer must not replace a newer pick.
  const latestCategory = useRef('')

  const fetchAllItems = useCallback(
    async (catId: string) => {
      if (!encryptedOutletId || !catId) return
      latestCategory.current = catId
      setLoading(true)
      try {
        const cachedItems =
          catId === ALL_ITEMS
            ? await fetchAllItemsCached(encryptedOutletId)
            : await fetchCategoryItemsCached(encryptedOutletId, catId)
        if (latestCategory.current !== catId) return
        const allRows = cachedItems.map(toRow)
        const allRaw = new Map<string, Item>(
          cachedItems.map((item) => [item.id, item]),
        )
        setItems(allRows)
        setRawItems(allRaw)
      } catch {
        if (latestCategory.current !== catId) return
        setItems([])
        setRawItems(new Map())
      } finally {
        if (latestCategory.current === catId) setLoading(false)
      }
    },
    [encryptedOutletId],
  )

  useEffect(() => {
    if (!categoryId) return
    let cancelled = false
    void fetchAllItems(categoryId).then(() => {
      if (cancelled) setLoading(false)
    })
    return () => { cancelled = true }
  }, [categoryId, fetchAllItems])

  const rail = [{ id: ALL_ITEMS, name: 'All items' }, ...categories]
  const activeCategory = rail.find((cat) => cat.id === categoryId) ?? categories[0]
  const showingAll = categoryId === ALL_ITEMS

  // A change made under "All items" can belong to any category, so drop every cached list.
  const dropCache = () =>
    invalidateMenuItems(encryptedOutletId ?? '', showingAll ? undefined : categoryId)

  const filtered = useMemo(() => {
    let rows = items
    if (search.trim()) {
      const q = search.toLowerCase()
      rows = rows.filter(
        (row) =>
          row.name.toLowerCase().includes(q) ||
          row.shortCode.toLowerCase().includes(q),
      )
    }
    return rows
  }, [items, search])

  // Ticked rows; a category switch resets them.
  const [selected, setSelected] = useState<Set<string>>(new Set())
  useEffect(() => setSelected(new Set()), [categoryId])
  const selectedRows = filtered.filter((r) => selected.has(r.id))
  const allSelected = filtered.length > 0 && selectedRows.length === filtered.length

  function toggleSelected(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }

  function togglePlatform(platform: Platform) {
    setActivePlatforms((prev) => {
      if (prev.includes(platform)) {
        if (prev.length === 1) return prev
        return prev.filter((p) => p !== platform)
      }
      return [...prev, platform]
    })
  }

  /** Saves one item's website or app switch. */
  async function saveItemSwitch(
    id: string,
    field: 'show_on_website' | 'show_on_app',
    value: boolean,
  ) {
    // An older backend ignores the field, so a "saved" toggle would be a lie.
    if (rawItems.get(id)?.[field] === undefined) {
      throw new Error('The server needs an update before this switch works')
    }
    await updateItemApi(encryptedOutletId!, id, { [field]: value })
    setRawItems((prev) => {
      const next = new Map(prev)
      const cached = next.get(id)
      if (cached) next.set(id, { ...cached, [field]: value })
      return next
    })
  }

  async function toggleItem(item: MenuItemRow, platform: Platform) {
    const field = ITEM_SWITCH[platform]
    if (field) {
      const value = !item.available[platform]
      const flip = (on: boolean) =>
        setItems((prev) =>
          prev.map((r) =>
            r.id === item.id
              ? { ...r, available: { ...r.available, [platform]: on } }
              : r,
          ),
        )
      flip(value)
      try {
        await saveItemSwitch(item.id, field, value)
        dropCache()
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'Failed to update item availability',
        )
        flip(!value)
      }
      return
    }

    const slug = PLATFORM_SLUG[platform]
    const channel = channels.find((c) => c.channel_slug === slug)
    if (!channel) {
      showToast(`Channel "${PLATFORM_LABEL[platform]}" not configured`)
      return
    }

    const raw = rawItems.get(item.id)
    const existingAvailability = raw?.availability ?? []
    const newVal = !item.available[platform]

    const platformAvailability: ItemAvailability = {
      outlet_channel_id: channel.id,
      is_available: newVal,
      channel_slug: slug,
    }

    const merged: ItemAvailability[] = [
      ...existingAvailability
        .filter((a) => a.channel_slug !== slug)
        .map((a) => ({
          outlet_channel_id: a.outlet_channel_id,
          is_available: a.is_available,
          channel_slug: a.channel_slug,
        })),
      platformAvailability,
    ]

    // optimistic local flip
    const flip = (value: boolean) =>
      setItems((prev) =>
        prev.map((r) =>
          r.id === item.id
            ? { ...r, available: { ...r.available, [platform]: value } }
            : r,
        ),
      )
    flip(newVal)

    try {
      await updateItemApi(encryptedOutletId!, item.id, { availability: merged })
      dropCache()
      // update the raw cache
      setRawItems((prev) => {
        const next = new Map(prev)
        const cached = next.get(item.id)
        if (cached) {
          next.set(item.id, { ...cached, availability: merged })
        }
        return next
      })
    } catch {
      showToast('Failed to update item availability')
      // revert
      flip(!newVal)
    }
  }

  async function toggleAllForCategory(
    platform: Platform,
    value: boolean,
    rows: MenuItemRow[] = filtered,
  ) {
    const slug = PLATFORM_SLUG[platform]
    const channel = channels.find((c) => c.channel_slug === slug)
    const field = ITEM_SWITCH[platform]
    if (!field && !channel) {
      showToast(`Channel "${PLATFORM_LABEL[platform]}" not configured`)
      return
    }

    const affected = [...rows]
    if (affected.length === 0) {
      showToast(
        `All items ${value ? 'ON' : 'OFF'} on ${PLATFORM_LABEL[platform]}`,
      )
      return
    }

    // optimistic flip all
    const ids = new Set(affected.map((r) => r.id))
    setItems((prev) =>
      prev.map((r) =>
        ids.has(r.id)
          ? { ...r, available: { ...r.available, [platform]: value } }
          : r,
      ),
    )

    // Sequential on purpose: parallel PATCHes lock the SQLite database.
    let failed = 0
    for (const row of affected) {
      const existing = rawItems.get(row.id)?.availability ?? []
      const channelId = channel?.id ?? ''
      const merged: ItemAvailability[] = [
        ...existing
          .filter((a) => a.channel_slug !== slug)
          .map((a) => ({
            outlet_channel_id: a.outlet_channel_id,
            is_available: a.is_available,
            channel_slug: a.channel_slug,
          })),
        {
          outlet_channel_id: channelId,
          is_available: value,
          channel_slug: slug,
        },
      ]
      try {
        if (field) {
          await saveItemSwitch(row.id, field, value)
        } else {
          await updateItemApi(encryptedOutletId!, row.id, { availability: merged })
          setRawItems((prev) => {
            const next = new Map(prev)
            const cached = next.get(row.id)
            if (cached) next.set(row.id, { ...cached, availability: merged })
            return next
          })
        }
      } catch {
        failed++
        setItems((prev) =>
          prev.map((r) =>
            r.id === row.id
              ? {
                  ...r,
                  available: { ...r.available, [platform]: row.available[platform] },
                }
              : r,
          ),
        )
      }
    }

    dropCache()

    if (failed > 0) {
      showToast(
        `${failed} item${failed === 1 ? '' : 's'} failed to update`,
      )
      return
    }
    showToast(
      `All items ${value ? 'ON' : 'OFF'} on ${PLATFORM_LABEL[platform]}`,
    )
  }

  const categoryStats = useMemo(() => {
    const stats: Record<Platform, { on: number; total: number }> = {
      pos: { on: 0, total: filtered.length },
      website: { on: 0, total: filtered.length },
      app: { on: 0, total: filtered.length },
      swiggy: { on: 0, total: filtered.length },
      zomato: { on: 0, total: filtered.length },
    }
    for (const row of filtered) {
      for (const { id } of PLATFORM_TABS) {
        if (row.available[id]) stats[id].on++
      }
    }
    return stats
  }, [filtered])

  // Columns follow PLATFORM_TABS order, however the chips were toggled.
  const gridCols = `minmax(0,1fr) ${activePlatforms.map(() => '6.5rem').join(' ')}`

  const content = (
      <div className={standalone ? 'h-full' : 'menu-panel-viewport-fill is-fixed-height'}>
        <div className="menu-on-off-shell">
        {/* Category rail */}
        <aside className="menu-on-off-categories hidden md:flex">
          <p className="menu-on-off-categories-header">Categories</p>
          <ul className="menu-on-off-categories-list space-y-0.5">
            {rail.map((cat) => {
              const active = cat.id === categoryId
              return (
                <li key={cat.id}>
                  <button
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className={`menu-on-off-category-btn ${active ? 'is-active' : ''}`}
                  >
                    <span className="line-clamp-2 leading-snug">{cat.name}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </aside>

        <div className="menu-on-off-main">
          {/* Mobile category pills */}
          <div className="menu-on-off-main-header border-b border-line bg-page/80 px-3 py-2 md:hidden">
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
              Categories
            </p>
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {rail.map((cat) => {
                const active = cat.id === categoryId
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className={`h-8 shrink-0 whitespace-nowrap rounded-full px-3 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-primary text-white shadow-sm'
                        : 'bg-card text-ink hover:bg-page'
                    }`}
                  >
                    {cat.name}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Toolbar */}
          <div className="menu-on-off-main-header flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">{activeCategory?.name ?? ''}</p>
              <p className="text-xs text-muted">
                {loading
                  ? 'Loading...'
                  : `${filtered.length} item${filtered.length === 1 ? '' : 's'}${showingAll ? '' : ' in category'}`}
              </p>
            </div>
            <div className="relative min-w-[200px] flex-1 sm:max-w-xs sm:flex-none">
              <Search
                size={14}
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted"
              />
              <input
                type="search"
                placeholder="Search items..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="h-9 w-full rounded-lg border border-line bg-card pl-8 pr-3 text-sm text-ink outline-none placeholder:text-muted focus:border-primary"
              />
            </div>
          </div>

          {/* Column picker: each chip shows/hides a platform column */}
          <div className="menu-on-off-main-header flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-4 py-2.5">
            <span className="text-xs font-medium text-muted">Show columns</span>
            <div className="flex flex-wrap items-center gap-2">
              {PLATFORM_TABS.map((tab) => {
                const active = activePlatforms.includes(tab.id)
                const onlyOne = active && activePlatforms.length === 1
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="switch"
                    aria-checked={active}
                    aria-label={`Show ${tab.label} column`}
                    data-tooltip={
                      onlyOne
                        ? 'At least one column must stay visible'
                        : active
                          ? `Hide ${tab.label} column`
                          : `Show ${tab.label} column`
                    }
                    onClick={() => togglePlatform(tab.id)}
                    className={`menu-on-off-col-chip ${active ? 'is-active' : ''}`}
                  >
                    <span>{tab.label}</span>
                    <strong>
                      {categoryStats[tab.id].on}/{categoryStats[tab.id].total}
                    </strong>
                    <span className="menu-on-off-col-switch" aria-hidden="true">
                      <span className="menu-on-off-col-switch-knob" />
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Bulk actions */}
          <div className="menu-on-off-main-header flex flex-wrap items-center gap-2 border-b border-line bg-page/50 px-4 py-2.5">
            <span className="text-xs font-medium text-muted">Turn all items</span>
            {PLATFORM_TABS.filter((tab) => activePlatforms.includes(tab.id)).map(
              (tab) => {
                const { on, total } = categoryStats[tab.id]
                const allOn = total > 0 && on === total
                return (
                  <div
                    key={tab.id}
                    className="flex items-center gap-2 rounded-lg border border-line bg-card py-1 pl-3 pr-1.5"
                  >
                    <span className="text-xs font-semibold text-ink">{tab.label}</span>
                    <span className="text-[11px] text-muted">
                      {allOn ? 'All on' : on === 0 ? 'All off' : `${on} of ${total} on`}
                    </span>
                    <Toggle
                      checked={allOn}
                      onToggle={() => toggleAllForCategory(tab.id, !allOn)}
                      label={`Turn all items ${allOn ? 'off' : 'on'} for ${tab.label}`}
                    />
                  </div>
                )
              },
            )}
          </div>

          {/* Selected-items actions */}
          {selectedRows.length > 0 ? (
            <div className="menu-on-off-main-header flex flex-wrap items-center gap-2 border-b border-line bg-primary/5 px-4 py-2.5">
              <span className="text-xs font-semibold text-ink">
                {selectedRows.length} selected
              </span>
              {PLATFORM_TABS.filter((tab) => activePlatforms.includes(tab.id)).map(
                (tab) => (
                  <div
                    key={tab.id}
                    className="flex items-center gap-1 rounded-lg border border-line bg-card py-1 pl-3 pr-1"
                  >
                    <span className="text-xs font-semibold text-ink">{tab.label}</span>
                    {[true, false].map((value) => (
                      <button
                        key={String(value)}
                        type="button"
                        onClick={() => toggleAllForCategory(tab.id, value, selectedRows)}
                        className="h-7 rounded-md border border-line px-2.5 text-xs font-medium text-ink hover:border-primary hover:text-primary"
                      >
                        {value ? 'On' : 'Off'}
                      </button>
                    ))}
                  </div>
                ),
              )}
              <button
                type="button"
                onClick={() => setSelected(new Set())}
                className="ml-auto text-xs font-medium text-muted hover:text-primary"
              >
                Clear selection
              </button>
            </div>
          ) : null}

          {/* Column headers */}
          <div
            className="menu-on-off-main-header grid shrink-0 items-center border-b border-line bg-page/80 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-muted"
            style={{ gridTemplateColumns: gridCols }}
          >
            <label className="flex cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                checked={allSelected}
                ref={(el) => {
                  if (el) el.indeterminate = selectedRows.length > 0 && !allSelected
                }}
                disabled={filtered.length === 0}
                onChange={() =>
                  setSelected(allSelected ? new Set() : new Set(filtered.map((r) => r.id)))
                }
                aria-label="Select all items"
                className="size-4 cursor-pointer accent-primary"
              />
              Item
            </label>
            {PLATFORM_TABS.filter((tab) => activePlatforms.includes(tab.id)).map(
              (tab) => (
                <span key={tab.id} className="text-center">
                  {tab.label}
                </span>
              ),
            )}
          </div>

          {/* Item list */}
          <div className="menu-on-off-items-scroll">
            {filtered.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
                <Badge variant="neutral" size="md">
                  {loading
                    ? 'Loading...'
                    : search
                      ? 'No matches'
                      : showingAll
                        ? 'No items'
                        : 'Empty category'}
                </Badge>
                <p className="text-sm text-muted">
                  {loading
                    ? 'Fetching items...'
                    : search
                      ? 'No items match your search.'
                      : showingAll
                        ? 'No items in the menu.'
                        : 'No items in this category.'}
                </p>
              </div>
            ) : (
              filtered.map((item) => (
                <div
                  key={item.id}
                  className="grid items-center border-b border-line px-4 py-3 transition-colors last:border-b-0 hover:bg-page/60"
                  style={{ gridTemplateColumns: gridCols }}
                >
                  <div className="flex min-w-0 items-center gap-3 pr-3">
                    <input
                      type="checkbox"
                      checked={selected.has(item.id)}
                      onChange={() => toggleSelected(item.id)}
                      aria-label={`Select ${item.name}`}
                      className="size-4 shrink-0 cursor-pointer accent-primary"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">
                        {item.name}
                      </p>
                      <p className="mt-0.5 text-xs text-muted">
                        {item.shortCode}
                      </p>
                    </div>
                  </div>
                  {PLATFORM_TABS.filter((tab) =>
                    activePlatforms.includes(tab.id),
                  ).map((tab) => (
                    <div
                      key={tab.id}
                      className="flex flex-col items-center gap-1"
                    >
                      <Toggle
                        checked={item.available[tab.id]}
                        onToggle={() => toggleItem(item, tab.id)}
                        label={`Toggle ${item.name} on ${tab.label}`}
                      />
                      <span className="text-[11px] text-muted">
                        ₹{Number(item.prices[tab.id].toFixed(2))}
                      </span>
                      {ITEM_SWITCH[tab.id] && item.offOnDelivery ? (
                        <span className="text-center text-[10px] leading-tight text-primary">
                          Off in delivery menu
                        </span>
                      ) : null}
                    </div>
                  ))}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
      </div>
  )

  if (standalone) {
    return (
      <div className="flex h-dvh flex-col overflow-hidden bg-page">
        <BillingHeader
          billNo={billNo}
          onBillNoChange={setBillNo}
          onNewOrder={() => startNewOrder()}
          onViewKot={() => navigate('/billing?kot=1')}
        />
        <div className="flex items-center justify-between border-b border-line bg-card px-5 py-3">
          <h1 className="text-lg font-bold text-ink">Menu on / off</h1>
          <button
            type="button"
            onClick={() => navigate('/billing/operations')}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-card px-4 text-sm font-medium text-ink hover:border-primary hover:text-primary"
          >
            <ChevronLeft size={14} />
            Back
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-hidden px-4 py-4 sm:px-5">{content}</div>
      </div>
    )
  }

  return (
    <MenuPageShell activeItem="menu-on-off" title="Menu on / off" fillViewport>
      {content}
    </MenuPageShell>
  )
}
