'use client'

import { useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { Eye } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ListPagination } from '@/components/ui/list-pagination'
import { PayableStatusBadge } from '@/components/supplier-invoices/payable-status-badge'
import {
  DateWithAge,
  OwedValue,
  PayableEmpty,
  PayableFilters,
  PayableLoading,
  formatCurrency,
  mutedClass,
} from '@/components/supplier-invoices/payable-ui'
import { useListParams, useSearchParam } from '@/hooks/use-list-params'
import { cardShell } from '@/lib/card-shell'
import { formatInvoiceDate, invoicePending, invoiceStatus, matchesText } from '@/lib/supplier-payables'
import { cn } from '@/lib/utils'
import type { SupplierInvoice } from '@/types'

const STATUS_FILTERS = [
  ['all', 'Todas'],
  ['pending', 'Pendientes'],
  ['partial', 'Parciales'],
  ['overdue', 'Vencidas'],
  ['paid', 'Pagadas'],
  ['cancelled', 'Anuladas'],
] as const

const SORTS = [
  ['recent', 'Más recientes'],
  ['oldest', 'Deuda más vieja'],
  ['debt', 'Las que más debo'],
] as const

type Status = (typeof STATUS_FILTERS)[number][0]
type Sort = (typeof SORTS)[number][0]

const PAGE_SIZE = 20

const byRecent = (a: SupplierInvoice, b: SupplierInvoice) =>
  b.issueDate.localeCompare(a.issueDate) || b.createdAt.localeCompare(a.createdAt)

const COMPARE: Record<Sort, (a: SupplierInvoice, b: SupplierInvoice) => number> = {
  recent: byRecent,
  // Las que ya no se deben van al final
  oldest: (a, b) =>
    Number(invoicePending(b) > 0) - Number(invoicePending(a) > 0) || a.issueDate.localeCompare(b.issueDate),
  debt: (a, b) => invoicePending(b) - invoicePending(a) || byRecent(a, b),
}

