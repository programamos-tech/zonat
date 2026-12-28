'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { LogOut, Monitor, Moon, Sun } from 'lucide-react'
import { ReportCard } from '@/components/reports/report-ui'
import { PayableLoading, mutedClass } from '@/components/supplier-invoices/payable-ui'
import { useTheme } from '@/components/theme-provider'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { UserAvatar } from '@/components/ui/user-avatar'
import { useAuth } from '@/contexts/auth-context'
import { useSalesPosPreference } from '@/hooks/use-sales-pos-preference'
import { bogotaDateLabel, isSameBogotaDay } from '@/lib/bogota-day'
import { cardShell } from '@/lib/card-shell'
import { creditStatusBadgeClass } from '@/lib/credit-status-ui'
import { MAIN_STORE_ID } from '@/lib/report-service'
import { StoresService } from '@/lib/stores-service'
import { MODULES, accessibleModules, normalizePermissions, roleLabel } from '@/lib/user-access'
import { cn } from '@/lib/utils'

const THEMES = [
  { value: 'light', label: 'Claro', icon: Sun },
  { value: 'dark', label: 'Oscuro', icon: Moon },
  { value: 'system', label: 'Automático', icon: Monitor },
] as const

const day = (date: string) => bogotaDateLabel(date, { day: 'numeric', month: 'long', year: 'numeric' })

export default function ProfilePage() {
  const { user, logout } = useAuth()
  const { theme, setTheme } = useTheme()
  const { posMode, setPosMode, ready: posReady } = useSalesPosPreference()
  const router = useRouter()
  /** undefined = cargando, null = no se pudo saber */
  const [storeName, setStoreName] = useState<string | null>()

  const storeId = user ? user.storeId || MAIN_STORE_ID : undefined
  useEffect(() => {
    if (!storeId) return
    let current = true
    StoresService.getStoreById(storeId).then((store) => current && setStoreName(store?.name ?? null))
    return () => {
      current = false
    }
  }, [storeId])

  // Sin permiso de por medio: cada quien puede ver su propio perfil
  if (!user) return <PayableLoading>Cargando perfil…</PayableLoading>

  const modules = accessibleModules({ role: user.role, permissions: normalizePermissions(user.permissions) })
  const lastLogin = user.lastLogin
    ? `${isSameBogotaDay(user.lastLogin) ? 'Hoy' : day(user.lastLogin)}, ${bogotaDateLabel(user.lastLogin, { hour: 'numeric', minute: '2-digit' })}`
    : '—'
  const facts: [string, string][] = [
    ['Correo', user.email],
    ['Tienda', storeName === undefined ? 'Cargando…' : (storeName ?? '—')],
    ['Inició sesión', lastLogin],
    ['Usuario desde', user.createdAt ? day(user.createdAt) : '—'],
  ]

  return (
    <div className="space-y-4 bg-white py-4 dark:bg-neutral-950 max-xl:pb-1 md:space-y-6 md:py-6">
      <header>
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">Mi perfil</h1>
        <p className="mt-1 text-base text-zinc-500 dark:text-zinc-400">Tus datos y cómo quieres ver la app</p>
      </header>

      <section className={cn(cardShell, 'p-4 text-base text-zinc-900 dark:text-zinc-100 md:p-6')}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <UserAvatar name={user.name} seed={user.id} size="xl" className="h-20 w-20 shrink-0 ring-1 ring-zinc-200 dark:ring-zinc-700" />
            <div className="min-w-0">
              <h2 className="break-words text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">{user.name}</h2>
              <Badge
                className={cn(
                  'mt-2 inline-flex w-fit items-center px-3 py-1 text-sm font-medium',
                  creditStatusBadgeClass(user.role === 'superadmin' ? 'pending' : user.role === 'vendedor' ? 'partial' : 'none')
                )}
              >
                {roleLabel(user.role)}
              </Badge>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="h-11 text-base hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400"
            onClick={() => {
              logout()
              router.push('/login')
            }}
          >
            <LogOut className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden />
            Cerrar sesión
          </Button>
        </div>
        <dl className="mt-6 grid gap-x-6 gap-y-4 border-t border-zinc-200 pt-5 dark:border-zinc-800 sm:grid-cols-2 xl:grid-cols-4">
          {facts.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className={mutedClass}>{label}</dt>
              <dd className="mt-0.5 break-words">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="grid gap-4 md:gap-6 lg:grid-cols-2">
        <ReportCard title="Preferencias" subtitle="Solo cambian en este dispositivo">
          <p id="theme-label" className="text-base font-medium text-zinc-900 dark:text-zinc-50">
            Apariencia
          </p>
          <div role="group" aria-labelledby="theme-label" className="mt-2 grid grid-cols-3 gap-1 rounded-xl border border-zinc-200 p-1 dark:border-zinc-700">
            {THEMES.map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                aria-pressed={theme === value}
                onClick={() => setTheme(value)}
                className={cn(
                  'flex h-10 min-w-0 items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 sm:text-base',
                  theme === value
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                )}
              >
                <Icon className="hidden h-4 w-4 shrink-0 min-[360px]:block" strokeWidth={1.75} aria-hidden />
                {label}
              </button>
            ))}
          </div>

          {modules.some((m) => m.value === 'sales') && (
            <label className="mt-5 flex cursor-pointer items-center justify-between gap-4 border-t border-zinc-200 pt-5 dark:border-zinc-800">
              <span>
                <span className="block text-base font-medium text-zinc-900 dark:text-zinc-50">Modo POS al vender</span>
                <span className={cn('block', mutedClass)}>Botones grandes con los productos más vendidos</span>
              </span>
              <Switch
                checked={posMode}
                disabled={!posReady}
                onCheckedChange={setPosMode}
                className="shrink-0 data-[state=checked]:bg-brand-lime"
              />
            </label>
          )}
        </ReportCard>

        <ReportCard title="Puedes entrar a" subtitle="Lo decide quien maneja los usuarios">
          {modules.length === MODULES.length ? (
            <p className="text-base text-zinc-900 dark:text-zinc-100">Todos los módulos</p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {modules.map((m) => (
                <li key={m.value} className="rounded-full bg-zinc-100 px-3 py-1.5 text-base text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                  {m.label}
                </li>
              ))}
            </ul>
          )}
        </ReportCard>
      </div>
    </div>
  )
}
