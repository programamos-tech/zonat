'use client'

import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { ArrowLeft, CheckCircle2, FileText, Pencil, Plus, ShoppingBag } from 'lucide-react'
import { RoleProtectedRoute } from '@/components/auth/role-protected-route'
import { Button } from '@/components/ui/button'
import { UserAvatar } from '@/components/ui/user-avatar'
import { PayableStats } from '@/components/supplier-invoices/payable-ui'
import { SupplierInvoiceTable } from '@/components/supplier-invoices/supplier-invoice-table'
import { SupplierInvoiceModal } from '@/components/supplier-invoices/supplier-invoice-modal'
import { SupplierEditModal } from '@/components/supplier-invoices/supplier-edit-modal'
import { useGoBack } from '@/hooks/use-go-back'
import { usePermissions } from '@/hooks/usePermissions'
import { useSupplierInvoices } from '@/hooks/use-supplier-invoices'
import { NO_SUPPLIER, groupInvoicesBySupplier } from '@/lib/supplier-payables'
import { SupplierInvoicesService } from '@/lib/supplier-invoices-service'
import type { Supplier } from '@/types'

export default function SupplierPayablesDetailPage() {
  const params = useParams()
  const segment = decodeURIComponent(String(params?.supplierId ?? ''))
  const supplierId = segment === NO_SUPPLIER ? '' : segment

  const goBack = useGoBack('/purchases/invoices')
  const { canCreate, canEdit } = usePermissions()
  const { invoices, isLoading, loadFailed, reload } = useSupplierInvoices(supplierId)
  const [supplier, setSupplier] = useState<Supplier | null>(null)
  const [invoiceModalOpen, setInvoiceModalOpen] = useState(false)
  const [supplierEditOpen, setSupplierEditOpen] = useState(false)

  // Nombre y contacto; si no cargan, el nombre sale de las facturas
  const loadSupplier = useCallback(async () => {
    setSupplier(supplierId ? await SupplierInvoicesService.getSupplierById(supplierId).catch(() => null) : null)
  }, [supplierId])

  useEffect(() => {
    loadSupplier()
  }, [loadSupplier])

  const group = groupInvoicesBySupplier(invoices)[0]
  const name = supplier?.name || group?.supplierName || (supplierId ? 'Proveedor' : 'Sin proveedor')
  const contact = [supplier?.contact, supplier?.phone, supplier?.email].filter(Boolean).join(' · ')
  const ready = invoices.length > 0 || (!isLoading && !loadFailed)

  return (
    <RoleProtectedRoute module="supplier_invoices" requiredAction="view">
      <div className="min-h-screen space-y-4 bg-white py-4 pb-24 dark:bg-neutral-950 md:space-y-6 md:py-6 xl:pb-8">
        <header className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <UserAvatar name={name} seed={supplierId || NO_SUPPLIER} size="lg" className="shrink-0" />
            <div className="min-w-0">
              <h1 className="break-words text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 md:text-3xl">
                {name}
              </h1>
              <p className="mt-1 break-words text-base text-zinc-500 dark:text-zinc-400">{contact || 'Proveedor'}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" className="h-11 flex-1 sm:flex-none" onClick={goBack}>
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
              Volver
            </Button>
            {supplierId && canEdit('supplier_invoices') && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-11 flex-1 sm:flex-none"
                onClick={() => setSupplierEditOpen(true)}
              >
                <Pencil className="h-4 w-4 shrink-0" aria-hidden />
                <span>
                  Editar<span className="hidden sm:inline"> proveedor</span>
                </span>
              </Button>
            )}
            {canCreate('supplier_invoices') && (
              <Button type="button" size="sm" className="h-11 w-full sm:w-auto" onClick={() => setInvoiceModalOpen(true)}>
                <Plus className="h-4 w-4 shrink-0" aria-hidden />
                Nueva factura
              </Button>
            )}
          </div>
        </header>

        <PayableStats
          ready={ready}
          stats={[
            { label: 'Por pagar', value: group?.pendingAmount ?? 0, icon: FileText, tone: 'amber' },
            {
              label: 'Ya pagado',
              value: (group?.totalAmount ?? 0) - (group?.pendingAmount ?? 0),
              icon: CheckCircle2,
              tone: 'green',
            },
            { label: 'Total comprado', value: group?.totalAmount ?? 0, icon: ShoppingBag, tone: 'sky' },
          ]}
        />

        <SupplierInvoiceTable invoices={invoices} isLoading={isLoading} loadFailed={loadFailed} />

        <SupplierInvoiceModal
          isOpen={invoiceModalOpen}
          onClose={() => setInvoiceModalOpen(false)}
          onSaved={reload}
          invoice={null}
          defaultSupplierId={supplierId}
        />

        <SupplierEditModal
          isOpen={supplierEditOpen}
          onClose={() => setSupplierEditOpen(false)}
          supplierId={supplierId || null}
          onSaved={() => {
            loadSupplier()
            reload()
          }}
        />
      </div>
    </RoleProtectedRoute>
  )
}