/** Facturas de un solo proveedor. */
export function SupplierInvoiceTable({
  invoices,
  isLoading,
  loadFailed,
}: {
  invoices: SupplierInvoice[]
  isLoading: boolean
  loadFailed: boolean
}) {
  const router = useRouter()
  const { searchParams, setParams, page, setPage } = useListParams()
  const [search, setSearch] = useSearchParam(searchParams, setParams)
  const status: Status = STATUS_FILTERS.find(([value]) => value === searchParams.get('status'))?.[0] ?? 'all'
  const sort: Sort = SORTS.find(([value]) => value === searchParams.get('sort'))?.[0] ?? 'recent'

  const visible = useMemo(
    () =>
      invoices
        .filter((i) => (status === 'all' || invoiceStatus(i) === status) && matchesText(search, i.invoiceNumber, i.notes))
        .sort(COMPARE[sort]),
    [invoices, search, status, sort]
  )
  const statuses = STATUS_FILTERS.filter(
    ([value]) =>
      (value !== 'overdue' && value !== 'cancelled') ||
      status === value ||
      invoices.some((i) => invoiceStatus(i) === value)
  )

  const currentPage = Math.min(page, Math.max(1, Math.ceil(visible.length / PAGE_SIZE)))
  const paginated = visible.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const open = (invoice: SupplierInvoice) => router.push(`/purchases/invoices/${invoice.id}`)

  const owed = (invoice: SupplierInvoice) => {
    const pending = invoicePending(invoice)
    return (
      <OwedValue
        pending={pending}
        overdue={invoiceStatus(invoice) === 'overdue' ? pending : 0}
        cancelled={invoice.status === 'cancelled'}
      />
    )
  }
  /** Los días solo importan mientras se debe. */
  const date = (invoice: SupplierInvoice) =>
    invoicePending(invoice) > 0 ? <DateWithAge date={invoice.issueDate} /> : formatInvoiceDate(invoice.issueDate)

  return (
    <div className="space-y-4 md:space-y-6">
      <PayableFilters
        statuses={statuses}
        status={status}
        onStatus={(value) => setParams({ status: value === 'all' ? null : value, page: null })}
        search={search}
        onSearch={setSearch}
        placeholder="Buscar por factura o nota"
        sorts={SORTS}
        sort={sort}
        onSort={(value) => setParams({ sort: value === 'recent' ? null : value, page: null })}
      />

      <section className={cn(cardShell, 'overflow-hidden')}>
        {isLoading && invoices.length === 0 ? (
          <PayableLoading>Cargando facturas…</PayableLoading>
        ) : visible.length === 0 ? (
          <PayableEmpty
            title={
              loadFailed
                ? 'No se pudieron cargar las facturas'
                : invoices.length === 0
                  ? 'Este proveedor no tiene facturas en esta tienda'
                  : 'No hay facturas que coincidan'
            }
            hint={
              loadFailed
                ? 'Revisa la conexión y vuelve a abrir esta página.'
                : invoices.length === 0
                  ? 'Cuando le compres, registra la factura con Nueva factura.'
                  : 'Prueba otra búsqueda u otro estado.'
            }
          />
        ) : (
          <>
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/80 md:hidden">
              {paginated.map((invoice) => (
                <li key={invoice.id}>
                  <button
                    type="button"
                    onClick={() => open(invoice)}
                    className="block w-full px-4 py-4 text-left text-base text-zinc-800 transition-colors hover:bg-zinc-50 dark:text-zinc-200 dark:hover:bg-zinc-800/30"
                  >
                    <span className="flex items-start justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block break-words font-semibold text-zinc-900 dark:text-zinc-50">
                          {invoice.invoiceNumber}
                        </span>
                        <span className={cn('block', mutedClass)}>{formatInvoiceDate(invoice.issueDate)}</span>
                      </span>
                      <PayableStatusBadge status={invoiceStatus(invoice)} />
                    </span>
                    {invoice.notes?.trim() && (
                      <span className={cn('mt-2 line-clamp-2 break-words', mutedClass)}>{invoice.notes.trim()}</span>
                    )}
                    <span className="mt-3 grid grid-cols-2 gap-3">
                      <span>
                        <span className={cn('block', mutedClass)}>Total</span>
                        <span className="tabular-nums">{formatCurrency(invoice.totalAmount)}</span>
                      </span>
                      <span>
                        <span className={cn('block', mutedClass)}>Debes</span>
                        {owed(invoice)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[720px] border-collapse text-base">
                <thead>
                  <tr className="border-b border-zinc-200 text-left text-sm text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                    <th scope="col" className="whitespace-nowrap py-3 pl-6 pr-4 font-medium">Factura</th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3 font-medium">Fecha</th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3 text-right font-medium">Total</th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3 text-right font-medium">Debes</th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3 font-medium">Estado</th>
                    <th className="w-14 px-2 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {paginated.map((invoice) => (
                    <tr
                      key={invoice.id}
                      className="cursor-pointer text-zinc-900 transition-colors hover:bg-zinc-50 dark:text-zinc-100 dark:hover:bg-zinc-800/30"
                      onClick={() => open(invoice)}
                    >
                      <td className="max-w-[24rem] py-3 pl-6 pr-4">
                        <span className="block font-semibold text-zinc-900 dark:text-zinc-50">{invoice.invoiceNumber}</span>
                        {invoice.notes?.trim() && (
                          <span className={cn('line-clamp-2 break-words', mutedClass)} title={invoice.notes.trim()}>
                            {invoice.notes.trim()}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">{date(invoice)}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-zinc-700 dark:text-zinc-300">
                        {formatCurrency(invoice.totalAmount)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">{owed(invoice)}</td>
                      <td className="px-4 py-3">
                        <PayableStatusBadge status={invoiceStatus(invoice)} />
                      </td>
                      <td className="py-2 pl-1 pr-3" onClick={(e) => e.stopPropagation()}>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-9 w-9 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                          onClick={() => open(invoice)}
                          title="Ver factura"
                          aria-label={`Ver factura ${invoice.invoiceNumber}`}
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
