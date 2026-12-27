'use client'

import { memo, useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { compactCop, useChartColors } from '@/components/reports/chart-theme'
import {
  availableViews,
  bestBar,
  groupIncome,
  type IncomeBar,
  type IncomeDay,
  type IncomeView,
} from '@/lib/income-trend'
import { cn } from '@/lib/utils'

const VIEW_LABEL: Record<IncomeView, string> = { date: 'Por fecha', weekday: 'Por día de la semana', month: 'Por mes' }
/** Con más barras, las cifras encima se montan. */
const MAX_LABELED_BARS = 12

const barLabel = (value: number) => {
  if (!(value > 0)) return ''
  return value >= 10_000_000 ? `${Math.round(value / 1_000_000)}M` : compactCop(value).replace('$', '')
}

function ColorDot({ color }: { color: string }) {
  return (
    <span
      aria-hidden
      className="zonat-preserve-surface inline-block h-2.5 w-2.5 shrink-0 rounded-full"
      style={{ backgroundColor: color }}
    />
  )
}

type Props = {
  days: IncomeDay[]
  hideValues: boolean
  formatCurrency: (value: number) => string
  /** Nombre de cada parte de la barra. */
  names?: readonly [string, string]
}

const INCOME_NAMES = ['Efectivo', 'Transferencia'] as const

/** `memo` + sin animación: la gráfica solo se redibuja si cambian sus datos. */
export const IncomeChart = memo(function IncomeChart({ days, hideValues, formatCurrency, names = INCOME_NAMES }: Props) {
  const colors = useChartColors()
  const [chosenView, setChosenView] = useState<IncomeView | null>(null)
  const views = useMemo(() => availableViews(days), [days])
  const view = chosenView && views.includes(chosenView) ? chosenView : views[0]
  const bars = useMemo(() => groupIncome(days, view), [days, view])
  const best = bestBar(bars)
  const fewBars = bars.length <= MAX_LABELED_BARS
  const bestDate = useMemo(() => bestBar(groupIncome(days, 'date')), [days])

  const series = [
    { key: 'cash' as const, name: names[0], color: colors.cash },
    { key: 'transfer' as const, name: names[1], color: colors.transfer },
  ]

  return (
    <>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        {views.length > 1 && (
          <div role="group" aria-label="Agrupar la gráfica" className="flex flex-wrap gap-2">
            {views.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={option === view}
                onClick={() => setChosenView(option)}
                className={cn(
                  'zonat-preserve-surface h-10 rounded-xl border px-3 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/30',
                  option === view
                    ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                    : 'border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900/60 dark:text-zinc-200 dark:hover:bg-zinc-800'
                )}
              >
                {VIEW_LABEL[option]}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-4 text-sm text-zinc-600 dark:text-zinc-300">
          {series.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-2">
              <ColorDot color={s.color} />
              {s.name}
            </span>
          ))}
        </div>
      </div>
      <div className="h-[260px] w-full min-w-0 md:h-[320px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={bars} margin={{ top: 20, right: 4, left: 4, bottom: 0 }} barCategoryGap="20%">
            <CartesianGrid vertical={false} stroke={colors.grid} />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 12, fill: colors.axis }}
              interval={fewBars ? 0 : 'preserveEnd'}
              minTickGap={12}
            />
            {/* Con pocas barras, cada una lleva su cifra y la escala sobra */}
            <YAxis
              hide={fewBars || hideValues}
              tickLine={false}
              axisLine={false}
              width={52}
              tick={{ fontSize: 12, fill: colors.axis }}
              tickFormatter={(value: number) => compactCop(value)}
            />
            <Tooltip
              isAnimationActive={false}
              cursor={{ fill: colors.grid }}
              content={({ active, payload }) => {
                const bar = payload?.[0]?.payload as IncomeBar | undefined
                if (!active || !bar) return null
                return (
                  <div className="zonat-preserve-surface rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 shadow-lg dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50">
                    <p className="font-semibold first-letter:uppercase">{bar.name}</p>
                    {series.map((s) => (
                      <p key={s.key} className="mt-1 flex items-center gap-2">
                        <ColorDot color={s.color} />
                        <span className="text-zinc-500 dark:text-zinc-400">{s.name}</span>
                        <span className="ml-auto pl-3 tabular-nums">{formatCurrency(bar[s.key])}</span>
                      </p>
                    ))}
                    <p className="mt-1.5 flex border-t border-zinc-200 pt-1.5 font-semibold dark:border-zinc-700">
                      {view === 'weekday' ? 'Promedio' : 'Total'}
                      <span className="ml-auto pl-3 tabular-nums">{formatCurrency(bar.total)}</span>
                    </p>
                  </div>
                )
              }}
            />
            {series.map((s, i) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                name={s.name}
                stackId="ingresos"
                fill={s.color}
                stroke={colors.surface}
                strokeWidth={1}
                radius={i === series.length - 1 ? [4, 4, 0, 0] : 0}
                maxBarSize={56}
                isAnimationActive={false}
              >
                {i === series.length - 1 && !hideValues && fewBars && (
                  <LabelList
                    dataKey="total"
                    position="top"
                    formatter={(value) => barLabel(Number(value))}
                    style={{ fontSize: 10.5, fill: colors.ink }}
                  />
                )}
              </Bar>
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      {best && bestDate && (
        <p className="mt-3 text-base text-zinc-600 dark:text-zinc-300">
          {view !== 'date' && (
            <>
              {view === 'month' ? 'Mejor mes' : 'Mejor día de la semana'}: {best.name}, {formatCurrency(best.total)}
              {view === 'weekday' && ' en promedio'}
              <br />
            </>
          )}
          Mejor fecha: {bestDate.name}, {formatCurrency(bestDate.total)}
        </p>
      )}
    </>
  )
})
