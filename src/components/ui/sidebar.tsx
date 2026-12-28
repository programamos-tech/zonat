'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import {
  BarChart3,
  Package,
  Users,
  Receipt,
  CreditCard,
  Shield,
  Activity,
  ShieldCheck,
  UserCircle,
  UserCog,
  Store,
  Warehouse,
  Truck,
  PackageCheck,
  ChevronDown,
  ChevronRight,
  FileText,
} from 'lucide-react'
import React, { useState, useEffect, useRef } from 'react'
import { Logo } from './logo'
import { usePermissions } from '@/hooks/usePermissions'
import { useAuth } from '@/contexts/auth-context'
import { canAccessAllStores, isMainStoreUser } from '@/lib/store-helper'
import { StoresService } from '@/lib/stores-service'
import { StoreStockTransferService } from '@/lib/store-stock-transfer-service'
import { APP_VERSION } from '@/config/app-meta'
import type { Store } from '@/types/store'
import { isNavItemActive, isNavGroupActive, NAV_GROUP_PREFIXES } from '@/lib/nav-active'

const navigation = [
  { name: 'Reportes', href: '/reportes', icon: BarChart3, module: 'dashboard' },
  { 
    name: 'Inventario', 
    href: '/inventory/products', 
    icon: Warehouse, 
    module: 'products',
    submenu: [
      { name: 'Productos', href: '/inventory/products', icon: Package, module: 'products' },
      { name: 'Traslados', href: '/inventory/transfers', icon: Truck, module: 'transfers' },
      { name: 'Recepciones', href: '/inventory/receptions', icon: PackageCheck, module: 'receptions' },
    ]
  },
  { 
    name: 'Comercial', 
    href: '/clients', 
    icon: Users, 
    module: 'clients',
    submenu: [
      { name: 'Clientes', href: '/clients', icon: Users, module: 'clients' },
      { name: 'Ventas', href: '/sales', icon: Receipt, module: 'sales' },
      { name: 'Créditos', href: '/payments', icon: CreditCard, module: 'payments' },
      { name: 'Proveedores', href: '/purchases/invoices', icon: FileText, module: 'supplier_invoices' },
      { name: 'Garantías', href: '/warranties', icon: ShieldCheck, module: 'warranties' },
    ]
  },
  { 
    name: 'Administración', 
    href: '/stores', 
    icon: Shield, 
    module: 'roles',
    submenu: [
      { name: 'Tiendas', href: '/stores', icon: Store, module: 'roles', requiresAllStoresAccess: true },
      { name: 'Roles', href: '/roles', icon: UserCog, module: 'roles' },
      { name: 'Historial', href: '/logs', icon: Activity, module: 'logs' },
    ]
  },
  { name: 'Perfil', href: '/profile', icon: UserCircle, module: 'dashboard' },
]

interface SidebarProps {
  className?: string
  onMobileMenuToggle?: (isOpen: boolean) => void
}

