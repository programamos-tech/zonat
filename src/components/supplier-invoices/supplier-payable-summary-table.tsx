'use client'

import { useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import {
  FileText,
  Plus,
  Search,
  Eye,
  CheckCircle,
  Clock,
  AlertCircle,
  XCircle,
  RefreshCcw,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { SupplierInvoice } from '@/types'
import { cardShell } from '@/lib/card-shell'
import { StoreBadge } from '@/components/ui/store-badge'
import { UserAvatar } from '@/components/ui/user-avatar'
import { cn } from '@/lib/utils'

export type SupplierPayableGroup = {
  supplierId: string
  supplierName: string
  invoiceCount: number
  totalAmount: number
  paidAmount: number
  pendingAmount: number
  status: SupplierInvoice['status']
  invoices: SupplierInvoice[]
}

function getStatusIcon(status: string) {
  switch (status) {
    case 'paid':
      return <CheckCircle className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400/95" strokeWidth={2} />
    case 'partial':
      return <Clock className="h-3.5 w-3.5 shrink-0 text-orange-600 dark:text-orange-400/90" strokeWidth={2} />
    case 'pending':
      return <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400/95" strokeWidth={2} />
    case 'cancelled':
      return <XCircle className="h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-rose-400/85" strokeWidth={2} />
    default:
      return <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400/95" strokeWidth={2} />
  }
}

function getStatusBadgeClass(status: string) {
  switch (status) {
    case 'pending':
      return 'border-amber-500/35 bg-amber-500/[0.07] text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/[0.08] dark:text-amber-200/95'
    case 'partial':
      return 'border-orange-500/35 bg-orange-500/[0.07] text-orange-950 dark:border-orange-500/28 dark:bg-orange-500/[0.08] dark:text-orange-200/95'
    case 'paid':
      return 'border-emerald-500/35 bg-emerald-500/[0.07] text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-500/[0.08] dark:text-emerald-200/95'
    case 'cancelled':
      return 'border-rose-500/30 bg-rose-500/[0.06] text-rose-900 dark:border-zinc-600 dark:bg-rose-950/35 dark:text-rose-200/90'
    default:
      return 'border-zinc-300 bg-zinc-50 text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800/60 dark:text-zinc-300'
  }
}

function getStatusLabel(status: string) {
  switch (status) {
    case 'pending':
      return 'Pendiente'
    case 'partial':
      return 'Parcial'
    case 'paid':
      return 'Pagada'
    case 'cancelled':
      return 'Anulado'
    default:
      return status
  }
}

/** Agrupa facturas por proveedor y calcula totales / estado agregado (similar a créditos por cliente). */
export function groupInvoicesBySupplier(invoices: SupplierInvoice[]): SupplierPayableGroup[] {
  const map = new Map<string, SupplierInvoice[]>()
  for (const inv of invoices) {
    const key = inv.supplierId || '__sin_proveedor__'
    if (!map.has(key)) map.set(key, [])
    map.get(key)!.push(inv)
  }

  const groups: SupplierPayableGroup[] = []
  for (const [supplierId, list] of map) {
    const active = list.filter((i) => i.status !== 'cancelled')
    const supplierName =
      list.find((i) => (i.supplierName || '').trim())?.supplierName?.trim() ||
      (supplierId === '__sin_proveedor__' ? 'Sin proveedor' : 'Proveedor')

    const totalAmount = active.reduce((s, i) => s + i.totalAmount, 0)
    const paidAmount = active.reduce((s, i) => s + i.paidAmount, 0)
    const pendingAmount = active.reduce((s, i) => s + Math.max(0, i.totalAmount - i.paidAmount), 0)

    let status: SupplierInvoice['status'] = 'pending'
    if (active.length === 0) {
      status = 'cancelled'
    } else if (pendingAmount <= 0) {
      status = 'paid'
    } else if (paidAmount > 0) {
      status = 'partial'
    } else {
      status = 'pending'
    }

    groups.push({
      supplierId: supplierId === '__sin_proveedor__' ? '' : supplierId,
      supplierName,
      invoiceCount: list.length,
      totalAmount,
      paidAmount,
      pendingAmount,
      status,
      invoices: list,
    })
  }

  return groups.sort((a, b) => a.supplierName.localeCompare(b.supplierName, 'es'))
}

interface SupplierPayableSummaryTableProps {
  groups: SupplierPayableGroup[]
  onCreate: () => void
  canCreate?: boolean
  isLoading?: boolean
  onRefresh?: () => void
}

export function SupplierPayableSummaryTable({
  groups,
  onCreate,
  canCreate = true,
  isLoading = false,
  onRefresh,
}: SupplierPayableSummaryTableProps) {
  const router = useRouter()
  const [searchTerm, setSearchTerm] = useState('')
  const [filterStatus, setFilterStatus] = useState('all')
  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 20

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: 'COP',
      minimumFractionDigits: 0,
    }).format(amount)

  const pendingTotal = useMemo(
    () => groups.reduce((sum, g) => sum + g.pendingAmount, 0),
    [groups]
  )

  const filtered = groups.filter((g) => {
    const name = (g.supplierName || '').toLowerCase()
    const q = searchTerm.toLowerCase()
    const matchesSearch = !q || name.includes(q)
    const matchesStatus = filterStatus === 'all' || g.status === filterStatus
    return matchesSearch && matchesStatus
  })

  const totalPages = Math.ceil(filtered.length / itemsPerPage) || 1
  const startIndex = (currentPage - 1) * itemsPerPage
  const paginated = filtered.slice(startIndex, startIndex + itemsPerPage)

  const goToPage = (page: number) => {
    setCurrentPage(page)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const openSupplier = (g: SupplierPayableGroup) => {
    const id = g.supplierId || '__sin_proveedor__'
    router.push(`/purchases/invoices/supplier/${encodeURIComponent(id)}`)
  }

  return (
    <div className="space-y-4 md:space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
              Facturador
            </h1>
            <StoreBadge />
          </div>
          <p className="mt-1 text-base text-zinc-500 dark:text-zinc-400">Cuentas por pagar a proveedores</p>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
            {onRefresh && (
              <Button
                onClick={onRefresh}
                variant="outline"
                size="sm"
                className="h-11 flex-1 text-base sm:flex-none"
              >
                <RefreshCcw className="h-4 w-4 shrink-0" />
                <span>Actualizar</span>
              </Button>
            )}
            {canCreate && (
              <Button onClick={onCreate} size="sm" className="h-11 flex-1 text-base sm:flex-none">
                <Plus className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline">Nueva factura</span>
                <span className="sm:hidden">Nueva</span>
              </Button>
            )}
          
        </div>
      </header>

      <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/40 sm:max-w-sm">
        <p className="text-sm font-medium text-zinc-500 dark:text-zinc-400">Total por pagar</p>
        <p className="whitespace-nowrap text-2xl font-semibold tabular-nums leading-tight text-zinc-900 dark:text-zinc-50 xl:text-3xl">
          {formatCurrency(pendingTotal)}
        </p>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            placeholder="Buscar proveedor…"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value)
              setCurrentPage(1)
            }}
            className="h-11 w-full pl-10 pr-3 placeholder:text-zinc-500 rounded-xl border border-zinc-300 bg-white text-base text-zinc-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 dark:border-zinc-700 dark:bg-zinc-900/60 dark:text-zinc-100"
          />
        </div>
        <select
          value={filterStatus}
          onChange={(e) => {
            setFilterStatus(e.target.value)
            setCurrentPage(1)
          }}
          className="h-11 w-full px-3 rounded-xl border border-zinc-300 bg-white text-base text-zinc-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 dark:border-zinc-700 dark:bg-zinc-900/60 dark:text-zinc-100 lg:w-auto lg:min-w-[180px]"
        >
          <option value="all">Todos los estados</option>
          <option value="pending">Pendiente</option>
          <option value="partial">Parcial</option>
          <option value="paid">Pagada</option>
          <option value="cancelled">Anulado</option>
        </select>
      </div>

      <Card className={cn('overflow-hidden', cardShell)}>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="py-16 text-center">
              <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-2 border-zinc-200 border-t-zinc-600 dark:border-zinc-700 dark:border-t-zinc-300" />
              <p className="text-sm text-zinc-500 dark:text-zinc-400">Cargando…</p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-16 text-center">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-dashed border-zinc-300 dark:border-zinc-600">
                <FileText className="h-5 w-5 text-zinc-400" />
              </div>
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">No hay proveedores</h3>
              <p className="mx-auto mt-1 max-w-sm text-sm text-zinc-500 dark:text-zinc-400">
                Registra la primera factura con <span className="font-medium text-zinc-700 dark:text-zinc-300">Nueva factura</span>
              </p>
            </div>
          ) : (
            <>
              <div className="space-y-2 p-3 md:hidden">
                {paginated.map((g) => (
                  <button
                    type="button"
                    key={g.supplierId || '__none__'}
                    className="w-full rounded-xl border border-zinc-300 bg-zinc-50/50 p-4 text-left transition-colors hover:bg-zinc-100/80 dark:border-zinc-800 dark:bg-zinc-950/30 dark:hover:bg-zinc-800/40"
                    onClick={() => openSupplier(g)}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-1 items-start gap-2.5">
                        <UserAvatar
                          name={g.supplierName}
                          seed={g.supplierId || `sin-proveedor:${g.supplierName}`}
                          size="xs"
                          className="shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-zinc-900 dark:text-zinc-100">
                            {g.supplierName}
                          </span>
                          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                            {g.invoiceCount} factura{g.invoiceCount !== 1 ? 's' : ''}
                          </p>
                        </div>
                      </div>
                      <Badge
                        variant="outline"
                        className={cn(
                          'shrink-0 border px-2 py-0.5 text-sm font-normal',
                          getStatusBadgeClass(g.status)
                        )}
                      >
                        <span className="flex items-center gap-1">
                          {getStatusIcon(g.status)}
                          {getStatusLabel(g.status)}
                        </span>
                      </Badge>
                    </div>
                    <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-zinc-300 pt-3 text-left dark:border-zinc-800">
                      <div>
                        <dt className="text-sm font-medium text-zinc-500">Total</dt>
                        <dd className="mt-0.5 text-base tabular-nums text-zinc-800 dark:text-zinc-200">
                          {formatCurrency(g.totalAmount)}
                        </dd>
                      </div>
                      <div className="text-right">
                        <dt className="text-sm font-medium text-zinc-500">Pendiente</dt>
                        <dd
                          className={cn(
                            'mt-0.5 text-sm tabular-nums font-medium',
                            g.pendingAmount > 0 ? 'text-zinc-900 dark:text-zinc-50' : 'text-zinc-500 dark:text-zinc-400'
                          )}
                        >
                          {formatCurrency(g.pendingAmount)}
                        </dd>
                      </div>
                    </dl>
                  </button>
                ))}
              </div>

              <div className="hidden md:block">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] border-collapse text-base">
                    <thead>
                      <tr className="border-b border-zinc-300 dark:border-zinc-800">
                        <th className="whitespace-nowrap px-4 py-3 text-left text-sm font-medium text-zinc-500 dark:text-zinc-500">
                          Proveedor
                        </th>
                        <th className="whitespace-nowrap px-4 py-3 text-right text-sm font-medium text-zinc-500 dark:text-zinc-500">
                          Facturas
                        </th>
                        <th className="whitespace-nowrap px-4 py-3 text-right text-sm font-medium text-zinc-500 dark:text-zinc-500">
                          Total
                        </th>
                        <th className="whitespace-nowrap px-4 py-3 text-right text-sm font-medium text-zinc-500 dark:text-zinc-500">
                          Pagado
                        </th>
                        <th className="whitespace-nowrap px-4 py-3 text-right text-sm font-medium text-zinc-500 dark:text-zinc-500">
                          Pendiente
                        </th>
                        <th className="whitespace-nowrap px-4 py-3 text-center text-sm font-medium text-zinc-500 dark:text-zinc-500">
                          Estado
                        </th>
                        <th className="w-12 bg-zinc-50/80 px-2 py-3 dark:bg-zinc-900/50" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-300 dark:divide-zinc-800/80">
                      {paginated.map((g) => (
                        <tr
                          key={g.supplierId || '__none__'}
                          className="cursor-pointer transition-colors hover:bg-zinc-50/90 dark:hover:bg-zinc-800/25"
                          onClick={() => openSupplier(g)}
                        >
                          <td className="max-w-[16rem] px-4 py-3 font-medium text-zinc-900 dark:text-zinc-100">
                            <div className="flex min-w-0 items-center gap-2">
                              <UserAvatar
                                name={g.supplierName}
                                seed={g.supplierId || `sin-proveedor:${g.supplierName}`}
                                size="xs"
                                className="shrink-0"
                              />
                              <span className="line-clamp-2 min-w-0" title={g.supplierName}>
                                {g.supplierName}
                              </span>
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-zinc-700 dark:text-zinc-300">
                            {g.invoiceCount}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-zinc-800 dark:text-zinc-200">
                            {formatCurrency(g.totalAmount)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-zinc-700 dark:text-zinc-300">
                            {formatCurrency(g.paidAmount)}
                          </td>
                          <td
                            className={cn(
                              'whitespace-nowrap px-4 py-3 text-right tabular-nums',
                              g.pendingAmount > 0
                                ? 'font-medium text-zinc-900 dark:text-zinc-50'
                                : 'text-zinc-500 dark:text-zinc-500'
                            )}
                          >
                            {formatCurrency(g.pendingAmount)}
                          </td>
                          <td className="px-4 py-3 text-center">
                            <Badge
                              variant="outline"
                              className={cn(
                                'inline-flex border px-2 py-0.5 text-sm font-normal',
                                getStatusBadgeClass(g.status)
                              )}
                            >
                              <span className="flex items-center justify-center gap-1">
                                {getStatusIcon(g.status)}
                                {getStatusLabel(g.status)}
                              </span>
                            </Badge>
                          </td>
                          <td className="px-1 py-2" onClick={(e) => e.stopPropagation()}>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-9 w-9 p-0 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                              onClick={() => openSupplier(g)}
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
                <div className="flex items-center justify-center gap-3 border-t border-zinc-300 py-4 dark:border-zinc-800">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentPage <= 1}
                    onClick={() => goToPage(currentPage - 1)}
                    className="border-zinc-300 dark:border-zinc-600"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="min-w-[4rem] text-center text-sm tabular-nums text-zinc-600 dark:text-zinc-400">
                    {currentPage} / {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentPage >= totalPages}
                    onClick={() => goToPage(currentPage + 1)}
                    className="border-zinc-300 dark:border-zinc-600"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
