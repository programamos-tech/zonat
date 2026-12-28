'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Loader2, RefreshCcw } from 'lucide-react'
import { AuthShell } from '@/components/auth/auth-shell'
import { StoreLogo } from '@/components/stores/store-ui'
import { PayableEmpty, PayableLoading, mutedClass } from '@/components/supplier-invoices/payable-ui'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/contexts/auth-context'
import { useEnterStore } from '@/hooks/use-enter-store'
import { cardShell } from '@/lib/card-shell'
import { MAIN_STORE_ID } from '@/lib/report-service'
import { canAccessAllStores } from '@/lib/store-helper'
import { StoresService } from '@/lib/stores-service'
import { cn } from '@/lib/utils'
import type { Store } from '@/types'

export default function SelectStorePage() {
  const router = useRouter()
  const { user, isLoading } = useAuth()
  const enterStore = useEnterStore()
  const [stores, setStores] = useState<Store[]>()
  const [entering, setEntering] = useState<string>()
  const allowed = !!user && canAccessAllStores(user)

  const load = useCallback(async () => {
    setStores(undefined)
    const all = await StoresService.getAllStores(true)
    setStores(
      all
        .filter((s) => !s.deletedAt)
        .sort((a, b) => Number(b.id === MAIN_STORE_ID) - Number(a.id === MAIN_STORE_ID) || a.name.localeCompare(b.name, 'es'))
    )
  }, [])

  useEffect(() => {
    if (isLoading) return
    if (allowed) void load()
    else router.replace(user ? '/reportes' : '/login')
    // Solo al entrar: elegir tienda también cambia `user` y no debe recargar la lista
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, allowed])

  const choose = (store: Store) => {
    setEntering(store.id)
    enterStore(store)
  }

  return (
    <AuthShell wide title="¿A qué tienda vas a entrar?" subtitle="Después puedes cambiar desde Tiendas">
      {!stores ? (
        <PayableLoading>Cargando tiendas…</PayableLoading>
      ) : stores.length === 0 ? (
        <div className={cn(cardShell, 'flex flex-col items-center pb-6')}>
          <PayableEmpty title="No se pudieron cargar las tiendas" hint="Revisa la conexión y vuelve a intentar." />
          <Button variant="outline" onClick={load}>
            <RefreshCcw className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden />
            Reintentar
          </Button>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {stores.map((store) => {
            const main = store.id === MAIN_STORE_ID
            const detail = [main && 'Principal', store.city, !store.isActive && 'Inactiva'].filter(Boolean).join(' · ')
            return (
              <li key={store.id} className={cn('min-w-0', main && 'sm:col-span-2')}>
                <button
                  type="button"
                  disabled={!store.isActive || !!entering}
                  onClick={() => choose(store)}
                  className={cn(
                    cardShell,
                    'group flex w-full items-center gap-4 p-4 text-left transition-colors hover:border-zinc-400 hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 disabled:pointer-events-none dark:hover:border-zinc-600 dark:hover:bg-zinc-900',
                    (!store.isActive || (entering && entering !== store.id)) && 'opacity-50'
                  )}
                >
                  <StoreLogo store={store} />
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-base font-semibold text-zinc-900 dark:text-zinc-50">{store.name}</span>
                    <span className={cn('block break-words', mutedClass)}>{detail || 'Sin ciudad'}</span>
                  </span>
                  {entering === store.id ? (
                    <Loader2 className="h-5 w-5 shrink-0 animate-spin text-zinc-500" strokeWidth={1.5} aria-label="Entrando" />
                  ) : (
                    <ArrowRight
                      className="h-5 w-5 shrink-0 text-zinc-400 transition-colors group-hover:text-zinc-900 dark:group-hover:text-zinc-100"
                      strokeWidth={1.5}
                      aria-hidden
                    />
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </AuthShell>
  )
}
