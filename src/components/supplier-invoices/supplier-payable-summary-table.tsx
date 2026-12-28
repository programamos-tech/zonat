'use client'

import { useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle, Calendar, Eye, FileText, Plus, RefreshCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ListPagination } from '@/components/ui/list-pagination'
import { StoreBadge } from '@/components/ui/store-badge'
import { UserAvatar } from '@/components/ui/user-avatar'
import { PayableStatusBadge } from '@/components/supplier-invoices/payable-status-badge'
import {
  DateWithAge,
  OwedValue,
  PayableEmpty,
  PayableFilters,
  PayableLoading,
  PayableStats,
  formatCurrency,
  mutedClass,
} from '@/components/supplier-invoices/payable-ui'
import { useListParams, useSearchParam } from '@/hooks/use-list-params'
import { cardShell } from '@/lib/card-shell'
import {
  daysSince,
  formatInvoiceDate,
  groupInvoicesBySupplier,
  invoicePending,
  matchesText,
  supplierPath,
  todayKey,
  type SupplierPayableGroup,
} from '@/lib/supplier-payables'
import { cn } from '@/lib/utils'
import type { SupplierInvoice } from '@/types'

const STATUS_FILTERS = [
  ['all', 'Todos'],
  ['pending', 'Pendientes'],
  ['partial', 'Parciales'],
  ['overdue', 'Vencidos'],
  ['paid', 'Pagados'],
] as const

const SORTS = [
  ['debt', 'A los que más debo'],
  ['oldest', 'Deuda más vieja'],
  ['recent', 'Última compra'],
  ['name', 'Por nombre'],
] as const

type Status = (typeof STATUS_FILTERS)[number][0]
type Sort = (typeof SORTS)[number][0]

const PAGE_SIZE = 20
const OLD_DEBT_DAYS = 30

const byName = (a: SupplierPayableGroup, b: SupplierPayableGroup) => a.supplierName.localeCompare(b.supplierName, 'es')

const COMPARE: Record<Sort, (a: SupplierPayableGroup, b: SupplierPayableGroup) => number> = {
  debt: (a, b) => b.pendingAmount - a.pendingAmount || byName(a, b),
  // A los que no se les debe nada van al final
  oldest: (a, b) => (a.owedSince ?? '9999').localeCompare(b.owedSince ?? '9999') || byName(a, b),
  recent: (a, b) => (b.lastInvoiceDate ?? '').localeCompare(a.lastInvoiceDate ?? '') || byName(a, b),
  name: byName,
}

const invoiceCount = (n: number) => (n === 0 ? 'Solo facturas anuladas' : `${n} ${n === 1 ? 'factura' : 'facturas'}`)
const STATUS_LABELS = { paid: 'Pagado', overdue: 'Vencido', cancelled: 'Anulado' } as Record<string, string>

function LastPurchase({ group }: { group: SupplierPayableGroup }) {
  if (!group.lastInvoiceDate) return <span className={mutedClass}>—</span>
  return (
    <>
      <span className="block">{formatInvoiceDate(group.lastInvoiceDate)}</span>
      <span className={cn('block tabular-nums', mutedClass)}>{formatCurrency(group.lastInvoiceAmount ?? 0)}</span>
    </>
  )
}

