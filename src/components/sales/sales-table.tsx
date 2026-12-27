'use client'

import { useState, useEffect, useRef } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Search, Plus, Receipt, Printer, RefreshCcw, ChevronLeft, ChevronRight, Banknote, CreditCard, ArrowLeftRight, ShieldCheck, Layers, Truck } from 'lucide-react'
import { Sale, Credit, StoreStockTransfer } from '@/types'
import { StoreBadge } from '@/components/ui/store-badge'
import { usePermissions } from '@/hooks/usePermissions'
import { CreditsService } from '@/lib/credits-service'
import { StoreStockTransferService } from '@/lib/store-stock-transfer-service'
import { cn } from '@/lib/utils'
import { SALES_PAGE_SIZE, SalesService } from '@/lib/sales-service'
import { cardShell } from '@/lib/card-shell'

interface SalesTableProps {
  sales: Sale[]
  loading: boolean
  currentPage: number
  totalSales: number
  hasMore: boolean
  onEdit: (sale: Sale) => void
  onDelete: (sale: Sale) => void
  onView: (sale: Sale) => void
  onCreate: () => void
  onPrint: (sale: Sale) => void
  onPageChange: (page: number) => void
  onSearch: (searchTerm: string) => Promise<Sale[]>
  onRefresh?: () => void
  paymentFilter: 'all' | 'cash' | 'credit'
  onPaymentFilterChange: (filter: 'all' | 'cash' | 'credit') => void
}

