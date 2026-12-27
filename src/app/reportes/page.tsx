'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown, Eye, EyeOff, RefreshCw } from 'lucide-react'
import { RoleProtectedRoute } from '@/components/auth/role-protected-route'
import { CancelledInvoicesModal } from '@/components/dashboard/cancelled-invoices-modal'
import { IncomeChart } from '@/components/reports/income-chart'
import {
  ReportAlert,
  ReportCard,
  ReportEmpty,
  ReportSkeleton,
  ReportStat,
  ReportTable,
} from '@/components/reports/report-ui'
import { useReportBlocks } from '@/components/reports/use-report-blocks'
import { Button } from '@/components/ui/button'
import { DatePicker } from '@/components/ui/date-picker'
import { StoreBadge } from '@/components/ui/store-badge'
import { useAuth } from '@/contexts/auth-context'
import { bogotaDateLabel } from '@/lib/bogota-day'
import {
  buildIncomeDays,
  countCompletedWarranties,
  dayRange,
  daysRange,
  fetchOpenCredits,
  fetchProductReport,
  fetchReportAbonos,
  fetchReportSales,
  fetchSalesYears,
  fetchStoreClientIds,
  soldBetweenStores,
  summarizeByStore,
  summarizeCredits,
  summarizeIncome,
  trendRange,
  yearRange,
  MAIN_STORE_ID,
  TREND_DAYS,
  type ReportRange,
  type ReportScope,
  type StoreReport,
} from '@/lib/report-service'
import type { IncomeDay } from '@/lib/income-trend'
import type { Sale } from '@/types'

type DateFilter = 'today' | 'specific' | 'range' | 'all'

type PeriodBlocks = {
  income: {
    summary: ReturnType<typeof summarizeIncome>
    days: IncomeDay[]
    /** Solo al ver todas las tiendas */
    byStore: { stores: StoreReport[]; betweenStores: number } | null
  }
  products: Awaited<ReturnType<typeof fetchProductReport>>
  cancelled: Sale[]
  warranties: number
}

type StoreBlocks = {
  credits: ReturnType<typeof summarizeCredits>
  inventory: { totalStockInvestment: number; lowStockCount: number }
}

const NO_SALES: Sale[] = []
/** Todas las tiendas, también las inactivas: sus ventas siguen contando. */
const fetchStores = async () => {
  const { StoresService } = await import('@/lib/stores-service')
  const stores = await StoresService.getAllStores(true)
  if (stores.length === 0) throw new Error('No se pudieron cargar las tiendas')
  return stores.map(({ id, name }) => ({ id, name }))
}

const DAY_MS = 24 * 60 * 60 * 1000

const currencyFormat = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
})

const selectClass =
  'h-11 w-full appearance-none rounded-xl border border-zinc-300 bg-white pl-3 pr-9 text-base text-zinc-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 dark:border-zinc-700 dark:bg-zinc-900/60 dark:text-zinc-100'

const shortDate = (date: Date) =>
  bogotaDateLabel(date, { day: 'numeric', month: 'short', year: 'numeric' })

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  options: { value: string; label: string }[]
}) {
  return (
    <div className="relative w-full sm:w-auto sm:min-w-[11rem]">
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} className={selectClass}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
        strokeWidth={1.5}
        aria-hidden
      />
    </div>
  )
}

