'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  DollarSign,
  ArrowLeft,
  XCircle
} from 'lucide-react'
import { RoleProtectedRoute } from '@/components/auth/role-protected-route'
import { Credit, PaymentRecord } from '@/types'
import { CreditsService } from '@/lib/credits-service'
import { PaymentModal } from '@/components/credits/payment-modal'
import { UserAvatar } from '@/components/ui/user-avatar'
import { CreditStatusBadge } from '@/components/credits/credit-status-badge'
import { ReportCard, ReportEmpty, ReportSkeleton, ReportStat, ReportTable } from '@/components/reports/report-ui'
import { bogotaDateLabel } from '@/lib/bogota-day'
import { cardShell } from '@/lib/card-shell'
import {
  formatCreditDueDate,
  getEffectiveCreditStatus,
  isCreditCancelled,
} from '@/lib/credit-status-ui'

const METHOD_LABEL: Record<string, string> = { cash: 'Efectivo', transfer: 'Transferencia', mixed: 'Mixto' }

function getCreditDescription(credit: Credit): string {
  const clientInitials = credit.clientName
    .split(' ')
    .map(word => word.charAt(0).toUpperCase())
    .join('')
    .substring(0, 2)
    .padEnd(2, 'X')
  const creditSuffix = credit.id.substring(credit.id.length - 6).toLowerCase()
  return `${clientInitials}${creditSuffix}`
}

