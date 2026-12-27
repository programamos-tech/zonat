'use client'

import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { CreditTable } from '@/components/payments/payment-table'
import { CreditModal } from '@/components/credits/credit-modal'
import { PaymentModal } from '@/components/credits/payment-modal'
import { RoleProtectedRoute } from '@/components/auth/role-protected-route'
import { groupCreditsByClient, type ClientCredits } from '@/lib/credit-groups'
import { Credit, PaymentRecord } from '@/types'
import { CreditsService } from '@/lib/credits-service'
import { bogotaDayRangeForInstant } from '@/lib/bogota-day'
import { useAuth } from '@/contexts/auth-context'

export default function CreditsPage() {
  const router = useRouter()
  const { user } = useAuth()
  const [credits, setCredits] = useState<ClientCredits[]>([])
  const [isCreditModalOpen, setIsCreditModalOpen] = useState(false)
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false)
  const [selectedCredit, setSelectedCredit] = useState<Credit | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const lastLoad = useRef(0)

  const loadCredits = useCallback(async () => {
    // Si hay varias cargas a la vez, solo cuenta la última
    const request = ++lastLoad.current
    setIsLoading(true)
    try {
      const all = await CreditsService.getAllCredits()
      if (request !== lastLoad.current) return
      setCredits(groupCreditsByClient(all))
      setLoadFailed(false)
    } catch (error) {
      if (request !== lastLoad.current) return
      console.error('[Créditos] No cargaron:', error)
      setCredits([])
      setLoadFailed(true)
    } finally {
      if (request === lastLoad.current) setIsLoading(false)
    }
  }, [])

  // Una sola carga cuando se conoce el usuario, y otra si cambia de tienda
  const userId = user?.id
  const storeId = user?.storeId
  useEffect(() => {
    if (!userId) return
    setCredits([])
    loadCredits()
  }, [userId, storeId, loadCredits])

  // Refrescar cuando se anula un crédito
  useEffect(() => {
    window.addEventListener('creditCancelled', loadCredits)
    return () => window.removeEventListener('creditCancelled', loadCredits)
  }, [loadCredits])

  const handleView = async (credit: Credit) => {
    // Navegar a la página del cliente
    router.push(`/payments/${credit.clientId}`)
  }



  const handleRefresh = async () => {
    await loadCredits()
  }

  const handleCreate = () => {
    setIsCreditModalOpen(true)
  }

  const handleCreateCredit = async (credit: Credit) => {
    // Recargar créditos para agrupar automáticamente
    await loadCredits()
    setIsCreditModalOpen(false)
  }

  const handleAddPayment = async (paymentData: Partial<PaymentRecord>) => {
    if (!selectedCredit) return

    try {
      // Crear el registro de pago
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

      // Actualizar el crédito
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
      
      // Recargar créditos para actualizar la vista
      await loadCredits()
    } catch (error) {
      // Error silencioso en producción
      // Error silencioso en producción
      let errorMessage = 'Error al agregar el pago. Por favor intenta de nuevo.'
      
      if (error instanceof Error) {
        if (error.message.includes('relation') && error.message.includes('does not exist')) {
          errorMessage = 'Error: La tabla de pagos no existe. Contacta al administrador.'
        } else if (error.message.includes('insufficient')) {
          errorMessage = 'Error: Monto insuficiente para el pago.'
        } else {
          errorMessage = `Error: ${error.message}`
        }
      }
      
      alert(errorMessage)
    }
  }

  // Total otorgado hoy (día de Colombia). `credits` viene agrupado por cliente:
  // se suman las facturas creadas hoy, no el historial completo del cliente.
  const todayPaymentsTotal = useMemo(() => {
    const { start, endExclusive } = bogotaDayRangeForInstant()

    return credits
      .flatMap(group => group.credits ?? [group])
      .filter(credit => {
        const creditDate = new Date(credit.createdAt)
        return creditDate >= start && creditDate < endExclusive &&
               credit.status !== 'cancelled'
      })
      .reduce((sum, credit) => sum + (credit.totalAmount || 0), 0)
  }, [credits])

  return (
    <RoleProtectedRoute module="payments" requiredAction="view">
      <div className="space-y-4 bg-white py-4 dark:bg-neutral-950 max-xl:pb-1 md:space-y-6 md:py-6">
      <CreditTable
        todayPaymentsTotal={todayPaymentsTotal}
        credits={credits}
        onView={handleView}
        onCreate={handleCreate}
        isLoading={isLoading}
        loadFailed={loadFailed}
        onRefresh={handleRefresh}
      />

      <CreditModal
        isOpen={isCreditModalOpen}
        onClose={() => setIsCreditModalOpen(false)}
        onCreateCredit={handleCreateCredit}
      />

      <PaymentModal
        isOpen={isPaymentModalOpen}
        onClose={() => {
          setIsPaymentModalOpen(false)
        }}
        onAddPayment={handleAddPayment}
        credit={selectedCredit}
      />
    </div>
    </RoleProtectedRoute>
  )
}
