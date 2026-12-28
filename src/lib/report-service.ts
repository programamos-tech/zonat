import { supabase } from '@/lib/supabase'
import { bogotaDayRangeForInstant, bogotaDayStartUtc } from '@/lib/bogota-day'
import { fetchAllPages, runPool } from '@/lib/supabase-pages'
import type { IncomeDay } from '@/lib/income-trend'

export const MAIN_STORE_ID = '00000000-0000-0000-0000-000000000001'
const DAY_MS = 24 * 60 * 60 * 1000
const CHUNK_DAYS = 3
const MAX_PARALLEL = 8
export const TREND_DAYS = 15

/** Una tienda (su id) o todas. */
export type ReportScope = string | 'all'

/** Inicio inclusive y fin exclusivo. */
export type ReportRange = { start: Date; end: Date }

export type ReportSale = {
  id: string
  total: number
  status: string
  payment_method: string
  created_at: string
  store_id: string | null
  client_id: string | null
  sale_payments: { payment_type: string; amount: number }[] | null
}

export type ReportSaleItem = {
  product_id: string | null
  product_name: string
  quantity: number
  unit_price: number
  discount: number | null
  discount_type: string | null
}

type ReportSaleWithItems = {
  id: string
  status: string
  payment_method: string
  store_id: string | null
  sale_items: ReportSaleItem[] | null
}

export type ReportAbono = {
  id: string
  amount: number
  payment_method: string
  payment_date: string
  status: string | null
  store_id: string | null
}

export type OpenCredit = {
  id: string
  client_id: string
  client_name: string
  invoice_number: string
  pending_amount: number
  status: string
  due_date: string | null
  updated_at: string | null
  created_at: string
}

export type TopProduct = { id: string; name: string; quantity: number; revenue: number }

// ---------- Rangos ----------

export const dayRange = (date: Date = new Date()): ReportRange => {
  const { start, endExclusive } = bogotaDayRangeForInstant(date)
  return { start, end: endExclusive }
}

export const daysRange = (from: Date, to: Date): ReportRange => {
  const [a, b] = from <= to ? [from, to] : [to, from]
  return { start: dayRange(a).start, end: dayRange(b).end }
}

export const yearRange = (year: number): ReportRange => ({
  start: bogotaDayStartUtc(year, 1, 1),
  end: bogotaDayStartUtc(year + 1, 1, 1),
})

/** Los TREND_DAYS días que terminan en el día del período. */
export const trendRange = (range: ReportRange): ReportRange => ({
  start: new Date(range.end.getTime() - TREND_DAYS * DAY_MS),
  end: range.end,
})

/** 'AAAA-MM-DD' en hora de Colombia (UTC−5 fijo). Sin Intl: se usa sobre decenas de miles de filas. */
export const bogotaDayKey = (date: string | number | Date): string =>
  new Date(new Date(date).getTime() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10)

// ---------- Consultas ----------

export function storeFilter(scope: ReportScope): string {
  if (scope === 'all') return 'store_id.is.null,store_id.not.is.null'
  return scope === MAIN_STORE_ID ? `store_id.is.null,store_id.eq.${scope}` : `store_id.eq.${scope}`
}

/** Las filas antiguas sin tienda son de la principal. */
export const storeOf = (row: { store_id: string | null }) => row.store_id || MAIN_STORE_ID

/** Parte el rango en tramos cortos para pedirlos al mismo tiempo, sin días futuros. */
function splitRange({ start, end }: ReportRange): ReportRange[] {
  const last = Math.min(end.getTime(), dayRange().end.getTime())
  const chunks: ReportRange[] = []
  for (let from = start.getTime(); from < last; from += CHUNK_DAYS * DAY_MS) {
    chunks.push({ start: new Date(from), end: new Date(Math.min(from + CHUNK_DAYS * DAY_MS, last)) })
  }
  return chunks
}

async function fetchSales<T>(
  scope: ReportScope,
  range: ReportRange,
  columns: string,
  isCurrent: () => boolean
): Promise<T[]> {
  const store = storeFilter(scope)
  const parts = await runPool(splitRange(range), MAX_PARALLEL, async (chunk) => {
    // El usuario ya cambió de período: no seguir pidiendo
    if (!isCurrent()) return []
    return fetchAllPages<T>((from, to) =>
      supabase
        .from('sales')
        .select(columns)
        .or(store)
        .gte('created_at', chunk.start.toISOString())
        .lt('created_at', chunk.end.toISOString())
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(from, to)
    )
  })
  return parts.flat()
}

