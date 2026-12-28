import type { ReactNode } from 'react'
import { ExternalLink, FileText, Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CreditPaymentsCard, type PaymentRow } from '@/components/credits/credit-payments-card'
import { formatCurrency, mutedClass } from '@/components/supplier-invoices/payable-ui'
import { bogotaDateLabel } from '@/lib/bogota-day'
import { cardShell } from '@/lib/card-shell'
import { daysAgoLabel, formatInvoiceDate, invoicePending, invoiceStatus } from '@/lib/supplier-payables'
import { cn } from '@/lib/utils'
import type { SupplierInvoice, SupplierPaymentRecord } from '@/types'

const isPdf = (ref: string, url: string) => /\.pdf(\?|$)/i.test(ref) || /\.pdf(\?|$)/i.test(url)

function toPaymentRow(payment: SupplierPaymentRecord): PaymentRow {
  // Los abonos mixtos muestran cuánto fue en efectivo y cuánto por transferencia
  const split =
    payment.paymentMethod === 'mixed' && payment.cashAmount != null && payment.transferAmount != null
      ? `Efectivo ${formatCurrency(payment.cashAmount)} · Transferencia ${formatCurrency(payment.transferAmount)}`
      : ''
  return { ...payment, description: [split, payment.notes?.trim()].filter(Boolean).join(' · ') || undefined }
}

function Attachments({ invoice }: { invoice: SupplierInvoice }) {
  const urls = invoice.attachmentUrls ?? []
  return (
    <section className={cn(cardShell, 'p-4 md:p-6')}>
      <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
        Fotos de la factura{urls.length > 1 ? ` (${urls.length})` : ''}
      </h2>
      {urls.length === 0 ? (
        <p className={cn('mt-2', mutedClass)}>Esta factura no tiene fotos ni archivos.</p>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {urls.map((url, i) => (
            <li key={url}>
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="group block overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800"
              >
                {isPdf(invoice.attachmentRefs?.[i] ?? '', url) ? (
                  <span className="flex h-48 items-center justify-center">
                    <FileText className="h-12 w-12 text-red-600 dark:text-red-400" strokeWidth={1.25} aria-hidden />
                  </span>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={url}
                    alt={`Foto ${i + 1} de la factura ${invoice.invoiceNumber}`}
                    loading="lazy"
                    className="h-48 w-full object-cover object-top transition-opacity group-hover:opacity-90"
                  />
                )}
                <span className="flex items-center justify-between gap-2 border-t border-zinc-200 px-3 py-2.5 text-sm font-medium text-zinc-700 dark:border-zinc-800 dark:text-zinc-300">
                  Ver completa
                  <ExternalLink className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden />
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** `payments`: undefined = cargando, null = no cargaron. */
export function SupplierInvoiceDetailView({
  invoice,
  payments,
  onPay,
  onEditSupplier,
}: {
  invoice: SupplierInvoice
  payments: SupplierPaymentRecord[] | null | undefined
  onPay?: () => void
  onEditSupplier?: () => void
}) {
  const status = invoiceStatus(invoice)
  const cancelled = status === 'cancelled'
  const pending = invoicePending(invoice)
  const paidPercent =
    invoice.totalAmount > 0 ? Math.min(100, Math.round((invoice.paidAmount / invoice.totalAmount) * 100)) : 0

  const details: { label: string; value: ReactNode }[] = [
    { label: 'Proveedor', value: invoice.supplierName || 'Sin proveedor' },
    { label: 'Número de factura', value: invoice.invoiceNumber },
    {
      label: 'Fecha de la factura',
      value: (
        <>
          {formatInvoiceDate(invoice.issueDate)}
          {pending > 0 && <span className={cn('block font-normal', mutedClass)}>{daysAgoLabel(invoice.issueDate)}</span>}
        </>
      ),
    },
    ...(invoice.dueDate
      ? [
          {
            label: status === 'overdue' ? 'Venció' : 'Vence',
            value: (
              <span className={cn(status === 'overdue' && 'text-red-600 dark:text-red-400')}>
                {formatInvoiceDate(invoice.dueDate)}
              </span>
            ),
          },
        ]
      : []),
    {
      label: 'Se registró',
      value: bogotaDateLabel(invoice.createdAt, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      }),
    },
    ...(invoice.notes?.trim()
      ? [{ label: 'Nota', value: <span className="whitespace-pre-wrap font-normal">{invoice.notes.trim()}</span> }]
      : []),
  ]

  return (
    <div className="grid items-start gap-4 md:gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-4 md:space-y-6">
        <section className={cn(cardShell, 'p-4 md:p-6')}>
          <p className="text-base text-zinc-500 dark:text-zinc-400">
            {cancelled ? 'Factura anulada por' : pending > 0 ? 'Debes' : 'Ya pagaste todo'}
          </p>
          <p
            className={cn(
              'mt-1 text-4xl font-semibold tracking-tight tabular-nums text-zinc-900 dark:text-zinc-50',
              cancelled && 'text-zinc-400 line-through dark:text-zinc-500'
            )}
          >
            {formatCurrency(cancelled ? invoice.totalAmount : pending)}
          </p>
          {cancelled ? (
            invoice.cancellationReason && (
              <p className="mt-4 whitespace-pre-wrap break-words text-base text-zinc-700 dark:text-zinc-300">
                <span className={cn('block', mutedClass)}>Motivo</span>
                {invoice.cancellationReason}
              </p>
            )
          ) : (
            <>
              <div
                role="progressbar"
                aria-label="Parte pagada de la factura"
                aria-valuenow={paidPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                className="zonat-preserve-surface mt-5 h-2.5 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800"
              >
                <div
                  className="zonat-preserve-surface h-full rounded-full bg-emerald-600 dark:bg-emerald-500"
                  style={{ width: `${paidPercent}%` }}
                />
              </div>
              <div className="mt-3 flex flex-wrap justify-between gap-x-6 gap-y-1 text-base text-zinc-500 dark:text-zinc-400">
                <span>
                  Has pagado{' '}
                  <span className="font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">
                    {formatCurrency(invoice.paidAmount)}
                  </span>{' '}
                  ({paidPercent}%)
                </span>
                <span>
                  Total{' '}
                  <span className="font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">
                    {formatCurrency(invoice.totalAmount)}
                  </span>
                </span>
              </div>
            </>
          )}
        </section>

        <CreditPaymentsCard
          credit={invoice}
          payments={payments?.map(toPaymentRow) ?? (payments as null | undefined)}
          emptyHint={
            onPay ? 'Cuando le pagues una parte al proveedor, regístrala aquí.' : 'Esta factura no tiene pagos registrados.'
          }
          action={
            onPay && (
              <Button type="button" variant="outline" size="sm" className="h-11" onClick={onPay}>
                Registrar abono
              </Button>
            )
          }
        />

        <Attachments invoice={invoice} />
      </div>

      <section className={cn(cardShell, 'p-4 md:p-6')}>
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">Datos de la factura</h2>
        <dl className="mt-4 space-y-4 text-base">
          {details.map(({ label, value }) => (
            <div key={label}>
              <dt className={mutedClass}>{label}</dt>
              <dd className="mt-0.5 break-words font-medium text-zinc-900 dark:text-zinc-50">{value}</dd>
            </div>
          ))}
        </dl>
        {onEditSupplier && (
          <Button type="button" variant="outline" size="sm" className="mt-5 h-11 w-full" onClick={onEditSupplier}>
            <Pencil className="h-4 w-4 shrink-0" aria-hidden />
            Editar proveedor
          </Button>
        )}
      </section>
    </div>
  )
}
