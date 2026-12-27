'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Search, Plus, Edit, Trash2, Users, Store, UserPlus, RefreshCcw, Eye, ChevronLeft, ChevronRight } from 'lucide-react'
import { Client } from '@/types'
import { StoreBadge } from '@/components/ui/store-badge'
import { UserAvatar } from '@/components/ui/user-avatar'
import { isStoreClient } from '@/lib/client-helpers'
import {
  clearClientTotalsCache,
  daysSince,
  fetchClientDebts,
  fetchClientTotals,
  type ClientDebt,
  type ClientTotal,
} from '@/lib/client-insights'
import { ClientTypeBadge } from '@/components/clients/client-type-badge'
import { useReportBlocks } from '@/components/reports/use-report-blocks'
import { usePermissions } from '@/hooks/usePermissions'
import { cn } from '@/lib/utils'
import { cardShell } from '@/lib/card-shell'
import { bogotaDateLabel, bogotaDayStartUtc, bogotaYmd } from '@/lib/bogota-day'

interface ClientTableProps {
  clients: Client[]
  onView: (client: Client) => void
  onEdit: (client: Client) => void
  onDelete: (client: Client) => void
  onCreate: () => void
  onRefresh?: () => void
}

type SortOption = 'recent' | 'oldest' | 'top' | 'debt'

/** "Cliente Final" y las tiendas propias no son clientes reales: no entran al ranking. */
const isRankable = (client: Client) => !isStoreClient(client) && !/^cliente\s*final$/i.test(client.name.trim())

const currency = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })
const formatDate = (iso: string) => bogotaDateLabel(iso, { day: 'numeric', month: 'short', year: 'numeric' })

const mutedClass = 'text-sm text-zinc-500 dark:text-zinc-400'
const valueClass = 'block text-base font-semibold tabular-nums text-zinc-900 dark:text-zinc-50'

function CellSkeleton() {
  return (
    <span
      role="status"
      aria-label="Cargando"
      className="zonat-preserve-surface inline-block h-6 w-20 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800"
    />
  )
}

/** 'loading' y 'failed' nunca se muestran como cero. */
type Loaded<T> = Map<string, T> | 'loading' | 'failed'

function BoughtValue({ id, totals }: { id: string; totals: Loaded<ClientTotal> }) {
  if (totals === 'loading') return <CellSkeleton />
  if (totals === 'failed') return <span className={mutedClass}>No cargó</span>
  return <span className={valueClass}>{currency.format(totals.get(id)?.total ?? 0)}</span>
}

function CountValue({ id, totals }: { id: string; totals: Loaded<ClientTotal> }) {
  if (totals === 'loading') return <CellSkeleton />
  if (totals === 'failed') return <span className={mutedClass}>No cargó</span>
  return <>{(totals.get(id)?.count ?? 0).toLocaleString('es-CO')}</>
}

function LastValue({ id, totals }: { id: string; totals: Loaded<ClientTotal> }) {
  if (totals === 'loading') return <CellSkeleton />
  if (totals === 'failed') return <span className={mutedClass}>No cargó</span>
  const last = totals.get(id)?.last
  if (!last) return <span className={mutedClass}>Sin compras</span>
  const days = daysSince(last)
  return (
    <>
      <span className="block">{days <= 0 ? 'Hoy' : days === 1 ? 'Ayer' : `Hace ${days} días`}</span>
      {days > 1 && <span className={cn('block', mutedClass)}>{formatDate(last)}</span>}
    </>
  )
}

function DebtValue({ id, debts }: { id: string; debts: Loaded<ClientDebt> }) {
  if (debts === 'loading') return <CellSkeleton />
  if (debts === 'failed') return <span className={mutedClass}>No cargó</span>
  const debt = debts.get(id)
  if (!debt) return <span className={mutedClass}>Al día</span>
  return (
    <>
      <span className={valueClass}>{currency.format(debt.total)}</span>
      {debt.overdue > 0 && (
        <span className="block text-sm text-red-600 dark:text-red-400">
          {debt.overdue === debt.total ? 'Vencido' : `${currency.format(debt.overdue)} vencido`}
        </span>
      )}
    </>
  )
}

function ClientName({ client }: { client: Client }) {
  return (
    <>
      <span className="block truncate text-base font-semibold text-zinc-900 dark:text-zinc-50">{client.name}</span>
      <span className={cn('block', mutedClass)}>
        {isStoreClient(client)
          ? 'Tienda propia'
          : isRankable(client)
            ? `Cliente desde el ${formatDate(client.createdAt)}`
            : 'Venta de mostrador'}
        {client.status !== 'active' && <span className="font-medium text-red-600 dark:text-red-400"> · Inactivo</span>}
      </span>
    </>
  )
}