export const fetchReportSales = (scope: ReportScope, range: ReportRange, isCurrent: () => boolean) =>
  fetchSales<ReportSale>(
    scope,
    range,
    'id, total, status, payment_method, created_at, store_id, client_id, sale_payments(payment_type, amount)',
    isCurrent
  )

export type SoldSale = Pick<ReportSale, 'id' | 'total' | 'status' | 'created_at' | 'store_id' | 'client_id'>

/** Solo lo necesario para sumar lo vendido, sin los pagos. */
export const fetchSoldSales = (scope: ReportScope, range: ReportRange, isCurrent: () => boolean = () => true) =>
  fetchSales<SoldSale>(scope, range, 'id, total, status, created_at, store_id, client_id', isCurrent)

const fetchSalesWithItems = (scope: ReportScope, range: ReportRange, isCurrent: () => boolean) =>
  fetchSales<ReportSaleWithItems>(
    scope,
    range,
    'id, status, payment_method, store_id, sale_items(product_id, product_name, quantity, unit_price, discount, discount_type)',
    isCurrent
  )

export function fetchReportAbonos(scope: ReportScope, range: ReportRange): Promise<ReportAbono[]> {
  const store = storeFilter(scope)
  return fetchAllPages<ReportAbono>((from, to) =>
    supabase
      .from('payment_records')
      .select('id, amount, payment_method, payment_date, status, store_id')
      .or(store)
      .gte('payment_date', range.start.toISOString())
      .lt('payment_date', range.end.toISOString())
      .order('payment_date', { ascending: false })
      .order('id', { ascending: false })
      .range(from, to)
  )
}

export function fetchOpenCredits(scope: ReportScope): Promise<OpenCredit[]> {
  const store = storeFilter(scope)
  return fetchAllPages<OpenCredit>((from, to) =>
    supabase
      .from('credits')
      .select('id, client_id, client_name, invoice_number, pending_amount, status, due_date, updated_at, created_at')
      .in('status', ['pending', 'partial'])
      .gt('pending_amount', 0)
      .or(store)
      .order('updated_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, to)
  )
}

async function fetchAbonoProfit(storeId: string, range: ReportRange): Promise<number> {
  const res = await fetch('/api/reportes/abono-gross-profit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      storeId,
      startDate: range.start.toISOString(),
      endDate: new Date(range.end.getTime() - 1).toISOString(),
    }),
  })
  if (!res.ok) throw new Error(`abono-gross-profit HTTP ${res.status}`)
  return Number((await res.json()).grossProfit) || 0
}

// ---------- Cálculos ----------

export const isActive = (sale: { status: string }) => sale.status !== 'cancelled' && sale.status !== 'draft'

/** Dinero que entró por una venta. Una venta a crédito no suma hasta que la abonan. */
function saleIncome(sale: ReportSale): { cash: number; transfer: number } {
  const income = { cash: 0, transfer: 0 }
  if (sale.sale_payments?.length) {
    for (const payment of sale.sale_payments) {
      if (payment.payment_type === 'cash') income.cash += Number(payment.amount) || 0
      else if (payment.payment_type === 'transfer') income.transfer += Number(payment.amount) || 0
    }
  } else if (sale.payment_method === 'cash') {
    income.cash = Number(sale.total) || 0
  } else if (sale.payment_method === 'transfer') {
    income.transfer = Number(sale.total) || 0
  }
  return income
}

function abonoIncome(abono: ReportAbono): { cash: number; transfer: number } {
  const amount = abono.status === 'cancelled' ? 0 : Number(abono.amount) || 0
  return {
    cash: abono.payment_method === 'cash' || abono.payment_method === 'efectivo' ? amount : 0,
    transfer: abono.payment_method === 'transfer' ? amount : 0,
  }
}

export function summarizeIncome(sales: ReportSale[], abonos: ReportAbono[]) {
  const fromSales = { cash: 0, transfer: 0 }
  const fromAbonos = { cash: 0, transfer: 0 }
  let salesCount = 0
  let soldTotal = 0
  let soldOnCredit = 0

  for (const sale of sales) {
    if (!isActive(sale)) continue
    salesCount += 1
    soldTotal += Number(sale.total) || 0
    if (sale.payment_method === 'credit') soldOnCredit += Number(sale.total) || 0
    const income = saleIncome(sale)
    fromSales.cash += income.cash
    fromSales.transfer += income.transfer
  }
  for (const abono of abonos) {
    const income = abonoIncome(abono)
    fromAbonos.cash += income.cash
    fromAbonos.transfer += income.transfer
  }

  const cash = fromSales.cash + fromAbonos.cash
  const transfer = fromSales.transfer + fromAbonos.transfer
  return { fromSales, fromAbonos, cash, transfer, total: cash + transfer, salesCount, soldTotal, soldOnCredit }
}

