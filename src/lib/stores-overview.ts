import { supabase } from '@/lib/supabase'
import { bogotaDayStartUtc, bogotaYmd } from '@/lib/bogota-day'
import {
  MAIN_STORE_ID,
  bogotaDayKey,
  dayRange,
  isActive,
  storeFilter,
  storeOf,
  type ReportRange,
  type ReportScope,
  type SoldSale,
} from '@/lib/report-service'
import { fetchAllPages } from '@/lib/supabase-pages'

const DAY_MS = 24 * 60 * 60 * 1000
export const CHART_DAYS = 14

export type Amount = { total: number; count: number }
export type Stock = { units: number; products: number }

const NO_AMOUNT: Amount = { total: 0, count: 0 }
const NO_STOCK: Stock = { units: 0, products: 0 }

/** Una tienda sin movimientos no aparece en la suma: vale cero. */
export const amountOf = (map: Map<string, Amount>, storeId: string) => map.get(storeId) ?? NO_AMOUNT
export const stockOf = (map: Map<string, Stock>, storeId: string) => map.get(storeId) ?? NO_STOCK

/** Del 1 de este mes hasta hoy, y los mismos días del mes pasado. */
export function monthRanges(): { current: ReportRange; previous: ReportRange } {
  const { y, m, d } = bogotaYmd()
  const start = bogotaDayStartUtc(y, m, 1)
  // Si el mes pasado fue más corto, la comparación termina en su último día
  const previousEnd = Math.min(bogotaDayStartUtc(y, m - 1, d + 1).getTime(), start.getTime())
  return {
    current: { start, end: dayRange().end },
    previous: { start: bogotaDayStartUtc(y, m - 1, 1), end: new Date(previousEnd) },
  }
}

/** Este mes o los últimos CHART_DAYS días, lo que empiece antes. */
export function detailRange(): ReportRange {
  const { current } = monthRanges()
  const start = Math.min(current.start.getTime(), current.end.getTime() - CHART_DAYS * DAY_MS)
  return { start: new Date(start), end: current.end }
}

/** Lo vendido por cada tienda desde `since`. */
export function soldByStore(sales: SoldSale[], since?: Date): Map<string, Amount> {
  const map = new Map<string, Amount>()
  for (const sale of sales) {
    if (!isActive(sale) || (since && new Date(sale.created_at) < since)) continue
    const { total, count } = amountOf(map, storeOf(sale))
    map.set(storeOf(sale), { total: total + (Number(sale.total) || 0), count: count + 1 })
  }
  return map
}

export const totalOf = (map: Map<string, Amount>): Amount =>
  Array.from(map.values()).reduce((sum, a) => ({ total: sum.total + a.total, count: sum.count + a.count }), NO_AMOUNT)

/** Lo vendido cada uno de los últimos CHART_DAYS días, incluidos los días sin ventas. */
export function soldByDay(sales: SoldSale[]): { date: string; total: number }[] {
  const totals = new Map<string, number>()
  for (const sale of sales) {
    if (!isActive(sale)) continue
    const day = bogotaDayKey(sale.created_at)
    totals.set(day, (totals.get(day) ?? 0) + (Number(sale.total) || 0))
  }
  const today = dayRange().start.getTime()
  return Array.from({ length: CHART_DAYS }, (_, i) => {
    const date = bogotaDayKey(today - (CHART_DAYS - 1 - i) * DAY_MS)
    return { date, total: totals.get(date) ?? 0 }
  })
}

/** Lo que los clientes le deben a cada tienda. */
export async function fetchDebtByStore(scope: ReportScope): Promise<Map<string, Amount>> {
  const credits = await fetchAllPages<{ store_id: string | null; pending_amount: number }>((from, to) =>
    supabase
      .from('credits')
      .select('store_id, pending_amount')
      .not('status', 'in', '(cancelled,completed)')
      .gt('pending_amount', 0)
      .or(storeFilter(scope))
      .order('id')
      .range(from, to)
  )
  const map = new Map<string, Amount>()
  for (const credit of credits) {
    const { total, count } = amountOf(map, storeOf(credit))
    map.set(storeOf(credit), { total: total + (Number(credit.pending_amount) || 0), count: count + 1 })
  }
  return map
}

/** Unidades disponibles. La principal guarda su inventario en el catálogo; las demás, en store_stock. */
export async function fetchStockByStore(scope: ReportScope): Promise<Map<string, Stock>> {
  const [main, branches] = await Promise.all([
    scope === 'all' || scope === MAIN_STORE_ID
      ? fetchAllPages<{ stock_warehouse: number | null; stock_store: number | null }>((from, to) =>
          supabase
            .from('products')
            .select('stock_warehouse, stock_store')
            .or('stock_warehouse.gt.0,stock_store.gt.0')
            .order('id')
            .range(from, to)
        )
      : [],
    scope !== MAIN_STORE_ID
      ? fetchAllPages<{ store_id: string; product_id: string; quantity: number }>((from, to) => {
          const query = supabase.from('store_stock').select('store_id, product_id, quantity').gt('quantity', 0)
          return (scope === 'all' ? query.neq('store_id', MAIN_STORE_ID) : query.eq('store_id', scope))
            .order('id')
            .range(from, to)
        })
      : [],
  ])
  const units = new Map<string, number>()
  const products = new Map<string, Set<string>>()
  for (const row of branches) {
    units.set(row.store_id, (units.get(row.store_id) ?? 0) + Number(row.quantity))
    products.set(row.store_id, (products.get(row.store_id) ?? new Set()).add(row.product_id))
  }
  const map = new Map(Array.from(units, ([id, total]) => [id, { units: total, products: products.get(id)!.size }]))
  if (main.length) {
    map.set(MAIN_STORE_ID, {
      units: main.reduce((sum, p) => sum + (Number(p.stock_warehouse) || 0) + (Number(p.stock_store) || 0), 0),
      products: main.length,
    })
  }
  return map
}

/** Nombres de los usuarios activos de una tienda. */
export async function fetchStoreUsers(storeId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('users')
    .select('name')
    .eq('is_active', true)
    .or(storeFilter(storeId))
    .order('name')
  if (error) throw new Error(error.message)
  return (data ?? []).map((user) => String(user.name).trim())
}

/** Fecha de la última venta, o null si nunca ha vendido. */
export async function fetchLastSale(storeId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('sales')
    .select('created_at')
    .not('status', 'in', '(cancelled,draft)')
    .or(storeFilter(storeId))
    .order('created_at', { ascending: false })
    .limit(1)
  if (error) throw new Error(error.message)
  return data?.[0]?.created_at ?? null
}
