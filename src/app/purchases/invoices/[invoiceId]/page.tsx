'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { RoleProtectedRoute } from '@/components/auth/role-protected-route'
import { Button } from '@/components/ui/button'
import { UserAvatar } from '@/components/ui/user-avatar'
import { PayableEmpty, PayableLoading } from '@/components/supplier-invoices/payable-ui'
import { PayableStatusBadge } from '@/components/supplier-invoices/payable-status-badge'
import { SupplierInvoiceDetailView } from '@/components/supplier-invoices/supplier-invoice-detail-view'
import { SupplierInvoiceHeaderActions } from '@/components/supplier-invoices/supplier-invoice-header-actions'
import { SupplierInvoiceModal } from '@/components/supplier-invoices/supplier-invoice-modal'
import { SupplierPaymentModal } from '@/components/supplier-invoices/supplier-payment-modal'
import { SupplierEditModal } from '@/components/supplier-invoices/supplier-edit-modal'
import { useAuth } from '@/contexts/auth-context'
import { useGoBack } from '@/hooks/use-go-back'
import { usePermissions } from '@/hooks/usePermissions'
import { cardShell } from '@/lib/card-shell'
import { NO_SUPPLIER, invoicePending, invoiceStatus, supplierPath } from '@/lib/supplier-payables'
import { SupplierInvoicesService } from '@/lib/supplier-invoices-service'
import type { SupplierInvoice, SupplierPaymentRecord } from '@/types'

export default function SupplierInvoiceDetailPage() {
  const params = useParams()
  const invoiceId = String(params?.invoiceId ?? '')
  const { user } = useAuth()
  const { canCreate, canEdit, canCancel } = usePermissions()

  /** undefined = cargando, null = no existe o no es de esta tienda. */
  const [invoice, setInvoice] = useState<SupplierInvoice | null | undefined>(undefined)
  const [payments, setPayments] = useState<SupplierPaymentRecord[] | null | undefined>(undefined)
  const [loadFailed, setLoadFailed] = useState(false)
  const [invoiceModalOpen, setInvoiceModalOpen] = useState(false)
  const [paymentModalOpen, setPaymentModalOpen] = useState(false)
  const [supplierEditOpen, setSupplierEditOpen] = useState(false)
  const lastLoad = useRef(0)

  const goBack = useGoBack(invoice ? supplierPath(invoice.supplierId) : '/purchases/invoices')

  const loadInvoice = useCallback(async () => {
    const request = ++lastLoad.current
    // La factura y sus abonos se piden a la vez
    const history = SupplierInvoicesService.getPaymentHistory(invoiceId).catch(() => null)
    try {
      const data = await SupplierInvoicesService.getInvoiceById(invoiceId)
      if (request !== lastLoad.current) return
      setInvoice(data)
      setLoadFailed(false)
    } catch (error) {
      if (request !== lastLoad.current) return
      console.error('[Proveedores] No cargó la factura:', error)
      setInvoice(null)
      setLoadFailed(true)
    }
    const list = await history
    if (request === lastLoad.current) setPayments(list)
  }, [invoiceId])

  const userId = user?.id
  const storeId = user?.storeId
  useEffect(() => {
    if (!userId) return
    setInvoice(undefined)
    setPayments(undefined)
    loadInvoice()
  }, [userId, storeId, loadInvoice])

  const canPay = Boolean(invoice && canCreate('supplier_invoices') && invoicePending(invoice) > 0)

  const backButton = (
    <Button type="button" variant="outline" size="sm" className="h-11 flex-1 sm:flex-none" onClick={goBack}>
      <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
      Volver
    </Button>
  )

  return (
    <RoleProtectedRoute module="supplier_invoices" requiredAction="view">
      <div className="min-h-screen space-y-4 bg-white py-4 pb-28 dark:bg-neutral-950 md:space-y-6 md:py-6 xl:pb-8">
        {!invoice ? (
          <>
            <div className="flex">{backButton}</div>
            <section className={cardShell}>
              {invoice === undefined ? (
                <PayableLoading>Cargando factura…</PayableLoading>
              ) : (
                <PayableEmpty
                  title={loadFailed ? 'No se pudo cargar la factura' : 'No se encontró esta factura'}
                  hint={
                    loadFailed
                      ? 'Revisa la conexión y vuelve a abrir esta página.'
                      : 'No existe o pertenece a otra tienda.'
                  }
                />
              )}
            </section>
          </>
        ) : (
          <>
            <header className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex min-w-0 items-center gap-4">
                <UserAvatar
                  name={invoice.supplierName || 'Sin proveedor'}
                  seed={invoice.supplierId || NO_SUPPLIER}
                  size="lg"
                  className="shrink-0"
                />
                <div className="min-w-0">
                  <h1 className="break-words text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 md:text-3xl">
                    {invoice.supplierName || 'Sin proveedor'}
                  </h1>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-base text-zinc-500 dark:text-zinc-400">
                    <span className="break-all">Factura {invoice.invoiceNumber}</span>
                    <PayableStatusBadge status={invoiceStatus(invoice)} />
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                {backButton}
                <SupplierInvoiceHeaderActions
                  invoice={invoice}
                  onRefresh={loadInvoice}
                  onOpenEdit={() => setInvoiceModalOpen(true)}
                  onOpenAddPayment={() => setPaymentModalOpen(true)}
                  canPay={canPay}
                  canEdit={canEdit('supplier_invoices')}
                  canCancel={canCancel('supplier_invoices')}
                />
              </div>
            </header>

            <SupplierInvoiceDetailView
              invoice={invoice}
              payments={payments}
              onPay={canPay ? () => setPaymentModalOpen(true) : undefined}
              onEditSupplier={
                invoice.supplierId && canEdit('supplier_invoices') ? () => setSupplierEditOpen(true) : undefined
              }
            />

            <SupplierInvoiceModal
              isOpen={invoiceModalOpen}
              onClose={() => setInvoiceModalOpen(false)}
              onSaved={async () => {
                await loadInvoice()
                setInvoiceModalOpen(false)
              }}
              invoice={invoice}
            />

            <SupplierPaymentModal
              isOpen={paymentModalOpen}
              onClose={() => setPaymentModalOpen(false)}
              invoice={invoice}
              onAddPayment={loadInvoice}
            />

            <SupplierEditModal
              isOpen={supplierEditOpen}
              onClose={() => setSupplierEditOpen(false)}
              supplierId={invoice.supplierId || null}
              onSaved={loadInvoice}
            />
          </>
        )}
      </div>
    </RoleProtectedRoute>
  )
}
