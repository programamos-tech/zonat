'use client'

import { useState, useRef, useEffect, type ReactNode } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  AlertTriangle,
  ArrowLeft,
  Printer,
  Ban,
  ExternalLink,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { UserAvatar } from '@/components/ui/user-avatar'
import { Sale, Credit, StoreStockTransfer } from '@/types'
import { CreditsService } from '@/lib/credits-service'
import { StoreStockTransferService } from '@/lib/store-stock-transfer-service'
import { CreditStatusBadge } from '@/components/credits/credit-status-badge'
import {
  getEffectiveCreditStatus,
  isCreditCancelled,
} from '@/lib/credit-status-ui'
import { displayInvoiceNumber } from '@/lib/invoice-number'

// zonat-preserve-surface: sin él, en modo claro el fondo de los hijos tapa las esquinas del borde
const panel =
  'zonat-preserve-surface rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/40'

function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <dt className="text-sm font-medium text-zinc-500 dark:text-zinc-400">{label}</dt>
      <dd className="mt-0.5 text-base text-zinc-900 dark:text-zinc-100">{children}</dd>
    </div>
  )
}

// Mismos colores de estado que la lista de Ventas
function saleStatusBadgeClass(status: string) {
  switch (status) {
    case 'completed':
      return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/25 dark:text-emerald-300'
    case 'pending':
      return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/20 dark:text-yellow-400'
    case 'cancelled':
      return 'bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-400'
    default:
      return 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
  }
}

function saleStatusLabel(status: string) {
  switch (status) {
    case 'completed':
      return 'Completada'
    case 'pending':
      return 'Pendiente'
    case 'draft':
      return 'Borrador'
    case 'cancelled':
      return 'Anulada'
    default:
      return status
  }
}

export interface SaleDetailPageViewProps {
  sale: Sale
  onBack: () => void
  onPrint: (sale: Sale) => void | Promise<void>
  onCancel?: (saleId: string, reason: string) => Promise<{ success: boolean; totalRefund?: number }>
}

