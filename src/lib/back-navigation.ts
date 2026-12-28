/**
 * Recorrido del usuario dentro de la app, para que "Volver" regrese a la vista
 * de donde vino (con su página, filtros y búsqueda) y no siempre al mismo listado.
 * Vive en sessionStorage: es propio de cada pestaña y aguanta recargar la página.
 */
const KEY = 'zonat:recorrido'
const MAX_ENTRIES = 20

/** Al pasar por aquí se empieza de cero: cambió el usuario o la tienda. */
const RESET_PATHS = ['/login', '/select-store']
/** No se regresa a un formulario que ya se terminó. */
const NOT_RETURNABLE = ['/', '/sales/new']

const pathOf = (url: string) => url.split(/[?#]/)[0]

function read(): string[] {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) || '[]')
    return Array.isArray(saved) ? saved.filter((url): url is string => typeof url === 'string') : []
  } catch {
    return []
  }
}

function write(urls: string[]) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(urls.slice(-MAX_ENTRIES)))
  } catch {
    // Sin sessionStorage, "Volver" usa el listado de cada vista
  }
}

export function trackVisit(url: string) {
  const path = pathOf(url)
  if (RESET_PATHS.includes(path)) return write([])

  const urls = read()
  const isLast = urls.length > 0 && pathOf(urls[urls.length - 1]) === path
  const isPrevious = urls.length > 1 && pathOf(urls[urls.length - 2]) === path
  // Regresar a la vista anterior acorta el recorrido; así nunca queda dando vueltas entre dos vistas
  if (isLast || isPrevious) urls.pop()
  if (isPrevious) urls.pop()
  write([...urls, url])
}

/** Dirección de la vista anterior a `currentPath`, o null si se entró directo. */
export function previousUrl(currentPath: string): string | null {
  const urls = read()
  if (urls.length < 2 || pathOf(urls[urls.length - 1]) !== currentPath) return null
  const previous = urls[urls.length - 2]
  return NOT_RETURNABLE.includes(pathOf(previous)) ? null : previous
}
