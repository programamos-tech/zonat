import type { Warranty } from '@/types'
import { bogotaDateLabel } from './bogota-day'

const STATUS_LABELS: Record<string, string> = {
  pending: 'Pendiente',
  in_progress: 'En proceso',
  rejected: 'Rechazada',
  discarded: 'Descartada',
}

export type WarrantyOutcome = 'same' | 'other' | 'none'

/** Qué se le entregó al cliente: el mismo producto, otro distinto o ninguno. */
export function warrantyOutcome(warranty: Warranty): WarrantyOutcome {
  if (!warranty.productDeliveredId && !warranty.productDeliveredName) return 'none'
  return warranty.productDeliveredId === warranty.productReceivedId ? 'same' : 'other'
}

/**
 * Etiqueta de la garantía. Casi todas nacen terminadas, así que "Completada" no dice nada:
 * se muestra qué se entregó, y el estado solo cuando falta cerrarla o no procedió.
 */
export function warrantyBadge(warranty: Warranty): { label: string; tone: 'completed' | 'partial' | 'pending' | 'cancelled' } {
  if (warranty.status !== 'completed') {
    const closed = warranty.status === 'rejected' || warranty.status === 'discarded'
    return { label: STATUS_LABELS[warranty.status] ?? warranty.status, tone: closed ? 'cancelled' : 'pending' }
  }
  const outcome = warrantyOutcome(warranty)
  if (outcome === 'same') return { label: 'Mismo producto', tone: 'completed' }
  return outcome === 'other' ? { label: 'Otro producto', tone: 'partial' } : { label: 'Sin cambio', tone: 'pending' }
}

export const warrantyDate = (iso: string) =>
  bogotaDateLabel(iso, { day: 'numeric', month: 'short', year: 'numeric' })
export const warrantyTime = (iso: string) => bogotaDateLabel(iso, { hour: 'numeric', minute: '2-digit' })

export const units = (n = 1) => `${n} ${n === 1 ? 'unidad' : 'unidades'}`

/** Nombre del cliente, solo si se registró uno de verdad. */
export function warrantyClient(warranty: Warranty): string | null {
  const name = warranty.clientName?.trim()
  return name && name !== 'Cliente sin factura' ? name : null
}
