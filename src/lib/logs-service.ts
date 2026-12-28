import { supabaseAdmin } from './supabase'
import { getCurrentUserStoreId } from './store-helper'
import { bogotaDayQueryBounds } from './bogota-day'

const MAIN_STORE_ID = '00000000-0000-0000-0000-000000000001'

export interface LogEntry {
  id: string
  user_id: string | null
  /** Vacío si no quedó registrado quién fue */
  user_name: string
  action: string
  module: string
  details: Record<string, unknown>
  created_at: string
}

export type LogGroup = 'all' | 'sales' | 'credits' | 'inventory' | 'clients' | 'warranties' | 'users'

export type LogQuery = { group: LogGroup; search: string; userId: string; page: number; pageSize: number }

export type LogDaySummary = { total: number; sales: number; payments: number; cancelled: number }

/** Condición "o" de cada grupo. Las ventas a crédito cuentan en Ventas y en Créditos. */
const GROUP_FILTER: Record<Exclude<LogGroup, 'all'>, string> = {
  sales: 'module.eq.sales',
  credits: 'module.eq.credits,action.eq.credit_sale_create,and(action.eq.sale_cancel,details->>isCreditSale.eq.true)',
  inventory: 'module.in.(products,transfers,categories)',
  clients: 'module.eq.clients',
  warranties: 'module.eq.warranties',
  users: 'module.in.(roles,auth)',
}

const SEARCH_FIELDS = ['description', 'clientName', 'invoiceNumber', 'productReference', 'transferNumber', 'items', 'products']

/** La tienda principal también ve lo antiguo que quedó sin tienda. */
function storeFilter(): string {
  const storeId = getCurrentUserStoreId()
  return !storeId || storeId === MAIN_STORE_ID ? `store_id.is.null,store_id.eq.${MAIN_STORE_ID}` : `store_id.eq.${storeId}`
}

/** Deja solo los datos que se pueden mostrar. */
function cleanDetails(details: unknown): Record<string, unknown> {
  if (!details || typeof details !== 'object' || Array.isArray(details)) return {}
  const clean = { ...(details as Record<string, unknown>) }
  if (clean.changes && typeof clean.changes === 'object' && !Array.isArray(clean.changes)) {
    const changes = { ...(clean.changes as Record<string, unknown>) }
    delete changes.password
    clean.changes = changes
  }
  return clean
}

export class LogsService {
  /** Una página de actividades, de la más reciente a la más vieja. Lanza error si no se pudo consultar. */
  static async getPage({ group, search, userId, page, pageSize }: LogQuery): Promise<{ logs: LogEntry[]; total: number }> {
    const from = (page - 1) * pageSize
    let query = supabaseAdmin
      .from('logs')
      .select('id, user_id, action, module, details, created_at, users!fk_logs_user_id(name)', { count: 'exact' })
      .or(storeFilter())

    if (group !== 'all') query = query.or(GROUP_FILTER[group])
    if (userId) query = query.eq('user_id', userId)

    // Comillas, comodines y barras romperían el filtro
    const term = search.replace(/["\\%*_]/g, ' ').trim()
    if (term) query = query.or(SEARCH_FIELDS.map((field) => `details->>${field}.ilike."*${term}*"`).join(','))

    const { data, error, count } = await query.order('created_at', { ascending: false }).range(from, from + pageSize - 1)
    // Página más allá del final: no es una falla, solo no hay nada ahí
    if (error?.code === 'PGRST103') return { logs: [], total: 0 }
    if (error) throw error

    const logs = (data ?? []).map((row) => {
      const user = row.users as { name?: string } | { name?: string }[] | null
      return {
        id: row.id as string,
        user_id: row.user_id as string | null,
        user_name: (Array.isArray(user) ? user[0]?.name : user?.name)?.trim() ?? '',
        action: (row.action as string) ?? '',
        module: (row.module as string) ?? '',
        details: cleanDetails(row.details),
        created_at: row.created_at as string,
      }
    })
    return { logs, total: count ?? 0 }
  }

  /** Cuánto se ha hecho hoy (día de Colombia). */
  static async getTodaySummary(): Promise<LogDaySummary> {
    const { startIso } = bogotaDayQueryBounds()
    const count = async (actions?: string[]) => {
      let query = supabaseAdmin
        .from('logs')
        .select('id', { count: 'exact', head: true })
        .or(storeFilter())
        .gte('created_at', startIso)
      if (actions) query = query.in('action', actions)
      const { count: total, error } = await query
      if (error) throw error
      return total ?? 0
    }
    const [total, sales, payments, cancelled] = await Promise.all([
      count(),
      count(['sale_create', 'credit_sale_create']),
      count(['credit_payment']),
      count(['sale_cancel']),
    ])
    return { total, sales, payments, cancelled }
  }

  /** Personas para el filtro: todas en la tienda principal, y solo las propias en las demás. */
  static async getUsers(): Promise<{ id: string; name: string }[]> {
    const storeId = getCurrentUserStoreId()
    let query = supabaseAdmin.from('users').select('id, name').order('name')
    if (storeId && storeId !== MAIN_STORE_ID) query = query.eq('store_id', storeId)
    const { data, error } = await query
    if (error) throw error
    return (data ?? []).map((user) => ({ id: user.id as string, name: ((user.name as string) ?? '').trim() }))
  }
}
