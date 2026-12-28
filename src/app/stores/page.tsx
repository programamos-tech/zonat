'use client'

import { useCallback, useRef, useState } from 'react'
import { toast } from 'sonner'
import { RoleProtectedRoute } from '@/components/auth/role-protected-route'
import { useReportBlocks } from '@/components/reports/use-report-blocks'
import { StoreModal } from '@/components/stores/store-modal'
import { StoreTable, type StoresOverview } from '@/components/stores/store-table'
import { useAuth } from '@/contexts/auth-context'
import { MAIN_STORE_ID, dayRange, fetchSoldSales, fetchStoreClientIds, soldBetweenStores } from '@/lib/report-service'
import { canAccessAllStores } from '@/lib/store-helper'
import { fetchDebtByStore, fetchStockByStore, monthRanges, soldByStore } from '@/lib/stores-overview'
import { StoresService } from '@/lib/stores-service'
import type { Store } from '@/types'

const loadOverview = (isCurrent: () => boolean) => {
  const { current, previous } = monthRanges()
  return {
    stores: async () => {
      const stores = await StoresService.getAllStores()
      // Siempre existe al menos la principal: una lista vacía es un error de conexión
      if (stores.length === 0) throw new Error('No se pudieron cargar las tiendas')
      return stores
    },
    sales: async () => {
      const [sales, storeClients] = await Promise.all([fetchSoldSales('all', current, isCurrent), fetchStoreClientIds()])
      return {
        month: soldByStore(sales),
        today: soldByStore(sales, dayRange().start),
        betweenStores: soldBetweenStores(sales, storeClients),
      }
    },
    previous: async () => soldByStore(await fetchSoldSales('all', previous, isCurrent)),
    debt: () => fetchDebtByStore('all'),
    stock: () => fetchStockByStore('all'),
  }
}

export default function StoresPage() {
  const { user } = useAuth()
  const [refresh, setRefresh] = useState(0)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const saving = useRef(false)

  const canAccess = canAccessAllStores(user)
  const { data, loading, failed } = useReportBlocks<StoresOverview>(canAccess ? 'stores' : null, refresh, loadOverview)
  const reload = useCallback(() => setRefresh((n) => n + 1), [])

  const handleCreate = async (store: Omit<Store, 'id' | 'createdAt' | 'updatedAt' | 'isActive' | 'deletedAt'>) => {
    // Un doble clic no debe crear dos tiendas
    if (saving.current) return
    saving.current = true
    try {
      if (await StoresService.createStore(store)) {
        toast.success('Tienda creada')
        setShowCreateModal(false)
        reload()
      } else {
        toast.error('No se pudo crear la tienda')
      }
    } finally {
      saving.current = false
    }
  }

  return (
    <RoleProtectedRoute module="roles" requiredAction="view">
      <div className="space-y-4 bg-white py-4 dark:bg-neutral-950 max-xl:pb-1 md:space-y-6 md:py-6">
        {canAccess ? (
          <StoreTable
            data={data}
            loading={loading}
            failed={failed}
            currentStoreId={user?.storeId || MAIN_STORE_ID}
            onCreate={() => setShowCreateModal(true)}
            onRefresh={reload}
          />
        ) : (
          <p className="py-16 text-center text-base text-zinc-500 dark:text-zinc-400">No tienes permiso para ver las tiendas.</p>
        )}
        {showCreateModal && <StoreModal isOpen onClose={() => setShowCreateModal(false)} onSave={handleCreate} />}
      </div>
    </RoleProtectedRoute>
  )
}
