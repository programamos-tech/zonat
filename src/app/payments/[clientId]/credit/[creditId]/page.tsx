'use client'

import { useState, useEffect, useCallback, type ReactNode } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  DollarSign,
  FileText,
  ArrowLeft
} from 'lucide-react'
import { RoleProtectedRoute } from '@/components/auth/role-protected-route'
import { Credit, PaymentRecord } from '@/types'
import { CreditsService } from '@/lib/credits-service'
import { PaymentModal } from '@/components/credits/payment-modal'
import { UserAvatar } from '@/components/ui/user-avatar'
import { CreditStatusBadge } from '@/components/credits/credit-status-badge'
import { CreditPaymentsCard } from '@/components/credits/credit-payments-card'
import { useGoBack } from '@/hooks/use-go-back'
import { bogotaDateLabel } from '@/lib/bogota-day'
import { cardShell } from '@/lib/card-shell'
import { cn } from '@/lib/utils'
import {
  formatCreditDueDate,
  getEffectiveCreditStatus,
  isCreditCancelled,
} from '@/lib/credit-status-ui'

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
  const clientId = params.clientId as string
  const creditId = params.creditId as string
  const goBack = useGoBack(`/payments/${clientId}`)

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
  const cancelled = isCreditCancelled(credit)
  const paidPercent =
    credit && credit.totalAmount > 0 ? Math.min(100, Math.round((credit.paidAmount / credit.totalAmount) * 100)) : 0
  const creditDisplayStatus = credit ? getEffectiveCreditStatus(credit) : 'pending'

  const details: { label: string; value: ReactNode }[] = credit
    ? [
        {
          label: creditDisplayStatus === 'overdue' ? 'Venció' : 'Vence',
          value: (
            <span className={cn(creditDisplayStatus === 'overdue' && 'text-red-600 dark:text-red-400')}>
              {formatCreditDueDate(credit.dueDate)}
            </span>
          ),
        },
        { label: 'Se creó', value: bogotaDateLabel(credit.createdAt, { day: 'numeric', month: 'short', year: 'numeric' }) },
        ...(credit.createdByName ? [{ label: 'Lo registró', value: credit.createdByName }] : []),
        { label: 'Factura', value: credit.invoiceNumber },
        { label: 'Número de crédito', value: `#${getCreditDescription(credit)}` },
      ]
    : []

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
              title="Volver"
              aria-label="Volver"
              onClick={goBack}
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
              <Button variant="outline" className="mt-4" onClick={goBack}>
                Volver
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
                    <span>Crédito de la factura {credit.invoiceNumber}</span>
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
                  onClick={goBack}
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

            <div className="grid items-start gap-4 md:gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
              <div className="min-w-0 space-y-4 md:space-y-6">
                <section className={cn(cardShell, 'p-4 md:p-6')}>
                  <p className="text-base text-zinc-500 dark:text-zinc-400">
                    {cancelled ? 'Crédito anulado' : credit.pendingAmount > 0 ? 'Debe' : 'Ya pagó todo'}
                  </p>
                  <p className="mt-1 text-4xl font-semibold tracking-tight tabular-nums text-zinc-900 dark:text-zinc-50">
                    {formatCurrency(credit.pendingAmount)}
                  </p>
                  {!cancelled && (
                    <>
                      <div
                        role="progressbar"
                        aria-label="Parte pagada del crédito"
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
                          Ha pagado{' '}
                          <span className="font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">
                            {formatCurrency(credit.paidAmount)}
                          </span>{' '}
                          ({paidPercent}%)
                        </span>
                        <span>
                          Total{' '}
                          <span className="font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">
                            {formatCurrency(credit.totalAmount)}
                          </span>
                        </span>
                      </div>
                    </>
                  )}
                </section>

                <CreditPaymentsCard
                  credit={credit}
                  payments={paymentHistory}
                  action={
                    canPay ? (
                      <Button type="button" variant="outline" size="sm" className="h-11" onClick={() => setIsPaymentModalOpen(true)}>
                        Registrar abono
                      </Button>
                    ) : undefined
                  }
                />
              </div>

              <section className={cn(cardShell, 'p-4 md:p-6')}>
                <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">Datos del crédito</h2>
                <dl className="mt-4 space-y-4 text-base">
                  {details.map(({ label, value }) => (
                    <div key={label}>
                      <dt className="text-sm text-zinc-500 dark:text-zinc-400">{label}</dt>
                      <dd className="mt-0.5 break-words font-medium text-zinc-900 dark:text-zinc-50">{value}</dd>
                    </div>
                  ))}
                </dl>
                {credit.saleId && (
                  <Link
                    href={`/sales/${credit.saleId}?from=${encodeURIComponent(`/payments/${clientId}/credit/${creditId}`)}`}
                    className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-white px-3.5 text-base font-medium text-zinc-800 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900/60 dark:text-zinc-100 dark:hover:bg-zinc-800"
                  >
                    <FileText className="h-4 w-4 shrink-0" aria-hidden />
                    Ver factura
                  </Link>
                )}
              </section>
            </div>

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
