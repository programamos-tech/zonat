'use client'

import { useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { Calendar, Eye, PackageX, Plus, RefreshCcw, ShieldCheck, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ListPagination } from '@/components/ui/list-pagination'
import { StoreBadge } from '@/components/ui/store-badge'
import { PayableEmpty, PayableFilters, PayableLoading, mutedClass } from '@/components/supplier-invoices/payable-ui'
import { WarrantyBadge } from '@/components/warranties/warranty-badge'
import { useListParams, useSearchParam } from '@/hooks/use-list-params'
import { bogotaYmd } from '@/lib/bogota-day'
import { cardShell } from '@/lib/card-shell'
import { matchesText } from '@/lib/supplier-payables'
import { units, warrantyClient, warrantyDate, warrantyOutcome, warrantyTime } from '@/lib/warranty-ui'
import { cn } from '@/lib/utils'
import type { Warranty } from '@/types'

const FILTERS = [
  ['all', 'Todas'],
  ['same', 'Mismo producto'],
  ['other', 'Otro producto'],
  ['open', 'Sin cerrar'],
] as const

const SORTS = [
  ['recent', 'Más recientes'],
  ['repeat', 'Los que más vuelven'],
] as const

type Filter = (typeof FILTERS)[number][0]
type Sort = (typeof SORTS)[number][0]

const PAGE_SIZE = 20
const RECENT_DAYS = 90

const isOpen = (w: Warranty) => w.status === 'pending' || w.status === 'in_progress'

function Stat({ label, value, hint, icon: Icon, tone, wide }: {
  label: string
  value: string
  hint?: string
  icon: LucideIcon
  tone: string
  wide?: boolean
}) {
  return (
    <div
      className={cn(
        'flex items-center gap-4 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/40',
        wide && 'col-span-2 md:col-span-1'
      )}
    >
      <span className={cn('hidden h-12 w-12 shrink-0 items-center justify-center rounded-xl lg:flex', tone)}>
        <Icon className="h-6 w-6" strokeWidth={1.75} aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-medium text-zinc-500 dark:text-zinc-400">{label}</p>
        <p
          className={cn(
            'font-semibold tabular-nums leading-tight text-zinc-900 dark:text-zinc-50',
            wide ? 'line-clamp-2 text-lg' : 'text-xl lg:text-2xl xl:text-3xl'
          )}
        >
          {value}
        </p>
        {hint && <p className={mutedClass}>{hint}</p>}
      </div>
    </div>
  )
}

function ProductLine({ name, reference, quantity }: { name: string; reference?: string; quantity?: number }) {
  return (
    <>
      <span className="line-clamp-2 break-words font-semibold text-zinc-900 dark:text-zinc-50" title={name}>
        {name}
      </span>
      <span className={cn('block', mutedClass)}>
        {[reference && `Ref. ${reference}`, units(quantity)].filter(Boolean).join(' · ')}
      </span>
    </>
  )
}

function Delivered({ warranty }: { warranty: Warranty }) {
  if (warrantyOutcome(warranty) === 'none') return <span className={mutedClass}>No se entregó producto</span>
  return (
    <ProductLine
      name={warranty.productDeliveredName || 'Producto sin nombre'}
      reference={warranty.productDelivered?.reference}
      quantity={warranty.quantityDelivered}
    />
  )
}

export function WarrantyTable({
  warranties,
  isLoading,
  loadFailed,
  onCreate,
  onRefresh,
}: {
  warranties: Warranty[]
  isLoading: boolean
  loadFailed: boolean
  onCreate: () => void
  onRefresh: () => void
}) {
  const router = useRouter()
  const { searchParams, setParams, page, setPage } = useListParams()
  const [search, setSearch] = useSearchParam(searchParams, setParams)
  const filter: Filter = FILTERS.find(([value]) => value === searchParams.get('status'))?.[0] ?? 'all'
  const sort: Sort = searchParams.get('sort') === 'repeat' ? 'repeat' : 'recent'

  /** Cuántas veces ha vuelto cada producto. */
  const timesReturned = useMemo(() => {
    const times = new Map<string, number>()
    for (const w of warranties) times.set(w.productReceivedId, (times.get(w.productReceivedId) ?? 0) + 1)
    return times
  }, [warranties])

  const summary = useMemo(() => {
    const now = bogotaYmd()
    const since = Date.now() - RECENT_DAYS * 86_400_000
    const recent = new Map<string, { name: string; times: number }>()
    let month = 0
    for (const w of warranties) {
      const date = bogotaYmd(new Date(w.createdAt))
      if (date.y === now.y && date.m === now.m) month++
      if (Date.parse(w.createdAt) < since) continue
      const entry = recent.get(w.productReceivedId) ?? { name: w.productReceivedName, times: 0 }
      entry.times++
      recent.set(w.productReceivedId, entry)
    }
    const worst = [...recent.values()].sort((a, b) => b.times - a.times)[0]
    return { month, worst: worst && worst.times > 1 ? worst : undefined }
  }, [warranties])

  const visible = useMemo(() => {
    const matching = warranties.filter(
      (w) =>
        (filter === 'all' || (filter === 'open' ? isOpen(w) : warrantyOutcome(w) === filter)) &&
        matchesText(
          search,
          w.productReceivedName,
          w.productDeliveredName,
          w.productReceived?.reference,
          w.productDelivered?.reference,
          w.clientName,
          w.createdByName,
          w.notes,
          w.id.slice(-6)
        )
    )
    if (sort === 'recent') return matching
    // Llegan de la más reciente a la más vieja, y así quedan dentro de cada producto
    return matching.sort(
      (a, b) =>
        (timesReturned.get(b.productReceivedId) ?? 0) - (timesReturned.get(a.productReceivedId) ?? 0) ||
        a.productReceivedId.localeCompare(b.productReceivedId)
    )
  }, [warranties, filter, search, sort, timesReturned])

  const currentPage = Math.min(page, Math.max(1, Math.ceil(visible.length / PAGE_SIZE)))
  const paginated = visible.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const filters = FILTERS.filter(([value]) => value !== 'open' || filter === 'open' || warranties.some(isOpen))
  const ready = warranties.length > 0 || (!isLoading && !loadFailed)
  const open = (w: Warranty) => router.push(`/warranties/${w.id}`)

  const repeatText = (w: Warranty) => {
    const times = timesReturned.get(w.productReceivedId) ?? 1
    return times === 1 ? 'Primera vez' : `Ha vuelto ${times} veces`
  }
  const note = (w: Warranty) => [warrantyClient(w), w.notes?.trim()].filter(Boolean).join(' · ')

  return (
    <div className="space-y-4 md:space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">Garantías</h1>
            <StoreBadge />
          </div>
          <p className="mt-1 text-base text-zinc-500 dark:text-zinc-400">Productos que volvieron y lo que se entregó</p>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <Button onClick={onRefresh} variant="outline" size="sm" className="h-11 flex-1 text-base sm:flex-none">
            <RefreshCcw className="h-4 w-4 shrink-0" strokeWidth={1.5} />
            <span>Actualizar</span>
          </Button>
          <Button onClick={onCreate} size="sm" className="h-11 flex-1 text-base sm:flex-none">
            <Plus className="h-4 w-4 shrink-0" strokeWidth={2} />
            <span className="hidden sm:inline">Nueva garantía</span>
            <span className="sm:hidden">Nueva</span>
          </Button>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Stat
          label="Este mes"
          value={ready ? summary.month.toLocaleString('es-CO') : '—'}
          icon={Calendar}
          tone="bg-sky-500/10 text-sky-600 dark:text-sky-400"
        />
        <Stat
          label="En total"
          value={ready ? warranties.length.toLocaleString('es-CO') : '—'}
          icon={ShieldCheck}
          tone="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
        />
        <Stat
          label={`El que más vuelve (${RECENT_DAYS} días)`}
          value={summary.worst?.name ?? (ready ? 'Ninguno se repite' : '—')}
          hint={summary.worst && `${summary.worst.times} veces`}
          icon={PackageX}
          tone="bg-red-500/10 text-red-600 dark:text-red-400"
          wide
        />
      </div>

      <PayableFilters
        statuses={filters}
        status={filter}
        onStatus={(value) => setParams({ status: value === 'all' ? null : value, page: null })}
        search={search}
        onSearch={setSearch}
        placeholder="Buscar por producto, referencia o nota"
        sorts={SORTS}
        sort={sort}
        onSort={(value) => setParams({ sort: value === 'recent' ? null : value, page: null })}
      />

      <section className={cn(cardShell, 'overflow-hidden')}>
        {isLoading && warranties.length === 0 ? (
          <PayableLoading>Cargando garantías…</PayableLoading>
        ) : visible.length === 0 ? (
          <PayableEmpty
            title={loadFailed ? 'No se pudieron cargar las garantías' : 'No hay garantías que coincidan'}
            hint={
              loadFailed
                ? 'Revisa la conexión y presiona Actualizar.'
                : 'Prueba otra búsqueda o registra una con Nueva garantía.'
            }
          />
        ) : (
          <>
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/80 lg:hidden">
              {paginated.map((w) => (
                <li key={w.id}>
                  <button
                    type="button"
                    onClick={() => open(w)}
                    className="block w-full px-4 py-4 text-left text-base text-zinc-800 transition-colors hover:bg-zinc-50 dark:text-zinc-200 dark:hover:bg-zinc-800/30"
                  >
                    <span className="flex flex-wrap items-center justify-between gap-2">
                      <span className={mutedClass}>{warrantyDate(w.createdAt)}</span>
                      <WarrantyBadge warranty={w} />
                    </span>
                    <span className={cn('mt-3 block', mutedClass)}>Volvió</span>
                    <ProductLine
                      name={w.productReceivedName}
                      reference={w.productReceived?.reference}
                      quantity={w.quantityReceived}
                    />
                    {warrantyOutcome(w) !== 'same' && (
                      <>
                        <span className={cn('mt-3 block', mutedClass)}>Se entregó</span>
                        <Delivered warranty={w} />
                      </>
                    )}
                    <span className={cn('mt-3 block', mutedClass)}>
                      {[repeatText(w), w.createdByName].filter(Boolean).join(' · ')}
                    </span>
                    {note(w) && <span className={cn('mt-1 line-clamp-2 break-words', mutedClass)}>{note(w)}</span>}
                  </button>
                </li>
              ))}
            </ul>

            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[900px] border-collapse text-base">
                <thead>
                  <tr className="border-b border-zinc-200 text-left text-sm text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                    <th scope="col" className="whitespace-nowrap py-3 pl-6 pr-4 font-medium">Volvió</th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3 font-medium">Se entregó</th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3 font-medium">Cambio</th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3 font-medium">Este producto</th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3 font-medium">Fecha</th>
                    <th className="w-14 px-2 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {paginated.map((w) => (
                    <tr
                      key={w.id}
                      className="cursor-pointer text-zinc-900 transition-colors hover:bg-zinc-50 dark:text-zinc-100 dark:hover:bg-zinc-800/30"
                      onClick={() => open(w)}
                    >
                      <td className="max-w-[20rem] py-3 pl-6 pr-4">
                        <ProductLine
                          name={w.productReceivedName}
                          reference={w.productReceived?.reference}
                          quantity={w.quantityReceived}
                        />
                        {note(w) && (
                          <span className={cn('line-clamp-1 break-words', mutedClass)} title={note(w)}>
                            {note(w)}
                          </span>
                        )}
                      </td>
                      <td className="max-w-[20rem] px-4 py-3">
                        <Delivered warranty={w} />
                      </td>
                      <td className="px-4 py-3">
                        <WarrantyBadge warranty={w} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">{repeatText(w)}</td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span className="block">{warrantyDate(w.createdAt)}</span>
                        <span className={cn('block', mutedClass)}>{w.createdByName ?? warrantyTime(w.createdAt)}</span>
                      </td>
                      <td className="py-2 pl-1 pr-3" onClick={(e) => e.stopPropagation()}>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-9 w-9 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                          onClick={() => open(w)}
                          title="Ver garantía"
                          aria-label={`Ver garantía de ${w.productReceivedName}`}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ListPagination page={currentPage} pageSize={PAGE_SIZE} total={visible.length} onPageChange={setPage} />
          </>
        )}
      </section>
    </div>
  )
}
