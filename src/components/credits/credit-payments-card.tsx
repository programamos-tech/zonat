import type { ReactNode } from 'react'
import { ArrowLeftRight, Banknote, Paperclip, Wallet } from 'lucide-react'
import { ReportSkeleton } from '@/components/reports/report-ui'
import { bogotaDateLabel } from '@/lib/bogota-day'
import { cardShell } from '@/lib/card-shell'
import { cn } from '@/lib/utils'

/** Lo que se necesita de un abono, sea de un cliente o a un proveedor. */
export interface PaymentRow {
  id: string
  amount: number
  paymentDate: string
  paymentMethod: string
  userName: string
  description?: string
  status?: string
  imageUrl?: string
}

type Balance = { totalAmount: number; paidAmount: number }

const METHODS: Record<string, { label: string; icon: typeof Banknote }> = {
  cash: { label: 'Efectivo', icon: Banknote },
  transfer: { label: 'Transferencia', icon: ArrowLeftRight },
  mixed: { label: 'Mixto', icon: Wallet },
}

const muted = 'text-sm text-zinc-500 dark:text-zinc-400'
const currency = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })
const dateLabel = (iso: string) => bogotaDateLabel(iso, { day: 'numeric', month: 'short', year: 'numeric' })
const timeLabel = (iso: string) => bogotaDateLabel(iso, { hour: 'numeric', minute: '2-digit' })

/**
 * Cuánto quedó debiendo después de cada abono. Devuelve null si los abonos no suman lo pagado
 * (algunos créditos viejos): es mejor no mostrar el saldo que mostrar uno equivocado.
 */
export function balancesAfterPayments(credit: Balance, payments: PaymentRow[]): Map<string, number> | null {
  const active = payments
    .filter((p) => p.status !== 'cancelled')
    // Llegan del más reciente al más antiguo: al invertir, los de la misma hora conservan su orden
    .reverse()
    .sort((a, b) => Date.parse(a.paymentDate) - Date.parse(b.paymentDate))
  if (active.length === 0) return null
  const balances = new Map<string, number>()
  let paid = 0
  for (const payment of active) {
    paid += Number(payment.amount) || 0
    balances.set(payment.id, Math.max(0, credit.totalAmount - paid))
  }
  return Math.abs(paid - credit.paidAmount) > 1 ? null : balances
}

function Method({ method }: { method: string }) {
  const { label, icon: Icon } = METHODS[method] ?? { label: method, icon: Wallet }
  return (
    <span className="inline-flex items-center gap-2">
      <Icon className="h-4 w-4 shrink-0 text-zinc-400" strokeWidth={1.75} aria-hidden />
      {label}
    </span>
  )
}

function Amount({ payment }: { payment: PaymentRow }) {
  if (payment.status === 'cancelled') {
    return (
      <>
        <span className="block text-base text-zinc-400 line-through dark:text-zinc-500">{currency.format(payment.amount)}</span>
        <span className="block text-sm text-red-600 dark:text-red-400">Anulado</span>
      </>
    )
  }
  return (
    <span className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">{currency.format(payment.amount)}</span>
  )
}

function Receipt({ url }: { url?: string }) {
  if (!url) return null
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 hover:underline dark:text-emerald-400"
    >
      <Paperclip className="h-3.5 w-3.5 shrink-0" aria-hidden />
      Ver comprobante
    </a>
  )
}

