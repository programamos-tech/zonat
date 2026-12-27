'use client'

import { useState, useEffect, useMemo } from 'react'
import { useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  AlertTriangle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Eye,
  Plus,
  RefreshCcw,
  Search,
} from 'lucide-react'
import { StoreBadge } from '@/components/ui/store-badge'
import { UserAvatar } from '@/components/ui/user-avatar'
import { CreditStatusBadge } from '@/components/credits/credit-status-badge'
import { bogotaDateLabel } from '@/lib/bogota-day'
import type { ClientCredits } from '@/lib/credit-groups'
import { searchCredits } from '@/lib/credit-search'
import { formatCreditDueDate } from '@/lib/credit-status-ui'
import { cn } from '@/lib/utils'
import { cardShell } from '@/lib/card-shell'

const STATUS_FILTERS = [
  ['all', 'Todos'],
  ['pending', 'Pendientes'],
  ['partial', 'Parciales'],
  ['overdue', 'Vencidos'],
  ['completed', 'Pagados'],
] as const

type SortOption = 'recent' | 'debt' | 'due'

const mutedClass = 'text-sm text-zinc-500 dark:text-zinc-400'

const currency = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })
const formatCurrency = (amount: number) => currency.format(amount)
const formatDate = (iso: string) => bogotaDateLabel(iso, { day: 'numeric', month: 'short', year: 'numeric' })

function DebtValue({ credit }: { credit: ClientCredits }) {
  if (credit.pendingAmount <= 0) return <span className={mutedClass}>Al día</span>
  return (
    <>
      <span className="block text-lg font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">
        {formatCurrency(credit.pendingAmount)}
      </span>
      {credit.overdueAmount > 0 && (
        <span className="block text-sm text-red-600 dark:text-red-400">
          {credit.overdueAmount === credit.pendingAmount ? 'Vencido' : `${formatCurrency(credit.overdueAmount)} vencido`}
        </span>
      )}
    </>
  )
}

function LastPayment({ credit }: { credit: ClientCredits }) {
  if (!credit.lastPaymentDate) return <span className={mutedClass}>Sin abonos</span>
  return (
    <>
      <span className="block">{formatDate(credit.lastPaymentDate)}</span>
      {credit.lastPaymentAmount ? (
        <span className={cn('block tabular-nums', mutedClass)}>{formatCurrency(credit.lastPaymentAmount)}</span>
      ) : null}
    </>
  )
}

interface CreditTableProps {
  credits: ClientCredits[]
  onView: (credit: ClientCredits) => void
  onCreate: () => void
  isLoading?: boolean
  loadFailed?: boolean
  onRefresh?: () => void
  todayPaymentsTotal?: number
}

