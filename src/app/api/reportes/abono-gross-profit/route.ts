import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { getRequestUser, userHasPermission } from '@/lib/api-auth'
import { fetchAllPages, runPool } from '@/lib/supabase-pages'

type SaleItemRow = {
  sale_id: string
  product_id: string
  quantity: number
  unit_price: number
  discount: number | null
  discount_type: string | null
}

/** Consulta por lotes de ids (una lista muy larga no cabe en la URL), varios a la vez. */
async function fetchByIds<T>(
  ids: string[],
  page: (chunk: string[], from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>
): Promise<T[]> {
  const chunks: string[][] = []
  for (let i = 0; i < ids.length; i += 100) chunks.push(ids.slice(i, i + 100))
  const parts = await runPool(chunks, 6, (chunk) => fetchAllPages<T>((from, to) => page(chunk, from, to)))
  return parts.flat()
}

function saleMarginFromItems(
  items: SaleItemRow[],
  costByProductId: Map<string, number>
): number {
  return items.reduce((sum, item) => {
    const cost = costByProductId.get(item.product_id) || 0
    const qty = Number(item.quantity) || 0
    const unitPrice = Number(item.unit_price) || 0
    const baseTotal = qty * unitPrice
    const discount = Number(item.discount) || 0
    const discountAmount =
      item.discount_type === 'percentage' ? (baseTotal * discount) / 100 : discount
    const afterDiscount = Math.max(0, baseTotal - discountAmount)
    const realUnit = qty > 0 ? afterDiscount / qty : 0
    return sum + (realUnit - cost) * qty
  }, 0)
}

/**
 * POST /api/reportes/abono-gross-profit
 * Calcula ganancia bruta de abonos del período en servidor (service role),
 * sin depender de la ventana de ~15 días ni del join payments en el browser.
 */
export async function POST(request: NextRequest) {
  try {
    const user = await getRequestUser()
    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
    }
    if (!userHasPermission(user, 'dashboard', 'view')) {
      return NextResponse.json({ error: 'Sin permiso' }, { status: 403 })
    }

    const body = await request.json()
    const storeId = typeof body.storeId === 'string' ? body.storeId : null
    const startDate = typeof body.startDate === 'string' ? body.startDate : null
    const endDate = typeof body.endDate === 'string' ? body.endDate : null

    if (!startDate || !endDate) {
      return NextResponse.json(
        { error: 'Faltan startDate y endDate' },
        { status: 400 }
      )
    }

    if (storeId && !/^[0-9a-f-]{36}$/i.test(storeId)) {
      return NextResponse.json({ error: 'storeId inválido' }, { status: 400 })
    }

    const MAIN_STORE_ID = '00000000-0000-0000-0000-000000000001'

    const storeFilter =
      !storeId || storeId === MAIN_STORE_ID
        ? `store_id.is.null,store_id.eq.${MAIN_STORE_ID}`
        : `store_id.eq.${storeId}`

    const paymentRows = await fetchAllPages<{
      id: string
      amount: number
      payment_id: string
      status: string | null
    }>((from, to) =>
      supabaseAdmin
        .from('payment_records')
        .select('id, amount, payment_id, status')
        .gte('payment_date', startDate)
        .lte('payment_date', endDate)
        .or(storeFilter)
        .order('id')
        .range(from, to)
    )

    const activePayments = paymentRows.filter(
      (p) => p.status !== 'cancelled' && Number(p.amount) > 0
    )
    if (activePayments.length === 0) {
      return NextResponse.json({
        grossProfit: 0,
        paymentsCount: 0,
        resolvedSales: 0,
      })
    }

    const paymentIds = Array.from(
      new Set(activePayments.map((p) => p.payment_id).filter(Boolean))
    )

    const saleIdByPaymentId = new Map<string, string>()
    const pays = await fetchByIds<{ id: string; sale_id: string | null }>(paymentIds, (chunk, from, to) =>
      supabaseAdmin.from('payments').select('id, sale_id').in('id', chunk).order('id').range(from, to)
    )
    for (const p of pays) if (p.sale_id) saleIdByPaymentId.set(p.id, p.sale_id)

    const paymentsWithSale = activePayments
      .map((p) => ({
        amount: Number(p.amount) || 0,
        saleId: saleIdByPaymentId.get(p.payment_id),
      }))
      .filter((p): p is { amount: number; saleId: string } => Boolean(p.saleId))

    const saleIds = Array.from(new Set(paymentsWithSale.map((p) => p.saleId)))
    if (saleIds.length === 0) {
      return NextResponse.json({
        grossProfit: 0,
        paymentsCount: activePayments.length,
        resolvedSales: 0,
        unresolvedPayments: activePayments.length,
      })
    }

    const [sales, items, credits] = await Promise.all([
      fetchByIds<{ id: string; total: number; status: string }>(saleIds, (chunk, from, to) =>
        supabaseAdmin.from('sales').select('id, total, status').in('id', chunk).order('id').range(from, to)
      ),
      fetchByIds<SaleItemRow>(saleIds, (chunk, from, to) =>
        supabaseAdmin
          .from('sale_items')
          .select('sale_id, product_id, quantity, unit_price, discount, discount_type')
          .in('sale_id', chunk)
          .order('id')
          .range(from, to)
      ),
      fetchByIds<{ sale_id: string; total_amount: number; status: string }>(saleIds, (chunk, from, to) =>
        supabaseAdmin
          .from('credits')
          .select('sale_id, total_amount, status')
          .in('sale_id', chunk)
          .order('id')
          .range(from, to)
      ),
    ])

    const saleById = new Map(
      sales.map((s) => [
        s.id as string,
        { total: Number(s.total) || 0, status: s.status as string },
      ])
    )

    const itemsBySale = new Map<string, SaleItemRow[]>()
    for (const item of items) {
      const list = itemsBySale.get(item.sale_id) || []
      list.push(item)
      itemsBySale.set(item.sale_id, list)
    }

    const creditBySaleId = new Map(
      credits
        .filter((c) => c.sale_id)
        .map((c) => [
          c.sale_id as string,
          {
            totalAmount: Number(c.total_amount) || 0,
            status: c.status as string,
          },
        ])
    )

    const productIds = Array.from(
      new Set(items.map((i) => i.product_id).filter(Boolean))
    )

    const costByProductId = new Map<string, number>()

    if (productIds.length > 0) {
      const products = await fetchByIds<{ id: string; cost: number | null }>(productIds, (chunk, from, to) =>
        supabaseAdmin.from('products').select('id, cost').in('id', chunk).order('id').range(from, to)
      )
      for (const p of products) if (Number(p.cost) > 0) costByProductId.set(p.id, Number(p.cost))

      if (storeId && storeId !== MAIN_STORE_ID) {
        const stock = await fetchByIds<{ product_id: string; cost: number | null }>(productIds, (chunk, from, to) =>
          supabaseAdmin
            .from('store_stock')
            .select('product_id, cost')
            .eq('store_id', storeId)
            .in('product_id', chunk)
            .order('product_id')
            .range(from, to)
        )
        for (const row of stock) if (Number(row.cost) > 0) costByProductId.set(row.product_id, Number(row.cost))
      }
    }

    const marginBySaleId = new Map<string, number>()
    for (const saleId of saleIds) {
      const sale = saleById.get(saleId)
      if (!sale || sale.status === 'cancelled' || sale.status === 'draft') {
        marginBySaleId.set(saleId, 0)
        continue
      }
      const credit = creditBySaleId.get(saleId)
      if (credit?.status === 'cancelled') {
        marginBySaleId.set(saleId, 0)
        continue
      }
      marginBySaleId.set(
        saleId,
        saleMarginFromItems(itemsBySale.get(saleId) || [], costByProductId)
      )
    }

    let grossProfit = 0
    let resolved = 0
    for (const payment of paymentsWithSale) {
      const sale = saleById.get(payment.saleId)
      if (!sale || sale.status === 'cancelled' || sale.status === 'draft') continue

      const credit = creditBySaleId.get(payment.saleId)
      if (credit?.status === 'cancelled') continue

      const saleMargin = marginBySaleId.get(payment.saleId) || 0
      const creditBase =
        credit && credit.totalAmount > 0 ? credit.totalAmount : sale.total
      if (creditBase <= 0 || payment.amount <= 0) continue

      grossProfit += saleMargin * (payment.amount / creditBase)
      resolved += 1
    }

    return NextResponse.json({
      grossProfit: Math.round(grossProfit),
      paymentsCount: activePayments.length,
      resolvedSales: saleIds.length,
      resolvedPayments: resolved,
    })
  } catch (error) {
    console.error('[abono-gross-profit]', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Error interno' },
      { status: 500 }
    )
  }
}