export function Sidebar({ className, onMobileMenuToggle }: SidebarProps) {
  const pathname = usePathname()
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const { canView } = usePermissions()
  const { user } = useAuth()
  const sidebarRef = useRef<HTMLDivElement>(null)
  const [currentStore, setCurrentStore] = useState<Store | null>(null)
  const [pendingReceptionsCount, setPendingReceptionsCount] = useState(0)
  // Inicializar con todos los menús expandidos por defecto
  const [expandedMenus, setExpandedMenus] = useState<Set<string>>(new Set(['Inventario', 'Comercial', 'Administración']))

  // Mantener expandidos los menús cuando estamos en alguna de sus rutas
  useEffect(() => {
    for (const group of Object.keys(NAV_GROUP_PREFIXES)) {
      if (isNavGroupActive(pathname, group)) {
        setExpandedMenus(prev => new Set([...prev, group]))
      }
    }
  }, [pathname])

  // Notificar al layout cuando cambie el estado del menú móvil
  useEffect(() => {
    onMobileMenuToggle?.(isMobileMenuOpen)
  }, [isMobileMenuOpen, onMobileMenuToggle])

  // Cargar información de la tienda del usuario
  useEffect(() => {
    const loadStoreInfo = async () => {
      if (user?.storeId) {
        try {
          const store = await StoresService.getStoreById(user.storeId)
          setCurrentStore(store)
        } catch (error) {
          console.error('Error loading store info:', error)
        }
      } else {
        // Si no tiene storeId, es de la tienda principal
        try {
          const mainStore = await StoresService.getMainStore()
          setCurrentStore(mainStore)
        } catch (error) {
          console.error('Error loading main store:', error)
        }
      }
    }

    if (user) {
      loadStoreInfo()
    }
  }, [user])

  // Contador de recepciones pendientes para badge en sidebar.
  useEffect(() => {
    let cancelled = false
    const MAIN_STORE_ID = '00000000-0000-0000-0000-000000000001'

    const loadPendingReceptionsCount = async () => {
      if (!user) {
        setPendingReceptionsCount(0)
        return
      }

      const storeId = isMainStoreUser(user) ? MAIN_STORE_ID : user.storeId
      if (!storeId) {
        setPendingReceptionsCount(0)
        return
      }

      try {
        const result = await StoreStockTransferService.getPendingTransfers(storeId, 1, 1)
        if (!cancelled) {
          setPendingReceptionsCount(result.total || 0)
        }
      } catch (error) {
        if (!cancelled) setPendingReceptionsCount(0)
      }
    }

    void loadPendingReceptionsCount()
    const interval = setInterval(() => {
      void loadPendingReceptionsCount()
    }, 30000)

    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [user?.id, user?.storeId, pathname])

  // Cerrar menú cuando se hace click fuera del sidebar
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (sidebarRef.current && !sidebarRef.current.contains(event.target as Node)) {
        setIsMobileMenuOpen(false)
      }
    }

    if (isMobileMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [isMobileMenuOpen])

  return (
    <>
      {/* Mobile/Tablet menu button - solo visible cuando el sidebar está cerrado */}
      {/* Hidden hamburger on mobile: usamos bottom nav */}

      {/* Mobile/Tablet overlay - removido para evitar pantalla negra */}

      {/* Sidebar */}
      <div 
        ref={sidebarRef}
        className={cn(
          'zonat-preserve-surface fixed inset-y-0 left-0 z-40 w-60 transform overflow-hidden border-r transition-all duration-300 ease-in-out xl:translate-x-0 border-zinc-800 bg-zinc-900',
          isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full',
          /* Cerrado en móvil/tablet: sin pointer-events para que WebKit no intercepte toques en la barra inferior (z-40 compartida con bottom nav). */
          !isMobileMenuOpen && 'max-xl:pointer-events-none max-xl:invisible',
          className
        )}
      >
        <div className="flex flex-col h-full">
          {/* Logo y tienda */}
          <Link href="/reportes" className="flex shrink-0 items-center gap-3 px-4 pb-3 pt-4 transition-opacity hover:opacity-80">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl">
              {currentStore?.logo ? (
                <img src={currentStore.logo} alt={currentStore.name} className="h-full w-full object-contain" />
              ) : (
                <Logo size="md" />
              )}
            </div>
            <div className="min-w-0">
              <p className="line-clamp-2 text-base font-semibold leading-tight tracking-tight text-zinc-50">
                {currentStore?.name ?? 'Zona T'}
              </p>
              <p className="mt-0.5 text-sm text-zinc-400">Gestión comercial</p>
            </div>
          </Link>

          {/* Navigation */}
          <nav className="scrollbar-hide flex-1 space-y-1 overflow-y-auto px-3 py-2">
            {navigation.map((item) => {
              // Solo mostrar el item si el usuario tiene permisos para verlo
              if (!canView(item.module)) return null
              
              // Para el módulo de Tiendas, siempre mostrarlo pero solo permitir acceso si es super admin
              const isStoresModule = item.href === '/stores'
              const canAccessStores = isStoresModule ? canAccessAllStores(user) : true
              
              // Si requiere acceso a todas las tiendas (y no es stores), verificar
              if (item.requiresAllStoresAccess && !isStoresModule && !canAccessAllStores(user)) return null
              
              // Verificar si tiene submenú
              const hasSubmenu = item.submenu && item.submenu.length > 0
              const isExpanded = expandedMenus.has(item.name)
              
              // Activo si la ruta del item o de algún subitem coincide
              const isSubmenuActive = !!(hasSubmenu && item.submenu?.some(subitem => isNavItemActive(pathname, subitem.href)))
              const isActive = isNavItemActive(pathname, item.href) || isSubmenuActive

              const rowActive = 'font-semibold bg-white/10 text-zinc-50'
              const rowInactive =
                'font-medium text-zinc-400 hover:bg-white/5 hover:text-zinc-100'

              const getIconColorForItem = (active: boolean) =>
                active
                  ? 'text-emerald-400'
                  : 'text-zinc-500 group-hover:text-zinc-300'

              const toggleSubmenu = (e: React.MouseEvent) => {
                e.preventDefault()
                e.stopPropagation()
                setExpandedMenus(prev => {
                  const newSet = new Set(prev)
                  if (newSet.has(item.name)) {
                    newSet.delete(item.name)
                  } else {
                    newSet.add(item.name)
                  }
                  return newSet
                })
              }
              
              return (
                <div key={item.name}>
                  {hasSubmenu ? (
                    <>
                      <button
                        onClick={toggleSubmenu}
                        aria-expanded={isExpanded}
                        className={cn(
                          'flex w-full items-center justify-between rounded-lg px-3 pb-1 pt-3 text-sm font-medium transition-colors hover:text-zinc-100',
                          isActive && !isExpanded ? 'text-zinc-50' : 'text-zinc-400'
                        )}
                      >
                        <span className="truncate">{item.name}</span>
                        {isExpanded ? (
                          <ChevronDown strokeWidth={1.5} className="h-4 w-4 shrink-0 text-zinc-500" />
                        ) : (
                          <ChevronRight strokeWidth={1.5} className="h-4 w-4 shrink-0 text-zinc-500" />
                        )}
                      </button>
                      {isExpanded && item.submenu && (
                        <div className="space-y-0.5">
                          {item.submenu.map((subitem) => {
                            if (!canView(subitem.module)) return null
                            
                            // Permitir "Traslados" en microtiendas a usuarios con acceso global (admin/superadmin).
                            // Solo usuarios sin acceso global quedan limitados a recepciones.
                            if (subitem.href === '/inventory/transfers' && !isMainStoreUser(user) && !canAccessAllStores(user)) return null
                            
                            // Verificar si requiere acceso a todas las tiendas (para el subitem de Tiendas)
                            if (subitem.requiresAllStoresAccess && !canAccessAllStores(user)) return null
                            
                            const isSubActive = isNavItemActive(pathname, subitem.href)

                            const getSubitemIconColor = () =>
                              isSubActive
                                ? 'text-emerald-400'
                                : 'text-zinc-500 group-hover:text-zinc-300'
                            
                            return (
                              <Link
                                key={subitem.name}
                                href={subitem.href}
                                onClick={() => setIsMobileMenuOpen(false)}
                                className={cn(
                                  'group flex items-center rounded-xl px-3 py-2 text-base transition-colors',
                                  isSubActive ? rowActive : rowInactive
                                )}
                              >
                                <subitem.icon
                                  strokeWidth={1.5}
                                  className={cn(
                                    'mr-3 h-5 w-5 shrink-0 transition-colors',
                                    getSubitemIconColor()
                                  )}
                                />
                                <span className="flex-1 truncate">{subitem.name}</span>
                                {subitem.href === '/inventory/receptions' && pendingReceptionsCount > 0 && (
                                  <span
                                    className="ml-2 inline-flex min-w-5 items-center justify-center rounded-full bg-orange-600 px-1.5 py-0.5 text-xs font-semibold leading-none text-white"
                                    title={`${pendingReceptionsCount} traslados pendientes por recibir`}
                                  >
                                    {pendingReceptionsCount > 99 ? '99+' : pendingReceptionsCount}
                                  </span>
                                )}
                              </Link>
                            )
                          })}
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      {isStoresModule && !canAccessStores ? (
                        <div
                          className={cn(
                            'group flex cursor-not-allowed items-center rounded-xl px-3 py-2 text-base font-medium opacity-50 transition-colors',
                            'text-zinc-500'
                          )}
                          title="Solo disponible para Super Administradores"
                        >
                          <item.icon strokeWidth={1.5} className="mr-3 h-5 w-5 shrink-0 text-zinc-400" />
                          <span className="flex-1 truncate">{item.name}</span>
                        </div>
                  ) : (
                    <Link
                      href={item.href}
                      onClick={() => setIsMobileMenuOpen(false)}
                      className={cn(
                        'group flex items-center rounded-xl px-3 py-2 text-base transition-colors',
                        isActive ? rowActive : rowInactive
                      )}
                    >
                      <item.icon
                        strokeWidth={1.5}
                        className={cn(
                          'mr-3 h-5 w-5 shrink-0 transition-colors',
                          getIconColorForItem(isActive)
                        )}
                      />
                      <span className="flex-1 truncate">{item.name}</span>
                    </Link>
                      )}
                    </>
                  )}
                </div>
              )
            })}
          </nav>

          <footer className="flex shrink-0 items-center justify-between px-6 py-4 text-xs text-zinc-500">
            <span>Powered by</span>
            {/* Letras blancas sin fondo: el menú es oscuro en los dos temas */}
            <span className="flex flex-col items-center gap-1">
              <img src="/berea.png" alt="Berea" width={320} height={70} className="h-4 w-auto opacity-70" />
              <span className="whitespace-nowrap text-[6px] uppercase leading-none text-zinc-400">Sistemas comerciales</span>
            </span>
            <span className="tabular-nums">v{APP_VERSION}</span>
          </footer>
        </div>
      </div>
    </>
  )
}
