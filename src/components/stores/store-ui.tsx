import Image from 'next/image'
import { Badge } from '@/components/ui/badge'
import { creditStatusBadgeClass } from '@/lib/credit-status-ui'
import { bogotaDateLabel } from '@/lib/bogota-day'
import { monthRanges, type Amount } from '@/lib/stores-overview'
import { cn } from '@/lib/utils'
import type { Store } from '@/types'

export function StoreLogo({ store, className }: { store: Store; className?: string }) {
  return (
    <span
      className={cn(
        'zonat-preserve-surface relative block h-12 w-12 shrink-0 overflow-hidden rounded-full border border-zinc-200 bg-white dark:border-zinc-700',
        className
      )}
    >
      <Image src={store.logo || '/zonat-logo.png'} alt="" fill className="object-cover" unoptimized />
    </span>
  )
}

const chip = 'inline-flex w-fit shrink-0 items-center gap-1 whitespace-nowrap px-3 py-1 text-sm font-medium'

export function StoreChip({ tone, children }: { tone: 'partial' | 'pending' | 'completed'; children: React.ReactNode }) {
  return <Badge className={cn(chip, creditStatusBadgeClass(tone))}>{children}</Badge>
}

/** Cuánto subió o bajó lo vendido frente a los mismos días del mes pasado. */
export function GrowthBadge({ current, previous }: { current: Amount; previous: Amount }) {
  if (current.count === 0) return <Badge className={cn(chip, creditStatusBadgeClass('none'))}>Sin ventas este mes</Badge>
  if (previous.total === 0) return <Badge className={cn(chip, creditStatusBadgeClass('partial'))}>Nueva en ventas</Badge>
  const change = Math.round((current.total / previous.total - 1) * 100)
  const tone = change > 0 ? 'completed' : change < 0 ? 'overdue' : 'none'
  return (
    <Badge className={cn(chip, 'tabular-nums', creditStatusBadgeClass(tone))}>
      {change > 0 ? '▲ ' : change < 0 ? '▼ ' : ''}
      {Math.abs(change).toLocaleString('es-CO')}%
    </Badge>
  )
}

export const previousMonthName = () => bogotaDateLabel(monthRanges().previous.start, { month: 'long' })

export const count = (n: number, one: string, many: string) => `${n.toLocaleString('es-CO')} ${n === 1 ? one : many}`

export const salesLabel = ({ count: n }: Amount) => count(n, 'venta', 'ventas')
export const creditsLabel = ({ count: n }: Amount) => count(n, 'crédito', 'créditos')
