'use client'

import { useMemo } from 'react'
import { Store } from '@/types'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Plus, Edit, Store as StoreIcon, Crown, CircleDollarSign } from 'lucide-react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/auth-context'
import { canAccessAllStores } from '@/lib/store-helper'
import { cn } from '@/lib/utils'
import { cardShell } from '@/lib/card-shell'

const storeCardShell = cn(cardShell, 'dark:shadow-none')
const storeMetricIcon =
  'h-4 w-4 shrink-0 text-emerald-600/90 dark:text-emerald-400/90'
const storeMetricLabel =
  'text-sm font-medium text-zinc-500 dark:text-zinc-400'

interface StoreTableProps {
  stores: Store[]
  /** Ingresos del día (efectivo + transferencia + abonos), misma lógica que Reportes. */
  salesByStore: Record<string, { revenueToday: number }>
  onEdit: (store: Store) => void
  onDelete: (store: Store) => void
  onCreate: () => void
  onRefresh: () => void
}

interface StoreCardProps {
  store: Store
  salesSummary: { revenueToday: number }
  /** Fecha legible del “hoy” usada para ingresos (hora local del navegador). */
  todayLabel: string
  isMainStore: boolean
  isCurrentStore: boolean
  isSuperAdmin: boolean
  onStoreClick: (e: React.MouseEvent) => void
  onEdit: () => void
}

function formatCOP(value: number) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value)
}