export function SupplierPayableSummaryTable({
  invoices,
  onCreate,
  canCreate = true,
  isLoading = false,
  loadFailed = false,
  onRefresh,
}: {
  invoices: SupplierInvoice[]
  onCreate: () => void
  canCreate?: boolean
  isLoading?: boolean
  loadFailed?: boolean
  onRefresh: () => void
}) {
  const router = useRouter()
  const { searchParams, setParams, page, setPage } = useListParams()
  const [search, setSearch] = useSearchParam(searchParams, setParams)
  const status: Status = STATUS_FILTERS.find(([value]) => value === searchParams.get('status'))?.[0] ?? 'all'
  const sort: Sort = SORTS.find(([value]) => value === searchParams.get('sort'))?.[0] ?? 'debt'

  const groups = useMemo(() => groupInvoicesBySupplier(invoices), [invoices])

  const totals = useMemo(() => {
    const month = todayKey().slice(0, 7)
    const totals = { pending: 0, old: 0, month: 0 }
    for (const invoice of invoices) {
      if (invoice.status === 'cancelled') continue
      const pending = invoicePending(invoice)
      totals.pending += pending
      if (daysSince(invoice.issueDate) > OLD_DEBT_DAYS) totals.old += pending
      if (invoice.issueDate.startsWith(month)) totals.month += invoice.totalAmount
    }
    return totals
  }, [invoices])

  const visible = useMemo(
    () =>
      groups
        .filter(
          (g) =>
            (status === 'all' || g.status === status) &&
            matchesText(search, g.supplierName, ...g.invoices.map((i) => i.invoiceNumber))
        )
        .sort(COMPARE[sort]),
    [groups, search, status, sort]
  )

  const currentPage = Math.min(page, Math.max(1, Math.ceil(visible.length / PAGE_SIZE)))
  const paginated = visible.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  // Casi ninguna factura tiene fecha de vencimiento: el filtro solo aparece cuando sirve
  const statuses = STATUS_FILTERS.filter(
    ([value]) => value !== 'overdue' || status === 'overdue' || groups.some((g) => g.status === 'overdue')
  )

  const open = (group: SupplierPayableGroup) => router.push(supplierPath(group.supplierId))

  return (
    <div className="space-y-4 md:space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">Proveedores</h1>
            <StoreBadge />
          </div>
          <p className="mt-1 text-base text-zinc-500 dark:text-zinc-400">Lo que debes a tus proveedores</p>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <Button onClick={onRefresh} variant="outline" size="sm" className="h-11 flex-1 text-base sm:flex-none">
            <RefreshCcw className="h-4 w-4 shrink-0" strokeWidth={1.5} />
            <span>Actualizar</span>
          </Button>
          {canCreate && (
            <Button onClick={onCreate} size="sm" className="h-11 flex-1 text-base sm:flex-none">
              <Plus className="h-4 w-4 shrink-0" strokeWidth={2} />
              <span className="hidden sm:inline">Nueva factura</span>
              <span className="sm:hidden">Nueva</span>
            </Button>
          )}
        </div>
      </header>

      <PayableStats
        ready={invoices.length > 0 || (!isLoading && !loadFailed)}
        stats={[
          { label: 'Por pagar', value: totals.pending, icon: FileText, tone: 'amber' },
          { label: `Con más de ${OLD_DEBT_DAYS} días`, value: totals.old, icon: AlertTriangle, tone: 'red' },
          { label: 'Comprado este mes', value: totals.month, icon: Calendar, tone: 'sky' },
        ]}
      />

      <PayableFilters
        statuses={statuses}
        status={status}
        onStatus={(value) => setParams({ status: value === 'all' ? null : value, page: null })}
        search={search}
        onSearch={setSearch}
        placeholder="Buscar por proveedor o factura"
        sorts={SORTS}
        sort={sort}
        onSort={(value) => setParams({ sort: value === 'debt' ? null : value, page: null })}
      />

      <section className={cn(cardShell, 'overflow-hidden')}>
        {isLoading && invoices.length === 0 ? (
          <PayableLoading>Cargando proveedores…</PayableLoading>
        ) : visible.length === 0 ? (
          <PayableEmpty
            title={loadFailed ? 'No se pudieron cargar las facturas' : 'No hay proveedores que coincidan'}
            hint={
              loadFailed
                ? 'Revisa la conexión y presiona Actualizar.'
                : 'Prueba otra búsqueda o registra una compra con Nueva factura.'
            }
          />
        ) : (
          <>
            <div className="space-y-2 p-3 lg:hidden">
              {paginated.map((group) => (
                <button
                  key={group.supplierId}
                  type="button"
                  onClick={() => open(group)}
                  className="zonat-preserve-surface block w-full rounded-xl border border-zinc-200/90 bg-zinc-50/50 p-4 text-left transition-colors hover:bg-zinc-100/80 dark:border-zinc-800 dark:bg-zinc-950/30 dark:hover:bg-zinc-800/40"
                >
                  <span className="flex items-start gap-3">
                    <UserAvatar name={group.supplierName} seed={group.supplierId} size="sm" className="shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-base font-semibold text-zinc-900 dark:text-zinc-50">
                        {group.supplierName}
                      </span>
                      <span className={cn('block', mutedClass)}>{invoiceCount(group.invoiceCount)}</span>
                    </span>
                    <PayableStatusBadge status={group.status} label={STATUS_LABELS[group.status]} />
                  </span>
                  <span className="mt-3 grid grid-cols-2 gap-3 border-t border-zinc-200/80 pt-3 text-base text-zinc-800 dark:border-zinc-800 dark:text-zinc-200">
                    <span>
                      <span className={cn('block', mutedClass)}>Debes</span>
                      <OwedValue
                        pending={group.pendingAmount}
                        overdue={group.overdueAmount}
                        cancelled={group.status === 'cancelled'}
                      />
                    </span>
                    <span>
                      <span className={cn('block', mutedClass)}>Debes desde</span>
                      <DateWithAge date={group.owedSince} />
                    </span>
                    <span>
                      <span className={cn('block', mutedClass)}>Comprado</span>
                      <span className="tabular-nums">{formatCurrency(group.totalAmount)}</span>
                    </span>
                    <span>
                      <span className={cn('block', mutedClass)}>Última compra</span>
                      <LastPurchase group={group} />
                    </span>
                  </span>
                </button>
              ))}
            </div>

            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[880px] border-collapse text-base">
                <thead>
                  <tr className="border-b border-zinc-200 text-left text-sm text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                    <th scope="col" className="whitespace-nowrap py-3 pl-6 pr-4 font-medium">Proveedor</th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3 text-right font-medium">Comprado</th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3 text-right font-medium">Debes</th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3 font-medium">Estado</th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3 font-medium">Debes desde</th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3 font-medium">Última compra</th>
                    <th className="w-14 px-2 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {paginated.map((group) => (
                    <tr
                      key={group.supplierId}
                      className="cursor-pointer text-zinc-900 transition-colors hover:bg-zinc-50 dark:text-zinc-100 dark:hover:bg-zinc-800/30"
                      onClick={() => open(group)}
                    >
                      <td className="max-w-[20rem] py-3 pl-6 pr-4">
                        <div className="flex min-w-0 items-center gap-3">
                          <UserAvatar name={group.supplierName} seed={group.supplierId} size="sm" className="shrink-0" />
                          <div className="min-w-0">
                            <span className="block truncate font-semibold text-zinc-900 dark:text-zinc-50" title={group.supplierName}>
                              {group.supplierName}
                            </span>
                            <span className={cn('block', mutedClass)}>{invoiceCount(group.invoiceCount)}</span>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-zinc-700 dark:text-zinc-300">
                        {formatCurrency(group.totalAmount)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <OwedValue
                          pending={group.pendingAmount}
                          overdue={group.overdueAmount}
                          cancelled={group.status === 'cancelled'}
                        />
                      </td>
                      <td className="px-4 py-3">
                        <PayableStatusBadge status={group.status} label={STATUS_LABELS[group.status]} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <DateWithAge date={group.owedSince} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <LastPurchase group={group} />
                      </td>
                      <td className="py-2 pl-1 pr-3" onClick={(e) => e.stopPropagation()}>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-9 w-9 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                          onClick={() => open(group)}
                          title="Ver facturas del proveedor"
                          aria-label={`Ver facturas de ${group.supplierName}`}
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