/** `payments`: undefined = cargando, null = no cargaron. */
export function CreditPaymentsCard({
  credit,
  payments,
  action,
  emptyHint = action
    ? 'Cuando el cliente pague una parte, regístrala aquí.'
    : 'Este crédito no tiene pagos registrados.',
}: {
  credit: Balance
  payments: PaymentRow[] | null | undefined
  action?: ReactNode
  emptyHint?: string
}) {
  const balances = payments ? balancesAfterPayments(credit, payments) : null
  const balanceText = (payment: PaymentRow) => {
    const balance = balances?.get(payment.id)
    if (balance === undefined) return '—'
    return balance === 0 ? 'Quedó pago' : currency.format(balance)
  }

  return (
    <section className={cn(cardShell, 'overflow-hidden')}>
      <h2 className="px-4 pb-3 pt-4 text-lg font-semibold text-zinc-900 dark:text-zinc-50 md:px-6 md:pt-5">
        Abonos{payments?.length ? ` (${payments.length})` : ''}
      </h2>

      {payments === undefined ? (
        <div className="space-y-3 px-4 pb-5 md:px-6">
          <ReportSkeleton className="h-12 w-full" />
          <ReportSkeleton className="h-12 w-full" />
        </div>
      ) : payments === null || payments.length === 0 ? (
        <div className="border-t border-zinc-200 px-4 py-10 text-center dark:border-zinc-800">
          <Banknote className="mx-auto h-8 w-8 text-zinc-300 dark:text-zinc-600" strokeWidth={1.5} aria-hidden />
          <p className="mt-3 text-base font-medium text-zinc-900 dark:text-zinc-50">
            {payments === null ? 'No se pudieron cargar los abonos' : 'Todavía no hay abonos'}
          </p>
          <p className={cn('mt-1', muted)}>
            {payments === null
              ? 'Revisa la conexión y vuelve a abrir esta página.'
              : emptyHint}
          </p>
          {payments !== null && action ? <div className="mt-4 flex justify-center">{action}</div> : null}
        </div>
      ) : (
        <>
          <ul className="divide-y divide-zinc-100 border-t border-zinc-200 dark:divide-zinc-800/80 dark:border-zinc-800 md:hidden">
            {payments.map((payment) => (
              <li key={payment.id} className="px-4 py-3 text-base text-zinc-800 dark:text-zinc-200">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="block font-medium text-zinc-900 dark:text-zinc-50">{dateLabel(payment.paymentDate)}</span>
                    <span className={muted}>{timeLabel(payment.paymentDate)}</span>
                  </div>
                  <div className="text-right tabular-nums">
                    <Amount payment={payment} />
                  </div>
                </div>
                <div className={cn('mt-2 flex items-center justify-between gap-3', muted)}>
                  <Method method={payment.paymentMethod} />
                  {balances?.has(payment.id) && (
                    <span className="tabular-nums">
                      {balances.get(payment.id) === 0 ? 'Quedó pago' : `Quedó en ${balanceText(payment)}`}
                    </span>
                  )}
                </div>
                <p className={cn('mt-1 break-words', muted)}>
                  Registró {payment.userName}
                  {payment.description ? ` · ${payment.description}` : ''}
                </p>
                <Receipt url={payment.imageUrl} />
              </li>
            ))}
          </ul>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-base">
              <thead>
                <tr className="border-y border-zinc-200 text-left text-sm text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <th scope="col" className="py-3 pl-6 pr-4 font-medium">Fecha</th>
                  <th scope="col" className="px-4 py-3 font-medium">Forma de pago</th>
                  <th scope="col" className="px-4 py-3 font-medium">Registró</th>
                  <th scope="col" className={cn('px-4 py-3 text-right font-medium', !balances && 'pr-6')}>Abono</th>
                  {balances && <th scope="col" className="py-3 pl-4 pr-6 text-right font-medium">Quedó debiendo</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {payments.map((payment) => (
                  <tr key={payment.id} className="text-zinc-700 dark:text-zinc-300">
                    <td className="whitespace-nowrap py-3 pl-6 pr-4">
                      <span className="block font-medium text-zinc-900 dark:text-zinc-50">{dateLabel(payment.paymentDate)}</span>
                      <span className={cn('block', muted)}>{timeLabel(payment.paymentDate)}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <Method method={payment.paymentMethod} />
                    </td>
                    <td className="px-4 py-3">
                      <span className="block">{payment.userName}</span>
                      {payment.description && (
                        <span className={cn('block max-w-xs break-words', muted)}>{payment.description}</span>
                      )}
                      <Receipt url={payment.imageUrl} />
                    </td>
                    <td className={cn('whitespace-nowrap px-4 py-3 text-right tabular-nums', !balances && 'pr-6')}>
                      <Amount payment={payment} />
                    </td>
                    {balances && (
                      <td className="whitespace-nowrap py-3 pl-4 pr-6 text-right tabular-nums">{balanceText(payment)}</td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  )
}
