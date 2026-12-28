import type { ReactNode } from 'react'
import { FileText, Search, type LucideIcon } from 'lucide-react'
import { formatInvoiceDate, daysAgoLabel } from '@/lib/supplier-payables'
import { cn } from '@/lib/utils'

export const mutedClass = 'text-sm text-zinc-500 dark:text-zinc-400'

const currency = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })
export const formatCurrency = (amount: number) => currency.format(amount)

const TONES = {
  amber: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  red: 'bg-red-500/10 text-red-600 dark:text-red-400',
  sky: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
  green: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
}

export type PayableStat = { label: string; value: number; icon: LucideIcon; tone: keyof typeof TONES }

/** `ready` en falso: todavía no hay datos, para no mostrar ceros que parezcan reales. */
export function PayableStats({ stats, ready }: { stats: PayableStat[]; ready: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
      {stats.map((stat, i) => (
        <div
          key={stat.label}
          className={cn(
            'flex items-center gap-4 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/40',
            i === 0 && 'col-span-2 md:col-span-1'
          )}
        >
          <span className={cn('hidden h-12 w-12 shrink-0 items-center justify-center rounded-xl lg:flex', TONES[stat.tone])}>
            <stat.icon className="h-6 w-6" strokeWidth={1.75} aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium text-zinc-500 dark:text-zinc-400">{stat.label}</p>
            <p className="whitespace-nowrap text-lg font-semibold tabular-nums leading-tight text-zinc-900 dark:text-zinc-50 sm:text-xl lg:text-2xl xl:text-3xl">
              {ready ? formatCurrency(stat.value) : '—'}
            </p>
          </div>
        </div>
      ))}
    </div>
  )
}

/** Filtros por estado, búsqueda y orden, en una sola fila. */
export function PayableFilters<Status extends string, Sort extends string>({
  statuses,
  status,
  onStatus,
  search,
  onSearch,
  placeholder,
  sorts,
  sort,
  onSort,
  sortLabel = 'Ordenar',
  stacked,
}: {
  statuses: (readonly [Status, string])[]
  status: Status
  onStatus: (value: Status) => void
  search: string
  onSearch: (value: string) => void
  placeholder: string
  sorts: readonly (readonly [Sort, string])[]
  sort: Sort
  onSort: (value: Sort) => void
  sortLabel?: string
  /** Los filtros en su propia fila, para cuando son muchos */
  stacked?: boolean
}) {
  return (
    <div className={cn('flex flex-col gap-3 lg:flex-row lg:items-center', stacked && 'lg:flex-wrap')}>
      <div className={cn('flex shrink-0 flex-wrap items-center gap-1.5', stacked && 'lg:w-full')} role="group" aria-label="Filtrar por estado">
        {statuses.map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => onStatus(value)}
            aria-pressed={status === value}
            className={cn(
              'h-10 rounded-full px-4 text-base font-medium transition-colors',
              status === value
                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="relative min-w-0 flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" strokeWidth={1.5} />
        <input
          type="text"
          placeholder={placeholder}
          aria-label={placeholder}
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          className="h-11 w-full rounded-xl border border-zinc-300 bg-white pl-10 pr-3 text-base text-zinc-900 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 dark:border-zinc-700 dark:bg-zinc-900/60 dark:text-zinc-100"
        />
      </div>
      <select
        value={sort}
        onChange={(e) => onSort(e.target.value as Sort)}
        aria-label={sortLabel}
        className="h-11 w-full rounded-xl border border-zinc-300 bg-white px-3 text-base text-zinc-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 dark:border-zinc-700 dark:bg-zinc-900/60 dark:text-zinc-100 lg:w-auto"
      >
        {sorts.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </div>
  )
}

export function PayableLoading({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16">
      <div className="h-10 w-10 animate-spin rounded-full border-2 border-zinc-200 border-t-zinc-600 dark:border-zinc-700 dark:border-t-zinc-300" />
      <p className={mutedClass}>{children}</p>
    </div>
  )
}

export function PayableEmpty({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="px-4 py-16 text-center">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-dashed border-zinc-300 dark:border-zinc-600">
        <FileText className="h-5 w-5 text-zinc-400" strokeWidth={1.5} aria-hidden />
      </div>
      <h3 className="text-base font-medium text-zinc-900 dark:text-zinc-100">{title}</h3>
      <p className={cn('mx-auto mt-1 max-w-sm', mutedClass)}>{hint}</p>
    </div>
  )
}

/** Lo que se debe, con lo vencido en rojo. */
export function OwedValue({ pending, overdue = 0, cancelled }: { pending: number; overdue?: number; cancelled?: boolean }) {
  if (cancelled) return <span className={mutedClass}>—</span>
  if (pending <= 0) return <span className={mutedClass}>Al día</span>
  return (
    <>
      <span className="block text-lg font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">{formatCurrency(pending)}</span>
      {overdue > 0 && (
        <span className="block text-sm text-red-600 dark:text-red-400">
          {overdue === pending ? 'Vencido' : `${formatCurrency(overdue)} vencido`}
        </span>
      )}
    </>
  )
}

export function DateWithAge({ date, empty = '—' }: { date?: string; empty?: string }) {
  if (!date) return <span className={mutedClass}>{empty}</span>
  return (
    <>
      <span className="block">{formatInvoiceDate(date)}</span>
      <span className={cn('block', mutedClass)}>{daysAgoLabel(date)}</span>
    </>
  )
}