export default function CreditDetailPage() {
  const params = useParams()
  const router = useRouter()
  const clientId = params.clientId as string
  const creditId = params.creditId as string

  const [credit, setCredit] = useState<Credit | null>(null)
  const [paymentHistory, setPaymentHistory] = useState<PaymentRecord[] | null | undefined>(undefined)
  const [isLoading, setIsLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false)

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: 'COP',
      minimumFractionDigits: 0
    }).format(amount)

  const formatDateTime = (dateString: string) =>
    new Date(dateString).toLocaleString('es-CO', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    })

  const loadCredit = useCallback(async () => {
    try {
      setIsLoading(true)
      const c = await CreditsService.getCreditById(creditId)
      if (!c || c.clientId !== clientId) {
        setNotFound(true)
        setCredit(null)
        return
      }
      setCredit(c)
      setNotFound(false)
      // El crédito se ve de una vez; los abonos llegan un momento después
      setIsLoading(false)
      setPaymentHistory(await CreditsService.getPaymentHistory(c).catch(() => null))
    } catch {
      setNotFound(true)
      setCredit(null)
    } finally {
      setIsLoading(false)
    }
  }, [creditId, clientId])

  useEffect(() => {
    if (creditId && clientId) loadCredit()
  }, [creditId, clientId, loadCredit])

  const handleAddPayment = async (paymentData: Partial<PaymentRecord>) => {
    if (!credit) return
    try {
      const paymentRecord = await CreditsService.createPaymentRecord({
        creditId: credit.id,
        amount: paymentData.amount!,
        paymentDate: paymentData.paymentDate!,
        paymentMethod: paymentData.paymentMethod!,
        cashAmount: paymentData.cashAmount,
        transferAmount: paymentData.transferAmount,
        description: paymentData.description,
        userId: paymentData.userId,
        userName: paymentData.userName
      })

      const paymentAmount = paymentData.amount!
      const newPaidAmount = credit.paidAmount + paymentAmount
      const newPendingAmount = Math.max(0, credit.totalAmount - newPaidAmount)
      const newStatus = newPendingAmount <= 0 ? 'completed' : 'partial'

      await CreditsService.updateCredit(credit.id, {
        paidAmount: newPaidAmount,
        pendingAmount: newPendingAmount,
        status: newStatus,
        lastPaymentAmount: paymentAmount,
        lastPaymentDate: paymentData.paymentDate!,
        lastPaymentUser: paymentRecord.userId ?? ''
      })

      setIsPaymentModalOpen(false)
      await loadCredit()
    } catch {
      alert('Error al agregar el pago. Por favor intenta de nuevo.')
    }
  }

  const canPay =
    credit !== null && credit.pendingAmount > 0 && !isCreditCancelled(credit) && credit.status !== 'cancelled'
  const creditDisplayStatus = credit ? getEffectiveCreditStatus(credit) : 'pending'

  return (
    <RoleProtectedRoute module="payments" requiredAction="view">
      <div className="min-h-screen space-y-4 bg-white py-4 pb-24 dark:bg-neutral-950 md:space-y-6 md:py-6 xl:pb-8">
        {isLoading && (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="w-9"
              title="Volver al cliente"
              aria-label="Volver al cliente"
              onClick={() => router.push(`/payments/${clientId}`)}
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
            </Button>
          </div>
        )}

        {isLoading ? (
          <Card className={cardShell}>
            <CardContent className="p-12">
              <div className="flex flex-col items-center justify-center gap-3">
                <div className="h-10 w-10 animate-spin rounded-full border-2 border-zinc-200 border-t-zinc-600 dark:border-zinc-700 dark:border-t-zinc-300" />
                <p className="text-sm text-zinc-500 dark:text-zinc-400">Cargando crédito…</p>
              </div>
            </CardContent>
          </Card>
        ) : notFound || !credit ? (
          <Card className={cardShell}>
            <CardContent className="p-12 text-center">
              <p className="text-sm text-zinc-600 dark:text-zinc-300">No se encontró este crédito.</p>
              <Button variant="outline" className="mt-4" onClick={() => router.push(`/payments/${clientId}`)}>
                Volver al cliente
              </Button>
            </CardContent>
          </Card>
        ) : (
          <>
            <header className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex min-w-0 items-center gap-4">
                <UserAvatar name={credit.clientName} seed={clientId} size="lg" className="shrink-0" />
                <div className="min-w-0">
                  <h1 className="break-words text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 md:text-3xl">
                    {credit.clientName}
                  </h1>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-base text-zinc-500 dark:text-zinc-400">
                    <span>Crédito #{getCreditDescription(credit)}</span>
                    {credit.saleId ? (
                      <Link
                        href={`/sales/${credit.saleId}?from=${encodeURIComponent(`/payments/${clientId}/credit/${creditId}`)}`}
                        className="font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                        title="Ver detalle de la factura"
                      >
                        Factura {credit.invoiceNumber}
                      </Link>
                    ) : (
                      <span>Factura {credit.invoiceNumber}</span>
                    )}
                    <CreditStatusBadge status={creditDisplayStatus} credit={credit} />
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-11 flex-1 sm:flex-none"
                  onClick={() => router.push(`/payments/${clientId}`)}
                >
                  <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
                  Volver
                </Button>
                {canPay && (
                  <Button
                    type="button"
                    size="sm"
                    className="h-11 flex-1 sm:flex-none"
                    onClick={() => setIsPaymentModalOpen(true)}
                  >
                    <DollarSign className="h-4 w-4 shrink-0" aria-hidden />
                    Abonar
                  </Button>
                )}
              </div>
            </header>

            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              <ReportStat
                label="Debe"
                value={formatCurrency(credit.pendingAmount)}
                hint={credit.pendingAmount > 0 ? `de ${formatCurrency(credit.totalAmount)}` : 'No debe nada'}
              />
              <ReportStat
                label="Ha pagado"
                value={formatCurrency(credit.paidAmount)}
                hint={credit.totalAmount > 0 ? `${Math.round((credit.paidAmount / credit.totalAmount) * 100)}% de la factura` : ''}
              />
              <ReportStat
                label={creditDisplayStatus === 'overdue' ? 'Venció' : 'Vence'}
                value={formatCreditDueDate(credit.dueDate)}
                hint={
                  creditDisplayStatus === 'overdue' ? (
                    <span className="font-medium text-red-600 dark:text-red-400">Está vencido</span>
                  ) : (
                    ''
                  )
                }
              />
              <ReportStat
                label="Se creó"
                value={bogotaDateLabel(credit.createdAt, { day: 'numeric', month: 'short', year: 'numeric' })}
                hint={credit.createdByName ? `Por ${credit.createdByName}` : ''}
              />
            </div>

            <ReportCard title={paymentHistory?.length ? `Abonos (${paymentHistory.length})` : 'Abonos'}>
              {paymentHistory === undefined ? (
                <ReportSkeleton className="h-24 w-full" />
              ) : paymentHistory === null ? (
                <ReportEmpty>No se pudieron cargar los abonos.</ReportEmpty>
              ) : paymentHistory.length === 0 ? (
                <ReportEmpty>Todavía no tiene abonos.</ReportEmpty>
              ) : (
                <ReportTable
                  headers={['Fecha', 'Pago', 'Valor']}
                  rows={paymentHistory.map((payment) => {
                    const cancelled = payment.status === 'cancelled'
                    return {
                      id: payment.id,
                      cells: [
                        <span key="fecha" className="block">
                          <span className="block">{formatDateTime(payment.paymentDate)}</span>
                          <span className="block text-sm text-zinc-500 dark:text-zinc-400">
                            Registró {payment.userName}
                            {payment.description ? `. ${payment.description}` : ''}
                          </span>
                        </span>,
                        METHOD_LABEL[payment.paymentMethod] || payment.paymentMethod,
                        <span key="valor">
                          <span className={cancelled ? 'text-zinc-400 line-through' : 'font-semibold'}>
                            {formatCurrency(payment.amount)}
                          </span>
                          {cancelled && <span className="block text-sm text-red-600 dark:text-red-400">Anulado</span>}
                        </span>,
                      ],
                    }
                  })}
                />
              )}
            </ReportCard>

            <PaymentModal
              isOpen={isPaymentModalOpen}
              onClose={() => setIsPaymentModalOpen(false)}
              onAddPayment={handleAddPayment}
              credit={credit}
            />
          </>
        )}
      </div>
    </RoleProtectedRoute>
  )
}
