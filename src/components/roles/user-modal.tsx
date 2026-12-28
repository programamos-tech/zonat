'use client'

import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { UserCog, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { mutedClass } from '@/components/supplier-invoices/payable-ui'
import { MAIN_STORE_ID } from '@/lib/report-service'
import { MODULES, ROLES, accessFixedByRole, defaultPermissions, normalizePermissions } from '@/lib/user-access'
import { cn } from '@/lib/utils'
import type { Permission, Store, User } from '@/types'

export type UserForm = {
  name: string
  email: string
  password: string
  role: User['role']
  permissions: Permission[]
  isActive: boolean
  /** Vacío = tienda principal */
  storeId: string
}

const MIN_PASSWORD = 6

const fieldClass =
  'mt-1.5 h-11 w-full rounded-xl border border-zinc-300 bg-white px-3 text-base text-zinc-900 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100'

function initialForm(user: User | null): UserForm {
  if (!user) {
    return {
      name: '',
      email: '',
      password: '',
      role: 'vendedor',
      permissions: defaultPermissions('vendedor'),
      isActive: true,
      storeId: '',
    }
  }
  return {
    name: user.name || '',
    email: user.email || '',
    password: '',
    role: user.role || 'vendedor',
    permissions: normalizePermissions(user.permissions),
    isActive: user.isActive ?? true,
    storeId: user.storeId || '',
  }
}

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-zinc-600 dark:text-zinc-400">{label}</span>
      {children}
      {error && <span className="mt-1 block text-sm text-red-600 dark:text-red-400">{error}</span>}
    </label>
  )
}

