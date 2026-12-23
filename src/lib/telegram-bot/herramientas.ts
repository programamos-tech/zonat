import type Anthropic from '@anthropic-ai/sdk'
import { z } from 'zod'
import { supabaseAdmin } from '@/lib/supabase'

const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'usa el formato YYYY-MM-DD')
const tienda = z.string().max(80).default('')

const FECHAS = {
  desde: { type: 'string', description: 'Fecha inicial, YYYY-MM-DD' },
  hasta: { type: 'string', description: 'Fecha final, incluida, YYYY-MM-DD' },
}
const TIENDA = {
  tienda: { type: 'string', description: 'Parte del nombre de la tienda. Vacío para todas.' },
}

/** Todas son de solo lectura. Ver supabase/migrations/20261223120000_bot_telegram_consultas.sql */
const HERRAMIENTAS = {
  ventas_por_periodo: {
    descripcion:
      'Total y número de ventas entre dos fechas, por tienda y forma de pago. La fila con tienda nula es el total general. No incluye ventas anuladas.',
    propiedades: { ...FECHAS, ...TIENDA },
    requeridas: ['desde', 'hasta'],
    esquema: z
      .object({ desde: fecha, hasta: fecha, tienda })
      .transform((d) => ({ p_desde: d.desde, p_hasta: d.hasta, p_tienda: d.tienda })),
  },
  mas_vendidos: {
    descripcion:
      'Los 10 productos más vendidos entre dos fechas, por unidades o por plata facturada. Plata es venta, no ganancia.',
    propiedades: {
      ...FECHAS,
      ...TIENDA,
      orden: { type: 'string', enum: ['unidades', 'plata'] },
    },
    requeridas: ['desde', 'hasta', 'orden'],
    esquema: z
      .object({ desde: fecha, hasta: fecha, tienda, orden: z.enum(['unidades', 'plata']) })
      .transform((d) => ({
        p_desde: d.desde,
        p_hasta: d.hasta,
        p_tienda: d.tienda,
        p_orden: d.orden,
      })),
  },
  stock_bajo: {
    descripcion:
      'Hasta 15 productos con 5 unidades o menos que se vendieron en los últimos 30 días, primero los que más rotan.',
    propiedades: { ...TIENDA },
    requeridas: [],
    esquema: z.object({ tienda }).transform((d) => ({ p_tienda: d.tienda })),
  },
  buscar_producto: {
    descripcion:
      'Busca hasta 8 productos por código o nombre, con el precio y las unidades de cada tienda, en bodega y en local. Si la tienda viene nula, está agotado en todas.',
    propiedades: {
      producto: {
        type: 'string',
        description: 'Código numérico, o las palabras clave del nombre sin palabras de relleno',
      },
    },
    requeridas: ['producto'],
    esquema: z
      .object({ producto: z.string().trim().min(1).max(100) })
      .transform((d) => ({ p_producto: d.producto })),
  },
} as const

export const DEFINICIONES: Anthropic.Tool[] = Object.entries(HERRAMIENTAS).map(([name, h]) => ({
  name,
  description: h.descripcion,
  input_schema: {
    type: 'object',
    properties: h.propiedades,
    required: [...h.requeridas],
  },
}))

export async function ejecutarHerramienta(
  nombre: string,
  entrada: unknown
): Promise<{ contenido: string; error: boolean }> {
  if (!Object.hasOwn(HERRAMIENTAS, nombre)) {
    return { contenido: 'Esa herramienta no existe.', error: true }
  }
  const datos = HERRAMIENTAS[nombre as keyof typeof HERRAMIENTAS].esquema.safeParse(entrada)
  if (!datos.success) {
    return { contenido: datos.error.issues.map((i) => i.message).join('; '), error: true }
  }
  const { data, error } = await supabaseAdmin.rpc(`bot_${nombre}`, datos.data)
  if (error) {
    console.error('[telegram-bot] consulta', nombre, error.message)
    return { contenido: 'La consulta falló. Dile a la persona que intente más tarde.', error: true }
  }
  return { contenido: JSON.stringify(data), error: false }
}
