import type { SupplierInvoice } from '@/types'
import { bogotaYmd } from './bogota-day'
import { parseCreditDueDateLocal } from './credit-status-ui'

export type PayableStatus = SupplierInvoice['status'] | 'overdue'

export type SupplierPayableGroup = {
  supplierId: string
  supplierName: string
  invoiceCount: number
  totalAmount: number
  pendingAmount: number
  overdueAmount: number
  status: PayableStatus
  /** Fecha de la factura más vieja que todavía se debe. */
  owedSince?: string
  lastInvoiceDate?: string
  lastInvoiceAmount?: number
  invoices: SupplierInvoice[]
}

/** Segmento de la dirección para las facturas que no tienen proveedor. */
export const NO_SUPPLIER = '__sin_proveedor__'

export const supplierPath = (supplierId: string) =>
  `/purchases/invoices/supplier/${encodeURIComponent(supplierId || NO_SUPPLIER)}`

/** Hoy en Colombia como YYYY-MM-DD, igual que se guardan las fechas de las facturas. */
export function todayKey(): string {
  const { y, m, d } = bogotaYmd()
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

export function daysSince(date: string): number {
  return Math.round((Date.parse(todayKey()) - Date.parse(date.slice(0, 10))) / 86_400_000)
}

export function daysAgoLabel(date: string): string {
  const days = daysSince(date)
  if (days < 0) return ''
  if (days === 0) return 'Hoy'
  return days === 1 ? 'Hace 1 día' : `Hace ${days} días`
}

/** Las fechas de las facturas son días sin hora: se muestran tal como se guardaron. */
export function formatInvoiceDate(date?: string): string {
  const parsed = parseCreditDueDateLocal(date)
  return parsed ? parsed.toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'
}

/** Lo que falta por pagar; una factura anulada no se debe. */
export function invoicePending(invoice: SupplierInvoice): number {
  return invoice.status === 'cancelled' ? 0 : Math.max(0, invoice.totalAmount - invoice.paidAmount)
}

export function invoiceStatus(invoice: SupplierInvoice): PayableStatus {
  if (invoice.status === 'cancelled') return 'cancelled'
  if (invoicePending(invoice) <= 0) return 'paid'
  if (invoice.dueDate && invoice.dueDate < todayKey()) return 'overdue'
  return invoice.paidAmount > 0 ? 'partial' : 'pending'
}

/** Junta las facturas de cada proveedor. El estado sale solo de lo que todavía se debe. */
export function groupInvoicesBySupplier(invoices: SupplierInvoice[]): SupplierPayableGroup[] {
  const bySupplier = new Map<string, SupplierInvoice[]>()
  for (const invoice of invoices) {
    const key = invoice.supplierId || ''
    const list = bySupplier.get(key)
    if (list) list.push(invoice)
    else bySupplier.set(key, [invoice])
  }

  return [...bySupplier].map(([supplierId, list]) => {
    const active = list.filter((i) => i.status !== 'cancelled')
    const open = active.filter((i) => invoicePending(i) > 0)
    const statuses = open.map(invoiceStatus)
    const last = active.reduce<SupplierInvoice | undefined>(
      (latest, i) => (!latest || i.issueDate > latest.issueDate ? i : latest),
      undefined
    )
    let status: PayableStatus = 'pending'
    if (active.length === 0) status = 'cancelled'
    else if (open.length === 0) status = 'paid'
    else if (statuses.includes('overdue')) status = 'overdue'
    else if (statuses.includes('partial')) status = 'partial'

    return {
      supplierId,
      supplierName:
        list.find((i) => i.supplierName?.trim())?.supplierName?.trim() || (supplierId ? 'Proveedor' : 'Sin proveedor'),
      invoiceCount: active.length,
      totalAmount: active.reduce((sum, i) => sum + i.totalAmount, 0),
      pendingAmount: open.reduce((sum, i) => sum + invoicePending(i), 0),
      overdueAmount: open.reduce((sum, i) => sum + (invoiceStatus(i) === 'overdue' ? invoicePending(i) : 0), 0),
      status,
      owedSince: open.map((i) => i.issueDate).sort()[0],
      lastInvoiceDate: last?.issueDate,
      lastInvoiceAmount: last?.totalAmount,
      invoices: list,
    }
  })
}

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

/** Busca sin importar tildes ni mayúsculas. */
export function matchesText(search: string, ...values: (string | undefined)[]): boolean {
  const query = plain(search.trim())
  return !query || values.some((value) => value && plain(value).includes(query))
}
