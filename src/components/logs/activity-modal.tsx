'use client'

import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { Activity as ActivityIcon, ArrowRight, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ActivityUser, activityDay, activityTime } from '@/components/logs/activity-ui'
import { formatCurrency, mutedClass } from '@/components/supplier-invoices/payable-ui'
import { describeActivity } from '@/lib/activity-log'
import type { LogEntry } from '@/lib/logs-service'
import { cn } from '@/lib/utils'

const sectionTitle = 'mb-2 text-base font-semibold text-zinc-900 dark:text-zinc-50'
const box = 'divide-y divide-zinc-100 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800'

export function ActivityModal({ log, onClose }: { log: LogEntry; onClose: () => void }) {
  const router = useRouter()
  const activity = describeActivity(log)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return createPortal(
    <div
      className="zonat-modal-scrim fixed inset-0 z-[100] flex items-center justify-center p-3 backdrop-blur-sm sm:p-4 xl:left-60"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="activity-modal-title"
        className="zonat-preserve-surface flex max-h-[min(90dvh,calc(100dvh-2rem))] w-full max-w-[42rem] flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white text-base text-zinc-900 shadow-2xl dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3.5 dark:border-zinc-800 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <ActivityIcon className="h-5 w-5 shrink-0 text-brand-lime" strokeWidth={1.5} aria-hidden />
            <div className="min-w-0">
              <h2 id="activity-modal-title" className="text-xl font-semibold leading-tight tracking-tight text-zinc-900 dark:text-zinc-50">
                {activity.title}
              </h2>
              <p className={cn('mt-0.5', mutedClass)}>
                {activityDay(log.created_at)}, {activityTime(log.created_at)}
              </p>
            </div>
          </div>
          <Button type="button" variant="ghost" size="sm" className="h-10 w-10 shrink-0 p-0" onClick={onClose} aria-label="Cerrar">
            <X className="h-5 w-5" strokeWidth={1.5} />
          </Button>
        </div>

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <ActivityUser log={log} />
            {activity.amount !== undefined && (
              <span className="text-2xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">{formatCurrency(activity.amount)}</span>
            )}
          </div>

          {activity.facts.length > 0 ? (
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              {activity.facts.map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <dt className={mutedClass}>{label}</dt>
                  <dd className="break-words">{value}</dd>
                </div>
              ))}
            </dl>
          ) : (
            activity.subject && <p className="break-words">{activity.subject}</p>
          )}

          {activity.changes.length > 0 && (
            <section>
              <h3 className={sectionTitle}>Qué cambió</h3>
              <ul className={box}>
                {activity.changes.map((change) => (
                  <li key={change.label} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                    <span className={mutedClass}>{change.label}</span>
                    <span className="flex min-w-0 flex-wrap items-center gap-2 tabular-nums">
                      <span className="break-words text-zinc-500 dark:text-zinc-400">{change.from}</span>
                      <ArrowRight className="h-4 w-4 shrink-0 text-zinc-400" strokeWidth={1.5} aria-label="ahora" />
                      <span className="break-words font-medium">{change.to}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {activity.products.map((group) => (
            <section key={group.title}>
              <h3 className={sectionTitle}>{group.title}</h3>
              <ul className={box}>
                {group.items.map((item, i) => (
                  <li key={i} className="flex items-start justify-between gap-4 px-4 py-3">
                    <span className="min-w-0">
                      <span className="block break-words font-medium">{item.name}</span>
                      <span className={cn('block', mutedClass)}>
                        {[item.reference && `Ref. ${item.reference}`, ...item.stock].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <span className="shrink-0 text-right tabular-nums">
                      {item.unitPrice === undefined ? (
                        <span className="font-medium">× {item.quantity.toLocaleString('es-CO')}</span>
                      ) : (
                        <>
                          <span className="block font-medium">{formatCurrency(item.unitPrice * item.quantity)}</span>
                          <span className={cn('block', mutedClass)}>
                            {item.quantity.toLocaleString('es-CO')} × {formatCurrency(item.unitPrice)}
                          </span>
                        </>
                      )}
                    </span>
                  </li>
                ))}
                {group.more > 0 && <li className={cn('px-4 py-3', mutedClass)}>Y {group.more} más; están en la factura.</li>}
              </ul>
            </section>
          ))}

          {activity.note && <p className={mutedClass}>{activity.note}</p>}
        </div>

        <div className="flex shrink-0 justify-end gap-2 border-t border-zinc-200 px-4 py-3.5 dark:border-zinc-800 sm:px-6">
          <Button type="button" variant="outline" size="sm" className="h-11 flex-1 text-base sm:flex-none" onClick={onClose}>
            Cerrar
          </Button>
          {activity.saleId && (
            <Button type="button" size="sm" className="h-11 flex-1 text-base sm:flex-none" onClick={() => router.push(`/sales/${activity.saleId}`)}>
              Ver factura
            </Button>
          )}
        </div>
      </div>
    </div>,
    document.body
  )
}
