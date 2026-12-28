'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { RefreshCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ListPagination } from '@/components/ui/list-pagination'
import { StoreBadge } from '@/components/ui/store-badge'
import { ActivityModal } from '@/components/logs/activity-modal'
import { ActivityBadge, ActivityUser, activityDay, activityTime } from '@/components/logs/activity-ui'
import { ReportStat } from '@/components/reports/report-ui'
import { PayableEmpty, PayableFilters, PayableLoading, formatCurrency, mutedClass } from '@/components/supplier-invoices/payable-ui'
import { useListParams, useSearchParam } from '@/hooks/use-list-params'
import { describeActivity } from '@/lib/activity-log'
import { cardShell } from '@/lib/card-shell'
import { LogsService, type LogDaySummary, type LogEntry, type LogGroup } from '@/lib/logs-service'
import { cn } from '@/lib/utils'

const PAGE_SIZE = 20

const GROUPS: (readonly [LogGroup, string])[] = [
  ['all', 'Todo'],
  ['sales', 'Ventas'],
  ['credits', 'Créditos'],
  ['inventory', 'Inventario'],
  ['clients', 'Clientes'],
  ['warranties', 'Garantías'],
  ['users', 'Usuarios'],
]

export function ActivityTable() {
  const { searchParams, setParams, page, setPage } = useListParams()
  const [search, setSearch] = useSearchParam(searchParams, setParams)
  const group = GROUPS.find(([value]) => value === searchParams.get('group'))?.[0] ?? 'all'
  const userId = searchParams.get('user') ?? ''
  const savedSearch = searchParams.get('search') ?? ''

  const [result, setResult] = useState<{ logs: LogEntry[]; total: number } | null>(null)
  const [today, setToday] = useState<LogDaySummary | null>(null)
  const [todayFailed, setTodayFailed] = useState(false)
  const [users, setUsers] = useState<{ id: string; name: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [selected, setSelected] = useState<LogEntry | null>(null)
  const lastRequest = useRef(0)

  const loadPage = useCallback(async () => {
    // Si se cambia de filtro antes de que llegue la respuesta, solo vale la última
    const request = ++lastRequest.current
    setLoading(true)
    try {
      const next = await LogsService.getPage({ group, search: savedSearch, userId, page, pageSize: PAGE_SIZE })
      if (request !== lastRequest.current) return
      setResult(next)
      setFailed(false)
    } catch {
      if (request !== lastRequest.current) return
      setResult(null)
      setFailed(true)
    }
    setLoading(false)
  }, [group, savedSearch, userId, page])

  const loadToday = useCallback(async () => {
    try {
      setToday(await LogsService.getTodaySummary())
      setTodayFailed(false)
    } catch {
      setToday(null)
      setTodayFailed(true)
    }
  }, [])

  useEffect(() => {
    void loadPage()
  }, [loadPage])

  useEffect(() => {
    void loadToday()
    // Sin la lista de personas solo falta ese filtro
    LogsService.getUsers().then(setUsers, () => setUsers([]))
  }, [loadToday])

  const rows = useMemo(() => (result?.logs ?? []).map((log) => ({ log, activity: describeActivity(log) })), [result])
  const userOptions: [string, string][] = [['', 'Todas las personas'], ...users.map((u): [string, string] => [u.id, u.name])]
  /** undefined = cargando */
  const stat = (key: keyof LogDaySummary) => (today ? today[key].toLocaleString('es-CO') : todayFailed ? '—' : undefined)

  return (
    <div className="space-y-4 md:space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">Historial</h1>
            <StoreBadge />
          </div>
          <p className="mt-1 text-base text-zinc-500 dark:text-zinc-400">Quién hizo qué, y cuándo</p>
        </div>
        <Button
          onClick={() => {
            void loadPage()
            void loadToday()
          }}
          variant="outline"
          size="sm"
          className="h-11 w-full text-base sm:w-auto"
        >
          <RefreshCcw className={cn('h-4 w-4 shrink-0', loading && 'animate-spin')} strokeWidth={1.5} />
          Actualizar
        </Button>
      </header>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <ReportStat label="Actividades hoy" value={stat('total')} hint="en esta tienda" />
        <ReportStat label="Ventas hoy" value={stat('sales')} hint="contado y crédito" />
        <ReportStat label="Abonos hoy" value={stat('payments')} hint="a créditos" />
        <ReportStat label="Ventas anuladas hoy" value={stat('cancelled')} hint="contado y crédito" />
      </div>

      <PayableFilters
        stacked
        statuses={GROUPS}
        status={group}
        onStatus={(value) => setParams({ group: value === 'all' ? null : value, page: null })}
        search={search}
        onSearch={setSearch}
        placeholder="Buscar por cliente, factura o producto"
        sorts={userOptions}
        sort={userId}
        onSort={(value) => setParams({ user: value, page: null })}
        sortLabel="Filtrar por persona"
      />

      <section className={cn(cardShell, 'overflow-hidden')} aria-busy={loading}>
        {!result && loading ? (
          <PayableLoading>Cargando historial…</PayableLoading>
        ) : failed ? (
          <PayableEmpty title="No se pudo cargar el historial" hint="Revisa la conexión y presiona Actualizar." />
        ) : rows.length === 0 ? (
          <PayableEmpty title="No se encontraron actividades" hint="Prueba con otra búsqueda o cambia el filtro." />
        ) : (
          <div className={cn('transition-opacity', loading && 'opacity-50')}>
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/80 lg:hidden">
              {rows.map(({ log, activity }) => (
                <li key={log.id}>
                  <button type="button" onClick={() => setSelected(log)} className="block w-full space-y-2.5 px-4 py-4 text-left text-base text-zinc-900 dark:text-zinc-100">
                    <span className="flex items-start justify-between gap-3">
                      <ActivityBadge activity={activity} />
                      {activity.amount !== undefined && <span className="shrink-0 font-semibold tabular-nums">{formatCurrency(activity.amount)}</span>}
                    </span>
                    {activity.subject && <span className="line-clamp-2 break-words">{activity.subject}</span>}
                    <span className="flex items-center justify-between gap-3">
                      <ActivityUser log={log} />
                      <span className={cn('shrink-0 text-right', mutedClass)}>
                        {activityDay(log.created_at)}, {activityTime(log.created_at)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>

            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[900px] border-collapse text-base">
                <thead>
                  <tr className="border-b border-zinc-200 text-left text-sm text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                    <th scope="col" className="py-3 pl-6 pr-4 font-medium">Fecha</th>
                    <th scope="col" className="px-4 py-3 font-medium">Qué hizo</th>
                    <th scope="col" className="px-4 py-3 font-medium">Detalle</th>
                    <th scope="col" className="px-4 py-3 font-medium">Quién</th>
                    <th scope="col" className="py-3 pl-4 pr-6 text-right font-medium">Valor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {rows.map(({ log, activity }) => (
                    <tr
                      key={log.id}
                      onClick={() => setSelected(log)}
                      className="cursor-pointer text-zinc-900 transition-colors hover:bg-zinc-50 dark:text-zinc-100 dark:hover:bg-zinc-800/30"
                    >
                      <td className="whitespace-nowrap py-3 pl-6 pr-4">
                        <span className="block">{activityDay(log.created_at)}</span>
                        <span className={cn('block', mutedClass)}>{activityTime(log.created_at)}</span>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setSelected(log)
                          }}
                          className="text-left"
                          aria-label={`Ver detalle: ${activity.title}`}
                        >
                          <ActivityBadge activity={activity} />
                        </button>
                      </td>
                      <td className="max-w-sm px-4 py-3">
                        <span className="line-clamp-2 break-words">{activity.subject}</span>
                      </td>
                      <td className="px-4 py-3">
                        <ActivityUser log={log} />
                      </td>
                      <td className="whitespace-nowrap py-3 pl-4 pr-6 text-right font-semibold tabular-nums">
                        {activity.amount === undefined ? <span className={mutedClass}>—</span> : formatCurrency(activity.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ListPagination page={page} pageSize={PAGE_SIZE} total={result?.total ?? 0} onPageChange={setPage} />
          </div>
        )}
      </section>

      {selected && <ActivityModal log={selected} onClose={() => setSelected(null)} />}
    </div>
  )
}
