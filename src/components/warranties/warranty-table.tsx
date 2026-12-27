'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import {
  Plus,
  Search,
  Eye,
  CheckCircle,
  XCircle,
  Trash2,
  Clock,
  AlertTriangle,
  Shield,
  RefreshCcw
} from 'lucide-react'
import { Warranty } from '@/types'
import { StoreBadge } from '@/components/ui/store-badge'
import { cardShell } from '@/lib/card-shell'

interface WarrantyTableProps {
  warranties: Warranty[]
  loading: boolean
  onCreate: () => void
  onView: (warranty: Warranty) => void
  onEdit: (warranty: Warranty) => void
  onStatusChange: (warrantyId: string, newStatus: string, notes?: string) => void
  onSearch: (searchTerm: string) => void
  onRefresh?: () => void
}

/** Badges neutros; «Completado» con verde muy sutil */
function getStatusBadgeClass(status: string) {
  switch (status) {
    case 'pending':
      return 'border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800/60 dark:text-zinc-200'
    case 'in_progress':
      return 'border-zinc-300 bg-zinc-100/90 text-zinc-800 dark:border-zinc-500 dark:bg-zinc-800 dark:text-zinc-100'
    case 'completed':
      return 'border-emerald-500/20 bg-emerald-500/[0.06] text-emerald-900 dark:border-emerald-500/25 dark:bg-emerald-950/40 dark:text-emerald-300/90'
    case 'rejected':
      return 'border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900/50 dark:text-zinc-400'
    case 'discarded':
      return 'border-zinc-200/80 bg-zinc-50 text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900/50 dark:text-zinc-500'
    default:
      return 'border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-600 dark:bg-zinc-800/60 dark:text-zinc-300'
  }
}

function formatDate(dateString: string) {
  return new Date(dateString).toLocaleDateString('es-CO', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  })
}