/** Crear o editar un usuario. Se monta al abrir, así siempre empieza con los datos de ese usuario. */
export function UserModal({
  user,
  isSelf,
  stores,
  onClose,
  onSave,
}: {
  /** null = usuario nuevo */
  user: User | null
  isSelf: boolean
  /** Vacío si quien edita no puede cambiar la tienda */
  stores: Store[]
  onClose: () => void
  /** Devuelve false si no se pudo guardar; la ventana queda abierta */
  onSave: (form: UserForm) => Promise<boolean>
}) {
  const [form, setForm] = useState(() => initialForm(user))
  const [errors, setErrors] = useState<Partial<Record<'name' | 'email' | 'password', string>>>({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !saving && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, saving])

  const set = (changes: Partial<UserForm>) => setForm((prev) => ({ ...prev, ...changes }))
  const isMarked = (module: string) => form.permissions.some((p) => p.module === module && p.actions.length > 0)
  const toggle = (module: string) =>
    set({
      permissions: isMarked(module)
        ? form.permissions.filter((p) => p.module !== module)
        : [
            ...form.permissions.filter((p) => p.module !== module),
            { module, actions: ['view', 'create', 'edit', 'delete', 'cancel'] },
          ],
    })

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (saving) return
    const found: typeof errors = {}
    if (!form.name.trim()) found.name = 'Escribe el nombre'
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) found.email = 'Escribe un correo válido'
    if ((!user || form.password) && form.password.length < MIN_PASSWORD) {
      found.password = `Debe tener al menos ${MIN_PASSWORD} caracteres`
    }
    setErrors(found)
    if (Object.keys(found).length > 0) return

    setSaving(true)
    const saved = await onSave({ ...form, name: form.name.trim(), email: form.email.trim() })
    if (!saved) setSaving(false)
  }

  const role = ROLES.find((r) => r.value === form.role)
  const orderedStores = [...stores].sort(
    (a, b) => Number(b.id === MAIN_STORE_ID) - Number(a.id === MAIN_STORE_ID) || a.name.localeCompare(b.name)
  )
  const sectionTitle = 'text-base font-semibold text-zinc-900 dark:text-zinc-50'

  return createPortal(
    <div className="zonat-modal-scrim fixed inset-0 z-[100] flex items-center justify-center p-3 backdrop-blur-sm sm:p-4 xl:left-60">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="user-modal-title"
        className="zonat-preserve-surface flex max-h-[min(90dvh,calc(100dvh-2rem))] w-full max-w-[56rem] flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-700 dark:bg-zinc-900"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3.5 dark:border-zinc-800 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <UserCog className="h-5 w-5 shrink-0 text-brand-lime" strokeWidth={1.5} aria-hidden />
            <div className="min-w-0">
              <h2 id="user-modal-title" className="text-xl font-semibold leading-tight tracking-tight text-zinc-900 dark:text-zinc-50">
                {user ? 'Editar usuario' : 'Nuevo usuario'}
              </h2>
              <p className={cn('mt-0.5 truncate', mutedClass)}>{user ? user.name : 'Sus datos, su rol y a qué puede entrar'}</p>
            </div>
          </div>
          <Button type="button" variant="ghost" size="sm" className="h-10 w-10 shrink-0 p-0" onClick={onClose} disabled={saving} aria-label="Cerrar">
            <X className="h-5 w-5" strokeWidth={1.5} />
          </Button>
        </div>

        <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
          <div className="grid min-h-0 flex-1 gap-6 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6 lg:grid-cols-2 lg:gap-8">
            <div className="space-y-4">
              <h3 className={sectionTitle}>Datos</h3>
              <Field label="Nombre" error={errors.name}>
                <input className={fieldClass} value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="Ej: Juan Pérez" autoComplete="off" />
              </Field>
              <Field label="Correo" error={errors.email}>
                <input className={fieldClass} type="email" value={form.email} onChange={(e) => set({ email: e.target.value })} placeholder="Ej: juan@zonat.com" autoComplete="off" />
              </Field>
              <Field label={user ? 'Nueva contraseña (opcional)' : 'Contraseña'} error={errors.password}>
                <input
                  className={fieldClass}
                  type="password"
                  value={form.password}
                  onChange={(e) => set({ password: e.target.value })}
                  placeholder={user ? 'Vacía para dejar la actual' : `Mínimo ${MIN_PASSWORD} caracteres`}
                  autoComplete="new-password"
                />
              </Field>
              {stores.length > 0 && (
                <Field label="Tienda">
                  <select
                    className={fieldClass}
                    value={form.storeId || MAIN_STORE_ID}
                    onChange={(e) => set({ storeId: e.target.value === MAIN_STORE_ID ? '' : e.target.value })}
                  >
                    {orderedStores.map((store) => (
                      <option key={store.id} value={store.id}>
                        {store.name}
                        {store.id === MAIN_STORE_ID ? ' (principal)' : store.isActive ? '' : ' (inactiva)'}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              {user && (
                <label className="flex items-center justify-between gap-4 rounded-xl border border-zinc-200 px-4 py-3 dark:border-zinc-800">
                  <span>
                    <span className="block text-base font-medium text-zinc-900 dark:text-zinc-50">Usuario activo</span>
                    <span className={cn('block', mutedClass)}>
                      {isSelf ? 'No puedes desactivar tu propio usuario' : 'Si lo apagas, no podrá iniciar sesión'}
                    </span>
                  </span>
                  <Switch
                    checked={form.isActive}
                    disabled={isSelf}
                    onCheckedChange={(isActive) => set({ isActive })}
                    className="shrink-0 data-[state=checked]:bg-brand-lime"
                  />
                </label>
              )}
            </div>

            <div className="space-y-4">
              <h3 className={sectionTitle}>Rol y accesos</h3>
              <Field label="Rol">
                <select
                  className={fieldClass}
                  value={form.role}
                  onChange={(e) => set({ role: e.target.value as User['role'], permissions: defaultPermissions(e.target.value) })}
                >
                  {!role && <option value={form.role}>{form.role}</option>}
                  {ROLES.map(({ value, label }) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
              {role && <p className="text-base text-zinc-600 dark:text-zinc-300">{role.description}</p>}

              <fieldset>
                <legend className="text-sm font-medium text-zinc-600 dark:text-zinc-400">Puede entrar a</legend>
                <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
                  {MODULES.map(({ value, label }) => {
                    const fixed = accessFixedByRole(form.role, value)
                    const checked = fixed ?? isMarked(value)
                    return (
                      <label
                        key={value}
                        className={cn(
                          'flex min-h-11 items-center gap-3 rounded-xl border px-3 py-2 text-base',
                          fixed === null
                            ? 'cursor-pointer border-zinc-200 hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800/50'
                            : 'cursor-not-allowed border-dashed border-zinc-200 dark:border-zinc-800'
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={fixed !== null}
                          onChange={() => toggle(value)}
                          className="h-4 w-4 shrink-0 accent-emerald-600"
                        />
                        <span className={cn('min-w-0', fixed === false ? 'text-zinc-500 dark:text-zinc-500' : 'text-zinc-900 dark:text-zinc-100')}>
                          {label}
                        </span>
                      </label>
                    )
                  })}
                </div>
                {MODULES.some(({ value }) => accessFixedByRole(form.role, value) !== null) && (
                  <p className={cn('mt-2', mutedClass)}>Las casillas en gris dependen del rol y no se pueden cambiar.</p>
                )}
              </fieldset>
            </div>
          </div>

          <div className="flex shrink-0 justify-end gap-2 border-t border-zinc-200 px-4 py-3.5 dark:border-zinc-800 sm:px-6">
            <Button type="button" variant="outline" size="sm" className="h-11 flex-1 text-base sm:flex-none" onClick={onClose} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" size="sm" className="h-11 flex-1 text-base sm:flex-none" disabled={saving}>
              {saving ? 'Guardando…' : user ? 'Guardar' : 'Crear usuario'}
            </Button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  )
}
