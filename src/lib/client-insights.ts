import { supabase } from '@/lib/supabase'
import { bogotaDayStartUtc, bogotaYmd } from '@/lib/bogota-day'
import { getCurrentUserStoreId } from '@/lib/store-helper'
import { runPool } from '@/lib/supabase-pages'
import type { IncomeDay } from '@/lib/income-trend'
import {
  bogotaDayKey,
  dayRange,
  fetchOpenCredits,
  isActive,
  itemRevenue,
  MAIN_STORE_ID,
  storeFilter,
  type ReportSaleItem,
  type TopProduct,
} from '@/lib/report-service'

const DAY_MS = 24 * 60 * 60 * 1000
const PAGE_SIZE = 1000
const MAX_PARALLEL = 5

export type ClientPeriod = '30d' | '90d' | '12m'

export type ClientSale = {
  id: string
  invoice_number: string | null
  total: number
  status: string
  payment_method: string
  created_at: string
}

type ClientSaleWithItems = ClientSale & { sale_items: ReportSaleItem[] | null }

export type ClientPurchases = {
  count: number
  total: number
  onCredit: number
  /** Cada cuántos días compra, en promedio. null si hay muy pocas compras para saberlo. */
  everyDays: number | null
  days: IncomeDay[]
  topProducts: TopProduct[]
}

export function clientPeriodStart(period: ClientPeriod): Date {
  if (period === '12m') {
    const { y, m } = bogotaYmd()
    return bogotaDayStartUtc(y, m - 11, 1)
  }
  return new Date(dayRange().end.getTime() - (period === '30d' ? 30 : 90) * DAY_MS)
}

/** Días calendario (hora de Colombia) desde una fecha hasta hoy. */
export const daysSince = (date: string): number =>
  Math.round((Date.parse(bogotaDayKey(new Date())) - Date.parse(bogotaDayKey(date))) / DAY_MS)

const currentStoreFilter = () => storeFilter(getCurrentUserStoreId() || MAIN_STORE_ID)

/** Las últimas facturas del cliente, sin importar el período. */
export async function fetchLatestClientSales(clientId: string, limit: number): Promise<ClientSale[]> {
  const { data, error } = await supabase
    .from('sales')
    .select('id, invoice_number, total, status, payment_method, created_at')
    .eq('client_id', clientId)
    .or(currentStoreFilter())
    .neq('status', 'draft')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw new Error(error.message)
  return (data || []) as ClientSale[]
}

type Page = { data: unknown; error: { message: string } | null; count: number | null }

/** Pide la primera página con el conteo y las demás al mismo tiempo. La consulta debe ir de lo más antiguo a lo más nuevo. */
async function fetchPagesInParallel<T>(
  page: (from: number, to: number, count: { count: 'exact' } | undefined) => PromiseLike<Page>,
  isCurrent: () => boolean
): Promise<T[]> {
  const load = async (index: number) => {
    const { data, error, count } = await page(
      index * PAGE_SIZE,
      (index + 1) * PAGE_SIZE - 1,
      index === 0 ? { count: 'exact' } : undefined
    )
    if (error) throw new Error(error.message)
    return { rows: (data || []) as T[], count: count ?? 0 }
  }
  const first = await load(0)
  const others = Array.from({ length: Math.max(0, Math.ceil(first.count / PAGE_SIZE) - 1) }, (_, i) => i + 1)
  const rest = await runPool(others, MAX_PARALLEL, async (index) => (isCurrent() ? (await load(index)).rows : []))
  return first.rows.concat(...rest)
}

export type ClientTotal = { total: number; count: number; last: string }

/** `except`: todos menos esos clientes. `only`: solo esos. */
export type ClientSelection = { except: string[] } | { only: string[] }

const TOTALS_TTL_MS = 2 * 60 * 1000
/** Entrar y salir de la lista no debe volver a leer miles de ventas. */
const totalsCache = new Map<string, { at: number; totals: Map<string, ClientTotal> }>()
export const clearClientTotalsCache = () => totalsCache.clear()

