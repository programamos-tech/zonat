'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  CreditCard,
  DollarSign,
  Star,
  ArrowLeft,
  Eye,
  User,
  Wallet,
  ListChecks,
} from 'lucide-react'
import { RoleProtectedRoute } from '@/components/auth/role-protected-route'
import { Credit, PaymentRecord } from '@/types'
import { CreditsService } from '@/lib/credits-service'
import { PaymentModal } from '@/components/credits/payment-modal'
import {
  BulkPaymentModal,
  type BulkPaymentSubmitPayload,
} from '@/components/credits/bulk-payment-modal'
import {
  allocationsSingleMethod,
  splitMixedByPending,
} from '@/lib/credit-bulk-payment'
import { cn } from '@/lib/utils'
import { cardShell } from '@/lib/card-shell'
import { CreditStatusBadge } from '@/components/credits/credit-status-badge'
import { ReportStat } from '@/components/reports/report-ui'
import { ListPagination } from '@/components/ui/list-pagination'
import { useGoBack } from '@/hooks/use-go-back'
import { useListParams } from '@/hooks/use-list-params'
import { UserAvatar } from '@/components/ui/user-avatar'
import {
  formatCreditDueDate,
  getEffectiveCreditStatus,
  isCreditCancelled,
} from '@/lib/credit-status-ui'

const PAGE_SIZE = 20

function isCreditPayable(credit: Credit): boolean {
  return (
    credit.pendingAmount > 0 &&
    !isCreditCancelled(credit) &&
    credit.status !== 'cancelled'
  )
}