export function CreditTable({
  credits,
  onView,
  onCreate,
  isLoading = false,
  loadFailed = false,
  onRefresh,
  todayPaymentsTotal
}: CreditTableProps) {
  const searchParams = useSearchParams()
  const [searchTerm, setSearchTerm] = useState('')
  const [filterStatus, setFilterStatus] = useState('all')
  const [sort, setSort] = useState<SortOption>('recent')
  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 20

  useEffect(() => {
    const status = searchParams.get('status')
    if (status && STATUS_FILTERS.some(([value]) => value === status)) {
      setFilterStatus(status)
    }
  }, [searchParams])

  const totalDebt = useMemo(() => credits.reduce((sum, c) => sum + c.pendingAmount, 0), [credits])
  const totalOverdue = useMemo(() => credits.reduce((sum, c) => sum + c.overdueAmount, 0), [credits])

  const filteredCredits = useMemo(() => {
    const matching = (searchCredits(credits, searchTerm) as ClientCredits[]).filter(
      (credit) => filterStatus === 'all' || credit.status === filterStatus
    )
    if (sort === 'debt') return [...matching].sort((a, b) => b.pendingAmount - a.pendingAmount)
    if (sort === 'due') {
      // Los que no deben nada no tienen vencimiento: van al final
      return [...matching].sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'))
    }
    return matching
  }, [credits, searchTerm, filterStatus, sort])
  /** Mientras carga (o si falló) no se muestran ceros que parezcan reales. */
  const ready = credits.length > 0 || (!isLoading && !loadFailed)

  const totalPages = Math.ceil(filteredCredits.length / itemsPerPage)
  const startIndex = (currentPage - 1) * itemsPerPage
  const paginatedCredits = filteredCredits.slice(startIndex, startIndex + itemsPerPage)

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
              Créditos
            </h1>
            <StoreBadge />
          </div>
          <p className="mt-1 text-base text-zinc-500 dark:text-zinc-400">Pagos pendientes por cliente</p>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          {onRefresh && (
            <Button onClick={onRefresh} variant="outline" size="sm" className="h-11 flex-1 text-base sm:flex-none">
              <RefreshCcw className="h-4 w-4 shrink-0" strokeWidth={1.5} />
              <span>Actualizar</span>
            </Button>
          )}
          <Button onClick={onCreate} size="sm" className="h-11 flex-1 text-base sm:flex-none">
            <Plus className="h-4 w-4 shrink-0" strokeWidth={2} />
            <span className="hidden sm:inline">Nuevo crédito</span>
            <span className="sm:hidden">Nuevo</span>
          </Button>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {[
          { label: 'Deuda pendiente', value: totalDebt, icon: CreditCard, tone: 'bg-amber-500/10 text-amber-600 dark:text-amber-400' },
          { label: 'Ya vencido', value: totalOverdue, icon: AlertTriangle, tone: 'bg-red-500/10 text-red-600 dark:text-red-400' },
          { label: 'Otorgado hoy', value: todayPaymentsTotal, icon: Calendar, tone: 'bg-sky-500/10 text-sky-600 dark:text-sky-400' },
        ].map((kpi, i) =>
          kpi.value === undefined ? null : (
            <div
              key={kpi.label}
              className={cn(
                'flex items-center gap-4 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/40',
                i === 2 && 'col-span-2 md:col-span-1'
              )}
            >
              <span className={cn('hidden h-12 w-12 shrink-0 items-center justify-center rounded-xl lg:flex', kpi.tone)}>
                <kpi.icon className="h-6 w-6" strokeWidth={1.75} aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium text-zinc-500 dark:text-zinc-400">{kpi.label}</p>
                <p className="whitespace-nowrap text-xl font-semibold tabular-nums leading-tight text-zinc-900 dark:text-zinc-50 lg:text-2xl xl:text-3xl">
                  {ready ? formatCurrency(kpi.value) : '—'}
                </p>
              </div>
            </div>
          )
        )}
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="flex shrink-0 flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por estado">
          {STATUS_FILTERS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => {
                setFilterStatus(value)
                setCurrentPage(1)
              }}
              aria-pressed={filterStatus === value}
              className={cn(
                'h-10 rounded-full px-4 text-base font-medium transition-colors',
                filterStatus === value
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" strokeWidth={1.5} />
          <input
            type="text"
            placeholder="Buscar por cliente o factura"
            value={searchTerm}
            onChange={e => {
              setSearchTerm(e.target.value)
              setCurrentPage(1)
            }}
            className="h-11 w-full pl-10 pr-3 placeholder:text-zinc-500 rounded-xl border border-zinc-300 bg-white text-base text-zinc-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 dark:border-zinc-700 dark:bg-zinc-900/60 dark:text-zinc-100"
          />
        </div>
        <select
          value={sort}
          onChange={e => {
            setSort(e.target.value as SortOption)
            setCurrentPage(1)
          }}
          aria-label="Ordenar créditos"
          className="h-11 w-full rounded-xl border border-zinc-300 bg-white px-3 text-base text-zinc-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 dark:border-zinc-700 dark:bg-zinc-900/60 dark:text-zinc-100 lg:w-auto"
        >
          <option value="recent">Más recientes</option>
          <option value="debt">Los que más deben</option>
          <option value="due">Vencen primero</option>
        </select>
      </div>

      <Card className={cn('overflow-hidden', cardShell)}>
        <CardContent className="p-0">
          {isLoading && credits.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 py-16">
              <div className="h-10 w-10 animate-spin rounded-full border-2 border-zinc-200 border-t-zinc-600 dark:border-zinc-700 dark:border-t-zinc-300" />
              <p className="text-sm text-zinc-500 dark:text-zinc-400">Cargando créditos…</p>
            </div>
          ) : filteredCredits.length === 0 ? (
            <div className="py-16 text-center">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-dashed border-zinc-300 dark:border-zinc-600">
                <CreditCard className="h-5 w-5 text-zinc-400" strokeWidth={1.5} />
              </div>
              <h3 className="text-base font-medium text-zinc-900 dark:text-zinc-100">
                {loadFailed ? 'No se pudieron cargar los créditos' : 'No hay créditos que coincidan'}
              </h3>
              <p className="mx-auto mt-1 max-w-sm text-sm text-zinc-500 dark:text-zinc-400">
                {loadFailed
                  ? 'Revisa la conexión y presiona Actualizar.'
                  : 'Prueba otra búsqueda o crea uno con Nuevo crédito.'}
              </p>
            </div>
          ) : (
            <>
              <div className="space-y-2 p-3 lg:hidden">
                {paginatedCredits.map(credit => (
                  <div
                    key={credit.clientId}
                    role="button"
                    tabIndex={0}
                    className="zonat-preserve-surface w-full cursor-pointer rounded-xl border border-zinc-200/90 bg-zinc-50/50 p-4 text-left transition-colors hover:bg-zinc-100/80 dark:border-zinc-800 dark:bg-zinc-950/30 dark:hover:bg-zinc-800/40"
                    onClick={() => onView(credit)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        onView(credit)
                      }
                    }}
                  >
                    <div className="flex items-start gap-3">
                      <UserAvatar name={credit.clientName} seed={credit.clientId} size="sm" className="shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-base font-semibold text-zinc-900 dark:text-zinc-50">{credit.clientName}</p>
                        <p className={mutedClass}>{credit.invoiceNumber}</p>
                      </div>
                      <CreditStatusBadge status={credit.status} />
                    </div>
                    <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-zinc-200/80 pt-3 text-base text-zinc-800 dark:border-zinc-800 dark:text-zinc-200">
                      <div>
                        <dt className={mutedClass}>Debe</dt>
                        <dd><DebtValue credit={credit} /></dd>
                      </div>
                      <div>
                        <dt className={mutedClass}>Vence primero</dt>
                        <dd>{formatCreditDueDate(credit.dueDate)}</dd>
                      </div>
                      <div>
                        <dt className={mutedClass}>Total a crédito</dt>
                        <dd className="tabular-nums">{formatCurrency(credit.totalAmount)}</dd>
                      </div>
                      <div>
                        <dt className={mutedClass}>Último abono</dt>
                        <dd><LastPayment credit={credit} /></dd>
                      </div>
                    </dl>
                  </div>
                ))}
              </div>

              <div className="hidden lg:block">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[880px] border-collapse text-base">
                    <thead>
                      <tr className="border-b border-zinc-200 text-left text-sm text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                        <th className="whitespace-nowrap py-3 pl-6 pr-4 font-medium">Cliente</th>
                        <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Total a crédito</th>
                        <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Debe</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Estado</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Vence primero</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Último abono</th>
                        <th className="w-14 px-2 py-3" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                      {paginatedCredits.map(credit => (
                        <tr
                          key={credit.clientId}
                          className="cursor-pointer transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/30"
                          onClick={() => onView(credit)}
                        >
                          <td className="max-w-[20rem] py-3 pl-6 pr-4">
                            <div className="flex min-w-0 items-center gap-3">
                              <UserAvatar name={credit.clientName} seed={credit.clientId} size="sm" className="shrink-0" />
                              <div className="min-w-0">
                                <span
                                  className="block truncate font-semibold text-zinc-900 dark:text-zinc-50"
                                  title={credit.clientName}
                                >
                                  {credit.clientName}
                                </span>
                                <span className={cn('block', mutedClass)}>{credit.invoiceNumber}</span>
                              </div>
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-zinc-700 dark:text-zinc-300">
                            {formatCurrency(credit.totalAmount)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            <DebtValue credit={credit} />
                          </td>
                          <td className="px-4 py-3">
                            <CreditStatusBadge status={credit.status} />
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-zinc-900 dark:text-zinc-100">
                            {formatCreditDueDate(credit.dueDate)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-zinc-900 dark:text-zinc-100">
                            <LastPayment credit={credit} />
                          </td>
                          <td className="py-2 pl-1 pr-3" onClick={e => e.stopPropagation()}>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-9 w-9 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                              onClick={() => onView(credit)}
                              title="Ver créditos del cliente"
                              aria-label="Ver créditos del cliente"
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {totalPages > 1 && (
                <div className="flex flex-wrap items-center justify-center gap-3 border-t border-zinc-100 px-3 py-4 dark:border-zinc-800">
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
                    disabled={currentPage === totalPages}
                    className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-800 disabled:cursor-not-allowed disabled:opacity-40 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                    aria-label="Página siguiente"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
