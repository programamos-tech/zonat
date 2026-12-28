'use client'

import type { ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Plus, RefreshCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ReportSkeleton, ReportStat } from '@/components/reports/report-ui'
import { PayableEmpty, PayableLoading, formatCurrency, mutedClass } from '@/components/supplier-invoices/payable-ui'
import { GrowthBadge, StoreLogo, count, creditsLabel, previousMonthName, salesLabel } from '@/components/stores/store-ui'
import { useEnterStore } from '@/hooks/use-enter-store'
import { bogotaDateLabel, bogotaYmd } from '@/lib/bogota-day'
import { cardShell } from '@/lib/card-shell'
import { MAIN_STORE_ID } from '@/lib/report-service'
import { amountOf, stockOf, totalOf, type Amount, type Stock } from '@/lib/stores-overview'
import { cn } from '@/lib/utils'
import type { Store } from '@/types'

export type StoresOverview = {
  stores: Store[]
  sales: { month: Map<string, Amount>; today: Map<string, Amount>; betweenStores: number }
  previous: Map<string, Amount>
  debt: Map<string, Amount>
  stock: Map<string, Stock>
}

/** Cifra que llega después que la tienda: primero un espacio gris y, si no cargó, una raya. */
function Figure<T>({ value, loading, children }: { value: T | undefined; loading: boolean; children: (value: T) => ReactNode }) {
  if (value !== undefined) return <>{children(value)}</>
  return loading ? <ReportSkeleton className="h-6 w-24" /> : <span className={mutedClass}>No cargó</span>
}

function Money({ amount, hint, strong }: { amount: Amount; hint: string; strong?: boolean }) {
  return (
    <>
      <span className={cn('block whitespace-nowrap tabular-nums', strong && 'font-semibold')}>{formatCurrency(amount.total)}</span>
      <span className={cn('block whitespace-nowrap', mutedClass)}>{hint}</span>
    </>
  )
}

