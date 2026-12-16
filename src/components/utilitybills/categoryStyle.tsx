import {
  Droplets,
  Flame,
  Phone,
  Receipt,
  Wifi,
  Zap,
  type LucideIcon,
} from 'lucide-react'

/** Icon and tint per utility category, shared by the list and the add form. */
export const CATEGORY_STYLE: Record<string, { icon: LucideIcon; tile: string }> = {
  Electricity: { icon: Zap, tile: 'bg-amber-50 text-amber-600' },
  Water: { icon: Droplets, tile: 'bg-sky-50 text-sky-600' },
  Gas: { icon: Flame, tile: 'bg-orange-50 text-orange-600' },
  Internet: { icon: Wifi, tile: 'bg-indigo-50 text-indigo-600' },
  Telephone: { icon: Phone, tile: 'bg-emerald-50 text-emerald-600' },
  Other: { icon: Receipt, tile: 'bg-slate-100 text-slate-600' },
}

export function categoryStyle(category: string) {
  return CATEGORY_STYLE[category] ?? CATEGORY_STYLE.Other
}