/** Lo que ha comprado cada cliente en la tienda actual. */
export async function fetchClientTotals(
  selection: ClientSelection,
  isCurrent: () => boolean
): Promise<Map<string, ClientTotal>> {
  const store = currentStoreFilter()
  const cacheKey = `${store}|${JSON.stringify(selection)}`
  const cached = totalsCache.get(cacheKey)
  if (cached && Date.now() - cached.at < TOTALS_TTL_MS) return cached.totals

  const sales = await fetchPagesInParallel<{
    client_id: string | null
    total: number
    status: string
    created_at: string
  }>((from, to, count) => {
    let query = supabase
      .from('sales')
      .select('client_id, total, status, created_at', count)
      .or(store)
    if ('only' in selection) query = query.in('client_id', selection.only)
    else if (selection.except.length) query = query.not('client_id', 'in', `(${selection.except.join(',')})`)
    return query.order('created_at', { ascending: true }).order('id', { ascending: true }).range(from, to)
  }, isCurrent)

  const totals = new Map<string, ClientTotal>()
  for (const sale of sales) {
    if (!sale.client_id || !isActive(sale)) continue
    const client = totals.get(sale.client_id) || { total: 0, count: 0, last: sale.created_at }
    client.total += Number(sale.total) || 0
    client.count += 1
    if (sale.created_at > client.last) client.last = sale.created_at
    totals.set(sale.client_id, client)
  }
  // Si se canceló a mitad de camino, las sumas están incompletas
  if (isCurrent()) totalsCache.set(cacheKey, { at: Date.now(), totals })
  return totals
}

export type ClientDebt = { total: number; overdue: number }

/** Lo que debe hoy cada cliente en la tienda actual. */
export async function fetchClientDebts(): Promise<Map<string, ClientDebt>> {
  const today = bogotaDayKey(new Date())
  const debts = new Map<string, ClientDebt>()
  for (const credit of await fetchOpenCredits(getCurrentUserStoreId() || MAIN_STORE_ID)) {
    const debt = debts.get(credit.client_id) || { total: 0, overdue: 0 }
    const amount = Number(credit.pending_amount) || 0
    debt.total += amount
    if (credit.due_date && credit.due_date.slice(0, 10) < today) debt.overdue += amount
    debts.set(credit.client_id, debt)
  }
  return debts
}

function fetchSalesSince(
  clientId: string,
  start: Date,
  isCurrent: () => boolean
): Promise<ClientSaleWithItems[]> {
  const store = currentStoreFilter()
  return fetchPagesInParallel<ClientSaleWithItems>(
    (from, to, count) =>
      supabase
        .from('sales')
        .select(
          'id, invoice_number, total, status, payment_method, created_at, sale_items(product_id, product_name, quantity, unit_price, discount, discount_type)',
          count
        )
        .eq('client_id', clientId)
        .or(store)
        .gte('created_at', start.toISOString())
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to),
    isCurrent
  )
}

export function summarizePurchases(sales: ClientSaleWithItems[], period: ClientPeriod): ClientPurchases {
  const byDay = new Map<string, IncomeDay>()
  const products = new Map<string, TopProduct>()
  let count = 0
  let total = 0
  let onCredit = 0

  for (const sale of sales) {
    if (!isActive(sale)) continue
    const amount = Number(sale.total) || 0
    const isCredit = sale.payment_method === 'credit'
    count += 1
    total += amount
    if (isCredit) onCredit += amount

    const date = bogotaDayKey(sale.created_at)
    const day = byDay.get(date) || { date, cash: 0, transfer: 0 }
    day[isCredit ? 'transfer' : 'cash'] += amount
    byDay.set(date, day)

    for (const item of sale.sale_items || []) {
      const id = item.product_id || item.product_name
      const product = products.get(id) || { id, name: item.product_name, quantity: 0, revenue: 0 }
      product.quantity += Number(item.quantity) || 0
      product.revenue += itemRevenue(item)
      products.set(id, product)
    }
  }

  const dates = Array.from(byDay.keys()).sort()
  const span = dates.length ? (Date.parse(dates[dates.length - 1]) - Date.parse(dates[0])) / DAY_MS : 0

  // Todos los días del período, también los que no tuvieron compras.
  // En 12 meses se empieza en el mes de la primera compra, para no mostrar meses vacíos.
  const days: IncomeDay[] = []
  if (dates.length) {
    const from = period === '12m' ? `${dates[0].slice(0, 7)}-01` : bogotaDayKey(clientPeriodStart(period))
    const today = bogotaDayKey(new Date())
    for (let t = Date.parse(from); t <= Date.parse(today); t += DAY_MS) {
      const date = new Date(t).toISOString().slice(0, 10)
      days.push(byDay.get(date) || { date, cash: 0, transfer: 0 })
    }
  }

  return {
    count,
    total,
    onCredit,
    everyDays: dates.length >= 3 ? Math.max(1, Math.round(span / (dates.length - 1))) : null,
    days,
    topProducts: Array.from(products.values())
      .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue)
      .slice(0, 8),
  }
}

export async function fetchClientPurchases(
  clientId: string,
  period: ClientPeriod,
  isCurrent: () => boolean
): Promise<ClientPurchases> {
  return summarizePurchases(await fetchSalesSince(clientId, clientPeriodStart(period), isCurrent), period)
}