export default function ClientCreditsPage() {
  const params = useParams()
  const router = useRouter()
  const clientId = params.clientId as string
  const goBack = useGoBack('/payments')
  const { page, setPage } = useListParams()
  
  const [credits, setCredits] = useState<Credit[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false)
  const [selectedCredit, setSelectedCredit] = useState<Credit | null>(null)
  const [clientName, setClientName] = useState('')
  const [selectedCreditIds, setSelectedCreditIds] = useState<Set<string>>(() => new Set())
  const [bulkModalOpen, setBulkModalOpen] = useState(false)
  const [bulkSubmitting, setBulkSubmitting] = useState(false)
  /** Checkboxes de fila solo visibles tras "Seleccionar créditos" */
  const [creditSelectionMode, setCreditSelectionMode] = useState(false)

  useEffect(() => {
    if (clientId) {
      loadCredits()
    }
  }, [clientId])

  const loadCredits = async () => {
    try {
      setIsLoading(true)
      const creditsData = await CreditsService.getCreditsByClientId(clientId)
      setCredits(creditsData)
      
      if (creditsData.length > 0) {
        setClientName(creditsData[0].clientName)
      }

      // NO cargar historial y ventas aquí - se cargarán de forma lazy cuando se expanda cada crédito
      // Esto mejora significativamente el rendimiento inicial
    } catch (error) {
      // Error silencioso en producción
      setCredits([])
    } finally {
      setIsLoading(false)
    }
  }

  const currentPage = Math.min(page, Math.max(1, Math.ceil(credits.length / PAGE_SIZE)))
  const pageCredits = credits.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  const payableCredits = useMemo(() => credits.filter(isCreditPayable), [credits])

  const selectedCredits = useMemo(
    () => credits.filter((c) => selectedCreditIds.has(c.id)),
    [credits, selectedCreditIds]
  )

  const totalSelectedPending = useMemo(
    () => selectedCredits.reduce((s, c) => s + c.pendingAmount, 0),
    [selectedCredits]
  )

  useEffect(() => {
    if (bulkModalOpen && selectedCredits.length === 0) {
      setBulkModalOpen(false)
    }
  }, [bulkModalOpen, selectedCredits.length])

  useEffect(() => {
    if (payableCredits.length === 0 && creditSelectionMode) {
      setCreditSelectionMode(false)
      setSelectedCreditIds(new Set())
    }
  }, [payableCredits.length, creditSelectionMode])

  const toggleCreditSelectionMode = useCallback(() => {
    setCreditSelectionMode((prev) => {
      if (prev) setSelectedCreditIds(new Set())
      return !prev
    })
  }, [])

  useEffect(() => {
    setSelectedCreditIds((prev) => {
      const next = new Set<string>()
      for (const id of prev) {
        const c = credits.find((x) => x.id === id)
        if (c && isCreditPayable(c)) next.add(id)
      }
      if (next.size === prev.size) {
        let same = true
        for (const id of prev) {
          if (!next.has(id)) {
            same = false
            break
          }
        }
        if (same) return prev
      }
      return next
    })
  }, [credits])

  const toggleCreditSelected = useCallback((id: string) => {
    setSelectedCreditIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const toggleSelectAllPayable = useCallback(() => {
    setSelectedCreditIds((prev) => {
      const allIds = payableCredits.map((c) => c.id)
      const allSelected = allIds.length > 0 && allIds.every((id) => prev.has(id))
      if (allSelected) return new Set()
      return new Set(allIds)
    })
  }, [payableCredits])

  const goToCreditDetail = (creditId: string) => {
    router.push(`/payments/${clientId}/credit/${creditId}`)
  }

  const handlePayment = (credit: Credit) => {
    setSelectedCredit(credit)
    setIsPaymentModalOpen(true)
  }

  const handleAddPayment = async (paymentData: Partial<PaymentRecord>) => {
    if (!selectedCredit) return

    try {
      const paymentRecord = await CreditsService.createPaymentRecord({
        creditId: selectedCredit.id,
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
      const newPaidAmount = selectedCredit.paidAmount + paymentAmount
      const newPendingAmount = Math.max(0, selectedCredit.totalAmount - newPaidAmount)
      const newStatus = newPendingAmount <= 0 ? 'completed' : 'partial'

      await CreditsService.updateCredit(selectedCredit.id, {
        paidAmount: newPaidAmount,
        pendingAmount: newPendingAmount,
        status: newStatus,
        lastPaymentAmount: paymentAmount,
        lastPaymentDate: paymentData.paymentDate!,
        lastPaymentUser: paymentRecord.userId!
      })

      setIsPaymentModalOpen(false)
      setSelectedCredit(null)
      await loadCredits()
    } catch (error) {
      // Error silencioso en producción
      alert('Error al agregar el pago. Por favor intenta de nuevo.')
    }
  }

  const handleBulkPaymentSubmit = async (payload: BulkPaymentSubmitPayload) => {
    if (selectedCredits.length === 0) return

    setBulkSubmitting(true)
    try {
      let allocations
      if (payload.paymentMethod === 'mixed') {
        allocations = splitMixedByPending(
          selectedCredits,
          payload.cashAmount,
          payload.transferAmount
        )
      } else if (payload.paymentMethod === 'cash') {
        allocations = allocationsSingleMethod(selectedCredits, 'cash')
      } else {
        allocations = allocationsSingleMethod(selectedCredits, 'transfer')
      }

      const desc = payload.description?.trim() || undefined

      for (const alloc of allocations) {
        const method =
          alloc.cashAmount > 0 && alloc.transferAmount > 0
            ? 'mixed'
            : alloc.cashAmount > 0
              ? 'cash'
              : 'transfer'

        await CreditsService.createPaymentRecord({
          creditId: alloc.creditId,
          amount: alloc.amount,
          paymentDate: payload.paymentDate,
          paymentMethod: method,
          cashAmount: method === 'mixed' ? alloc.cashAmount : undefined,
          transferAmount: method === 'mixed' ? alloc.transferAmount : undefined,
          description: desc,
          userId: payload.userId ?? '',
          userName: payload.userName ?? 'Usuario Actual',
        })
      }

      setBulkModalOpen(false)
      setSelectedCreditIds(new Set())
      setCreditSelectionMode(false)
      await loadCredits()
    } catch {
      alert(
        'No se pudieron registrar todos los pagos. Revisa el estado de los créditos y vuelve a intentar; algunos abonos podrían haberse aplicado.'
      )
    } finally {
      setBulkSubmitting(false)
    }
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: 'COP',
      minimumFractionDigits: 0
    }).format(amount)
  }

  const getCreditDescription = (credit: Credit): string => {
    // Generar ID del crédito con las primeras 2 letras del cliente + últimos 6 caracteres del UUID
    const clientInitials = credit.clientName
      .split(' ')
      .map(word => word.charAt(0).toUpperCase())
      .join('')
      .substring(0, 2)
      .padEnd(2, 'X') // Si el nombre tiene menos de 2 palabras, rellenar con X
    
    const creditSuffix = credit.id.substring(credit.id.length - 6).toLowerCase()
    return `${clientInitials}${creditSuffix}`
  }

  const totalDebt = credits.reduce(
    (sum, credit) => (credit.status === 'cancelled' ? sum : sum + credit.pendingAmount),
    0
  )
  const totalPaid = credits.reduce(
    (sum, credit) => (credit.status === 'cancelled' ? sum : sum + credit.paidAmount),
    0
  )
  const totalAmount = credits.reduce(
    (sum, credit) => (credit.status === 'cancelled' ? sum : sum + credit.totalAmount),
    0
  )

  const totalOverdue = payableCredits.reduce(
    (sum, credit) => (getEffectiveCreditStatus(credit) === 'overdue' ? sum + credit.pendingAmount : sum),
    0
  )
  const validCount = credits.filter((credit) => !isCreditCancelled(credit)).length

  // Calcular score del cliente (1-5 estrellas)
  const calculateClientScore = (): { stars: number; label: string; color: string; description: string } => {
    if (credits.length === 0) {
      return { stars: 0, label: 'Sin historial', color: 'gray', description: 'No hay créditos registrados' }
    }

    // Si todos los créditos están pagados y no hay deuda, es excelente automáticamente
    if (totalDebt === 0 && credits.every(c => c.status === 'completed' || c.pendingAmount === 0)) {
      return { 
        stars: 5, 
        label: 'Excelente', 
        color: 'green', 
        description: 'Cliente perfecto, todos los créditos pagados completamente' 
      }
    }

    // Parámetros para el score:
    // 1. Porcentaje de créditos completados (50% - más peso)
    const completedCredits = credits.filter(c => c.status === 'completed' || c.pendingAmount === 0).length
    const completionRate = (completedCredits / credits.length) * 100

    // 2. Relación deuda actual vs total histórico (30% - más peso)
    const totalHistorical = credits.reduce((sum, c) => sum + c.totalAmount, 0)
    const debtRatio = totalHistorical > 0 ? ((totalHistorical - totalDebt) / totalHistorical) * 100 : 100

    // 3. Porcentaje de pagos a tiempo - créditos completados antes o en fecha de vencimiento (15%)
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const onTimeCredits = credits.filter(c => {
      if (!c.dueDate || c.status !== 'completed') return false
      const dueDate = new Date(c.dueDate)
      dueDate.setHours(0, 0, 0, 0)
      // Si está completado y la fecha de vencimiento es hoy o futura, o si se pagó antes del vencimiento
      if (c.lastPaymentDate) {
        const lastPayment = new Date(c.lastPaymentDate)
        lastPayment.setHours(0, 0, 0, 0)
        return lastPayment <= dueDate
      }
      return dueDate >= today
    }).length
    const creditsWithDueDate = credits.filter(c => c.dueDate && c.status === 'completed').length
    const onTimeRate = creditsWithDueDate > 0 
      ? (onTimeCredits / creditsWithDueDate) * 100 
      : completionRate // Si no hay fechas, usar el rate de completados

    // 4. Velocidad de pago - créditos pagados en menos de 60 días (5% - menos peso)
    const quickPayments = credits.filter(c => {
      if (!c.lastPaymentDate || !c.createdAt || c.status !== 'completed') return false
      const created = new Date(c.createdAt)
      const lastPayment = new Date(c.lastPaymentDate)
      const daysDiff = (lastPayment.getTime() - created.getTime()) / (1000 * 60 * 60 * 24)
      return daysDiff <= 60 // Más generoso: 60 días
    }).length
    const quickPaymentRate = credits.filter(c => c.status === 'completed').length > 0 
      ? (quickPayments / credits.filter(c => c.status === 'completed').length) * 100 
      : 0

    // Calcular score ponderado (0-100)
    const score = Math.round(
      (completionRate * 0.5) +
      (debtRatio * 0.3) +
      (onTimeRate * 0.15) +
      (quickPaymentRate * 0.05)
    )

    // Convertir a estrellas (1-5) con umbrales más justos
    let stars: number
    let label: string
    let color: string
    let description: string

    if (score >= 95 || (completionRate === 100 && totalDebt === 0)) {
      stars = 5
      label = 'Excelente'
      color = 'green'
      description = 'Cliente muy confiable, paga siempre a tiempo'
    } else if (score >= 80 || (completionRate >= 80 && totalDebt === 0)) {
      stars = 4
      label = 'Bueno'
      color = 'blue'
      description = 'Cliente confiable, buen historial de pagos'
    } else if (score >= 60 || (completionRate >= 60 && debtRatio >= 70)) {
      stars = 3
      label = 'Regular'
      color = 'yellow'
      description = 'Cliente con historial mixto, requiere seguimiento'
    } else if (score >= 40) {
      stars = 2
      label = 'Riesgoso'
      color = 'orange'
      description = 'Cliente con retrasos frecuentes, cuidado'
    } else {
      stars = 1
      label = 'Alto Riesgo'
      color = 'red'
      description = 'Cliente con mal historial, requiere atención'
    }

    return { stars, label, color, description }
  }

  const clientScore = calculateClientScore()

  /** Evita abono individual mientras se elige pago masivo (misma pantalla). */
  const blockIndividualAbono = creditSelectionMode || bulkModalOpen

  return (
    <RoleProtectedRoute module="payments" requiredAction="view">
      <div className="space-y-4 bg-white py-4 dark:bg-neutral-950 max-xl:pb-1 md:space-y-6 md:py-6">
        <header className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <UserAvatar name={clientName || 'Cliente'} seed={clientId} size="lg" className="shrink-0" />
            <div className="min-w-0">
              <h1 className="break-words text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 md:text-3xl">
                {clientName || 'Cliente'}
              </h1>
              {!isLoading && (
                <div
                  className="mt-1 flex items-center gap-1 text-base text-zinc-500 dark:text-zinc-400"
                  title={clientScore.description}
                >
                  {Array.from({ length: 5 }).map((_, index) => (
                    <Star
                      key={index}
                      aria-hidden
                      className={cn(
                        'h-4 w-4',
                        index < clientScore.stars
                          ? 'fill-amber-400 text-amber-400'
                          : 'fill-zinc-200 text-zinc-200 dark:fill-zinc-800 dark:text-zinc-800'
                      )}
                    />
                  ))}
                  <span className="ml-1.5">{clientScore.label}</span>
                </div>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={goBack}
              variant="outline"
              size="sm"
              className="h-11 flex-1 sm:flex-none"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
              Volver
            </Button>
            <Link
              href={`/clients/${clientId}`}
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-white px-3.5 text-base font-medium text-zinc-800 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900/60 dark:text-zinc-100 dark:hover:bg-zinc-800 sm:flex-none"
            >
              <User className="h-4 w-4 shrink-0" aria-hidden />
              Ver cliente
            </Link>
            {!isLoading && payableCredits.length > 0 && (
              <Button
                type="button"
                variant={creditSelectionMode ? 'secondary' : 'outline'}
                size="sm"
                className="h-11 w-full sm:w-auto"
                onClick={toggleCreditSelectionMode}
              >
                {creditSelectionMode ? (
                  'Cancelar selección'
                ) : (
                  <>
                    <ListChecks className="h-4 w-4 shrink-0" aria-hidden />
                    Pagar varios
                  </>
                )}
              </Button>
            )}
          </div>
        </header>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 [&>*:last-child]:col-span-2 md:[&>*:last-child]:col-span-1">
          <ReportStat
            label="Debe hoy"
            value={isLoading ? undefined : formatCurrency(totalDebt)}
            hint={
              totalOverdue > 0 ? (
                <span className="font-medium text-red-600 dark:text-red-400">{formatCurrency(totalOverdue)} ya vencido</span>
              ) : totalDebt > 0 ? (
                `${payableCredits.length} ${payableCredits.length === 1 ? 'factura pendiente' : 'facturas pendientes'}`
              ) : (
                'Está al día'
              )
            }
          />
          <ReportStat
            label="Ha pagado"
            value={isLoading ? undefined : formatCurrency(totalPaid)}
            hint={totalAmount > 0 ? `${Math.round((totalPaid / totalAmount) * 100)}% de lo que ha llevado a crédito` : ''}
          />
          <ReportStat
            label="Total a crédito"
            value={isLoading ? undefined : formatCurrency(totalAmount)}
            hint={`${validCount} ${validCount === 1 ? 'factura' : 'facturas'}`}
          />
        </div>

        {isLoading ? (
          <Card className={cn(cardShell, 'overflow-hidden')}>
            <CardContent className="p-12">
              <div className="flex flex-col items-center justify-center gap-3">
                <div className="h-10 w-10 animate-spin rounded-full border-2 border-zinc-200 border-t-zinc-600 dark:border-zinc-700 dark:border-t-zinc-300" />
                <p className="text-sm text-zinc-500 dark:text-zinc-400">Cargando créditos…</p>
              </div>
            </CardContent>
          </Card>
        ) : credits.length === 0 ? (
          <Card className={cn(cardShell, 'overflow-hidden')}>
            <CardContent className="p-12">
              <div className="text-center">
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-dashed border-zinc-300 dark:border-zinc-600">
                  <CreditCard className="h-5 w-5 text-zinc-400" strokeWidth={1.5} />
                </div>
                <p className="text-sm text-zinc-600 dark:text-zinc-300">No hay créditos registrados para este cliente</p>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card className={cn(cardShell, 'overflow-hidden')}>
            <div className="px-4 pt-4 pb-3 md:px-6 md:pt-5 md:pb-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">Facturas a crédito</h2>
                {creditSelectionMode && selectedCredits.length > 0 && (
                  <div className="flex w-full flex-wrap items-center gap-2 rounded-lg border border-emerald-200/80 bg-emerald-50/90 px-3 py-2 dark:border-emerald-800/50 dark:bg-emerald-950/35 sm:w-auto sm:justify-end">
                    <span className="text-sm text-zinc-700 dark:text-zinc-300">
                      <span className="font-medium">{selectedCredits.length}</span> seleccionado
                      {selectedCredits.length !== 1 ? 's' : ''} ·{' '}
                      <span className="font-semibold tabular-nums text-emerald-800 dark:text-emerald-300">
                        {formatCurrency(totalSelectedPending)}
                      </span>
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      className="shrink-0 !border-emerald-700 !bg-emerald-600 !text-white hover:!bg-emerald-700 dark:!border-emerald-600 dark:!bg-emerald-600 dark:hover:!bg-emerald-500"
                      onClick={() => setBulkModalOpen(true)}
                    >
                      <Wallet className="mr-1.5 h-4 w-4 shrink-0 text-white" strokeWidth={1.5} aria-hidden />
                      <span className="text-white">Pagar selección</span>
                    </Button>
                  </div>
                )}
              </div>
            </div>
            <div className="h-px w-full shrink-0 bg-zinc-200 dark:bg-zinc-800" aria-hidden />
            <CardContent className="p-0">
              <div className="space-y-2 p-3 lg:hidden">
                {pageCredits.map((credit) => {
                  const payable = isCreditPayable(credit)
                  const displayStatus = getEffectiveCreditStatus(credit)
                  return (
                  <div
                    key={credit.id}
                    className={cn(
                      'zonat-preserve-surface flex rounded-xl border border-zinc-200/90 bg-zinc-50/50 p-4 dark:border-zinc-800 dark:bg-zinc-950/30',
                      creditSelectionMode && 'gap-3'
                    )}
                  >
                    {creditSelectionMode &&
                      (payable ? (
                        <label className="flex shrink-0 cursor-pointer pt-0.5">
                          <input
                            type="checkbox"
                            checked={selectedCreditIds.has(credit.id)}
                            onChange={() => toggleCreditSelected(credit.id)}
                            onClick={(e) => e.stopPropagation()}
                            className="h-4 w-4 rounded border-zinc-300 text-emerald-600 focus:ring-emerald-500/40"
                            aria-label={`Seleccionar crédito ${credit.invoiceNumber}`}
                          />
                        </label>
                      ) : (
                        <span className="w-4 shrink-0" aria-hidden />
                      ))}
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-left transition-colors hover:opacity-90"
                      onClick={() => goToCreditDetail(credit.id)}
                    >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
                          #{getCreditDescription(credit)}
                        </div>
                        <div className="mt-0.5 text-base">
                          {credit.saleId ? (
                            <Link
                              prefetch={false}
                                href={`/sales/${credit.saleId}?from=${encodeURIComponent(`/payments/${clientId}`)}`}
                              onClick={(e) => e.stopPropagation()}
                              className="text-emerald-700 hover:underline dark:text-emerald-400"
                              title="Ver detalle de la factura"
                            >
                              {credit.invoiceNumber}
                            </Link>
                          ) : (
                            <span className="text-zinc-500">{credit.invoiceNumber}</span>
                          )}
                        </div>
                      </div>
                      <CreditStatusBadge status={displayStatus} credit={credit} />
                    </div>
                    <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-zinc-200/80 pt-3 text-left dark:border-zinc-800">
                      <div>
                        <dt className="text-sm font-medium text-zinc-500">Debe</dt>
                        <dd
                          className={cn(
                            'mt-0.5 text-sm font-medium tabular-nums text-zinc-900 dark:text-zinc-100',
                            credit.pendingAmount === 0 && 'text-zinc-500 dark:text-zinc-500'
                          )}
                        >
                          {formatCurrency(credit.pendingAmount)}
                        </dd>
                      </div>
                      <div className="text-right">
                        <dt className="text-sm font-medium text-zinc-500">Vence</dt>
                        <dd className="mt-0.5 text-base tabular-nums">
                          {credit.dueDate ? (
                            <span className="text-zinc-900 dark:text-zinc-100">{formatCreditDueDate(credit.dueDate)}</span>
                          ) : (
                            <span className="text-zinc-400">—</span>
                          )}
                        </dd>
                      </div>
                    </dl>
                    </button>
                  </div>
                  )
                })}
              </div>

              <div className="hidden lg:block">
                <div className="overflow-x-auto">
                  <table
                    className={cn(
                      'w-full border-collapse text-base',
                      creditSelectionMode ? 'min-w-[920px]' : 'min-w-[840px]'
                    )}
                  >
                    <thead>
                      <tr className="border-b border-zinc-200 dark:border-zinc-800">
                        {creditSelectionMode && (
                          <th
                            className="w-10 bg-zinc-50/80 px-2 py-3 text-center dark:bg-zinc-900/50"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {payableCredits.length > 0 ? (
                              <input
                                type="checkbox"
                                checked={payableCredits.every((c) => selectedCreditIds.has(c.id))}
                                onChange={toggleSelectAllPayable}
                                className="h-4 w-4 rounded border-zinc-300 text-emerald-600 focus:ring-emerald-500/40"
                                title="Seleccionar todos los créditos con saldo"
                                aria-label="Seleccionar todos los créditos pagables"
                              />
                            ) : null}
                          </th>
                        )}
                        <th className="whitespace-nowrap pl-6 pr-4 py-3 text-left text-sm font-medium text-zinc-500 dark:text-zinc-500">
                          ID
                        </th>
                        <th className="whitespace-nowrap px-4 py-3 text-left text-sm font-medium text-zinc-500 dark:text-zinc-500">
                          Factura
                        </th>
                        <th className="whitespace-nowrap px-4 py-3 text-right text-sm font-medium text-zinc-500 dark:text-zinc-500">
                          Total
                        </th>
                        <th className="whitespace-nowrap px-4 py-3 text-right text-sm font-medium text-zinc-500 dark:text-zinc-500">
                          Pagado
                        </th>
                        <th className="whitespace-nowrap px-4 py-3 text-right text-sm font-medium text-zinc-500 dark:text-zinc-500">
                          Debe
                        </th>
                        <th className="whitespace-nowrap px-4 py-3 text-left text-sm font-medium text-zinc-500 dark:text-zinc-500">
                          Estado
                        </th>
                        <th className="whitespace-nowrap px-4 py-3 text-left text-sm font-medium text-zinc-500 dark:text-zinc-500">
                          Vencimiento
                        </th>
                        <th className="w-[6.5rem] py-3 pl-2 pr-6 text-right text-sm font-medium text-zinc-500 dark:text-zinc-500">
                          Acciones
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                      {pageCredits.map((credit) => {
                        const payable = isCreditPayable(credit)
                        const displayStatus = getEffectiveCreditStatus(credit)
                        return (
                        <tr
                          key={credit.id}
                          className="cursor-pointer transition-colors hover:bg-zinc-50/90 dark:hover:bg-zinc-800/25"
                          onClick={() => goToCreditDetail(credit.id)}
                        >
                          {creditSelectionMode && (
                            <td
                              className="px-2 py-3 text-center align-middle"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {payable ? (
                                <input
                                  type="checkbox"
                                  checked={selectedCreditIds.has(credit.id)}
                                  onChange={() => toggleCreditSelected(credit.id)}
                                  className="h-4 w-4 rounded border-zinc-300 text-emerald-600 focus:ring-emerald-500/40"
                                  aria-label={`Seleccionar crédito ${credit.invoiceNumber}`}
                                />
                              ) : (
                                <span className="inline-block w-4" aria-hidden />
                              )}
                            </td>
                          )}
                          <td className="whitespace-nowrap py-3 pl-6 pr-4 tabular-nums text-zinc-900 dark:text-zinc-100">
                            #{getCreditDescription(credit)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                            {credit.saleId ? (
                              <Link
                                prefetch={false}
                                href={`/sales/${credit.saleId}?from=${encodeURIComponent(`/payments/${clientId}`)}`}
                                onClick={(e) => e.stopPropagation()}
                                className="font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                                title="Ver detalle de la factura"
                              >
                                {credit.invoiceNumber}
                              </Link>
                            ) : (
                              <span className="text-zinc-600 dark:text-zinc-400">{credit.invoiceNumber}</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-zinc-800 dark:text-zinc-200">
                            {formatCurrency(credit.totalAmount)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-zinc-600 dark:text-zinc-400">
                            {formatCurrency(credit.paidAmount)}
                          </td>
                          <td
                            className={cn(
                              'whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums text-zinc-900 dark:text-zinc-100',
                              credit.pendingAmount === 0 && 'text-zinc-500 dark:text-zinc-500'
                            )}
                          >
                            {formatCurrency(credit.pendingAmount)}
                          </td>
                          <td className="px-4 py-3">
                            <CreditStatusBadge status={displayStatus} credit={credit} />
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            {credit.dueDate ? (
                              <span className="text-zinc-900 dark:text-zinc-100">{formatCreditDueDate(credit.dueDate)}</span>
                            ) : (
                              <span className="text-zinc-400">—</span>
                            )}
                          </td>
                          <td className="py-2 pl-2 pr-4 text-right" onClick={e => e.stopPropagation()}>
                            <div className="flex flex-nowrap items-center justify-end gap-1">
                              {credit.pendingAmount > 0 &&
                                !isCreditCancelled(credit) &&
                                credit.status !== 'cancelled' && (
                                  <Button
                                    type="button"
                                    size="icon"
                                    variant="outline"
                                    className="w-8"
                                    disabled={blockIndividualAbono}
                                    title={
                                      blockIndividualAbono
                                        ? 'Cancela la selección de créditos para abonar uno solo'
                                        : 'Abonar'
                                    }
                                    aria-label={
                                      blockIndividualAbono
                                        ? 'Abonar no disponible: modo selección o pago múltiple activo'
                                        : 'Abonar'
                                    }
                                    onClick={() => handlePayment(credit)}
                                  >
                                    <DollarSign className="h-3.5 w-3.5" strokeWidth={1.5} />
                                  </Button>
                                )}
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="w-8"
                                title="Ver detalle"
                                aria-label="Ver detalle"
                                onClick={() => goToCreditDetail(credit.id)}
                              >
                                <Eye className="h-3.5 w-3.5" strokeWidth={1.5} />
                              </Button>
                            </div>
                          </td>
                        </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <ListPagination page={currentPage} pageSize={PAGE_SIZE} total={credits.length} onPageChange={setPage} />
            </CardContent>
          </Card>
        )}

        {/* Modal de Pago */}
        <PaymentModal
          isOpen={isPaymentModalOpen}
          onClose={() => {
            setIsPaymentModalOpen(false)
            setSelectedCredit(null)
          }}
          onAddPayment={handleAddPayment}
          credit={selectedCredit}
        />

        <BulkPaymentModal
          isOpen={bulkModalOpen}
          onClose={() => !bulkSubmitting && setBulkModalOpen(false)}
          onSubmit={handleBulkPaymentSubmit}
          clientName={clientName || 'Cliente'}
          creditCount={selectedCredits.length}
          totalPending={totalSelectedPending}
          submitting={bulkSubmitting}
        />
      </div>
    </RoleProtectedRoute>
  )
}

