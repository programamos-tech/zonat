'use client'

import { useCallback, useRef, useState } from 'react'
import { useParams } from 'next/navigation'
import { ArrowLeft, ArrowRight, Edit } from 'lucide-react'
import { toast } from 'sonner'
import { RoleProtectedRoute } from '@/components/auth/role-protected-route'
import { useReportBlocks } from '@/components/reports/use-report-blocks'
import { StoreDetailView, type StoreDetail } from '@/components/stores/store-detail-view'
import { StoreModal } from '@/components/stores/store-modal'
import { GrowthBadge, StoreChip, StoreLogo, previousMonthName } from '@/components/stores/store-ui'
import { PayableEmpty, PayableLoading } from '@/components/supplier-invoices/payable-ui'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/contexts/auth-context'
import { useEnterStore } from '@/hooks/use-enter-store'
import { useGoBack } from '@/hooks/use-go-back'
import { cardShell } from '@/lib/card-shell'
import { MAIN_STORE_ID, dayRange, fetchSoldSales, fetchTopByRevenue } from '@/lib/report-service'
import { canAccessAllStores } from '@/lib/store-helper'
import {
  amountOf,
  detailRange,
  fetchDebtByStore,
  fetchLastSale,
  fetchStockByStore,
  fetchStoreUsers,
  monthRanges,
  soldByDay,
  soldByStore,
  stockOf,
} from '@/lib/stores-overview'
import { StoresService } from '@/lib/stores-service'
import type { Store } from '@/types'

/** `store` en null: no existe. */
type Blocks = StoreDetail & { store: Store | null }

export default function StoreDetailPage() {
  const params = useParams()
  const id = String(params?.storeId ?? '')
  const { user } = useAuth()
  const goBack = useGoBack('/stores')
  const enterStore = useEnterStore()
  const [refresh, setRefresh] = useState(0)
  const [showEditModal, setShowEditModal] = useState(false)
  const saving = useRef(false)

  const load = useCallback(
    (isCurrent: () => boolean) => {
      const { current, previous } = monthRanges()
      return {
        store: async () => {
          const stores = await StoresService.getAllStores(true)
          if (stores.length === 0) throw new Error('No se pudieron cargar las tiendas')
          return stores.find((store) => store.id === id) ?? null
        },
        sales: async () => {
          const sales = await fetchSoldSales(id, detailRange(), isCurrent)
          return {
            month: amountOf(soldByStore(sales, current.start), id),
            today: amountOf(soldByStore(sales, dayRange().start), id),
            days: soldByDay(sales),
          }
        },
        previous: async () => amountOf(soldByStore(await fetchSoldSales(id, previous, isCurrent)), id),
        debt: async () => amountOf(await fetchDebtByStore(id), id),
        stock: async () => stockOf(await fetchStockByStore(id), id),
        top: () => fetchTopByRevenue(id, current, isCurrent),
        users: () => fetchStoreUsers(id),
        lastSale: () => fetchLastSale(id),
      }
    },
    [id]
  )

  const canAccess = canAccessAllStores(user)
  const { data, loading, failed } = useReportBlocks<Blocks>(canAccess ? id : null, refresh, load)
  const { store, sales, previous } = data

  const handleEdit = async (changes: Omit<Store, 'id' | 'createdAt' | 'updatedAt' | 'isActive' | 'deletedAt'>) => {
    if (saving.current) return
    saving.current = true
    try {
      if (await StoresService.updateStore(id, changes)) {
        toast.success('Tienda actualizada')
        setShowEditModal(false)
        setRefresh((n) => n + 1)
      } else {
        toast.error('No se pudo guardar la tienda')
      }
    } finally {
      saving.current = false
    }
  }

  const backButton = (
    <Button type="button" variant="outline" size="sm" className="h-11 text-base max-sm:flex-1" onClick={goBack}>
      <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
      Volver
    </Button>
  )

  return (
    <RoleProtectedRoute module="roles" requiredAction="view">
      <div className="min-h-screen space-y-4 bg-white py-4 pb-28 dark:bg-neutral-950 md:space-y-6 md:py-6 xl:pb-8">
        {!canAccess ? (
          <p className="py-16 text-center text-base text-zinc-500 dark:text-zinc-400">No tienes permiso para ver las tiendas.</p>
        ) : !store ? (
          <>
            <div className="flex">{backButton}</div>
            <section className={cardShell}>
              {store === null ? (
                <PayableEmpty title="No se encontró esta tienda" hint="Vuelve a la lista y ábrela desde allí." />
              ) : loading ? (
                <PayableLoading>Cargando tienda…</PayableLoading>
              ) : (
                <PayableEmpty title="No se pudo cargar la tienda" hint="Revisa la conexión y vuelve a abrir esta página." />
              )}
            </section>
          </>
        ) : (
          <>
            <header className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex min-w-0 items-center gap-4">
                <StoreLogo store={store} className="h-16 w-16 md:h-[4.5rem] md:w-[4.5rem]" />
                <div className="min-w-0">
                  <h1 className="break-words text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 md:text-3xl">
                    {store.name}
                  </h1>
                  <div className="mt-2 flex min-h-7 flex-wrap items-center gap-2">
                    {id === MAIN_STORE_ID && <StoreChip tone="partial">Tienda principal</StoreChip>}
                    {sales && previous && (
                      <>
                        <GrowthBadge current={sales.month} previous={previous} />
                        {sales.month.count > 0 && previous.total > 0 && (
                          <span className="text-sm text-zinc-500 dark:text-zinc-400">
                            frente a los mismos días de {previousMonthName()}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                {backButton}
                <Button type="button" variant="outline" size="sm" className="h-11 text-base max-sm:flex-1" onClick={() => setShowEditModal(true)}>
                  <Edit className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden />
                  Editar
                </Button>
                <Button type="button" size="sm" className="h-11 text-base max-sm:w-full" onClick={() => enterStore(store)}>
                  Entrar a la tienda
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
                </Button>
              </div>
            </header>

            {failed && !loading && (
              <p role="alert" className="text-base text-red-600 dark:text-red-400">
                Algunos datos no cargaron. Revisa la conexión y vuelve a abrir esta página.
              </p>
            )}

            <StoreDetailView store={store} data={data} loading={loading} />
            {showEditModal && <StoreModal isOpen onClose={() => setShowEditModal(false)} onSave={handleEdit} store={store} />}
          </>
        )}
      </div>
    </RoleProtectedRoute>
  )
}