export function WarrantyTable({
  warranties,
  loading,
  onCreate,
  onView,
  onEdit,
  onStatusChange,
  onSearch,
  onRefresh
}: WarrantyTableProps) {
  const [searchTerm, setSearchTerm] = useState('')

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'pending':
        return 'Pendiente'
      case 'in_progress':
        return 'En proceso'
      case 'completed':
        return 'Completado'
      case 'rejected':
        return 'Rechazado'
      case 'discarded':
        return 'Descartado'
      default:
        return status
    }
  }

  const getStatusIcon = (status: string) => {
    const cls = 'h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400'
    switch (status) {
      case 'pending':
        return <Clock className={cls} />
      case 'in_progress':
        return <AlertTriangle className={cls} />
      case 'completed':
        return <CheckCircle className={cls} />
      case 'rejected':
        return <XCircle className={cls} />
      case 'discarded':
        return <Trash2 className={cls} />
      default:
        return <Shield className={cls} />
    }
  }

  const handleSearch = (value: string) => {
    setSearchTerm(value)
    onSearch(value)
  }

  return (
    <div className="space-y-4 md:space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
              Garantías
            </h1>
            <StoreBadge />
          </div>
          <p className="mt-1 text-base text-zinc-500 dark:text-zinc-400">Productos devueltos y cambios</p>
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
          <Button onClick={onCreate} size="sm" className="h-11 flex-1 text-base sm:flex-none">
            <Plus className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">Nueva garantía</span>
            <span className="sm:hidden">Nueva</span>
          </Button>
        
        </div>
      </header>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            placeholder="Buscar garantía..."
            value={searchTerm}
            onChange={(e) => handleSearch(e.target.value)}
            className="h-11 w-full pl-10 pr-3 placeholder:text-zinc-500 rounded-xl border border-zinc-300 bg-white text-base text-zinc-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 dark:border-zinc-700 dark:bg-zinc-900/60 dark:text-zinc-100"
          />
        </div>
      </div>

      <Card className={`overflow-hidden ${cardShell}`}>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-3 py-16">
              <div className="h-10 w-10 animate-spin rounded-full border-2 border-zinc-200 border-t-zinc-600 dark:border-zinc-700 dark:border-t-zinc-300" />
              <p className="text-sm text-zinc-500 dark:text-zinc-400">Cargando garantías…</p>
            </div>
          ) : warranties.length === 0 ? (
            <div className="py-16 text-center">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-dashed border-zinc-300 dark:border-zinc-600">
                <Shield className="h-5 w-5 text-zinc-400" strokeWidth={1.5} />
              </div>
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">No hay garantías</h3>
              <p className="mx-auto mt-1 max-w-sm text-sm text-zinc-500 dark:text-zinc-400">
                Crea la primera con <span className="font-medium text-zinc-700 dark:text-zinc-300">Nueva garantía</span>
              </p>
            </div>
          ) : (
            <>
              <div className="space-y-2 p-3 md:hidden">
                {warranties.map((warranty, index) => (
                  <button
                    type="button"
                    key={warranty.id}
                    className="w-full rounded-xl border border-zinc-200/90 bg-zinc-50/50 p-4 text-left transition-colors hover:bg-zinc-100/80 dark:border-zinc-800 dark:bg-zinc-950/30 dark:hover:bg-zinc-800/40"
                    onClick={() => onView(warranty)}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm text-zinc-500 dark:text-zinc-400">
                            #{warranty.id.slice(-6)}
                          </span>
                          <span className="text-sm text-zinc-400">· #{index + 1}</span>
                        </div>
                        <p className="mt-1 truncate font-medium text-zinc-900 dark:text-zinc-50">
                          {warranty.clientName}
                        </p>
                        <p className="truncate text-sm text-zinc-500 dark:text-zinc-400">
                          {warranty.productReceivedName}
                        </p>
                      </div>
                      <Badge
                        variant="outline"
                        className={`shrink-0 border px-2 py-0.5 text-xs font-normal ${getStatusBadgeClass(warranty.status)}`}
                      >
                        <span className="flex items-center gap-1">
                          {getStatusIcon(warranty.status)}
                          {getStatusLabel(warranty.status)}
                        </span>
                      </Badge>
                    </div>
                    <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-zinc-200/80 pt-3 text-left dark:border-zinc-800">
                      <div>
                        <dt className="text-sm font-medium text-zinc-500">Fecha</dt>
                        <dd className="mt-0.5 text-base tabular-nums text-zinc-800 dark:text-zinc-200">
                          {formatDate(warranty.createdAt)}
                        </dd>
                      </div>
                      <div className="text-right">
                        <dt className="text-sm font-medium text-zinc-500">Motivo</dt>
                        <dd className="mt-0.5 truncate text-base text-zinc-700 dark:text-zinc-300">{warranty.reason}</dd>
                      </div>
                    </dl>
                  </button>
                ))}
              </div>

              <div className="hidden md:block">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] border-collapse text-base">
                    <thead>
                      <tr className="border-b border-zinc-200 dark:border-zinc-800">
                        <th className="whitespace-nowrap px-4 py-3 text-left text-sm font-medium text-zinc-500 dark:text-zinc-500">
                          ID
                        </th>
                        <th className="whitespace-nowrap px-4 py-3 text-left text-sm font-medium text-zinc-500 dark:text-zinc-500">
                          Cliente
                        </th>
                        <th className="whitespace-nowrap px-4 py-3 text-left text-sm font-medium text-zinc-500 dark:text-zinc-500">
                          Producto
                        </th>
                        <th className="whitespace-nowrap px-4 py-3 text-left text-sm font-medium text-zinc-500 dark:text-zinc-500">
                          Motivo
                        </th>
                        <th className="whitespace-nowrap px-4 py-3 text-center text-sm font-medium text-zinc-500 dark:text-zinc-500">
                          Estado
                        </th>
                        <th className="whitespace-nowrap px-4 py-3 text-left text-sm font-medium text-zinc-500 dark:text-zinc-500">
                          Fecha
                        </th>
                        <th className="w-12 bg-zinc-50/80 px-2 py-3 dark:bg-zinc-900/50" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                      {warranties.map((warranty) => (
                        <tr
                          key={warranty.id}
                          className="cursor-pointer transition-colors hover:bg-zinc-50/90 dark:hover:bg-zinc-800/25"
                          onClick={() => onView(warranty)}
                        >
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-sm text-zinc-600 dark:text-zinc-400">
                            #{warranty.id.slice(-6)}
                          </td>
                          <td className="max-w-[10rem] truncate px-4 py-3 font-medium text-zinc-900 dark:text-zinc-100">
                            {warranty.clientName}
                          </td>
                          <td className="max-w-[14rem] px-4 py-3 text-zinc-700 dark:text-zinc-300">
                            <span className="line-clamp-2" title={warranty.productReceivedName}>
                              {warranty.productReceivedName}
                            </span>
                          </td>
                          <td className="max-w-[12rem] px-4 py-3 text-zinc-600 dark:text-zinc-400">
                            <span className="line-clamp-2" title={warranty.reason}>
                              {warranty.reason}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-center">
                            <Badge
                              variant="outline"
                              className={`inline-flex border px-2 py-0.5 text-xs font-normal ${getStatusBadgeClass(warranty.status)}`}
                            >
                              <span className="flex items-center justify-center gap-1">
                                {getStatusIcon(warranty.status)}
                                {getStatusLabel(warranty.status)}
                              </span>
                            </Badge>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 tabular-nums text-zinc-600 dark:text-zinc-400">
                            {formatDate(warranty.createdAt)}
                          </td>
                          <td className="px-1 py-2" onClick={(e) => e.stopPropagation()}>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-9 w-9 p-0 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                              onClick={() => onView(warranty)}
                              title="Ver detalles"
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
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
