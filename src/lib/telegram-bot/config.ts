import { timingSafeEqual } from 'crypto'

export type PersonaAutorizada = {
  nombre: string
  /** Parte del nombre de su tienda. Vacío = todas las tiendas. */
  tienda: string
}

/**
 * TELEGRAM_USUARIOS es un JSON con el número de usuario de Telegram de cada persona:
 * {"123456789":{"nombre":"Laura","tienda":"Corozal"},"987654321":{"nombre":"Diego","tienda":""}}
 * Si falta o está mal escrito, nadie queda autorizado.
 */
export function buscarPersona(usuarioId: number): PersonaAutorizada | null {
  try {
    const usuarios = JSON.parse(process.env.TELEGRAM_USUARIOS || '{}')
    if (!Object.hasOwn(usuarios, String(usuarioId))) return null
    const persona = usuarios[String(usuarioId)]
    if (!persona || typeof persona !== 'object') return null
    return { nombre: String(persona.nombre || ''), tienda: String(persona.tienda || '') }
  } catch {
    console.error('[telegram-bot] TELEGRAM_USUARIOS no es un JSON válido')
    return null
  }
}

/** Telegram envía este secreto en cada llamada; sin él se rechaza. */
export function secretoValido(recibido: string | null): boolean {
  const esperado = process.env.TELEGRAM_WEBHOOK_SECRET
  if (!esperado || !recibido) return false
  const a = Buffer.from(recibido)
  const b = Buffer.from(esperado)
  return a.length === b.length && timingSafeEqual(a, b)
}
