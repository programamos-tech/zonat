import { checkPermission } from '@/lib/permissions'
import type { Permission, User } from '@/types'

type Role = User['role']

const ALL_ACTIONS = ['view', 'create', 'edit', 'delete', 'cancel']
const everything = (...modules: string[]): Permission[] => modules.map((module) => ({ module, actions: ALL_ACTIONS }))

export const MODULES = [
  { value: 'dashboard', label: 'Reportes' },
  { value: 'products', label: 'Productos' },
  { value: 'virtual_store', label: 'Tienda virtual' },
  { value: 'transfers', label: 'Traslados' },
  { value: 'receptions', label: 'Recepciones' },
  { value: 'clients', label: 'Clientes' },
  { value: 'sales', label: 'Ventas' },
  { value: 'payments', label: 'Créditos' },
  { value: 'supplier_invoices', label: 'Proveedores' },
  { value: 'warranties', label: 'Garantías' },
  { value: 'roles', label: 'Roles' },
  { value: 'logs', label: 'Historial' },
] as const

export const ROLES: { value: Role; label: string; plural: string; description: string; permissions: Permission[] }[] = [
  {
    value: 'superadmin',
    label: 'Super Admin',
    plural: 'Super Admin',
    description: 'Entra a todo y puede cambiar todo, en todas las tiendas.',
    permissions: everything(
      'dashboard', 'products', 'virtual_store', 'clients', 'sales', 'payments', 'supplier_invoices', 'warranties', 'roles', 'logs'
    ),
  },
  {
    value: 'admin',
    label: 'Administrador',
    plural: 'Administradores',
    description: 'Entra a lo que marques y puede pasar de una tienda a otra.',
    permissions: everything('dashboard', 'sales', 'payments', 'supplier_invoices'),
  },
  {
    value: 'vendedor',
    label: 'Vendedor',
    plural: 'Vendedores',
    description: 'Vende y maneja clientes y créditos. Los productos solo los puede ver.',
    permissions: [
      ...everything('dashboard'),
      { module: 'products', actions: ['view'] },
      ...everything('clients', 'sales', 'payments'),
    ],
  },
  {
    value: 'inventario',
    label: 'Inventario',
    plural: 'Inventario',
    description: 'Maneja los productos y lo demás que marques.',
    permissions: everything('products', 'supplier_invoices'),
  },
  {
    value: 'gestor_tienda_virtual',
    label: 'Gestor tienda virtual',
    plural: 'Gestores tienda virtual',
    description: 'Cambia las fotos y los precios de la tienda virtual.',
    permissions: [{ module: 'virtual_store', actions: ['view', 'edit'] }],
  },
]

export const roleLabel = (role: string) => ROLES.find((r) => r.value === role)?.label ?? role

export const defaultPermissions = (role: string) => ROLES.find((r) => r.value === role)?.permissions ?? []

/** Los permisos pueden venir como texto y con `permissions` en vez de `actions` (usuarios antiguos). */
export function normalizePermissions(raw: unknown): Permission[] {
  let list = raw
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw)
    } catch {
      return []
    }
  }
  if (!Array.isArray(list)) return []
  return list
    .filter((p) => p && typeof p === 'object' && p.module)
    .map((p) => {
      const actions = p.actions || p.permissions
      return { module: String(p.module), actions: Array.isArray(actions) ? actions.map(String) : [] }
    })
}

type Access = Pick<User, 'role' | 'permissions'>

const canSee = (access: Access, module: string) => checkPermission(access as User, module, 'view')

/** Módulos a los que entra de verdad, con las mismas reglas que usa la app. */
export const accessibleModules = (access: Access) => MODULES.filter(({ value }) => canSee(access, value))

/**
 * Algunos accesos los decide el rol y no la casilla: `true` siempre entra,
 * `false` nunca entra y `null` depende de lo que se marque.
 */
export function accessFixedByRole(role: Role, module: string): boolean | null {
  if (canSee({ role, permissions: [] }, module)) return true
  if (!canSee({ role, permissions: everything(module) }, module)) return false
  return null
}
