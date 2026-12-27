'use client'

import type { ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react'
import { cardShell } from '@/lib/card-shell'
import { cn } from '@/lib/utils'

const pulse = 'animate-pulse rounded bg-zinc-200 dark:bg-zinc-800 zonat-preserve-surface'

export function ReportCard({
  title,
  subtitle,
  action,
  children,
  className,
}: {
  title: string
  subtitle?: ReactNode
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cn(cardShell, 'p-4 md:p-6', className)}>
      <div className="mb-4 flex min-w-0 items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">{title}</h2>
          {subtitle ? <p className="mt-0.5 text-sm text-zinc-500 dark:text-zinc-400">{subtitle}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

export function ReportStat({
  label,
  value,
  hint,
  onClick,
}: {
  label: string
  /** undefined = todavía cargando */
  value: string | number | undefined
  hint?: ReactNode
  onClick?: () => void
}) {
  const Wrapper = onClick ? 'button' : 'div'
  return (
    <Wrapper
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      className={cn(
        'zonat-preserve-surface flex min-w-0 flex-col rounded-2xl border border-zinc-200 bg-white p-4 text-left dark:border-zinc-800 dark:bg-zinc-900/40',
        onClick &&
          'transition-colors hover:border-zinc-300 hover:bg-zinc-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/30 dark:hover:border-zinc-700 dark:hover:bg-zinc-800/40'
      )}
    >
      <span className="text-sm font-medium text-zinc-500 dark:text-zinc-400">{label}</span>
      {value === undefined ? (
        <>
          <span role="status" aria-label="Cargando" className={cn(pulse, 'mt-2 block h-7 w-2/3')} />
          <span className={cn(pulse, 'mt-2 block h-4 w-1/2')} />
        </>
      ) : (
        <>
          <span className="mt-1.5 text-lg font-semibold leading-8 tabular-nums text-zinc-900 dark:text-zinc-50 md:text-2xl">
            {value}
          </span>
          <span className="mt-0.5 text-sm text-zinc-500 dark:text-zinc-400">{hint}</span>
        </>
      )}
    </Wrapper>
  )
}

export type AlertTone = 'success' | 'warning' | 'danger'

const alertIcon: Record<AlertTone, typeof Info> = {
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: XCircle,
}

const alertColor: Record<AlertTone, string> = {
  success: 'text-emerald-600 dark:text-emerald-400',
  warning: 'text-amber-600 dark:text-amber-400',
  danger: 'text-red-600 dark:text-red-400',
}

export function ReportAlert({
  tone,
  title,
  children,
  onClick,
}: {
  tone: AlertTone
  title: string
  children: ReactNode
  onClick?: () => void
}) {
  const Icon = alertIcon[tone]
  const Wrapper = onClick ? 'button' : 'div'
  return (
    <Wrapper
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      className={cn(
        'zonat-preserve-surface -mx-2 flex w-[calc(100%+1rem)] gap-3 rounded-xl px-2 py-2 text-left',
        onClick && 'transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800/50'
      )}
    >
      <Icon className={cn('mt-0.5 h-5 w-5 shrink-0', alertColor[tone])} strokeWidth={1.75} aria-hidden />
      <span className="min-w-0">
        <span className="block text-base font-medium text-zinc-900 dark:text-zinc-50">{title}</span>
        <span className="mt-0.5 block text-sm text-zinc-500 dark:text-zinc-400">{children}</span>
      </span>
    </Wrapper>
  )
}

export type ReportRow = { id: string; cells: ReactNode[]; strong?: boolean; onClick?: () => void }

/** Primera columna a la izquierda; las demás, cifras a la derecha. */
export function ReportTable({ headers, rows }: { headers: string[]; rows: ReportRow[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm sm:text-base">
        <thead>
          <tr className="border-b border-zinc-200 dark:border-zinc-800">
            {headers.map((header, i) => (
              <th
                key={header || i}
                scope="col"
                className={cn(
                  'py-2 text-sm font-medium text-zinc-500 dark:text-zinc-400',
                  i === 0 ? 'text-left' : 'pl-3 text-right'
                )}
              >
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.id}
              onClick={row.onClick}
              className={cn(
                'border-b border-zinc-100 text-zinc-900 last:border-b-0 dark:border-zinc-800/80 dark:text-zinc-100',
                row.strong && 'font-semibold',
                row.onClick && 'cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
              )}
            >
              {row.cells.map((cell, i) => (
                <td
                  key={i}
                  className={cn('py-3', i === 0 ? 'text-left' : 'whitespace-nowrap pl-3 text-right tabular-nums')}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function ReportSkeleton({ className }: { className?: string }) {
  return <div role="status" aria-label="Cargando" className={cn(pulse, 'rounded-xl', className)} />
}

export function ReportEmpty({ children }: { children: ReactNode }) {
  return <p className="py-8 text-center text-base text-zinc-500 dark:text-zinc-400">{children}</p>
}