export default function ReportesPage() {
  const router = useRouter()
  const { user } = useAuth()
  const role = user?.role as string | undefined
  const isSuperAdmin = role === 'superadmin' || role === 'Super Admin' || role === 'Super Administrador'

  const [dateFilter, setDateFilter] = useState<DateFilter>('today')
  const [specificDate, setSpecificDate] = useState<Date | null>(null)
  const [rangeStart, setRangeStart] = useState<Date | null>(null)
  const [rangeEnd, setRangeEnd] = useState<Date | null>(null)
  const [viewAllStores, setViewAllStores] = useState(false)
  const [selectedYear, setSelectedYear] = useState(() => new Date().getFullYear())
  const [years, setYears] = useState<number[]>([])
  const [refresh, setRefresh] = useState(0)
  const [hideNumbers, setHideNumbers] = useState(false)
  const [showCancelledModal, setShowCancelledModal] = useState(false)

  // Solo el superadministrador puede ver otros períodos
  const filter: DateFilter = isSuperAdmin ? dateFilter : 'today'

  // null = falta elegir la fecha
  const range = useMemo<ReportRange | null>(() => {
    if (filter === 'today') return dayRange()
    if (filter === 'specific') return specificDate && dayRange(specificDate)
    if (filter === 'range') return rangeStart && rangeEnd && daysRange(rangeStart, rangeEnd)
    return yearRange(selectedYear)
    // `refresh`: si la pantalla quedó abierta de un día para otro, "Hoy" se actualiza
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, specificDate, rangeStart, rangeEnd, selectedYear, refresh])

  const allStores = isSuperAdmin && viewAllStores
  const scope: ReportScope = allStores ? 'all' : user?.storeId || MAIN_STORE_ID
  const storeKey = user ? `${user.id}|${scope}` : null
  const rangeStartMs = range?.start.getTime()
  const rangeEndMs = range?.end.getTime()
  const periodKey =
    storeKey && rangeStartMs !== undefined ? `${storeKey}|${filter}|${rangeStartMs}|${rangeEndMs}` : null
  const singleDay = filter === 'today' || filter === 'specific'

  const loadPeriod = useCallback(
    (isCurrent: () => boolean) => {
      const period: ReportRange = { start: new Date(rangeStartMs!), end: new Date(rangeEndMs!) }
      // La tendencia de un solo día muestra los días anteriores
      const window = singleDay && isSuperAdmin ? trendRange(period) : period

      const inPeriod = (date: string) => new Date(date) >= period.start && new Date(date) < period.end
      const stores = scope === 'all' ? fetchStores() : Promise.resolve([{ id: scope, name: '' }])

      const loadIncome = async () => {
        const [sales, abonos, storeList, storeClientIds] = await Promise.all([
          fetchReportSales(scope, window, isCurrent),
          fetchReportAbonos(scope, window),
          stores,
          scope === 'all' ? fetchStoreClientIds() : null,
        ])
        const periodSales = sales.filter((s) => inPeriod(s.created_at))
        const periodAbonos = abonos.filter((a) => inPeriod(a.payment_date))
        return {
          summary: summarizeIncome(periodSales, periodAbonos),
          days: isSuperAdmin ? buildIncomeDays(window, sales, abonos) : [],
          byStore: storeClientIds && {
            stores: summarizeByStore(storeList, periodSales, periodAbonos),
            betweenStores: soldBetweenStores(periodSales, storeClientIds),
          },
        }
      }
      const income = loadIncome()
      const loadProducts = async () =>
        fetchProductReport(scope, period, {
          storeIds: (await stores).map((s) => s.id),
          withProfit: isSuperAdmin,
          isCurrent,
        })
      const isLong = period.end.getTime() - period.start.getTime() > 31 * DAY_MS

      return {
        income: () => income,
        // En períodos largos, primero los ingresos y luego el detalle por producto
        products: () => (isLong ? income.then(loadProducts) : loadProducts()),
        cancelled: async () => {
          const { SalesService } = await import('@/lib/sales-service')
          return SalesService.getCancelledSalesByDateRange(period.start, new Date(period.end.getTime() - 1), scope)
        },
        warranties: () => countCompletedWarranties(scope, period),
      }
    },
    [scope, rangeStartMs, rangeEndMs, singleDay, isSuperAdmin]
  )

  const loadStore = useCallback(
    () => ({
      credits: () => fetchOpenCredits(scope).then(summarizeCredits),
      inventory: async () => {
        if (!isSuperAdmin) return { totalStockInvestment: 0, lowStockCount: 0 }
        const { ProductsService } = await import('@/lib/products-service')
        const storeIds = scope === 'all' ? (await fetchStores()).map((s) => s.id) : [scope]
        const parts = await Promise.all(storeIds.map((id) => ProductsService.getInventoryMetrics(id)))
        return {
          totalStockInvestment: parts.reduce((sum, part) => sum + part.totalStockInvestment, 0),
          lowStockCount: parts.reduce((sum, part) => sum + part.lowStockCount, 0),
        }
      },
    }),
    [scope, isSuperAdmin]
  )

  const period = useReportBlocks<PeriodBlocks>(periodKey, refresh, loadPeriod)
  const store = useReportBlocks<StoreBlocks>(storeKey, refresh, loadStore)
  const loading = period.loading || store.loading
  const failed = period.failed || store.failed

  useEffect(() => {
    if (!isSuperAdmin) return
    let current = true
    fetchSalesYears().then((list) => {
      if (current) setYears(list)
    })
    return () => {
      current = false
    }
  }, [isSuperAdmin])

  const formatCurrency = useCallback(
    (amount: number) => (hideNumbers ? '$ ••••••' : currencyFormat.format(amount)),
    [hideNumbers]
  )

  /** undefined mientras carga; "—" si no se pudo traer el dato. */
  const show = <T,>(block: T | undefined, isLoading: boolean, format: (value: T) => string | number) =>
    block !== undefined ? format(block) : isLoading ? undefined : '—'

  const { income, products, cancelled, warranties } = period.data
  const { credits, inventory } = store.data
  const summary = income?.summary
  const profitByStore = products?.profitByStore
  const profit = profitByStore && {
    sales: Array.from(profitByStore.values()).reduce((sum, p) => sum + p.sales, 0),
    abonos: Array.from(profitByStore.values()).reduce((sum, p) => sum + p.abonos, 0),
  }
  const byStore = income?.byStore
  const formatProfit = (p: { sales: number; abonos: number } | undefined) =>
    p ? formatCurrency(p.sales + p.abonos) : period.loading ? '…' : '—'
  const cancelledTotal = (cancelled || []).reduce((sum, sale) => sum + (sale.total || 0), 0)
  const share = (part: number) =>
    summary && summary.total > 0 ? `${((part / summary.total) * 100).toFixed(1)}% del total` : '0% del total'

  const periodLabel =
    filter === 'today'
      ? 'Hoy'
      : filter === 'all'
        ? `Año ${selectedYear}`
        : filter === 'specific'
          ? specificDate
            ? shortDate(specificDate)
            : 'Elige una fecha'
          : rangeStart && rangeEnd
            ? [rangeStart, rangeEnd].sort((a, b) => a.getTime() - b.getTime()).map(shortDate).join(' — ')
            : 'Elige las dos fechas'

  // Las demás pantallas solo muestran la tienda activa: con todas las tiendas no hay a dónde ir
  const goTo = (path: string) => (allStores ? undefined : () => router.push(path))
  const goToCredits = goTo('/payments')
  const goToOverdue = goTo('/payments?status=overdue')
  const goToSales = goTo('/sales')
  const goToProducts = goTo('/inventory/products')

  const alerts = [
    credits && credits.overdueCount > 0 && (
      <ReportAlert
        key="overdue"
        tone="danger"
        title={credits.overdueCount === 1 ? '1 crédito vencido' : `${credits.overdueCount} créditos vencidos`}
        onClick={goToOverdue}
      >
        {formatCurrency(credits.overdueDebt)} por cobrar con la fecha de pago vencida.
      </ReportAlert>
    ),
    cancelled && cancelled.length > 0 && (
      <ReportAlert
        key="cancelled"
        tone="warning"
        title={cancelled.length === 1 ? '1 factura anulada' : `${cancelled.length} facturas anuladas`}
        onClick={() => setShowCancelledModal(true)}
      >
        Valor anulado: {formatCurrency(cancelledTotal)}.
      </ReportAlert>
    ),
    inventory && inventory.lowStockCount > 0 && (
      <ReportAlert
        key="stock"
        tone="warning"
        title={`${inventory.lowStockCount.toLocaleString('es-CO')} productos con poco stock`}
        onClick={goToProducts}
      >
        Les quedan entre 1 y 5 unidades.
      </ReportAlert>
    ),
  ].filter(Boolean)
  const alertsReady = credits && cancelled && inventory

  return (
    <RoleProtectedRoute module="dashboard" requiredAction="view">
      <div className="space-y-4 bg-white py-4 dark:bg-neutral-950 max-xl:pb-1 md:space-y-6 md:py-6">
        <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">Reportes</h1>
              {!allStores && <StoreBadge />}
            </div>
            <p className="mt-1 text-base text-zinc-500 dark:text-zinc-400">{allStores ? 'Todas las tiendas' : 'Resumen del negocio'} · {periodLabel}</p>
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto lg:justify-end">
            {isSuperAdmin && (
              <Select
                label="Tienda del reporte"
                value={viewAllStores ? 'all' : 'store'}
                onChange={(value) => setViewAllStores(value === 'all')}
                options={[
                  { value: 'store', label: 'Esta tienda' },
                  { value: 'all', label: 'Todas las tiendas' },
                ]}
              />
            )}
            {isSuperAdmin && (
              <Select
                label="Período del reporte"
                value={dateFilter}
                onChange={(value) => setDateFilter(value as DateFilter)}
                options={[
                  { value: 'today', label: 'Hoy' },
                  { value: 'specific', label: 'Fecha específica' },
                  { value: 'range', label: 'Rango de fechas' },
                  { value: 'all', label: 'Año completo' },
                ]}
              />
            )}
            {filter === 'all' && (
              <Select
                label="Año"
                value={String(selectedYear)}
                onChange={(value) => setSelectedYear(Number(value))}
                options={(years.length ? years : [selectedYear]).map((year) => ({
                  value: String(year),
                  label: String(year),
                }))}
              />
            )}
            {filter === 'specific' && (
              <DatePicker
                className="w-full sm:w-52"
                selectedDate={specificDate}
                onDateSelect={setSpecificDate}
                placeholder="Seleccionar fecha"
              />
            )}
            {filter === 'range' && (
              <>
                <DatePicker
                  className="w-full sm:w-44"
                  selectedDate={rangeStart}
                  onDateSelect={setRangeStart}
                  placeholder="Desde"
                  ariaLabel="Desde"
                />
                <DatePicker
                  className="w-full sm:w-44"
                  selectedDate={rangeEnd}
                  onDateSelect={setRangeEnd}
                  placeholder="Hasta"
                  ariaLabel="Hasta"
                  minDate={rangeStart ?? undefined}
                />
              </>
            )}
            <Button
              variant="outline"
              onClick={() => setHideNumbers(!hideNumbers)}
              aria-label={hideNumbers ? 'Mostrar números' : 'Ocultar números'}
              title={hideNumbers ? 'Mostrar números' : 'Ocultar números'}
            >
              {hideNumbers ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </Button>
            <Button variant="outline" onClick={() => setRefresh((n) => n + 1)} disabled={loading}>
              <RefreshCw className={`h-4 w-4 shrink-0 ${loading ? 'animate-spin' : ''}`} />
              Actualizar
            </Button>
          </div>
        </header>

        {failed && !loading && (
          <p role="alert" className="text-base text-amber-700 dark:text-amber-400">
            Algunos datos no cargaron. Toca Actualizar para intentar otra vez.
          </p>
        )}

        {!range ? (
          <ReportEmpty>
            {filter === 'specific' ? 'Elige una fecha para ver el reporte.' : 'Elige desde y hasta para ver el reporte.'}
          </ReportEmpty>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <ReportStat
                label="Total ingresos"
                value={show(summary, period.loading, (s) => formatCurrency(s.total))}
                hint={summary && `${summary.salesCount.toLocaleString('es-CO')} ventas`}
                onClick={goToSales}
              />
              <ReportStat
                label="Efectivo"
                value={show(summary, period.loading, (s) => formatCurrency(s.cash))}
                hint={summary && share(summary.cash)}
                onClick={goToSales}
              />
              <ReportStat
                label="Transferencia"
                value={show(summary, period.loading, (s) => formatCurrency(s.transfer))}
                hint={summary && share(summary.transfer)}
                onClick={goToSales}
              />
              {isSuperAdmin && (
                <ReportStat
                  label="Ganancia bruta"
                  value={show(profit ?? undefined, period.loading, (p) => formatCurrency(p.sales + p.abonos))}
                  hint={profit && `${formatCurrency(profit.abonos)} de abonos`}
                  onClick={goToSales}
                />
              )}
              <ReportStat
                label="Créditos por cobrar"
                value={show(credits, store.loading, (c) => formatCurrency(c.debt))}
                hint={credits && `${credits.count.toLocaleString('es-CO')} créditos abiertos`}
                onClick={goToCredits}
              />
              {isSuperAdmin && (
                <ReportStat
                  label="Stock (inversión)"
                  value={show(inventory, store.loading, (i) => formatCurrency(i.totalStockInvestment))}
                  hint="Costo de lo que hay hoy"
                  onClick={goToProducts}
                />
              )}
              <ReportStat
                label="Facturas anuladas"
                value={show(cancelled, period.loading, (list) => list.length)}
                hint={cancelled?.length ? formatCurrency(cancelledTotal) : 'Sin anulaciones'}
                onClick={() => setShowCancelledModal(true)}
              />
              <ReportStat
                label="Garantías"
                value={show(warranties, period.loading, (count) => count)}
                hint="Completadas"
                onClick={goTo('/warranties')}
              />
            </div>

            {allStores && (
              <ReportCard title="Ventas por tienda" subtitle={periodLabel}>
                {byStore && summary ? (
                  <>
                    <ReportTable
                      headers={['Tienda', 'Vendido', 'Ingresos', 'Ganancia']}
                      rows={[
                        ...byStore.stores.map((s) => ({
                          id: s.id,
                          cells: [
                            <span key="name" className="block">
                              {s.name}
                              <span className="block whitespace-nowrap text-sm text-zinc-500 dark:text-zinc-400">
                                {s.salesCount.toLocaleString('es-CO')} {s.salesCount === 1 ? 'venta' : 'ventas'}
                              </span>
                            </span>,
                            formatCurrency(s.sold),
                            formatCurrency(s.income),
                            formatProfit(profitByStore?.get(s.id)),
                          ],
                        })),
                        {
                          id: 'total',
                          strong: true,
                          cells: [
                            'Todas',
                            formatCurrency(summary.soldTotal),
                            formatCurrency(summary.total),
                            formatProfit(profit ?? undefined),
                          ],
                        },
                      ]}
                    />
                    {byStore.betweenStores > 0 && (
                      <p className="mt-3 text-base text-zinc-600 dark:text-zinc-300">
                        De lo vendido, {formatCurrency(byStore.betweenStores)} fue de una tienda tuya a otra. Sin eso,
                        vendiste {formatCurrency(summary.soldTotal - byStore.betweenStores)} a clientes.
                      </p>
                    )}
                  </>
                ) : period.loading ? (
                  <ReportSkeleton className="h-96" />
                ) : (
                  <ReportEmpty>No se pudo cargar.</ReportEmpty>
                )}
              </ReportCard>
            )}

            <div className="grid gap-4 md:gap-6 xl:grid-cols-3">
              {isSuperAdmin && (
                <ReportCard
                  className="xl:col-span-2"
                  title="Cuándo entra más dinero"
                  subtitle={`${singleDay ? `Últimos ${TREND_DAYS} días` : periodLabel} · ventas cobradas y abonos`}
                >
                  {income ? (
                    <IncomeChart days={income.days} hideValues={hideNumbers} formatCurrency={formatCurrency} />
                  ) : period.loading ? (
                    <ReportSkeleton className="h-[400px] md:h-[420px]" />
                  ) : (
                    <ReportEmpty>No se pudo cargar la gráfica.</ReportEmpty>
                  )}
                </ReportCard>
              )}
              <ReportCard title="Alertas">
                {alerts.length > 0 ? (
                  <div className="space-y-1">{alerts}</div>
                ) : alertsReady ? (
                  <ReportAlert tone="success" title="Todo en orden">
                    Sin créditos vencidos ni facturas anuladas.
                  </ReportAlert>
                ) : loading ? (
                  <ReportSkeleton className="h-32" />
                ) : (
                  <ReportEmpty>No se pudieron cargar las alertas.</ReportEmpty>
                )}
              </ReportCard>

              <ReportCard
                title="De dónde viene el dinero"
                subtitle={periodLabel}
                className={isSuperAdmin ? undefined : 'xl:col-span-2'}
              >
                {summary ? (
                  <>
                    <ReportTable
                      headers={['', 'Ventas', 'Abonos']}
                      rows={[
                        {
                          id: 'cash',
                          cells: ['Efectivo', formatCurrency(summary.fromSales.cash), formatCurrency(summary.fromAbonos.cash)],
                        },
                        {
                          id: 'transfer',
                          cells: [
                            'Transferencia',
                            formatCurrency(summary.fromSales.transfer),
                            formatCurrency(summary.fromAbonos.transfer),
                          ],
                        },
                        {
                          id: 'total',
                          strong: true,
                          cells: [
                            'Total',
                            formatCurrency(summary.fromSales.cash + summary.fromSales.transfer),
                            formatCurrency(summary.fromAbonos.cash + summary.fromAbonos.transfer),
                          ],
                        },
                      ]}
                    />
                    <dl className="mt-4 space-y-2 text-base">
                      <div className="flex justify-between gap-3">
                        <dt className="text-zinc-500 dark:text-zinc-400">Vendido a crédito</dt>
                        <dd className="tabular-nums text-zinc-900 dark:text-zinc-50">{formatCurrency(summary.soldOnCredit)}</dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt className="text-zinc-500 dark:text-zinc-400">Promedio por venta</dt>
                        <dd className="tabular-nums text-zinc-900 dark:text-zinc-50">
                          {formatCurrency(summary.salesCount ? summary.soldTotal / summary.salesCount : 0)}
                        </dd>
                      </div>
                    </dl>
                  </>
                ) : period.loading ? (
                  <ReportSkeleton className="h-56" />
                ) : (
                  <ReportEmpty>No se pudo cargar.</ReportEmpty>
                )}
              </ReportCard>

              <ReportCard title="Más vendidos" subtitle={periodLabel}>
                {products ? (
                  products.topProducts.length > 0 ? (
                    <ReportTable
                      headers={['Producto', 'Unid.', 'Vendido']}
                      rows={products.topProducts.map((product) => ({
                        id: product.id,
                        cells: [product.name, product.quantity.toLocaleString('es-CO'), formatCurrency(product.revenue)],
                      }))}
                    />
                  ) : (
                    <ReportEmpty>Sin ventas en este período.</ReportEmpty>
                  )
                ) : period.loading ? (
                  <ReportSkeleton className="h-56" />
                ) : (
                  <ReportEmpty>No se pudo cargar.</ReportEmpty>
                )}
              </ReportCard>

              <ReportCard
                title="Créditos recientes"
                className={isSuperAdmin ? undefined : 'xl:col-span-2'}
                action={
                  goToCredits && (
                    <Button variant="outline" size="sm" onClick={goToCredits}>
                      Ver todos
                    </Button>
                  )
                }
              >
                {credits ? (
                  credits.recent.length > 0 ? (
                    <ReportTable
                      headers={['Cliente', 'Debe']}
                      rows={credits.recent.map((credit) => ({
                        id: credit.id,
                        onClick: goTo(`/payments?search=${encodeURIComponent(credit.invoice_number)}`),
                        cells: [
                          <span key="client" className="block">
                            {credit.client_name}
                            <span className="block text-sm text-zinc-500 dark:text-zinc-400">{credit.invoice_number}</span>
                          </span>,
                          formatCurrency(Number(credit.pending_amount) || 0),
                        ],
                      }))}
                    />
                  ) : (
                    <ReportEmpty>No hay créditos por cobrar.</ReportEmpty>
                  )
                ) : store.loading ? (
                  <ReportSkeleton className="h-56" />
                ) : (
                  <ReportEmpty>No se pudo cargar.</ReportEmpty>
                )}
              </ReportCard>
            </div>
          </>
        )}

        <CancelledInvoicesModal
          isOpen={showCancelledModal}
          onClose={() => setShowCancelledModal(false)}
          sales={cancelled ?? NO_SALES}
          periodLabel={periodLabel}
        />
      </div>
    </RoleProtectedRoute>
  )
}
