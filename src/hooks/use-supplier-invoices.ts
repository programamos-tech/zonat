import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '@/contexts/auth-context'
import { SupplierInvoicesService } from '@/lib/supplier-invoices-service'
import type { SupplierInvoice } from '@/types'

/** Facturas de proveedores de la tienda actual, o solo las de un proveedor. */
export function useSupplierInvoices(supplierId?: string) {
  const { user } = useAuth()
  const [invoices, setInvoices] = useState<SupplierInvoice[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const lastLoad = useRef(0)

  const reload = useCallback(async () => {
    // Si hay varias cargas a la vez, solo cuenta la última
    const request = ++lastLoad.current
    setIsLoading(true)
    try {
      const list = await SupplierInvoicesService.getInvoices(supplierId)
      if (request !== lastLoad.current) return
      setInvoices(list)
      setLoadFailed(false)
    } catch (error) {
      if (request !== lastLoad.current) return
      console.error('[Proveedores] No cargaron las facturas:', error)
      setInvoices([])
      setLoadFailed(true)
    } finally {
      if (request === lastLoad.current) setIsLoading(false)
    }
  }, [supplierId])

  // Una sola carga cuando se conoce el usuario, y otra si cambia de tienda
  const userId = user?.id
  const storeId = user?.storeId
  useEffect(() => {
    if (!userId) return
    setInvoices([])
    reload()
  }, [userId, storeId, reload])

  return { invoices, isLoading, loadFailed, reload }
}