export function SalesTable({ 
  sales, 
  loading,
  currentPage,
  totalSales,
  hasMore,
  onEdit, 
  onDelete, 
  onView, 
  onCreate, 
  onPrint,
  onPageChange,
  onSearch,
  onRefresh,
  paymentFilter: methodFilter,
  onPaymentFilterChange: setMethodFilter
}: SalesTableProps) {
  const { canCreate, currentUser } = usePermissions()
  const canCreateSales = canCreate('sales')
  const roleNorm = (currentUser?.role ?? '').toLowerCase().trim()
  const isVendedorRole = roleNorm === 'vendedor' || roleNorm === 'vendedora'
  
  const [searchTerm, setSearchTerm] = useState('')
  const [filterStatus, setFilterStatus] = useState('all')
  const [searchResults, setSearchResults] = useState<Sale[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [credits, setCredits] = useState<Record<string, Credit>>({})
  const [transfers, setTransfers] = useState<Record<string, StoreStockTransfer>>({})
  // Totales de cabecera (ventas del día y saldo por cobrar de la tienda): solo administradores.
  const canSeeTotals = roleNorm.includes('admin')
  const storeId = currentUser?.storeId
  const [kpis, setKpis] = useState<{ today: number | null; todayCount: number | null; receivable: number | null } | null>(null)
  const [kpiRefresh, setKpiRefresh] = useState(0)
  const kpiLoad = useRef<{ key: string; newestAt: number; request: number }>({ key: '', newestAt: 0, request: 0 })
  const newestSaleAt = sales.reduce((max, sale) => Math.max(max, new Date(sale.createdAt).getTime() || 0), 0)

  // Se consultan al entrar, al pulsar Actualizar o cuando aparece una venta más nueva; no al filtrar ni paginar.
  useEffect(() => {
    if (!canSeeTotals) return
    const last = kpiLoad.current
    const key = `${storeId ?? ''}|${kpiRefresh}`
    if (last.key === key && newestSaleAt <= last.newestAt) return
    const request = last.request + 1
    const sameStore = last.key.startsWith(`${storeId ?? ''}|`)
    kpiLoad.current = { key, newestAt: sameStore ? Math.max(last.newestAt, newestSaleAt) : newestSaleAt, request }

    Promise.allSettled([
      SalesService.getTodaySummary(),
      CreditsService.getCreditsSummary({ throwOnError: true })
    ]).then(([day, credits]) => {
      if (kpiLoad.current.request !== request) return
      setKpis({
        today: day.status === 'fulfilled' ? day.value.total : null,
        todayCount: day.status === 'fulfilled' ? day.value.count : null,
        receivable: credits.status === 'fulfilled' ? credits.value.totalDebt : null
      })
    })
  }, [canSeeTotals, storeId, kpiRefresh, newestSaleAt])

  // Cargar créditos para ventas de tipo crédito (por sale_id)
  useEffect(() => {
    const loadCredits = async () => {
      const creditSales = sales.filter(sale => sale.paymentMethod === 'credit')
      const creditsToLoad: Record<string, Credit> = {}
      
      await Promise.all(
        creditSales.map(async (sale) => {
          if (!credits[sale.id]) {
            try {
              const credit = await CreditsService.resolveCreditForSale(sale)
              if (credit) {
                creditsToLoad[sale.id] = credit
              }
            } catch (error) {
              // Error silencioso
            }
          }
        })
      )
      
      if (Object.keys(creditsToLoad).length > 0) {
        setCredits(prev => ({ ...prev, ...creditsToLoad }))
      }
    }
    
    if (sales.length > 0) {
      loadCredits()
    }
  }, [sales])

  // Cargar transferencias para ventas de la tienda principal que puedan ser de transferencia entre tiendas
  useEffect(() => {
    const loadTransfers = async () => {
      // Solo buscar transferencias para ventas de la tienda principal
      // La transferencia se identifica por tener un registro asociado, no por método de pago
      const MAIN_STORE_ID = '00000000-0000-0000-0000-000000000001'
      const mainStoreSales = sales.filter(sale => sale.storeId === MAIN_STORE_ID)
      const transfersToLoad: Record<string, StoreStockTransfer> = {}
      
      await Promise.all(
        mainStoreSales.map(async (sale) => {
          if (!transfers[sale.id]) {
            try {
              const transfer = await StoreStockTransferService.getTransferBySaleId(sale.id)
              if (transfer) {
                transfersToLoad[sale.id] = transfer
              }
            } catch (error) {
              // Error silencioso
            }
          }
        })
      )
      
      if (Object.keys(transfersToLoad).length > 0) {
        setTransfers(prev => ({ ...prev, ...transfersToLoad }))
      }
    }
    
    if (sales.length > 0) {
      loadTransfers()
    }
  }, [sales])

  // Función helper para generar ID del crédito
  const getCreditId = (credit: Credit): string => {
    const clientInitials = credit.clientName
      .split(' ')
      .map(word => word.charAt(0).toUpperCase())
      .join('')
      .substring(0, 2)
      .padEnd(2, 'X')
    
    const creditSuffix = credit.id.substring(credit.id.length - 6).toLowerCase()
    return `${clientInitials}${creditSuffix}`
  }

  // Función helper para generar ID de la transferencia
  const getTransferId = (transfer: StoreStockTransfer): string => {
    if (transfer.transferNumber) {
      return transfer.transferNumber.replace('TRF-', '')
    }
    // Si no hay transferNumber, usar las últimas 8 letras del ID
    return transfer.id.substring(transfer.id.length - 8).toUpperCase()
  }

  // Verificar si una venta es de traslado de stock entre tiendas
  // Solo es true si hay una transferencia de stock asociada cargada
  const isStoreTransferSale = (sale: Sale): boolean => {
    return !!transfers[sale.id]
  }

  /** Tipo visual: traslado entre tiendas vs método de pago. */
  const getSaleDisplayMethod = (sale: Sale): string => {
    if (isStoreTransferSale(sale)) return 'store_transfer'
    return sale.paymentMethod
  }

  // Efecto para manejar la búsqueda
  useEffect(() => {
    const handleSearch = async () => {
      if (searchTerm.trim()) {
        setIsSearching(true)
        try {
          const results = await onSearch(searchTerm)
          setSearchResults(results)
        } catch (error) {
      // Error silencioso en producción
          setSearchResults([])
        } finally {
          setIsSearching(false)
        }
      } else {
        setSearchResults([])
      }
    }

    // Debounce la búsqueda para evitar muchas llamadas
    const timeoutId = setTimeout(handleSearch, 300)
    return () => clearTimeout(timeoutId)
  }, [searchTerm, onSearch])

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: 'COP',
      minimumFractionDigits: 0
    }).format(amount)
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('es-CO', {
      timeZone: 'America/Bogota',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    })
  }

  const formatDateTime = (dateString: string) => {
    const date = new Date(dateString)
    const dateStr = date.toLocaleDateString('es-CO', {
      timeZone: 'America/Bogota',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    })
    const timeStr = date.toLocaleTimeString('es-CO', {
      timeZone: 'America/Bogota',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    })
    return { date: dateStr, time: timeStr }
  }

  const generateInvoiceNumber = (sale: Sale) => {
    // Usar el invoiceNumber de la base de datos si existe
    if (sale.invoiceNumber) {
      return sale.invoiceNumber
    }
    // Fallback: usar los últimos 4 caracteres del ID como último recurso
    return `#FV${sale.id.slice(-4)}`
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'bg-green-100 text-green-800 hover:bg-green-200 hover:text-green-900 dark:bg-green-900/20 dark:text-green-400 dark:hover:bg-green-900/30 dark:hover:text-green-300'
      case 'pending':
        return 'bg-yellow-100 text-yellow-800 hover:bg-yellow-200 hover:text-yellow-900 dark:bg-yellow-900/20 dark:text-yellow-400 dark:hover:bg-yellow-900/30 dark:hover:text-yellow-300'
      case 'cancelled':
        return 'bg-red-100 text-red-800 hover:bg-red-200 hover:text-red-900 dark:bg-red-900/20 dark:text-red-400 dark:hover:bg-red-900/30 dark:hover:text-red-300'
      case 'draft':
        return 'bg-purple-100 text-purple-800 hover:bg-purple-200 hover:text-purple-900 dark:bg-purple-900/20 dark:text-purple-400 dark:hover:bg-purple-900/30 dark:hover:text-purple-300'
      default:
        return 'bg-gray-100 text-gray-800 hover:bg-gray-200 hover:text-gray-900 dark:bg-neutral-800 dark:text-gray-300 dark:hover:bg-neutral-700 dark:hover:text-gray-200'
    }
  }

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'completed':
        return 'Completada'
      case 'pending':
        return 'Pendiente'
      case 'cancelled':
        return 'Anulada'
      case 'draft':
        return 'Borrador'
      default:
        return status
    }
  }

  // Obtener el estado real de la venta (usar estado del crédito si es venta a crédito)
  const getEffectiveStatus = (sale: Sale): string => {
    // Si la venta está cancelada, siempre mostrar como cancelada (sin importar el estado del crédito)
    if (sale.status === 'cancelled') {
      return 'cancelled'
    }
    // Si es una venta a crédito y tiene estado de crédito, usar ese estado
    if (sale.paymentMethod === 'credit' && sale.creditStatus) {
      return sale.creditStatus
    }
    // Si es una venta a crédito completada pero no tiene crédito asociado, considerar como pendiente
    if (sale.paymentMethod === 'credit' && sale.status === 'completed' && !sale.creditStatus) {
      return 'pending'
    }
    return sale.status
  }

  // Obtener el label del estado real
  const getEffectiveStatusLabel = (sale: Sale): string => {
    const effectiveStatus = getEffectiveStatus(sale)
    if (sale.paymentMethod === 'credit' && (effectiveStatus === 'pending' || effectiveStatus === 'partial')) {
      return 'Pendiente'
    }
    if (sale.paymentMethod === 'credit' && effectiveStatus === 'completed') {
      return 'Completada'
    }
    if (sale.paymentMethod === 'credit' && effectiveStatus === 'overdue') {
      return 'Vencida'
    }
    return getStatusLabel(effectiveStatus)
  }

  // Obtener el color del estado real
  const getEffectiveStatusColor = (sale: Sale): string => {
    const effectiveStatus = getEffectiveStatus(sale)
    if (sale.paymentMethod === 'credit' && (effectiveStatus === 'pending' || effectiveStatus === 'partial')) {
      return 'bg-yellow-100 text-yellow-800 hover:bg-yellow-200 hover:text-yellow-900 dark:bg-yellow-900/20 dark:text-yellow-400 dark:hover:bg-yellow-900/30 dark:hover:text-yellow-300'
    }
    if (sale.paymentMethod === 'credit' && effectiveStatus === 'overdue') {
      return 'bg-red-100 text-red-800 hover:bg-red-200 hover:text-red-900 dark:bg-red-900/20 dark:text-red-400 dark:hover:bg-red-900/30 dark:hover:text-red-300'
    }
    return getStatusColor(effectiveStatus)
  }

  const getPaymentMethodColor = (method: string) => {
    switch (method) {
      case 'cash':
        return 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200 hover:text-emerald-900 dark:bg-emerald-900/25 dark:text-emerald-300 dark:hover:bg-emerald-900/40'
      case 'credit':
        return 'bg-amber-100 text-amber-800 hover:bg-amber-200 hover:text-amber-900 dark:bg-amber-900/25 dark:text-amber-300 dark:hover:bg-amber-900/40'
      case 'transfer':
        return 'bg-sky-100 text-sky-800 hover:bg-sky-200 hover:text-sky-900 dark:bg-sky-900/25 dark:text-sky-300 dark:hover:bg-sky-900/40'
      case 'store_transfer':
        return 'bg-orange-100 text-orange-800 hover:bg-orange-200 hover:text-orange-900 dark:bg-orange-900/25 dark:text-orange-300 dark:hover:bg-orange-900/40'
      case 'warranty':
        return 'bg-violet-100 text-violet-800 hover:bg-violet-200 hover:text-violet-900 dark:bg-violet-900/25 dark:text-violet-300 dark:hover:bg-violet-900/40'
      case 'mixed':
        return 'bg-fuchsia-100 text-fuchsia-800 hover:bg-fuchsia-200 hover:text-fuchsia-900 dark:bg-fuchsia-900/25 dark:text-fuchsia-300 dark:hover:bg-fuchsia-900/40'
      default:
        return 'bg-zinc-100 text-zinc-800 hover:bg-zinc-200 hover:text-zinc-900 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
    }
  }

  const getPaymentMethodLabel = (method: string) => {
    switch (method) {
      case 'cash':
        return 'Efectivo/Contado'
      case 'credit':
        return 'Crédito'
      case 'transfer':
        return 'Transferencia'
      case 'store_transfer':
        return 'Traslado'
      case 'warranty':
        return 'Garantía'
      case 'mixed':
        return 'Mixto'
      default:
        return method
    }
  }

  const getPaymentMethodIcon = (method: string, className = 'h-3.5 w-3.5 shrink-0') => {
    switch (method) {
      case 'cash':
        return <Banknote className={className} strokeWidth={1.75} aria-hidden />
      case 'credit':
        return <CreditCard className={className} strokeWidth={1.75} aria-hidden />
      case 'transfer':
        return <ArrowLeftRight className={className} strokeWidth={1.75} aria-hidden />
      case 'store_transfer':
        return <Truck className={className} strokeWidth={1.75} aria-hidden />
      case 'warranty':
        return <ShieldCheck className={className} strokeWidth={1.75} aria-hidden />
      case 'mixed':
        return <Layers className={className} strokeWidth={1.75} aria-hidden />
      default:
        return <Receipt className={className} strokeWidth={1.75} aria-hidden />
    }
  }

  const statuses = ['all', 'completed', 'pending', 'cancelled']

  // Usar resultados de búsqueda si hay un término de búsqueda, sino usar todas las ventas
  // Pero si está buscando, no mostrar nada hasta que termine la búsqueda
  const salesToShow = searchTerm.trim() ? (isSearching ? [] : searchResults) : sales
  
  // Eliminar duplicados por ID antes de filtrar
  const uniqueSales = salesToShow.filter((sale, index, self) => 
    index === self.findIndex((s) => s.id === sale.id)
  )
  
  const filteredSales = uniqueSales.filter(sale => {
    if (methodFilter === 'credit' && sale.paymentMethod !== 'credit') return false
    if (methodFilter === 'cash' && sale.paymentMethod === 'credit') return false
    if (filterStatus === 'all') return true
    const effective = getEffectiveStatus(sale)
    if (filterStatus === 'pending') {
      return (
        effective === 'pending' ||
        effective === 'partial' ||
        effective === 'overdue' ||
        sale.status === 'draft' ||
        sale.status === 'pending'
      )
    }
    if (filterStatus === 'cancelled') {
      return sale.status === 'cancelled' || effective === 'cancelled'
    }
    if (filterStatus === 'completed') {
      return effective === 'completed' && sale.status !== 'cancelled'
    }
    return sale.status === filterStatus
  })

  const emptyTitle = (() => {
    if (searchTerm.trim()) return 'No se encontraron ventas'
    if (filterStatus === 'pending') return 'No hay ventas pendientes en esta página'
    if (filterStatus === 'completed') return 'No hay ventas completadas en esta página'
    if (filterStatus === 'cancelled') return 'No hay ventas anuladas en esta página'
    return 'No hay ventas registradas'
  })()

  const emptySubtitle = (() => {
    if (searchTerm.trim()) return 'Intenta con otros criterios de búsqueda'
    if (filterStatus !== 'all') return 'Cambia de página o vuelve a “Todos los estados”'
    return 'Comienza creando una nueva venta'
  })()


  return (
    <div className="space-y-4 md:space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
              Ventas
            </h1>
            <StoreBadge />
          </div>
          <p className="mt-1 text-base text-zinc-500 dark:text-zinc-400 first-letter:uppercase">
            {new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', month: 'long', year: 'numeric' }).format(new Date())}
          </p>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          {onRefresh && (
            <Button
              onClick={() => {
                onRefresh()
                setKpiRefresh(n => n + 1)
              }}
              variant="outline" size="sm" className="h-11 flex-1 text-base sm:flex-none">
              <RefreshCcw className="h-4 w-4 shrink-0" strokeWidth={1.5} />
              <span>Actualizar</span>
            </Button>
          )}
          {(canCreateSales || isVendedorRole) && (
            <Button onClick={onCreate} size="sm" className="h-11 flex-1 text-base sm:flex-none">
              <Plus className="h-4 w-4 shrink-0" strokeWidth={2} />
              <span className="hidden sm:inline">Nueva venta</span>
              <span className="sm:hidden">Nueva</span>
            </Button>
          )}
        </div>
      </header>

      {canSeeTotals && (
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {[
          { label: 'Ventas de hoy', value: kpis?.today != null ? formatCurrency(kpis.today) : '—', icon: Banknote, tone: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' },
          { label: 'Por cobrar', value: kpis?.receivable != null ? formatCurrency(kpis.receivable) : '—', icon: CreditCard, tone: 'bg-amber-500/10 text-amber-600 dark:text-amber-400' },
          { label: 'Facturas hoy', value: kpis?.todayCount != null ? String(kpis.todayCount) : '—', icon: Receipt, tone: 'bg-sky-500/10 text-sky-600 dark:text-sky-400' },
        ].map((kpi, i) => (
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
                {kpi.value}
              </p>
            </div>
          </div>
        ))}
      </div>
      )}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="flex shrink-0 items-center gap-1.5" role="group" aria-label="Filtrar por tipo de pago">
          {([
            ['all', 'Todas'],
            ['cash', 'Contado'],
            ['credit', 'Crédito'],
          ] as const).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setMethodFilter(value)}
              aria-pressed={methodFilter === value}
              className={cn(
                'h-10 rounded-full px-4 text-base font-medium transition-colors',
                methodFilter === value
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" strokeWidth={1.5} />
          <input
            type="text"
            placeholder={isSearching ? 'Buscando...' : 'Buscar factura o cliente'}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="h-11 w-full rounded-xl border border-zinc-300 bg-white pl-10 pr-10 text-base text-zinc-900 placeholder-zinc-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 dark:border-zinc-700 dark:bg-zinc-900/60 dark:text-zinc-100 dark:placeholder-zinc-500"
          />
          {isSearching && (
            <div className="absolute right-3 top-1/2 -translate-y-1/2">
              <div className="h-4 w-4 animate-spin rounded-full border-b-2 border-emerald-500"></div>
            </div>
          )}
        </div>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="h-11 w-full rounded-xl border border-zinc-300 bg-white px-3 text-base text-zinc-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 dark:border-zinc-700 dark:bg-zinc-900/60 dark:text-zinc-100 lg:w-auto lg:min-w-[180px]"
        >
          {statuses.map(status => (
            <option key={status} value={status}>
              {status === 'all' ? 'Todos los estados' :
               status === 'pending' ? 'Pendientes' :
               status === 'cancelled' ? 'Anuladas' :
               status === 'completed' ? 'Completadas' :
               getStatusLabel(status)}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <Card className={cn('overflow-hidden', cardShell)}>
        <CardContent className="p-0">
          {isSearching ? (
            <div className="text-center py-12">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-500 mx-auto mb-4"></div>
              <p className="text-gray-500 dark:text-gray-400">Buscando ventas...</p>
            </div>
          ) : filteredSales.length === 0 ? (
            <div className="text-center py-12">
              <Receipt className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">
                {emptyTitle}
              </h3>
              <p className="text-gray-500 dark:text-gray-400">
                {emptySubtitle}
              </p>
            </div>
          ) : (
            <>
              {/* Móvil y tablet: lista compacta; tabla ancha solo desde lg (evita paginación lejos del bottom nav) */}
              <div className="space-y-2 p-3 lg:hidden">
                {filteredSales.map(sale => {
                  const { date, time } = formatDateTime(sale.createdAt)
                  return (
                    <div
                      key={sale.id}
                      role="button"
                      tabIndex={0}
                      className="w-full cursor-pointer rounded-xl border border-zinc-200/90 bg-zinc-50/50 p-4 text-left transition-colors hover:bg-zinc-100/80 dark:border-zinc-800 dark:bg-zinc-950/30 dark:hover:bg-zinc-800/40"
                      onClick={() => onView(sale)}
                      onKeyDown={e => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          onView(sale)
                        }
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={cn(
                                'inline-flex h-6 w-6 items-center justify-center rounded-md',
                                getPaymentMethodColor(getSaleDisplayMethod(sale))
                              )}
                              title={getPaymentMethodLabel(getSaleDisplayMethod(sale))}
                            >
                              {getPaymentMethodIcon(getSaleDisplayMethod(sale), 'h-3.5 w-3.5')}
                            </span>
                            <span className="font-mono text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                              {generateInvoiceNumber(sale)}
                            </span>
                            {sale.paymentMethod === 'credit' && credits[sale.id] && (
                              <span className="text-xs font-mono text-zinc-500 dark:text-zinc-400">
                                Crédito #{getCreditId(credits[sale.id])}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 truncate font-medium text-zinc-900 dark:text-zinc-50">
                            {sale.clientName}
                          </p>
                          <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-zinc-200/80 pt-3 text-left dark:border-zinc-800">
                            <div>
                              <dt className="text-sm font-medium text-zinc-500">Total</dt>
                              <dd className="mt-0.5 text-sm tabular-nums text-zinc-800 dark:text-zinc-200">
                                {formatCurrency(sale.total)}
                              </dd>
                            </div>
                            <div className="text-right">
                              <dt className="text-sm font-medium text-zinc-500">Fecha</dt>
                              <dd className="mt-0.5 text-xs tabular-nums text-zinc-700 dark:text-zinc-300">
                                {date} {time}
                              </dd>
                            </div>
                          </dl>
                          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                            <Badge className={`${getPaymentMethodColor(getSaleDisplayMethod(sale))} inline-flex shrink-0 items-center gap-1`}>
                              {getPaymentMethodIcon(getSaleDisplayMethod(sale))}
                              {getPaymentMethodLabel(getSaleDisplayMethod(sale))}
                            </Badge>
                            {sale.orderSource === 'web' && (
                              <Badge className="shrink-0 border-sky-500/25 bg-sky-500/10 text-sky-800 dark:text-sky-300">
                                Web
                              </Badge>
                            )}
                            <Badge className={`${getEffectiveStatusColor(sale)} shrink-0`}>
                              {getEffectiveStatusLabel(sale)}
                            </Badge>
                          </div>
                        </div>
                        {sale.status !== 'cancelled' && (
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-9 w-9 shrink-0"
                            title="Imprimir"
                            onClick={e => {
                              e.stopPropagation()
                              onPrint(sale)
                            }}
                          >
                            <Printer className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>

              <div className="hidden lg:block">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[900px] table-fixed border-collapse text-base">
                    <colgroup>
                      <col className="w-[15%]" />
                      <col className="w-[22%]" />
                      <col className="w-[17%]" />
                      <col className="w-[14%]" />
                      <col className="w-[15%]" />
                      <col className="w-[12%]" />
                      <col className="w-[5%]" />
                    </colgroup>
                    <thead>
                      <tr className="border-b border-zinc-200 dark:border-zinc-800">
                        <th className="pl-6 px-4 py-3 text-left text-sm font-medium text-zinc-500 dark:text-zinc-400">Factura</th>
                        <th className="px-4 py-3 text-left text-sm font-medium text-zinc-500 dark:text-zinc-400">Cliente</th>
                        <th className="px-4 py-3 text-left text-sm font-medium text-zinc-500 dark:text-zinc-400">Método</th>
                        <th className="px-4 py-3 text-left text-sm font-medium text-zinc-500 dark:text-zinc-400">Fecha</th>
                        <th className="px-4 py-3 text-left text-sm font-medium text-zinc-500 dark:text-zinc-400">Estado</th>
                        <th className="px-4 py-3 text-right text-sm font-medium text-zinc-500 dark:text-zinc-400">Total</th>
                        <th className="px-2 py-3" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                      {filteredSales.map(sale => {
                        const { date, time } = formatDateTime(sale.createdAt)
                        const extra =
                          sale.paymentMethod === 'credit' && credits[sale.id]
                            ? `Crédito #${getCreditId(credits[sale.id])}`
                            : isStoreTransferSale(sale) && transfers[sale.id]
                              ? `TRF ${transfers[sale.id].transferNumber || `#${getTransferId(transfers[sale.id])}`}`
                              : null
                        return (
                          <tr
                            key={sale.id}
                            className="cursor-pointer transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/30"
                            onClick={() => onView(sale)}
                          >
                            <td className="whitespace-nowrap py-3 pl-6 pr-4 align-middle">
                              <div className="font-mono text-base font-semibold text-zinc-900 dark:text-zinc-50">
                                {generateInvoiceNumber(sale)}
                              </div>
                              {extra && <div className="text-sm text-zinc-500 dark:text-zinc-400">{extra}</div>}
                            </td>
                            <td className="px-4 py-3 align-middle">
                              <span className="line-clamp-2 text-base text-zinc-900 dark:text-zinc-100" title={sale.clientName}>
                                {sale.clientName}
                              </span>
                            </td>
                            <td className="px-4 py-3 align-middle">
                              <span className="inline-flex items-center gap-2 text-base text-zinc-700 dark:text-zinc-300">
                                {getPaymentMethodIcon(getSaleDisplayMethod(sale), 'h-4 w-4 shrink-0 text-zinc-500')}
                                {getPaymentMethodLabel(getSaleDisplayMethod(sale))}
                              </span>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 align-middle">
                              <div className="tabular-nums text-zinc-900 dark:text-zinc-100">{date}</div>
                              <div className="text-sm tabular-nums text-zinc-500 dark:text-zinc-400">{time}</div>
                            </td>
                            <td className="px-4 py-3 align-middle">
                              <Badge className={`${getEffectiveStatusColor(sale)} inline-flex w-fit items-center gap-1.5 px-3 py-1 text-sm font-medium`}>
                                <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
                                {getEffectiveStatusLabel(sale)}
                              </Badge>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right align-middle text-lg font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">
                              {formatCurrency(sale.total)}
                            </td>
                            <td className="px-1 py-2 text-center align-middle" onClick={e => e.stopPropagation()}>
                              {sale.status !== 'cancelled' && (
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  className="h-9 w-9 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                                  onClick={() => onPrint(sale)}
                                  title="Imprimir"
                                >
                                  <Printer className="h-4 w-4" />
                                </Button>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Paginación - solo mostrar si no hay búsqueda activa */}
              {!searchTerm.trim() && (
                <div className="flex items-center justify-center gap-1 px-4 py-3 border-t border-gray-200 dark:border-neutral-700">
                    <button
                      onClick={() => onPageChange(currentPage - 1)}
                      disabled={currentPage === 1 || loading}
                    className="h-7 w-7 flex items-center justify-center text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-700 rounded border border-gray-200 dark:border-neutral-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    
                  <div className="flex items-center gap-0.5">
                      {Array.from({ length: Math.ceil(totalSales / SALES_PAGE_SIZE) }, (_, i) => i + 1)
                        .filter(page => {
                          return page === 1 || 
                                 page === Math.ceil(totalSales / SALES_PAGE_SIZE) || 
                                 Math.abs(page - currentPage) <= 2
                        })
                        .map((page, index, array) => {
                          const showEllipsis = index > 0 && page - array[index - 1] > 1
                          
                          return (
                            <div key={page} className="flex items-center">
                              {showEllipsis && (
                              <span className="px-1 text-gray-400 text-xs">...</span>
                              )}
                              <button
                                onClick={() => onPageChange(page)}
                                disabled={loading}
                              className={`h-7 min-w-[28px] px-2 text-xs rounded border transition-colors ${
                                  page === currentPage 
                                  ? "bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-300 border-green-200 dark:border-green-800 font-medium" 
                                  : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-50 dark:hover:bg-gray-700 border-gray-100 dark:border-neutral-600"
                                }`}
                              >
                                {page}
                              </button>
                            </div>
                          )
                        })}
                    </div>
                    
                    <button
                      onClick={() => onPageChange(currentPage + 1)}
                      disabled={currentPage >= Math.ceil(totalSales / SALES_PAGE_SIZE) || loading}
                    className="h-7 w-7 flex items-center justify-center text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-700 rounded border border-gray-200 dark:border-neutral-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                    <ChevronRight className="h-3.5 w-3.5" />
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