export function StoreTable({
  data,
  loading,
  failed,
  currentStoreId,
  onCreate,
  onRefresh,
}: {
  data: Partial<StoresOverview>
  loading: boolean
  failed: boolean
  currentStoreId: string
  onCreate: () => void
  onRefresh: () => void
}) {
  const router = useRouter()
  const enterStore = useEnterStore()
  const { stores, sales, previous, debt, stock } = data

  // Con las ventas del mes: de la que más vende a la que menos
  const sorted = stores && [...stores].sort((a, b) =>
    sales
      ? amountOf(sales.month, b.id).total - amountOf(sales.month, a.id).total || a.name.localeCompare(b.name)
      : Number(b.id === MAIN_STORE_ID) - Number(a.id === MAIN_STORE_ID) || a.name.localeCompare(b.name)
  )
  const month = sales && totalOf(sales.month)
  const today = sales && totalOf(sales.today)
  const owed = debt && totalOf(debt)
  const selling = sales && stores?.filter((s) => amountOf(sales.month, s.id).count > 0).length
  const previousMonth = previousMonthName()
  const { d } = bogotaYmd()
  const period = `${d === 1 ? '1' : `1 al ${d}`} de ${bogotaDateLabel(new Date(), { month: 'long' })}`

  /** undefined = cargando; si ya terminó y no llegó, una raya. */
  const show = (text: string | undefined) => text ?? (loading ? undefined : '—')
  const place = (store: Store) =>
    [store.id === MAIN_STORE_ID && 'Principal', store.city, store.id === currentStoreId && 'Estás aquí'].filter(Boolean).join(' · ') ||
    'Sin ciudad'
  const open = (store: Store) => router.push(`/stores/${store.id}`)

  return (
    <div className="space-y-4 md:space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">Tiendas</h1>
          <p className="mt-1 text-base text-zinc-500 dark:text-zinc-400">
            {stores ? `${count(stores.length, 'tienda', 'tiendas')} · ` : ''}
            {period}
          </p>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <Button onClick={onRefresh} variant="outline" size="sm" className="h-11 flex-1 text-base sm:flex-none">
            <RefreshCcw className={cn('h-4 w-4 shrink-0', loading && 'animate-spin')} strokeWidth={1.5} />
            Actualizar
          </Button>
          <Button onClick={onCreate} size="sm" className="h-11 flex-1 text-base sm:flex-none">
            <Plus className="h-4 w-4 shrink-0" strokeWidth={2} />
            Nueva tienda
          </Button>
        </div>
      </header>

      {failed && !loading && (
        <p role="alert" className="text-base text-red-600 dark:text-red-400">
          Algunos datos no cargaron. Revisa la conexión y presiona Actualizar.
        </p>
      )}

      <div>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <ReportStat label="Vendido este mes" value={show(month && formatCurrency(month.total))} hint={month && salesLabel(month)} />
          <ReportStat label="Vendido hoy" value={show(today && formatCurrency(today.total))} hint={today && salesLabel(today)} />
          <ReportStat label="Te deben" value={show(owed && formatCurrency(owed.total))} hint={owed && creditsLabel(owed)} />
          <ReportStat
            label="Vendiendo este mes"
            value={show(selling !== undefined && stores ? `${selling} de ${stores.length}` : undefined)}
            hint="tiendas"
          />
        </div>
        {month && sales.betweenStores > 0 && (
          <p className="mt-3 text-base text-zinc-600 dark:text-zinc-300">
            De lo vendido este mes, {formatCurrency(sales.betweenStores)} fue de una tienda tuya a otra. Sin eso, vendiste{' '}
            {formatCurrency(month.total - sales.betweenStores)} a clientes.
          </p>
        )}
      </div>

      <section className={cn(cardShell, 'overflow-hidden')}>
        {!sorted ? (
          loading ? (
            <PayableLoading>Cargando tiendas…</PayableLoading>
          ) : (
            <PayableEmpty title="No se pudieron cargar las tiendas" hint="Revisa la conexión y presiona Actualizar." />
          )
        ) : (
          <>
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/80 lg:hidden">
              {sorted.map((store) => (
                <li key={store.id}>
                  <button
                    type="button"
                    onClick={() => open(store)}
                    className="block w-full px-4 py-4 text-left text-base text-zinc-900 transition-colors hover:bg-zinc-50 dark:text-zinc-100 dark:hover:bg-zinc-800/30"
                  >
                    <span className="flex items-center gap-3">
                      <StoreLogo store={store} />
                      <span className="min-w-0">
                        <span className="block break-words font-semibold">{store.name}</span>
                        <span className={cn('block', mutedClass)}>{place(store)}</span>
                      </span>
                    </span>
                    <span className="mt-3 grid grid-cols-2 gap-3">
                      <span>
                        <span className={cn('block', mutedClass)}>Este mes</span>
                        <Figure value={sales} loading={loading}>
                          {(s) => <span className="font-semibold tabular-nums">{formatCurrency(amountOf(s.month, store.id).total)}</span>}
                        </Figure>
                      </span>
                      <span>
                        <span className={cn('block', mutedClass)}>Hoy</span>
                        <Figure value={sales} loading={loading}>
                          {(s) => <span className="tabular-nums">{formatCurrency(amountOf(s.today, store.id).total)}</span>}
                        </Figure>
                      </span>
                    </span>
                    {sales && previous && (
                      <span className="mt-3 flex flex-wrap items-center gap-2">
                        <GrowthBadge current={amountOf(sales.month, store.id)} previous={amountOf(previous, store.id)} />
                        {amountOf(sales.month, store.id).count > 0 && <span className={mutedClass}>frente a {previousMonth}</span>}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>

            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[960px] border-collapse text-base">
                <thead>
                  <tr className="border-b border-zinc-200 text-left text-sm text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                    <th scope="col" className="py-3 pl-6 pr-4 font-medium">Tienda</th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3 font-medium">Vendido este mes</th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3 font-medium" title={`Los mismos días de ${previousMonth}`}>
                      Frente a {previousMonth}
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">Hoy</th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3 font-medium">Le deben</th>
                    <th scope="col" className="px-4 py-3 font-medium">Inventario</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {sorted.map((store) => (
                    <tr
                      key={store.id}
                      onClick={() => open(store)}
                      className="cursor-pointer text-zinc-900 transition-colors hover:bg-zinc-50 dark:text-zinc-100 dark:hover:bg-zinc-800/30"
                    >
                      <td className="py-3 pl-6 pr-4">
                        <span className="flex items-center gap-3">
                          <StoreLogo store={store} />
                          <span className="min-w-0">
                            <button
                              type="button"
                              className="block text-left font-semibold hover:underline"
                              onClick={(e) => {
                                e.stopPropagation()
                                open(store)
                              }}
                            >
                              {store.name}
                            </button>
                            <span className={cn('block', mutedClass)}>{place(store)}</span>
                          </span>
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <Figure value={sales} loading={loading}>
                          {(s) => {
                            const amount = amountOf(s.month, store.id)
                            const share = month?.total ? (amount.total / month.total) * 100 : 0
                            return (
                              <>
                                <Money amount={amount} hint={`${salesLabel(amount)} · ${Math.round(share)}%`} strong />
                                <span className="zonat-preserve-surface mt-1.5 block h-1.5 w-32 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800" aria-hidden>
                                  <span className="zonat-preserve-surface block h-full rounded-full bg-emerald-600 dark:bg-emerald-500" style={{ width: `${share}%` }} />
                                </span>
                              </>
                            )
                          }}
                        </Figure>
                      </td>
                      <td className="px-4 py-3">
                        <Figure value={sales && previous} loading={loading}>
                          {(before) => <GrowthBadge current={amountOf(sales!.month, store.id)} previous={amountOf(before, store.id)} />}
                        </Figure>
                      </td>
                      <td className="px-4 py-3">
                        <Figure value={sales} loading={loading}>
                          {(s) => <Money amount={amountOf(s.today, store.id)} hint={salesLabel(amountOf(s.today, store.id))} />}
                        </Figure>
                      </td>
                      <td className="px-4 py-3">
                        <Figure value={debt} loading={loading}>
                          {(map) => <Money amount={amountOf(map, store.id)} hint={creditsLabel(amountOf(map, store.id))} />}
                        </Figure>
                      </td>
                      <td className="px-4 py-3">
                        <Figure value={stock} loading={loading}>
                          {(map) => (
                            <>
                              <span className="block whitespace-nowrap tabular-nums">{count(stockOf(map, store.id).units, 'unidad', 'unidades')}</span>
                              <span className={cn('block whitespace-nowrap', mutedClass)}>{count(stockOf(map, store.id).products, 'producto', 'productos')}</span>
                            </>
                          )}
                        </Figure>
                      </td>
                      <td className="py-3 pl-2 pr-5 text-right" onClick={(e) => e.stopPropagation()}>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-10 text-base"
                          onClick={() => enterStore(store)}
                          title={`Trabajar en ${store.name}`}
                        >
                          Entrar
                          <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  )
}
