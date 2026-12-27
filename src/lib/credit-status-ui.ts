import type { Credit } from '@/types'
import { creditMoney } from './credit-amounts'

/** Fecha de vencimiento en calendario local (evita correr un día por UTC en `YYYY-MM-DD`). */
export function parseCreditDueDateLocal(iso: string | undefined | null): Date | null {
  if (!iso || typeof iso !== 'string') return null
  const datePart = iso.trim().slice(0, 10)
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart)
  if (m) {
    const y = Number(m[1])
    const mo = Number(m[2]) - 1
    const d = Number(m[3])
    if (!Number.isFinite(y) || mo < 0 || mo > 11 || d < 1 || d > 31) return null
    const dt = new Date(y, mo, d)
    if (dt.getFullYear() !== y || dt.getMonth() !== mo || dt.getDate() !== d) return null
    return dt
  }
  const t = new Date(iso)
  if (Number.isNaN(t.getTime())) return null
  return new Date(t.getFullYear(), t.getMonth(), t.getDate())
}

export function isCreditPastDue(credit: Credit): boolean {
  const due = parseCreditDueDateLocal(credit.dueDate)
  if (!due) return false
  const now = new Date()
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return due < todayStart
}

/**
 * Estado para UI y filtros: vencido si hay saldo y la fecha pasó (o viene `overdue` en BD).
 */
export function getEffectiveCreditStatus(credit: Credit): Credit['status'] {
  if (isCreditCancelled(credit) || credit.status === 'cancelled') return 'cancelled'
  if (creditMoney(credit.pendingAmount) <= 0) return 'completed'
  if (credit.status === 'completed') return 'completed'
  if (credit.status === 'overdue' || isCreditPastDue(credit)) return 'overdue'
  if (creditMoney(credit.paidAmount) > 0 || credit.status === 'partial') return 'partial'
  return 'pending'
}

/** Fila agrupada por cliente en `/payments`: prioridad overdue > partial > pending > completed. */
export function aggregateCreditsDisplayStatus(credits: Credit[]): Credit['status'] {
  const open = credits.filter(
    c => !isCreditCancelled(c) && c.status !== 'cancelled' && creditMoney(c.pendingAmount) > 0
  )
  if (open.length === 0) return 'completed'
  if (open.some(c => getEffectiveCreditStatus(c) === 'overdue')) return 'overdue'
  if (open.some(c => getEffectiveCreditStatus(c) === 'partial')) return 'partial'
  return 'pending'
}

export function getConsolidatedCreditDisplayStatus(credit: Credit): Credit['status'] {
  if (credit.credits && credit.credits.length > 0) {
    return aggregateCreditsDisplayStatus(credit.credits)
  }
  return getEffectiveCreditStatus(credit)
}

export function isCreditCancelled(credit: Credit | undefined | null): boolean {
  if (!credit) return false
  if (credit.status === 'cancelled') return true
  return creditMoney(credit.totalAmount) === 0 && creditMoney(credit.pendingAmount) === 0
}

const iconSize = {
  sm: 'h-3.5 w-3.5',
  md: 'h-4 w-4',
} as const

const STATUS_COLOR = {
  green: 'border-transparent bg-green-100 text-green-800 hover:bg-green-100 dark:bg-green-900/20 dark:text-green-400 dark:hover:bg-green-900/20',
  yellow: 'border-transparent bg-yellow-100 text-yellow-800 hover:bg-yellow-100 dark:bg-yellow-900/20 dark:text-yellow-400 dark:hover:bg-yellow-900/20',
  blue: 'border-transparent bg-sky-100 text-sky-800 hover:bg-sky-100 dark:bg-sky-900/30 dark:text-sky-300 dark:hover:bg-sky-900/30',
  red: 'border-transparent bg-red-100 text-red-800 hover:bg-red-100 dark:bg-red-900/20 dark:text-red-400 dark:hover:bg-red-900/20',
  gray: 'border-transparent bg-zinc-100 text-zinc-700 hover:bg-zinc-100 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800',
} as const

/** Colores de los estados: los mismos de la lista de Ventas. */
export function creditStatusBadgeClass(status: string, credit?: Credit | null): string {
  if (isCreditCancelled(credit)) return STATUS_COLOR.red
  switch (status) {
    case 'completed':
      return STATUS_COLOR.green
    case 'partial':
      return STATUS_COLOR.blue
    case 'pending':
      return STATUS_COLOR.yellow
    case 'overdue':
    case 'cancelled':
      return STATUS_COLOR.red
    default:
      return STATUS_COLOR.gray
  }
}

export const creditStatusSolidBadgeClass = creditStatusBadgeClass

/** El vencimiento es un día sin hora: se muestra tal como se guardó, sin correrlo por la zona horaria. */
export function formatCreditDueDate(iso: string | undefined | null): string {
  const date = parseCreditDueDateLocal(iso)
  return date ? date.toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'
}

export function creditStatusIconClass(
  status: string,
  credit?: Credit | null,
  size: keyof typeof iconSize = 'sm'
): string {
  const dim = iconSize[size]
  const base = `${dim} shrink-0`
  if (isCreditCancelled(credit)) {
    return `${base} text-red-600 dark:text-red-400`
  }
  switch (status) {
    case 'completed':
      return `${base} text-emerald-600 dark:text-emerald-400`
    case 'partial':
      return `${base} text-sky-600 dark:text-sky-400`
    case 'pending':
      return `${base} text-amber-600 dark:text-amber-500`
    case 'overdue':
      return `${base} text-red-600 dark:text-red-400`
    case 'cancelled':
      return `${base} text-red-600 dark:text-red-400`
    default:
      return `${base} text-zinc-500 dark:text-zinc-400`
  }
}

export function creditStatusLabel(
  status: string,
  credit?: Credit | null,
  options?: { completedLabel?: string }
): string {
  if (isCreditCancelled(credit)) return 'Anulado'
  const completed = options?.completedLabel ?? 'Pagado'
  switch (status) {
    case 'pending':
      return 'Pendiente'
    case 'partial':
      return 'Parcial'
    case 'completed':
      return completed
    case 'overdue':
      return 'Vencido'
    case 'cancelled':
      return 'Anulado'
    default:
      return status
  }
}
