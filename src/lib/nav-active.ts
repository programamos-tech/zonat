/**
 * Regla única para saber si una ruta del menú está activa.
 * La usan el sidebar y la barra inferior para que se comporten igual.
 */

/** Rutas extra que pertenecen a un destino del menú (además de su propio href). */
const EXTRA_PREFIXES: Record<string, string[]> = {
  '/purchases/invoices': ['/purchases'],
}

/** Grupos del sidebar: un grupo está activo si alguna de sus rutas lo está. */
export const NAV_GROUP_PREFIXES: Record<string, string[]> = {
  Inventario: ['/inventory'],
  Comercial: ['/clients', '/sales', '/payments', '/purchases', '/warranties'],
  Administración: ['/stores', '/roles', '/logs'],
}

function startsWithSegment(pathname: string, prefix: string) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`)
}

export function isNavItemActive(pathname: string | null | undefined, href: string): boolean {
  if (!pathname) return false
  const prefixes = [href, ...(EXTRA_PREFIXES[href] ?? [])]
  return prefixes.some((p) => startsWithSegment(pathname, p))
}

export function isNavGroupActive(pathname: string | null | undefined, groupName: string): boolean {
  if (!pathname) return false
  return (NAV_GROUP_PREFIXES[groupName] ?? []).some((p) => startsWithSegment(pathname, p))
}
