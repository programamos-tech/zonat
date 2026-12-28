import type { ReactNode } from 'react'
import { ReportCard, ReportEmpty, ReportSkeleton, ReportStat } from '@/components/reports/report-ui'
import { formatCurrency } from '@/components/supplier-invoices/payable-ui'
import { StoreSalesChart } from '@/components/stores/store-sales-chart'
import { StoreChip, count, creditsLabel, salesLabel } from '@/components/stores/store-ui'
import { bogotaDateLabel } from '@/lib/bogota-day'
import type { TopProduct } from '@/lib/report-service'
import { CHART_DAYS, type Amount, type Stock } from '@/lib/stores-overview'
import type { Store } from '@/types'

export type StoreDetail = {
  sales: { month: Amount; today: Amount; days: { date: string; total: number }[] }
  previous: Amount
  debt: Amount
  stock: Stock
  top: TopProduct[]
  users: string[]
  lastSale: string | null
}

const muted = 'text-sm text-zinc-500 dark:text-zinc-400'

export function StoreDetailView({ store, data, loading }: { store: Store; data: Partial<StoreDetail>; loading: boolean }) {
  const { sales, debt, stock, top, users, lastSale } = data
  const show = (text: string | undefined) => text ?? (loading ? undefined : '—')
  const missing = (height: string) =>
    loading ? <ReportSkeleton className={height} /> : <ReportEmpty>No se pudo cargar.</ReportEmpty>
  const best = sales?.days.reduce((a, b) => (b.total > a.total ? b : a))

  const facts: { label: string; value: ReactNode }[] = [
    { label: 'Ciudad', value: store.city },
    { label: 'Dirección', value: store.address },
    { label: 'Teléfono', value: store.phone },
    { label: 'NIT', value: store.nit },
    { label: 'Sus facturas empiezan por', value: store.invoicePrefix && `${store.invoicePrefix}-` },
  ]

  return (
    <div className="space-y-4 md:space-y-6">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <ReportStat label="Vendido este mes" value={show(sales && formatCurrency(sales.month.total))} hint={sales && salesLabel(sales.month)} />
        <ReportStat label="Vendido hoy" value={show(sales && formatCurrency(sales.today.total))} hint={sales && salesLabel(sales.today)} />
        <ReportStat label="Le deben" value={show(debt && formatCurrency(debt.total))} hint={debt && creditsLabel(debt)} />
        <ReportStat
          label="Inventario"
          value={show(stock?.units.toLocaleString('es-CO'))}
          hint={stock && `unidades de ${count(stock.products, 'producto', 'productos')}`}
        />
      </div>

      <div className="grid items-start gap-4 md:gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-4 md:space-y-6">
          <ReportCard
            title="Ventas por día"
            subtitle={`Últimos ${CHART_DAYS} días${
              best?.total
                ? ` · el mejor fue el ${bogotaDateLabel(`${best.date}T12:00:00-05:00`, { day: 'numeric', month: 'long' })}, con ${formatCurrency(best.total)}`
                : ''
            }`}
          >
            {!sales ? (
              missing('h-56')
            ) : best?.total ? (
              <StoreSalesChart days={sales.days} />
            ) : (
              <p className="text-base text-zinc-500 dark:text-zinc-400">
                Sin ventas en estos días.{' '}
                {lastSale
                  ? `La última fue el ${bogotaDateLabel(lastSale, { day: 'numeric', month: 'long', year: 'numeric' })}.`
                  : lastSale === null && 'Todavía no ha vendido nada.'}
              </p>
            )}
          </ReportCard>

          <ReportCard title="Lo que más vende" subtitle="Este mes, por dinero vendido">
            {!top ? (
              missing('h-56')
            ) : top.length === 0 ? (
              <p className="text-base text-zinc-500 dark:text-zinc-400">Sin ventas este mes.</p>
            ) : (
              <ul className="space-y-4">
                {top.map((product) => (
                  <li key={product.id}>
                    <div className="flex items-start justify-between gap-4 text-base text-zinc-900 dark:text-zinc-50">
                      <span className="min-w-0 break-words font-medium">{product.name}</span>
                      <span className="shrink-0 tabular-nums">{formatCurrency(product.revenue)}</span>
                    </div>
                    <div className="zonat-preserve-surface my-1.5 h-1.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800" aria-hidden>
                      <div
                        className="zonat-preserve-surface h-full rounded-full bg-emerald-600 dark:bg-emerald-500"
                        style={{ width: `${top[0].revenue ? (product.revenue / top[0].revenue) * 100 : 0}%` }}
                      />
                    </div>
                    <p className={muted}>{count(product.quantity, 'unidad', 'unidades')}</p>
                  </li>
                ))}
              </ul>
            )}
          </ReportCard>
        </div>

        <ReportCard title="Datos de la tienda">
          <dl className="space-y-4 text-base">
            {facts.map(({ label, value }) => (
              <div key={label}>
                <dt className={muted}>{label}</dt>
                <dd className="mt-0.5 break-words font-medium text-zinc-900 dark:text-zinc-50">
                  {value || <StoreChip tone="pending">Falta</StoreChip>}
                </dd>
              </div>
            ))}
            <div>
              <dt className={muted}>Usuarios{users ? ` (${users.length})` : ''}</dt>
              <dd className="mt-0.5 break-words font-medium text-zinc-900 dark:text-zinc-50">
                {!users ? (
                  loading ? <ReportSkeleton className="h-6 w-32" /> : 'No cargaron'
                ) : users.length ? (
                  users.join(', ')
                ) : (
                  <span className="font-normal text-zinc-500 dark:text-zinc-400">Ninguno asignado</span>
                )}
              </dd>
            </div>
          </dl>
        </ReportCard>
      </div>
    </div>
  )
}