function StoreCard({ 
  store,
  salesSummary,
  todayLabel,
  isMainStore, 
  isCurrentStore, 
  isSuperAdmin,
  onStoreClick,
  onEdit,
}: StoreCardProps) {

  return (
    <div className="min-w-0 w-full">
      <Card
        onClick={onStoreClick}
        className={cn(
          'group relative flex w-full flex-col overflow-hidden transition-all duration-200',
          storeCardShell,
          isCurrentStore &&
            'border-emerald-600/40 ring-1 ring-emerald-600/20 dark:border-emerald-500/40 dark:ring-emerald-500/20',
          isSuperAdmin &&
            'cursor-pointer hover:border-zinc-400 dark:hover:border-zinc-600'
        )}
        title={isSuperAdmin ? `Haz click para ver los reportes de ${store.name}` : undefined}
      >
        <CardContent className="flex flex-col gap-3 p-4 sm:p-4.5">
          {isCurrentStore && (
            <span
              className="absolute right-3 top-3 z-10 rounded-full border border-emerald-600/25 bg-emerald-50 px-2 py-0.5 text-sm font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/50 dark:text-emerald-200"
              title="Vista actual"
            >
              Activa
            </span>
          )}

          <div className="flex shrink-0 flex-col items-center gap-2 text-center">
            <div className="relative">
              {store.logo ? (
                <div
                  className={cn(
                    'relative h-16 w-16 overflow-hidden rounded-full border-2 border-zinc-200 bg-white shadow-sm dark:border-zinc-600',
                    isCurrentStore && 'border-zinc-300 ring-2 ring-zinc-200/80 dark:border-zinc-500 dark:ring-zinc-600/50'
                  )}
                >
                  <Image
                    src={store.logo}
                    alt={store.name}
                    fill
                    className="object-cover"
                    unoptimized
                  />
                </div>
              ) : (
                <div
                  className={cn(
                    'flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border-2 border-zinc-200 bg-white shadow-sm dark:border-zinc-600 dark:bg-zinc-800/80',
                    isCurrentStore && 'border-zinc-300 ring-2 ring-zinc-200/80 dark:border-zinc-500 dark:ring-zinc-600/50'
                  )}
                >
                  <Image
                    src="/zonat-logo.png"
                    alt="Zona T Logo"
                    width={44}
                    height={44}
                    className="object-contain"
                    unoptimized
                  />
                </div>
              )}
              {isMainStore && (
                <div className="absolute -bottom-1 -right-1 rounded-full border-2 border-white bg-zinc-900 p-1 text-amber-100 shadow-sm dark:border-zinc-900 dark:bg-amber-500/90 dark:text-zinc-950">
                  <Crown className="h-2.5 w-2.5" strokeWidth={2.5} />
                </div>
              )}
            </div>
            <h3 className="text-base font-semibold line-clamp-2 w-full px-1 leading-tight text-zinc-900 dark:text-zinc-50">
              {store.name}
            </h3>
            {store.invoicePrefix && (
              <p className="mt-1 font-mono text-sm font-medium tracking-wide text-zinc-500 dark:text-zinc-400">
                Facturas: {store.invoicePrefix}-#####
              </p>
            )}
          </div>

          <div
            className="shrink-0"
            onClick={e => e.stopPropagation()}
            onMouseDown={e => e.stopPropagation()}
          >
            <div className="flex flex-col rounded-lg bg-zinc-50 p-3 dark:bg-zinc-800/40">
              <div className="flex items-center gap-1.5">
                <CircleDollarSign className={storeMetricIcon} strokeWidth={1.75} aria-hidden />
                <span className={storeMetricLabel}>Ventas del día</span>
              </div>
              <p
                className="mt-1 line-clamp-2 text-left text-xl font-semibold leading-tight tabular-nums text-zinc-900 dark:text-zinc-100"
                title={`Ingresos del día: ${formatCOP(salesSummary.revenueToday)}`}
              >
                {formatCOP(salesSummary.revenueToday)}
              </p>
              <p className="mt-1 text-sm leading-snug text-zinc-500 dark:text-zinc-400">
                Hoy · {todayLabel}
              </p>
            </div>
          </div>

          <div
            data-store-card-footer
            className="flex shrink-0 items-center pt-0.5"
            onClick={e => {
              e.stopPropagation()
              e.preventDefault()
            }}
            onMouseDown={e => {
              e.stopPropagation()
            }}
          >
            <Button
              onClick={e => {
                e.stopPropagation()
                e.preventDefault()
                onEdit()
              }}
              onMouseDown={e => {
                e.stopPropagation()
              }}
              variant="outline"
              size="sm"
              className="h-9 w-full justify-center gap-1.5"
              title="Editar"
            >
              <Edit className="h-4 w-4" strokeWidth={1.5} />
              Editar
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

export function StoreTable({
  stores,
  salesByStore,
  onEdit,
  onDelete,
  onCreate,
  onRefresh
}: StoreTableProps) {
  const router = useRouter()
  const { user, switchStore } = useAuth()
  const isSuperAdmin = user && canAccessAllStores(user)
  const MAIN_STORE_ID = '00000000-0000-0000-0000-000000000001'
  
  // Determinar cuál es la tienda actualmente seleccionada
  const getCurrentStoreId = (): string | undefined => {
    if (!user) return undefined
    // Si storeId es undefined o MAIN_STORE_ID, entonces está en la tienda principal
    return user.storeId || MAIN_STORE_ID
  }
  
  const currentStoreId = getCurrentStoreId()

  const todayLabel = useMemo(
    () =>
      new Intl.DateTimeFormat('es-CO', {
        timeZone: 'America/Bogota',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(new Date()),
    []
  )

  const handleStoreClick = (store: Store, e: React.MouseEvent) => {
    // Solo permitir click si es super admin y no se hizo click en los botones de acción
    if (!isSuperAdmin || !switchStore) return
    
    const target = e.target as HTMLElement
    const currentTarget = e.currentTarget as HTMLElement
    
    // Si se hizo click en un botón o en sus hijos, no cambiar de tienda
    if (
      target.closest('button') || 
      target.closest('[role="button"]') ||
      target.tagName === 'BUTTON' ||
      (currentTarget.querySelector('[data-store-card-footer]')?.contains(target))
    ) {
      return
    }

    // Prevenir propagación adicional
    e.stopPropagation()
    e.preventDefault()

    // Cambiar de tienda
    const newStoreId = store.id === MAIN_STORE_ID ? MAIN_STORE_ID : store.id
    switchStore(newStoreId)
    
    // Crear slug de la tienda para la URL
    const storeSlug = store.name
      .toLowerCase()
      .trim()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9-]/g, '')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .substring(0, 30)
    
    // Usar setTimeout para asegurar que el estado se actualice antes de navegar
    setTimeout(() => {
      router.push(`/reportes?store=${storeSlug}`)
    }, 0)
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            Tiendas
          </h1>
          <p className="mt-1 text-base text-zinc-500 dark:text-zinc-400">
            {stores.length} {stores.length === 1 ? 'tienda registrada' : 'tiendas registradas'} · ingresos de hoy, {todayLabel}
          </p>
        </div>
        <Button onClick={onCreate} size="sm" className="h-11 w-full text-base sm:w-auto">
          <Plus className="h-4 w-4 shrink-0" strokeWidth={2} />
          Nueva tienda
        </Button>
      </header>
      <div>
        {stores.length === 0 ? (
          <div className="p-8 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-dashed border-zinc-300 dark:border-zinc-600">
              <StoreIcon className="h-5 w-5 text-zinc-400" strokeWidth={1.5} />
            </div>
            <p className="text-zinc-500 dark:text-zinc-400">No hay tiendas registradas</p>
            <Button
              onClick={onCreate}
              size="sm"
              className="mt-4 border border-emerald-600 bg-emerald-600 text-white hover:border-emerald-500 hover:bg-emerald-500 dark:border-emerald-500 dark:bg-emerald-500 dark:hover:border-emerald-400 dark:hover:bg-emerald-400"
            >
              Crear primera tienda
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2 xl:grid-cols-3 xl:gap-5">
                {stores.map((store) => {
                  const isMainStore = store.id === MAIN_STORE_ID
                  const isCurrentStore = store.id === currentStoreId
                  const salesSummary =
                    salesByStore[store.id] ?? { revenueToday: 0 }
                  
                  return (
                    <StoreCard
                      key={store.id}
                      store={store}
                      salesSummary={salesSummary}
                      todayLabel={todayLabel}
                      isMainStore={isMainStore}
                      isCurrentStore={isCurrentStore}
                      isSuperAdmin={isSuperAdmin || false}
                      onStoreClick={(e) => handleStoreClick(store, e)}
                      onEdit={() => onEdit(store)}
                    />
                  )
                })}
          </div>
        )}
      </div>
    </section>
  )
}
