'use client'

import { useState, type ReactNode } from 'react'
import { Edit, Plus, RefreshCcw, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { UserAvatar } from '@/components/ui/user-avatar'
import { ReportStat } from '@/components/reports/report-ui'
import { PayableEmpty, PayableFilters, PayableLoading, mutedClass } from '@/components/supplier-invoices/payable-ui'
import { bogotaDateLabel, isSameBogotaDay } from '@/lib/bogota-day'
import { cardShell } from '@/lib/card-shell'
import { creditStatusBadgeClass } from '@/lib/credit-status-ui'
import { matchesText } from '@/lib/supplier-payables'
import { MODULES, ROLES, accessibleModules, normalizePermissions, roleLabel } from '@/lib/user-access'
import { cn } from '@/lib/utils'
import type { User } from '@/types'

const chip = 'inline-flex w-fit shrink-0 items-center whitespace-nowrap px-3 py-1 text-sm font-medium'

function Chip({ tone, children }: { tone: 'pending' | 'partial' | 'overdue' | 'none'; children: ReactNode }) {
  return <Badge className={cn(chip, creditStatusBadgeClass(tone))}>{children}</Badge>
}

function RoleChip({ role }: { role: string }) {
  return <Chip tone={role === 'superadmin' ? 'pending' : role === 'vendedor' ? 'partial' : 'none'}>{roleLabel(role)}</Chip>
}

function accessLabel(user: User): string {
  const modules = accessibleModules({ role: user.role, permissions: normalizePermissions(user.permissions) })
  return modules.length === MODULES.length ? 'Todo' : modules.map((m) => m.label).join(', ')
}

function LastLogin({ date }: { date?: string }) {
  if (!date) return <span className={mutedClass}>Nunca</span>
  return (
    <>
      <span className="block whitespace-nowrap">
        {isSameBogotaDay(date) ? 'Hoy' : bogotaDateLabel(date, { day: 'numeric', month: 'short', year: 'numeric' })}
      </span>
      <span className={cn('block whitespace-nowrap', mutedClass)}>{bogotaDateLabel(date, { hour: 'numeric', minute: '2-digit' })}</span>
    </>
  )
}

const SORTS = [
  ['recent', 'Últimos en iniciar sesión'],
  ['name', 'Nombre'],
] as const

export function UserTable({
  users,
  loading,
  failed,
  currentUserId,
  storeName,
  onCreate,
  onRefresh,
  onEdit,
  onDelete,
}: {
  users: User[]
  loading: boolean
  failed: boolean
  currentUserId?: string
  /** undefined si quien mira no puede ver las tiendas */
  storeName?: (user: User) => string
  onCreate: () => void
  onRefresh: () => void
  onEdit: (user: User) => void
  onDelete: (user: User) => void
}) {
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<(typeof SORTS)[number][0]>('recent')

  const ready = users.length > 0
  const active = users.filter((u) => u.isActive)
  const superAdmins = active.filter((u) => u.role === 'superadmin').length
  const managers = active.filter((u) =>
    accessibleModules({ role: u.role, permissions: normalizePermissions(u.permissions) }).some((m) => m.value === 'roles')
  ).length
  const today = users.filter((u) => u.lastLogin && isSameBogotaDay(u.lastLogin)).length
  /** undefined = cargando */
  const stat = (value: number) => (ready ? value : loading ? undefined : '—')

  const filters: [string, string][] = [
    ['all', 'Todos'],
    ...ROLES.filter((r) => users.some((u) => u.role === r.value)).map((r): [string, string] => [r.value, r.plural]),
    ...(active.length < users.length ? [['inactive', 'Inactivos'] as [string, string]] : []),
  ]

  const visible = users
    .filter((u) => filter === 'all' || (filter === 'inactive' ? !u.isActive : u.role === filter))
    .filter((u) => matchesText(search, u.name, u.email, storeName?.(u)))
    .sort((a, b) =>
      sort === 'name' ? a.name.localeCompare(b.name) : Date.parse(b.lastLogin || '1970-01-01') - Date.parse(a.lastLogin || '1970-01-01')
    )

  const actions = (user: User) => (
    <span className="flex shrink-0 items-center justify-end gap-1">
      <Button variant="ghost" size="sm" className="h-10 w-10 p-0" onClick={() => onEdit(user)} aria-label={`Editar a ${user.name}`} title="Editar">
        <Edit className="h-4 w-4" strokeWidth={1.5} />
      </Button>
      {user.id !== currentUserId && (
        <Button
          variant="ghost"
          size="sm"
          className="h-10 w-10 p-0 hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400"
          onClick={() => onDelete(user)}
          aria-label={`Eliminar a ${user.name}`}
          title="Eliminar"
        >
          <Trash2 className="h-4 w-4" strokeWidth={1.5} />
        </Button>
      )}
    </span>
  )

  const identity = (user: User) => (
    <span className="flex min-w-0 items-center gap-3">
      <UserAvatar name={user.name} seed={user.id} size="md" className="shrink-0 ring-1 ring-zinc-200 dark:ring-zinc-700" />
      <span className="min-w-0">
        <button type="button" onClick={() => onEdit(user)} className="block break-words text-left font-semibold hover:underline">
          {user.name}
          {user.id === currentUserId && <span className="font-normal text-zinc-500 dark:text-zinc-400"> (tú)</span>}
        </button>
        <span className={cn('block break-all lg:whitespace-nowrap', mutedClass)}>{user.email}</span>
      </span>
    </span>
  )

  return (
    <div className="space-y-4 md:space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">Usuarios y roles</h1>
          <p className="mt-1 text-base text-zinc-500 dark:text-zinc-400">Quién entra al sistema y qué puede hacer</p>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <Button onClick={onRefresh} variant="outline" size="sm" className="h-11 flex-1 text-base sm:flex-none">
            <RefreshCcw className={cn('h-4 w-4 shrink-0', loading && 'animate-spin')} strokeWidth={1.5} />
            Actualizar
          </Button>
          <Button onClick={onCreate} size="sm" className="h-11 flex-1 text-base sm:flex-none">
            <Plus className="h-4 w-4 shrink-0" strokeWidth={2} />
            Nuevo usuario
          </Button>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <ReportStat label="Usuarios activos" value={stat(active.length)} hint={`de ${users.length}`} />
        <ReportStat label="Iniciaron sesión hoy" value={stat(today)} hint="usuarios" />
        <ReportStat label="Super Admin" value={stat(superAdmins)} hint="entran a todo" />
        <ReportStat label="Manejan usuarios" value={stat(managers)} hint="pueden crear y editar" />
      </div>

      <PayableFilters
        statuses={filters}
        status={filter}
        onStatus={setFilter}
        search={search}
        onSearch={setSearch}
        placeholder={storeName ? 'Buscar por nombre, correo o tienda' : 'Buscar por nombre o correo'}
        sorts={SORTS}
        sort={sort}
        onSort={setSort}
      />

      <section className={cn(cardShell, 'overflow-hidden')}>
        {!ready && loading ? (
          <PayableLoading>Cargando usuarios…</PayableLoading>
        ) : failed ? (
          <PayableEmpty title="No se pudieron cargar los usuarios" hint="Revisa la conexión y presiona Actualizar." />
        ) : visible.length === 0 ? (
          <PayableEmpty title="No se encontraron usuarios" hint="Prueba con otro nombre o cambia el filtro." />
        ) : (
          <>
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/80 lg:hidden">
              {visible.map((user) => (
                <li key={user.id} className="space-y-3 px-4 py-4 text-base text-zinc-900 dark:text-zinc-100">
                  <div className="flex items-start justify-between gap-2">
                    {identity(user)}
                    {actions(user)}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <RoleChip role={user.role} />
                    {!user.isActive && <Chip tone="overdue">Inactivo</Chip>}
                  </div>
                  <p>
                    <span className={cn('block', mutedClass)}>Puede entrar a</span>
                    {accessLabel(user)}
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    {storeName && (
                      <p>
                        <span className={cn('block', mutedClass)}>Tienda</span>
                        {storeName(user)}
                      </p>
                    )}
                    <p>
                      <span className={cn('block', mutedClass)}>Inició sesión</span>
                      <LastLogin date={user.lastLogin} />
                    </p>
                  </div>
                </li>
              ))}
            </ul>

            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[960px] border-collapse text-base">
                <thead>
                  <tr className="border-b border-zinc-200 text-left text-sm text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                    <th scope="col" className="py-3 pl-6 pr-4 font-medium">Usuario</th>
                    <th scope="col" className="px-4 py-3 font-medium">Rol</th>
                    {storeName && <th scope="col" className="px-4 py-3 font-medium">Tienda</th>}
                    <th scope="col" className="px-4 py-3 font-medium">Puede entrar a</th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3 font-medium">Inició sesión</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {visible.map((user) => (
                    <tr key={user.id} className="text-zinc-900 transition-colors hover:bg-zinc-50 dark:text-zinc-100 dark:hover:bg-zinc-800/30">
                      <td className="py-3 pl-6 pr-4">{identity(user)}</td>
                      <td className="px-4 py-3">
                        <span className="flex flex-col items-start gap-1.5">
                          <RoleChip role={user.role} />
                          {!user.isActive && <Chip tone="overdue">Inactivo</Chip>}
                        </span>
                      </td>
                      {storeName && <td className="px-4 py-3">{storeName(user)}</td>}
                      <td className="max-w-xs px-4 py-3 text-zinc-600 dark:text-zinc-300">{accessLabel(user)}</td>
                      <td className="px-4 py-3">
                        <LastLogin date={user.lastLogin} />
                      </td>
                      <td className="py-3 pl-2 pr-5">{actions(user)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  )
}