export function SaleDetailPageView({ sale, onBack, onPrint, onCancel }: SaleDetailPageViewProps) {
  const [showCancelForm, setShowCancelForm] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [isCancelling, setIsCancelling] = useState(false)
  const [isConfirmingWeb, setIsConfirmingWeb] = useState(false)
  const [webConfirmMessage, setWebConfirmMessage] = useState<string | null>(null)
  const [cancelSuccessMessage, setCancelSuccessMessage] = useState<string | null>(null)
  const cancelFormRef = useRef<HTMLDivElement>(null)
  const [credit, setCredit] = useState<Credit | null>(null)
  const [transfer, setTransfer] = useState<StoreStockTransfer | null>(null)

  useEffect(() => {
    const loadCredit = async () => {
      if (sale.paymentMethod === 'credit') {
        try {
          const creditData = await CreditsService.resolveCreditForSale(sale)
          setCredit(creditData)
        } catch {
          setCredit(null)
        }
      } else {
        setCredit(null)
      }
    }
    loadCredit()
  }, [sale])

  useEffect(() => {
    const MAIN_STORE_ID = '00000000-0000-0000-0000-000000000001'
    const loadTransfer = async () => {
      if (sale.storeId === MAIN_STORE_ID) {
        try {
          const transferData = await StoreStockTransferService.getTransferBySaleId(sale.id)
          setTransfer(transferData)
        } catch {
          setTransfer(null)
        }
      } else {
        setTransfer(null)
      }
    }
    loadTransfer()
  }, [sale])

  useEffect(() => {
    if (showCancelForm && cancelFormRef.current) {
      cancelFormRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [showCancelForm])

  useEffect(() => {
    if (sale.status === 'cancelled') {
      setShowCancelForm(false)
      setCancelReason('')
      setCancelSuccessMessage(null)
    }
  }, [sale.status])

  const getCreditId = (c: Credit): string => {
    const clientInitials = c.clientName
      .split(' ')
      .map((word) => word.charAt(0).toUpperCase())
      .join('')
      .substring(0, 2)
      .padEnd(2, 'X')
    const creditSuffix = c.id.substring(c.id.length - 6).toLowerCase()
    return `${clientInitials}${creditSuffix}`
  }

  const getTransferId = (t: StoreStockTransfer): string => {
    if (t.transferNumber) return t.transferNumber.replace('TRF-', '')
    return t.id.substring(t.id.length - 8).toUpperCase()
  }

  const getInvoiceNumber = (s: Sale) => displayInvoiceNumber(s.invoiceNumber)

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: 'COP',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount)

  const formatDateTime = (dateString: string) =>
    new Date(dateString).toLocaleString('es-CO', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })

  const getPaymentMethodLabel = (method: string) => {
    switch (method) {
      case 'cash':
        return 'Efectivo/Contado'
      case 'credit':
        return 'Crédito'
      case 'transfer':
        return transfer ? 'Traslado' : 'Transferencia'
      case 'warranty':
        return 'Garantía'
      case 'mixed':
        return 'Mixto'
      default:
        return method
    }
  }

  const handleShowCancelForm = () => {
    setShowCancelForm(true)
    setCancelReason('')
    setCancelSuccessMessage(null)
  }

  const handleCancel = async () => {
    if (!cancelReason.trim() || !onCancel) return
    if (cancelReason.trim().length < 10) {
      setCancelSuccessMessage(
        '⚠️ El motivo de anulación debe tener al menos 10 caracteres para mayor claridad. Por favor, proporciona una descripción más detallada.'
      )
      return
    }
    setIsCancelling(true)
    setCancelSuccessMessage(null)
    try {
      const result = await onCancel(sale.id, cancelReason)
      if (result?.totalRefund && result.totalRefund > 0) {
        setCancelSuccessMessage(
          `Venta anulada exitosamente.\n\nReembolso total: $${result.totalRefund.toLocaleString()}\nProductos devueltos al stock\nCrédito y abonos anulados`
        )
      } else {
        setCancelSuccessMessage('Venta anulada exitosamente.\n\nProductos devueltos al stock')
      }
      setTimeout(() => {
        setShowCancelForm(false)
        setCancelReason('')
        setCancelSuccessMessage(null)
      }, 3000)
    } catch {
      setCancelSuccessMessage('Error al anular la venta. Por favor, inténtalo de nuevo.')
    } finally {
      setIsCancelling(false)
    }
  }

  // Venta a crédito cuyo crédito aún no carga: no afirmar que ya se cobró
  const creditUnknown = sale.paymentMethod === 'credit' && !credit && sale.status !== 'cancelled'
  const hasDiscounts = sale.items.some((item) => (item.discount || 0) > 0)
  const titleInvoice = getInvoiceNumber(sale)
  const canVoid = sale.status !== 'cancelled' && sale.status !== 'draft' && !transfer && Boolean(onCancel)
  const saleCancelled = sale.status === 'cancelled'
  const creditClosed = Boolean(credit && (isCreditCancelled(credit) || credit.status === 'cancelled'))
  const paidOnCredit = credit ? credit.paidAmount : sale.total
  // Factura/crédito anulados: no mostrar saldo pendiente residual (ni cruce entre tiendas).
  const pendingCredit =
    saleCancelled || creditClosed ? 0 : credit ? Math.max(0, credit.pendingAmount) : 0
  const displayPaidOnCredit =
    saleCancelled || creditClosed ? 0 : paidOnCredit

  return (
    <div className="min-h-screen space-y-4 overflow-x-hidden bg-white py-4 pb-28 dark:bg-neutral-950 md:space-y-6 md:py-6 xl:pb-8">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-start gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onBack}
            disabled={isCancelling}
            className="-ml-2 shrink-0"
            aria-label="Volver"
          >
            <ArrowLeft className="h-5 w-5" strokeWidth={1.5} />
          </Button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 md:text-3xl">
                Factura {titleInvoice}
              </h1>
              <Badge
                className={cn(
                  'inline-flex items-center gap-1.5 border-transparent px-3 py-1 text-sm font-medium',
                  saleStatusBadgeClass(sale.status)
                )}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
                {saleStatusLabel(sale.status)}
              </Badge>
              {sale.orderSource === 'web' && (
                <Badge className="border-transparent bg-sky-100 text-sm font-medium text-sky-800 dark:bg-sky-900/25 dark:text-sky-300">
                  Pedido web
                </Badge>
              )}
            </div>
            <p className="mt-1 text-base text-zinc-500 dark:text-zinc-400">{formatDateTime(sale.createdAt)}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canVoid && (
            <Button
              size="sm"
              variant="outline"
              className="h-11 flex-1 whitespace-nowrap border-red-500/40 text-base text-red-700 hover:bg-red-500/[0.08] dark:border-red-500/35 dark:bg-transparent dark:text-red-400 dark:hover:bg-red-950/50 sm:flex-none"
              onClick={handleShowCancelForm}
              disabled={isCancelling}
            >
              <Ban className="h-4 w-4" strokeWidth={1.5} />
              Anular factura
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            type="button"
            className="h-11 flex-1 whitespace-nowrap text-base sm:flex-none"
            onClick={() => void onPrint(sale)}
            disabled={isCancelling}
          >
            <Printer className="h-4 w-4" strokeWidth={1.5} />
            Imprimir ticket
          </Button>
        </div>
      </header>

      <div className="w-full min-w-0">
        {cancelSuccessMessage && (
          <div
            className={cn(
              'mb-6 rounded-xl border-2 p-4',
              cancelSuccessMessage.includes('exitosamente')
                ? 'border-emerald-200 bg-emerald-50/90 dark:border-emerald-800 dark:bg-emerald-950/30'
                : 'border-red-200 bg-red-50/90 dark:border-red-800 dark:bg-red-950/30'
            )}
          >
            <div className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
              {cancelSuccessMessage.split('\n').map((line, index) => (
                <div key={index} className={index === 0 ? 'font-semibold' : ''}>
                  {line}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mb-4 grid grid-cols-2 gap-3 md:mb-6 md:grid-cols-3">
          {[
            { label: 'Total', value: sale.total, color: 'text-zinc-900 dark:text-zinc-50' },
            {
              label: sale.paymentMethod === 'credit' ? 'Pagado' : 'Cobrado',
              value: creditUnknown ? null : credit ? displayPaidOnCredit : saleCancelled ? 0 : paidOnCredit,
              color: 'text-emerald-700 dark:text-emerald-400'
            },
            {
              label: 'Pendiente',
              value: creditUnknown ? null : pendingCredit,
              color: pendingCredit > 0 ? 'text-red-600 dark:text-red-400' : 'text-zinc-900 dark:text-zinc-50'
            }
          ].map((amount, i) => (
            <div key={amount.label} className={cn(panel, 'p-4', i === 0 && 'col-span-2 md:col-span-1')}>
              <p className="text-sm font-medium text-zinc-500 dark:text-zinc-400">{amount.label}</p>
              <p className={cn('whitespace-nowrap text-xl font-semibold tabular-nums leading-tight lg:text-2xl xl:text-3xl', amount.color)}>
                {amount.value == null ? '—' : formatCurrency(amount.value)}
              </p>
            </div>
          ))}
        </div>

        <div className="flex min-w-0 flex-col gap-4 lg:flex-row-reverse lg:items-start lg:gap-6">
          <aside className="w-full min-w-0 shrink-0 lg:w-80 xl:w-96">
            <div className={panel}>
              <h2 className="px-4 pt-4 text-lg font-semibold text-zinc-900 dark:text-zinc-50 md:px-6 md:pt-5">Datos de la venta</h2>
              <section className="divide-y divide-zinc-100 dark:divide-zinc-800">
                <div className="px-4 py-4 md:px-6">
                  <div className="flex items-center gap-3">
                    <UserAvatar
                      name={sale.clientName || 'Cliente'}
                      seed={sale.clientId}
                      size="md"
                      className="ring-1 ring-zinc-200/80 dark:ring-zinc-700"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-lg font-semibold leading-snug text-zinc-900 dark:text-zinc-50">
                        {sale.clientName}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="px-4 py-4 md:px-6">
                  <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1">
                    {sale.sellerName && (
                      <Field label="Vendedor">
                        {sale.sellerName}
                        {sale.sellerEmail && (
                          <span className="block break-all text-sm text-zinc-500 dark:text-zinc-400">{sale.sellerEmail}</span>
                        )}
                      </Field>
                    )}
                    <Field label="Tipo de pago">
                      {transfer ? (
                        <span className="text-orange-700 dark:text-orange-400">{getPaymentMethodLabel(sale.paymentMethod)}</span>
                      ) : (
                        getPaymentMethodLabel(sale.paymentMethod)
                      )}
                    </Field>
                    {credit && (
                      <Field label="Crédito">
                        <Link
                          href={`/payments/${credit.clientId}/credit/${credit.id}`}
                          className="inline-flex items-center gap-1 font-mono text-base text-blue-600 hover:underline dark:text-blue-400"
                        >
                          #{getCreditId(credit)}
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                      </Field>
                    )}
                    {transfer && (sale.paymentMethod === 'transfer' || sale.paymentMethod === 'mixed') && (
                      <Field label="Traslado">
                        <span className="font-mono text-orange-700 dark:text-orange-400">
                          {transfer.transferNumber || `#${getTransferId(transfer)}`}
                        </span>
                      </Field>
                    )}
                    <Field label="ID interno">
                      <span className="break-all font-mono text-xs text-zinc-500 dark:text-zinc-400">{sale.id}</span>
                    </Field>
                  </dl>
                </div>
                {sale.paymentMethod === 'mixed' && sale.payments && sale.payments.length > 0 && (
                  <div className="px-4 py-4 md:px-6">
                    <h4 className="mb-2 text-sm font-medium text-zinc-500 dark:text-zinc-400">Desglose de pago mixto</h4>
                    <div className="space-y-2">
                      {sale.payments.map((payment, index) => (
                        <div
                          key={index}
                          className="flex items-center justify-between gap-3 text-base"
                        >
                          <span className="text-zinc-700 dark:text-zinc-300">{getPaymentMethodLabel(payment.paymentType)}</span>
                          <span className="whitespace-nowrap font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                            {formatCurrency(payment.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {sale.orderSource === 'web' && (
                  <div className="px-4 py-4 md:px-6">
                    <h4 className="mb-3 text-sm font-medium text-zinc-500 dark:text-zinc-400">
                      Pedido tienda virtual
                    </h4>
                    <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {sale.customerPhone && <Field label="Teléfono">{sale.customerPhone}</Field>}
                      {sale.customerEmail && <Field label="Correo">{sale.customerEmail}</Field>}
                      {sale.customerAddress && <Field label="Entrega">{sale.customerAddress}</Field>}
                      {sale.customerNotes && <Field label="Notas">{sale.customerNotes}</Field>}
                    </dl>
                    {sale.paymentProofUrl && (
                      <div className="mt-4">
                        <p className="mb-2 text-xs font-medium text-zinc-500">Comprobante de transferencia</p>
                        <a
                          href={sale.paymentProofUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
                        >
                          Ver comprobante
                        </a>
                      </div>
                    )}
                    {webConfirmMessage && (
                      <p className="mt-4 text-sm text-emerald-700 dark:text-emerald-400">{webConfirmMessage}</p>
                    )}
                    {sale.status === 'pending' && (
                      <Button
                        type="button"
                        className="mt-4"
                        disabled={isConfirmingWeb || !sale.paymentProofUrl}
                        onClick={async () => {
                          setIsConfirmingWeb(true)
                          setWebConfirmMessage(null)
                          try {
                            const res = await fetch(`/api/tienda/orders/${sale.id}/confirm`, {
                              method: 'POST'
                            })
                            const data = await res.json()
                            if (!res.ok) {
                              throw new Error(data.error || 'No se pudo confirmar')
                            }
                            setWebConfirmMessage('Pedido confirmado. Stock descontado y venta completada.')
                            window.location.reload()
                          } catch (err: unknown) {
                            setWebConfirmMessage(
                              err instanceof Error ? err.message : 'Error al confirmar pedido'
                            )
                          } finally {
                            setIsConfirmingWeb(false)
                          }
                        }}
                      >
                        {isConfirmingWeb ? 'Confirmando…' : 'Confirmar pedido web'}
                      </Button>
                    )}
                  </div>
                )}
                {sale.status === 'cancelled' && sale.cancellationReason && (
                  <div className="px-4 py-4 md:px-6">
                    <div className="rounded-lg border border-red-200/80 bg-red-50/80 p-3 dark:border-red-900/40 dark:bg-red-950/25">
                      <div className="text-xs font-semibold uppercase tracking-wide text-red-800 dark:text-red-300">
                        Motivo de anulación
                      </div>
                      <p className="mt-2 whitespace-pre-wrap text-sm text-zinc-800 dark:text-zinc-200">
                        {sale.cancellationReason}
                      </p>
                    </div>
                  </div>
                )}
                {sale.status !== 'cancelled' && transfer && (
                  <div className="px-4 py-4 md:px-6">
                    <p className="flex items-center gap-2 text-sm text-cyan-700 dark:text-cyan-400">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      Esta factura solo puede anularse desde Transferencias.
                    </p>
                  </div>
                )}
              </section>
            </div>
          </aside>

          <div className="min-w-0 flex-1 space-y-4 lg:space-y-6">
            <div className={panel}>
              <h2 className="px-4 pt-4 text-lg font-semibold text-zinc-900 dark:text-zinc-50 md:px-6 md:pt-5">
                Productos vendidos
              </h2>
              <div className="p-4 pt-2 md:px-6 md:pb-5">
                <div className="overflow-x-auto overscroll-x-contain scrollbar-hide">
                  <table className="w-full min-w-[480px] text-left text-base">
                    <thead>
                      <tr className="border-b border-zinc-200 text-sm font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                        <th className="pb-2 pr-3">Producto</th>
                        <th className="pb-2 pr-3 text-right">Cantidad</th>
                        <th className="pb-2 pr-3 text-right">Precio</th>
                        {hasDiscounts && <th className="pb-2 pr-3 text-right">Descuento</th>}
                        <th className="pb-2 text-right">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                      {sale.items.map((item) => {
                        const baseTotal = item.quantity * item.unitPrice
                        const discountAmount =
                          item.discountType === 'percentage'
                            ? (baseTotal * (item.discount || 0)) / 100
                            : item.discount || 0
                        const subtotalAfterDiscount = Math.max(0, baseTotal - discountAmount)
                        return (
                          <tr key={item.id}>
                            <td className="py-3 pr-3 align-top">
                              <div className="font-medium text-zinc-900 dark:text-zinc-100">{item.productName}</div>
                              <div className="text-sm text-zinc-500 dark:text-zinc-400">
                                Ref: {item.productReferenceCode || 'N/A'}
                              </div>
                            </td>
                            <td className="py-3 pr-3 text-right align-top tabular-nums text-zinc-900 dark:text-zinc-100">{item.quantity}</td>
                            <td className="whitespace-nowrap py-3 pr-3 text-right align-top tabular-nums text-zinc-700 dark:text-zinc-300">
                              {formatCurrency(item.unitPrice)}
                            </td>
                            {hasDiscounts && (
                            <td className="py-3 pr-3 whitespace-nowrap text-right align-top text-zinc-600 dark:text-zinc-400">
                              {item.discount && item.discount > 0
                                ? item.discountType === 'percentage'
                                  ? `${item.discount}%`
                                  : formatCurrency(item.discount)
                                : '—'}
                            </td>
                            )}
                            <td className="whitespace-nowrap py-3 text-right align-top font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                              {formatCurrency(subtotalAfterDiscount)}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {credit && sale.paymentMethod === 'credit' && (
              <div className={panel}>
                <h2 className="px-4 pt-4 text-lg font-semibold text-zinc-900 dark:text-zinc-50 md:px-6 md:pt-5">Crédito asociado</h2>
                <div className="px-4 py-4 md:px-6">
                  <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <Field label="Total adeudado">
                      <span className="text-lg font-semibold tabular-nums">
                        {formatCurrency(pendingCredit)}
                      </span>
                    </Field>
                    <Field label="Valor del crédito">
                      {formatCurrency(saleCancelled || creditClosed ? 0 : credit.totalAmount)}
                    </Field>
                    <Field label="Estado">
                      <CreditStatusBadge
                        status={saleCancelled || creditClosed ? 'cancelled' : getEffectiveCreditStatus(credit)}
                        credit={credit}
                        className="mt-1"
                      />
                    </Field>
                  </dl>
                  <Link
                    href={`/payments/${credit.clientId}/credit/${credit.id}`}
                    className={cn(
                      'mt-4 inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-white px-3.5 text-sm font-medium text-zinc-800 transition-colors hover:bg-zinc-50',
                      'dark:border-zinc-600 dark:bg-zinc-950/40 dark:text-zinc-200 dark:hover:bg-zinc-900/70'
                    )}
                  >
                    Ver detalle del crédito y pagos
                    <ExternalLink className="h-4 w-4 shrink-0" aria-hidden />
                  </Link>
                </div>
              </div>
            )}

            {showCancelForm && (
              <div ref={cancelFormRef} className={panel}>
                <div className="border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
                  <h2 className="flex items-center gap-2 text-lg font-semibold text-red-700 dark:text-red-400">
                    <AlertTriangle className="h-4 w-4" strokeWidth={1.5} />
                    Anular factura
                  </h2>
                  <p className="mt-0.5 text-sm text-zinc-500 dark:text-zinc-400">
                    Describe el motivo con al menos 10 caracteres.
                  </p>
                </div>
                <div className="space-y-4 px-4 py-4 md:px-6">
                  <textarea
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="Describe detalladamente el motivo de la anulación…"
                    disabled={isCancelling}
                    rows={4}
                    className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-400/25 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
                  />
                  <div className="text-right text-xs text-zinc-500">
                    <span className={cancelReason.length < 10 ? 'text-red-600' : ''}>
                      {cancelReason.length}/10 caracteres mínimo
                    </span>
                  </div>
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button type="button" variant="outline" onClick={() => setShowCancelForm(false)} disabled={isCancelling}>
                      Cancelar
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      onClick={() => void handleCancel()}
                      disabled={!cancelReason.trim() || cancelReason.trim().length < 10 || isCancelling}
                    >
                      {isCancelling ? 'Anulando…' : 'Confirmar anulación'}
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