const TYPE_FILTERS = [
  ['all', 'Todos'],
  ['mayorista', 'Mayoristas'],
  ['minorista', 'Minoristas'],
  ['consumidor_final', 'Finales'],
] as const

export function ClientTable({
  clients,
  onView,
  onEdit,
  onDelete,
  onCreate,
  onRefresh,
}: ClientTableProps) {
  const [searchTerm, setSearchTerm] = useState('')
  const [filterType, setFilterType] = useState('all')
  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 20
  const [sort, setSort] = useState<SortOption>('recent')
  const [refresh, setRefresh] = useState(0)

  // El valor vendido solo lo ven los administradores
  const { currentUser } = usePermissions()
  const canSeeTotals = (currentUser?.role ?? '').toLowerCase().includes('admin')
  const storeKey = currentUser?.storeId ?? ''
  const counterIds = useMemo(
    () => clients.filter((c) => !isRankable(c)).map((c) => c.id).sort().join(','),
    [clients]
  )
  const loadInsights = useCallback(
    (isCurrent: () => boolean) => ({
      totals: () => fetchClientTotals({ except: counterIds ? counterIds.split(',') : [] }, isCurrent),
      debts: () => fetchClientDebts(),
    }),
    [counterIds]
  )
  const insights = useReportBlocks<{ totals: Map<string, ClientTotal>; debts: Map<string, ClientDebt> }>(
    clients.length ? `${storeKey}|${counterIds}` : null,
    refresh,
    loadInsights
  )
  const debts = insights.data.debts
  const totals = insights.data.totals

  const stats = useMemo(() => {
    const { y, m } = bogotaYmd()
    const monthStart = bogotaDayStartUtc(y, m, 1)
    return [
      { label: 'Clientes', value: clients.length, icon: Users, tone: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' },
      { label: 'Mayoristas', value: clients.filter((c) => c.type === 'mayorista').length, icon: Store, tone: 'bg-sky-500/10 text-sky-600 dark:text-sky-400' },
      { label: 'Nuevos este mes', value: clients.filter((c) => new Date(c.createdAt) >= monthStart).length, icon: UserPlus, tone: 'bg-amber-500/10 text-amber-600 dark:text-amber-400' },
    ]
  }, [clients])

  const filteredClients = useMemo(
    () =>
      clients.filter((client) => {
        const matchesSearch =
          client.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          client.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
          client.phone.includes(searchTerm) ||
          client.document.includes(searchTerm) ||
          client.city.toLowerCase().includes(searchTerm.toLowerCase()) ||
          client.state.toLowerCase().includes(searchTerm.toLowerCase())
        const matchesType = filterType === 'all' || client.type === filterType
        return matchesSearch && matchesType
      }),
    [clients, searchTerm, filterType]
  )

  const sortedClients = useMemo(() => {
    if (sort === 'oldest') {
      return [...filteredClients].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
    }
    // Los que no entran al ranking van al final
    if (sort === 'top' && totals) {
      const rank = (c: Client) => (isRankable(c) ? totals.get(c.id)?.total ?? 0 : -1)
      return [...filteredClients].sort((a, b) => rank(b) - rank(a))
    }
    if (sort === 'debt' && debts) {
      return [...filteredClients].sort((a, b) => (debts.get(b.id)?.total ?? 0) - (debts.get(a.id)?.total ?? 0))
    }
    return filteredClients
  }, [filteredClients, sort, totals, debts])

  const totalPages = Math.max(1, Math.ceil(filteredClients.length / itemsPerPage))
  const startIndex = (currentPage - 1) * itemsPerPage
  const paginatedClients = sortedClients.slice(startIndex, startIndex + itemsPerPage)

  // Las ventas de mostrador son más de la mitad del total: solo se suman si alguna está a la vista
  const counterVisible = paginatedClients.some((c) => !isRankable(c))
  const loadCounter = useCallback(
    (isCurrent: () => boolean) => ({
      totals: () => fetchClientTotals({ only: counterIds.split(',') }, isCurrent),
    }),
    [counterIds]
  )
  const counter = useReportBlocks<{ totals: Map<string, ClientTotal> }>(
    counterVisible ? `${storeKey}|${counterIds}` : null,
    refresh,
    loadCounter
  )
  const totalsFor = (client: Client): Loaded<ClientTotal> => {
    const source = isRankable(client) ? insights : counter
    return source.data.totals ?? (source.loading ? 'loading' : 'failed')
  }
  const debtsState: Loaded<ClientDebt> = debts ?? (insights.loading ? 'loading' : 'failed')

  useEffect(() => {
    setCurrentPage(1)
  }, [searchTerm, filterType, sort])

  useEffect(() => {
    setCurrentPage((p) => Math.min(p, totalPages))
  }, [totalPages])

  const goToPage = (page: number) => {
    setCurrentPage(page)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="space-y-4 md:space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
              Clientes
            </h1>
            <StoreBadge />
          </div>
          <p className="mt-1 text-base text-zinc-500 dark:text-zinc-400">Minoristas, mayoristas y consumidores finales</p>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          {onRefresh && (
            <Button
              onClick={() => {
                clearClientTotalsCache()
                onRefresh()
                setRefresh((n) => n + 1)
              }}
              variant="outline" size="sm" className="h-11 flex-1 text-base sm:flex-none">
              <RefreshCcw className="h-4 w-4 shrink-0" />
              <span>Actualizar</span>
            </Button>
          )}
          <Button onClick={onCreate} size="sm" className="h-11 flex-1 text-base sm:flex-none">
            <Plus className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">Nuevo cliente</span>
            <span className="sm:hidden">Nuevo</span>
          </Button>
        
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {stats.map((stat, i) => (
          <div
            key={stat.label}
            className={cn(
              'flex items-center gap-4 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/40',
              i === 2 && 'col-span-2 md:col-span-1'
            )}
          >
            <span className={cn('hidden h-12 w-12 shrink-0 items-center justify-center rounded-xl lg:flex', stat.tone)}>
              <stat.icon className="h-6 w-6" strokeWidth={1.75} aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium text-zinc-500 dark:text-zinc-400">{stat.label}</p>
              <p className="text-xl font-semibold tabular-nums leading-tight text-zinc-900 dark:text-zinc-50 lg:text-2xl xl:text-3xl">
                {stat.value.toLocaleString('es-CO')}
              </p>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="flex shrink-0 flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por tipo de cliente">
          {TYPE_FILTERS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilterType(value)}
              aria-pressed={filterType === value}
              className={cn(
                'h-10 rounded-full px-4 text-base font-medium transition-colors',
                filterType === value
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
            aria-hidden
          />
          <input
            type="text"
            placeholder="Buscar por nombre, documento o teléfono"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="h-11 w-full pl-10 pr-3 placeholder:text-zinc-500 rounded-xl border border-zinc-300 bg-white text-base text-zinc-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 dark:border-zinc-700 dark:bg-zinc-900/60 dark:text-zinc-100"
          />
        </div>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as SortOption)}
          aria-label="Ordenar clientes"
          className="h-11 w-full rounded-xl border border-zinc-300 bg-white px-3 text-base text-zinc-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 dark:border-zinc-700 dark:bg-zinc-900/60 dark:text-zinc-100 lg:w-auto"
        >
          <option value="recent">Más recientes</option>
          <option value="oldest">Más antiguos</option>
          {canSeeTotals && <option value="top">Los que más compran</option>}
          <option value="debt">Los que más deben</option>
        </select>
      </div>

      <Card className={cn('overflow-hidden', cardShell)}>
        <CardContent className="p-0">
          {filteredClients.length === 0 ? (
            <div className="py-16 text-center">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-dashed border-zinc-300 dark:border-zinc-600">
                <Users className="h-5 w-5 text-zinc-400" strokeWidth={1.5} />
              </div>
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">No se encontraron clientes</h3>
              <p className="mx-auto mt-1 max-w-sm text-sm text-zinc-500 dark:text-zinc-400">
                Ajusta la búsqueda o crea uno con <span className="font-medium text-zinc-700 dark:text-zinc-300">Nuevo cliente</span>
              </p>
            </div>
          ) : (
            <>
              <div className="space-y-2 p-3 md:hidden">
                {paginatedClients.map((client) => (
                  <div
                    key={client.id}
                    role="button"
                    tabIndex={0}
                    className="zonat-preserve-surface flex w-full cursor-pointer gap-3 rounded-xl border border-zinc-200/90 bg-zinc-50/50 p-4 text-left transition-colors hover:bg-zinc-100/80 dark:border-zinc-800 dark:bg-zinc-950/30 dark:hover:bg-zinc-800/40"
                    onClick={() => onView(client)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        onView(client)
                      }
                    }}
                  >
                    <UserAvatar name={client.name} seed={client.id} size="sm" className="shrink-0" />
                    <div className="min-w-0 flex-1">
                      <ClientName client={client} />
                      <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-zinc-200/80 pt-3 text-base text-zinc-800 dark:border-zinc-800 dark:text-zinc-200">
                        {canSeeTotals && (
                          <div>
                            <dt className={mutedClass}>Ha comprado</dt>
                            <dd><BoughtValue id={client.id} totals={totalsFor(client)} /></dd>
                          </div>
                        )}
                        <div>
                          <dt className={mutedClass}>Debe</dt>
                          <dd><DebtValue id={client.id} debts={debtsState} /></dd>
                        </div>
                        <div>
                          <dt className={mutedClass}>Compras</dt>
                          <dd className="tabular-nums"><CountValue id={client.id} totals={totalsFor(client)} /></dd>
                        </div>
                        <div>
                          <dt className={mutedClass}>Última compra</dt>
                          <dd><LastValue id={client.id} totals={totalsFor(client)} /></dd>
                        </div>
                      </dl>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <ClientTypeBadge type={client.type} />
                        {!isStoreClient(client) && (
                          <span
                            role="none"
                            className="ml-auto flex shrink-0 gap-0.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-9 w-9 p-0 text-zinc-500"
                              title="Editar"
                              onClick={() => onEdit(client)}
                            >
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-9 w-9 p-0 text-rose-600 dark:text-rose-400"
                              title="Eliminar"
                              onClick={() => onDelete(client)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[860px] border-collapse text-base">
                    <thead>
                      <tr className="border-b border-zinc-200 text-left text-sm text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                        <th className="whitespace-nowrap py-3 pl-6 pr-4 font-medium">Cliente</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Tipo</th>
                        {canSeeTotals && (
                          <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Ha comprado</th>
                        )}
                        <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Compras</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Última compra</th>
                        <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Debe</th>
                        <th className="w-[8.5rem] px-2 py-3" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                      {paginatedClients.map((client) => (
                        <tr
                          key={client.id}
                          className="cursor-pointer transition-colors hover:bg-zinc-50/90 dark:hover:bg-zinc-800/25"
                          onClick={() => onView(client)}
                        >
                          <td className="max-w-[20rem] py-3 pl-6 pr-4">
                            <div className="flex min-w-0 items-center gap-3">
                              <UserAvatar name={client.name} seed={client.id} size="sm" className="shrink-0" />
                              <div className="min-w-0">
                                <ClientName client={client} />
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <ClientTypeBadge type={client.type} />
                          </td>
                          {canSeeTotals && (
                            <td className="whitespace-nowrap px-4 py-3 text-right">
                              <BoughtValue id={client.id} totals={totalsFor(client)} />
                            </td>
                          )}
                          <td className="px-4 py-3 text-right tabular-nums text-zinc-700 dark:text-zinc-300">
                            <CountValue id={client.id} totals={totalsFor(client)} />
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-zinc-900 dark:text-zinc-100">
                            <LastValue id={client.id} totals={totalsFor(client)} />
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            <DebtValue id={client.id} debts={debtsState} />
                          </td>
                          <td className="py-2 pl-1 pr-3 text-right" onClick={(e) => e.stopPropagation()}>
                            <div className="inline-flex items-center justify-end gap-0.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-9 w-9 p-0 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                                title="Ver detalle"
                                onClick={() => onView(client)}
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                              {!isStoreClient(client) && (
                                <>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className="h-9 w-9 p-0 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                                    title="Editar"
                                    onClick={() => onEdit(client)}
                                  >
                                    <Edit className="h-4 w-4" />
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className="h-9 w-9 p-0 text-rose-600 hover:text-rose-800 dark:text-rose-400 dark:hover:text-rose-200"
                                    title="Eliminar"
                                    onClick={() => onDelete(client)}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </>
                              )}
                              {isStoreClient(client) && (
                                <span
                                  className="px-2 text-sm text-zinc-500 dark:text-zinc-400"
                                  title="Ficha interna del sistema para transferencias (documento STORE-…)"
                                >
                                  Ficha tienda
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {filteredClients.length > 0 && (
                <div className="flex flex-col items-center gap-3 border-t border-zinc-100 px-3 py-4 dark:border-zinc-800 sm:flex-row sm:justify-between sm:gap-4">
                  <p className="order-2 text-center text-sm tabular-nums text-zinc-500 dark:text-zinc-400 sm:order-1 sm:text-left">
                    Mostrando{' '}
                    <span className="font-medium text-zinc-700 dark:text-zinc-300">
                      {startIndex + 1}–{Math.min(startIndex + itemsPerPage, filteredClients.length)}
                    </span>{' '}
                    de <span className="font-medium text-zinc-700 dark:text-zinc-300">{filteredClients.length}</span>
                  </p>
                  {totalPages > 1 && (
                    <div className="order-1 flex flex-wrap items-center justify-center gap-3 sm:order-2">
                      <button
                        type="button"
                        onClick={() => goToPage(currentPage - 1)}
                        disabled={currentPage === 1}
                        className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-800 disabled:cursor-not-allowed disabled:opacity-40 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                        aria-label="Página anterior"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <span className="min-w-[10rem] text-center text-sm tabular-nums text-zinc-600 dark:text-zinc-400">
                        Página {currentPage} de {totalPages}
                      </span>
                      <button
                        type="button"
                        onClick={() => goToPage(currentPage + 1)}
                        disabled={currentPage >= totalPages}
                        className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-800 disabled:cursor-not-allowed disabled:opacity-40 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                        aria-label="Página siguiente"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