export type StoreReport = {
  id: string
  name: string
  salesCount: number
  sold: number
  income: number
}

/** Lo vendido y lo cobrado por cada tienda, de mayor a menor. */
export function summarizeByStore(
  stores: { id: string; name: string }[],
  sales: ReportSale[],
  abonos: ReportAbono[]
): StoreReport[] {
  return stores
    .map(({ id, name }) => {
      const summary = summarizeIncome(
        sales.filter((sale) => storeOf(sale) === id),
        abonos.filter((abono) => storeOf(abono) === id)
      )
      return { id, name, salesCount: summary.salesCount, sold: summary.soldTotal, income: summary.total }
    })
    .sort((a, b) => b.sold - a.sold)
}

/** Clientes que en realidad son tiendas propias (los crea el sistema con documento STORE-…). */
export async function fetchStoreClientIds(): Promise<Set<string>> {
  const rows = await fetchAllPages<{ id: string }>((from, to) =>
    supabase.from('clients').select('id').ilike('document', 'STORE-%').order('id').range(from, to)
  )
  return new Set(rows.map((row) => row.id))
}

/** Lo que una tienda propia le vendió a otra: al sumar todas, esa mercancía cuenta dos veces. */
export const soldBetweenStores = (sales: SoldSale[], storeClientIds: Set<string>): number =>
  sales
    .filter((sale) => isActive(sale) && sale.client_id && storeClientIds.has(sale.client_id))
    .reduce((sum, sale) => sum + (Number(sale.total) || 0), 0)

/** `credits` viene ordenado del movimiento más reciente al más antiguo. */
export function summarizeCredits(credits: OpenCredit[]) {
  const today = bogotaDayKey(new Date())
  const debtOf = (list: OpenCredit[]) => list.reduce((sum, c) => sum + (Number(c.pending_amount) || 0), 0)
  // due_date se guarda como medianoche UTC del día de vencimiento
  const overdue = credits.filter((c) => c.due_date && c.due_date.slice(0, 10) < today)
  return {
    debt: debtOf(credits),
    count: credits.length,
    overdueCount: overdue.length,
    overdueDebt: debtOf(overdue),
    recent: credits.slice(0, 5),
  }
}

/** Ingresos de cada día del rango hasta hoy, incluidos los días sin ingresos. */
export function buildIncomeDays(range: ReportRange, sales: ReportSale[], abonos: ReportAbono[]): IncomeDay[] {
  const days = new Map<string, IncomeDay>()
  const end = Math.min(range.end.getTime(), dayRange().end.getTime())
  for (let time = range.start.getTime(); time < end; time += DAY_MS) {
    const date = bogotaDayKey(time)
    days.set(date, { date, cash: 0, transfer: 0 })
  }
  const add = (date: string, income: { cash: number; transfer: number }) => {
    const day = days.get(bogotaDayKey(date))
    if (!day) return
    day.cash += income.cash
    day.transfer += income.transfer
  }
  for (const sale of sales) if (isActive(sale)) add(sale.created_at, saleIncome(sale))
  for (const abono of abonos) add(abono.payment_date, abonoIncome(abono))
  return Array.from(days.values())
}

export function itemRevenue(item: ReportSaleItem): number {
  const base = (Number(item.quantity) || 0) * (Number(item.unit_price) || 0)
  const discount = Number(item.discount) || 0
  return Math.max(0, base - (item.discount_type === 'percentage' ? (base * discount) / 100 : discount))
}

/** Costo por tienda y producto. Una tienda pequeña usa su propio costo; si no tiene, el del catálogo. */
async function fetchCosts(productIds: string[], storeIds: string[]) {
  const chunks: string[][] = []
  for (let i = 0; i < productIds.length; i += 100) chunks.push(productIds.slice(i, i + 100))
  const branches = storeIds.filter((id) => id !== MAIN_STORE_ID)

  const [products, stock] = await Promise.all([
    runPool(chunks, MAX_PARALLEL, (ids) =>
      fetchAllPages<{ id: string; cost: number | null }>((from, to) =>
        supabase.from('products').select('id, cost').in('id', ids).order('id').range(from, to)
      )
    ),
    runPool(branches.length ? chunks : [], MAX_PARALLEL, (ids) =>
      fetchAllPages<{ store_id: string; product_id: string; cost: number | null }>((from, to) =>
        supabase
          .from('store_stock')
          .select('store_id, product_id, cost')
          .in('store_id', branches)
          .in('product_id', ids)
          .order('store_id')
          .order('product_id')
          .range(from, to)
      )
    ),
  ])
  const base = new Map(products.flat().map((p) => [p.id, Number(p.cost) || 0]))
  const own = new Map(stock.flat().map((s) => [`${s.store_id}|${s.product_id}`, Number(s.cost) || 0]))
  return (storeId: string, productId: string | null) =>
    Math.max(0, own.get(`${storeId}|${productId}`) || base.get(productId || '') || 0)
}

