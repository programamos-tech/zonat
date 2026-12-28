'use client'

import { useState } from 'react'
import { RoleProtectedRoute } from '@/components/auth/role-protected-route'
import { SupplierPayableSummaryTable } from '@/components/supplier-invoices/supplier-payable-summary-table'
import { SupplierInvoiceModal } from '@/components/supplier-invoices/supplier-invoice-modal'
import { usePermissions } from '@/hooks/usePermissions'
import { useSupplierInvoices } from '@/hooks/use-supplier-invoices'

export default function SupplierInvoicesPage() {
  const { canCreate } = usePermissions()
  const { invoices, isLoading, loadFailed, reload } = useSupplierInvoices()
  const [invoiceModalOpen, setInvoiceModalOpen] = useState(false)

  return (
    <RoleProtectedRoute module="supplier_invoices" requiredAction="view">
      <div className="min-h-screen bg-white py-4 pb-24 dark:bg-neutral-950 md:py-6 xl:pb-8">
        <SupplierPayableSummaryTable
          invoices={invoices}
          onCreate={() => setInvoiceModalOpen(true)}
          canCreate={canCreate('supplier_invoices')}
          isLoading={isLoading}
          loadFailed={loadFailed}
          onRefresh={reload}
        />

        <SupplierInvoiceModal
          isOpen={invoiceModalOpen}
          onClose={() => setInvoiceModalOpen(false)}
          onSaved={reload}
          invoice={null}
        />
      </div>
    </RoleProtectedRoute>
  )
}
