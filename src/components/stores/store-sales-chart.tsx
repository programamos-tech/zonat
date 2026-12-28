'use client'

import { formatCurrency } from '@/components/supplier-invoices/payable-ui'
import { bogotaDateLabel } from '@/lib/bogota-day'
import { cn } from '@/lib/utils'

const dayLabel = (date: string) => bogotaDateLabel(`${date}T12:00:00-05:00`, { day: 'numeric', month: 'short' })

/** Barras de lo vendido por día. Al pasar el mouse o tocar una barra sale el valor. */
export function StoreSalesChart({ days }: { days: { date: string; total: number }[] }) {
  const max = Math.max(...days.map((day) => day.total))
  return (
    <div className="flex gap-1 sm:gap-1.5" role="group" aria-label="Ventas por día">
      {days.map(({ date, total }, i) => (
        <button
          key={date}
          type="button"
          aria-label={`${dayLabel(date)}: ${formatCurrency(total)}`}
          className="group relative min-w-0 flex-1 cursor-default focus:outline-none"
        >
          <span className="flex h-52 items-end justify-center border-b border-zinc-200 dark:border-zinc-800">
            <span
              className="zonat-preserve-surface block w-full max-w-9 rounded-t bg-emerald-600 transition-colors group-hover:bg-emerald-700 group-focus-visible:bg-emerald-700 dark:bg-emerald-500 dark:group-hover:bg-emerald-400 dark:group-focus-visible:bg-emerald-400"
              style={{ height: max > 0 ? `${(total / max) * 100}%` : 0 }}
            />
          </span>
          <span className={cn('mt-1.5 block text-center text-sm tabular-nums text-zinc-500 dark:text-zinc-400', i % 2 === 0 && 'max-sm:invisible')}>
            {Number(date.slice(8))}
          </span>
          <span
            className={cn(
              'zonat-preserve-surface pointer-events-none absolute top-0 z-10 hidden whitespace-nowrap rounded-lg bg-zinc-900 px-3 py-1.5 text-sm text-white shadow-lg group-hover:block group-focus:block dark:bg-zinc-100 dark:text-zinc-900',
              i < 4 ? 'left-0' : i >= days.length - 4 ? 'right-0' : 'left-1/2 -translate-x-1/2'
            )}
          >
            {dayLabel(date)}: {formatCurrency(total)}
          </span>
        </button>
      ))}
    </div>
  )
}