/** Unidades y dinero de cada producto en estas ventas. */
function tallyProducts(sales: ReportSaleWithItems[]): TopProduct[] {
  const products = new Map<string, TopProduct>()
  for (const sale of sales) {
    for (const item of sale.sale_items || []) {
      const id = item.product_id || item.product_name
      const product = products.get(id) || { id, name: item.product_name, quantity: 0, revenue: 0 }
      product.quantity += Number(item.quantity) || 0
      product.revenue += itemRevenue(item)
      products.set(id, product)
    }
  }
  return Array.from(products.values())
}

/** Los productos que más dinero venden. */
export async function fetchTopByRevenue(
  scope: ReportScope,
  range: ReportRange,
  isCurrent: () => boolean
): Promise<TopProduct[]> {
  const sales = await fetchSalesWithItems(scope, range, isCurrent)
  return tallyProducts(sales.filter(isActive))
    .sort((a, b) => b.revenue - a.revenue || b.quantity - a.quantity)
    .slice(0, 5)
}

export type Profit = { sales: number; abonos: number }

/** Productos más vendidos y, si se pide, ganancia bruta de cada tienda (ventas cobradas + abonos). */
export async function fetchProductReport(
  scope: ReportScope,
  range: ReportRange,
  { storeIds, withProfit, isCurrent }: { storeIds: string[]; withProfit: boolean; isCurrent: () => boolean }
): Promise<{ topProducts: TopProduct[]; profitByStore: Map<string, Profit> | null }> {
  const [sales, abonoProfits] = await Promise.all([
    fetchSalesWithItems(scope, range, isCurrent),
    // Si falla, la ganancia queda sin mostrar; los productos sí salen
    withProfit
      ? runPool(storeIds, 3, (id) => fetchAbonoProfit(id, range)).catch((error) => {
          console.error('[Reportes] Ganancia de abonos:', error)
          return null
        })
      : null,
  ])
  const active = sales.filter(isActive)

  const topProducts = tallyProducts(active)
    .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue)
    .slice(0, 5)

  if (abonoProfits === null || !isCurrent()) return { topProducts, profitByStore: null }

  // El margen de una venta a crédito se reconoce con cada abono, no al vender
  const paid = active.filter((sale) => sale.payment_method !== 'credit')
  try {
    const productIds = new Set(paid.flatMap((sale) => (sale.sale_items || []).map((item) => item.product_id)))
    const costOf = await fetchCosts(
      Array.from(productIds).filter((id): id is string => Boolean(id)),
      storeIds
    )
    const profitByStore = new Map(storeIds.map((id, i) => [id, { sales: 0, abonos: abonoProfits[i] }]))
    for (const sale of paid) {
      const profit = profitByStore.get(storeOf(sale))
      if (!profit) continue
      for (const item of sale.sale_items || []) {
        profit.sales += itemRevenue(item) - costOf(storeOf(sale), item.product_id) * (Number(item.quantity) || 0)
      }
    }
    return { topProducts, profitByStore }
  } catch (error) {
    console.error('[Reportes] Costos de productos:', error)
    return { topProducts, profitByStore: null }
  }
}

/** Garantías completadas, contadas por la fecha en que se crearon. */
export async function countCompletedWarranties(scope: ReportScope, range: ReportRange): Promise<number> {
  const { count, error } = await supabase
    .from('warranties')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'completed')
    .or(storeFilter(scope))
    .gte('created_at', range.start.toISOString())
    .lt('created_at', range.end.toISOString())
  if (error) throw error
  return count ?? 0
}

/** Años con ventas, del más reciente al más antiguo. */
export async function fetchSalesYears(): Promise<number[]> {
  const { data } = await supabase
    .from('sales')
    .select('created_at')
    .order('created_at', { ascending: true })
    .limit(1)
  const current = Number(bogotaDayKey(new Date()).slice(0, 4))
  const first = data?.[0] ? Number(bogotaDayKey(data[0].created_at).slice(0, 4)) : current
  return Array.from({ length: current - first + 1 }, (_, i) => current - i)
}
