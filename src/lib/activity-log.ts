import type { LogEntry } from '@/lib/logs-service'
import { bogotaDateLabel } from '@/lib/bogota-day'
import { MODULES, normalizePermissions, roleLabel } from '@/lib/user-access'

/** Convierte cada registro guardado en algo que se pueda leer. */

type Data = Record<string, unknown>

/** Los mismos colores de los estados de Créditos y Ventas */
export type ActivityTone = 'completed' | 'partial' | 'pending' | 'cancelled' | 'none'

export type ActivityProduct = {
  name: string
  reference: string
  quantity: number
  unitPrice?: number
  /** Cómo quedó el inventario: "Local 28 → 27" */
  stock: string[]
}

export type ActivityChange = { label: string; from: string; to: string }

export type Activity = {
  title: string
  tone: ActivityTone
  /** Con quién o con qué fue */
  subject: string
  amount?: number
  facts: [string, string][]
  products: { title: string; items: ActivityProduct[]; more: number }[]
  changes: ActivityChange[]
  note?: string
  /** Factura que se puede abrir */
  saleId?: string
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '')
const num = (value: unknown): number => Number(value) || 0
const obj = (value: unknown): Data => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : {})
const list = (value: unknown): Data[] => (Array.isArray(value) ? value.map(obj) : [])
const money = (value: unknown) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(num(value))
const count = (n: number, one: string, many: string) => `${n.toLocaleString('es-CO')} ${n === 1 ? one : many}`
const units = (n: number) => count(n, 'unidad', 'unidades')
const move = (place: string, from: unknown, to: unknown) =>
  `${place} ${num(from).toLocaleString('es-CO')} → ${num(to).toLocaleString('es-CO')}`

const PAYMENT: Record<string, string> = { cash: 'Efectivo', transfer: 'Transferencia', mixed: 'Mixto', credit: 'Crédito' }
const CLIENT_TYPE: Record<string, string> = { mayorista: 'Mayorista', minorista: 'Minorista', consumidor_final: 'Consumidor final' }

/** Deja solo los datos que sí tienen algo. */
const facts = (...rows: [string, string][]): [string, string][] =>
  rows.filter(([, value]) => value && value !== 'Sin email' && value !== 'N/A')

function stockMoves(info: Data): string[] {
  const moves: string[] = []
  if (num(info.storeDeduction) > 0) moves.push(move('Local', info.previousStoreStock, info.newStoreStock))
  if (num(info.warehouseDeduction) > 0) moves.push(move('Bodega', info.previousWarehouseStock, info.newWarehouseStock))
  return moves
}

function product(item: Data, quantity: unknown, stock: string[] = []): ActivityProduct {
  const amount = num(quantity)
  const unitPrice =
    item.unitPrice != null ? num(item.unitPrice) : item.totalPrice != null && amount > 0 ? num(item.totalPrice) / amount : undefined
  return { name: text(item.productName) || 'Producto', reference: text(item.productReference), quantity: amount, unitPrice, stock }
}

function returnedProducts(updates: unknown): ActivityProduct[] {
  return list(updates).map((u) =>
    product(
      u,
      u.quantityReturned,
      u.newStoreStock != null
        ? [move('Local', u.previousStoreStock, u.newStoreStock)]
        : u.newWarehouseStock != null
          ? [move('Bodega', u.previousWarehouseStock, u.newWarehouseStock)]
          : []
    )
  )
}

const show = (value: unknown, format: (value: unknown) => string = text) =>
  value === null || value === undefined || value === '' ? 'Vacío' : format(value) || 'Vacío'

function change(label: string, from: unknown, to: unknown, format?: (value: unknown) => string): ActivityChange[] {
  const before = show(from, format)
  const after = show(to, format)
  return before === after ? [] : [{ label, from: before, to: after }]
}

function saleActivity(log: LogEntry, d: Data): Partial<Activity> {
  if (log.action === 'sale_create' || log.action === 'credit_sale_create') {
    const credit = log.action === 'credit_sale_create'
    const items = list(d.items)
    const due = text(d.dueDate).slice(0, 10)
    return {
      title: credit ? 'Venta a crédito' : 'Venta',
      tone: credit ? 'partial' : 'completed',
      subject: [text(d.clientName), text(d.invoiceNumber)].filter(Boolean).join(' · '),
      amount: num(d.total),
      saleId: text(d.saleId),
      facts: facts(
        ['Cliente', text(d.clientName)],
        ['Factura', text(d.invoiceNumber)],
        ['Pago', PAYMENT[text(d.paymentMethod)] ?? text(d.paymentMethod)],
        ['Vence', credit && due ? bogotaDateLabel(`${due}T12:00:00Z`, { day: 'numeric', month: 'short', year: 'numeric' }) : '']
      ),
      products: [
        {
          title: 'Productos vendidos',
          items: items.map((item) => product(item, item.quantity, stockMoves(obj(item.stockInfo)))),
          more: Math.max(0, num(d.itemsCount) - items.length),
        },
      ],
    }
  }
  if (log.action === 'sale_cancel') {
    const returned = returnedProducts(obj(d.stockReturnInfo).successfulUpdates)
    return {
      title: d.isCreditSale === true ? 'Venta a crédito anulada' : 'Venta anulada',
      tone: 'cancelled',
      subject: [text(d.clientName), text(d.invoiceNumber)].filter(Boolean).join(' · ') || text(d.reason),
      amount: num(d.totalRefund) || undefined,
      saleId: text(d.saleId),
      facts: facts(['Cliente', text(d.clientName)], ['Factura', text(d.invoiceNumber)], ['Motivo', text(d.reason)]),
      products: [{ title: 'Volvieron al inventario', items: returned, more: 0 }],
      note: returned.length === 0 ? 'No quedó registrado qué productos volvieron al inventario.' : undefined,
    }
  }
  if (log.action === 'sale_stock_deduction') {
    return {
      title: 'Salida por venta',
      subject: text(d.productName),
      products: [{ title: 'Producto', items: [product(d, d.quantityDeducted, stockMoves(d))], more: 0 }],
    }
  }
  if (log.action === 'sale_draft_create') return { title: 'Borrador de venta', amount: num(d.total) || undefined }
  if (log.action === 'sale_update') return { title: 'Borrador editado', saleId: text(d.saleId) }
  return {}
}

function creditActivity(log: LogEntry, d: Data): Partial<Activity> {
  const subject = [text(d.clientName), text(d.invoiceNumber)].filter(Boolean).join(' · ')
  if (log.action === 'credit_payment') {
    const mixed = d.paymentMethod === 'mixed'
    return {
      title: d.isCompleted === true ? 'Crédito pagado' : 'Abono',
      tone: 'completed',
      subject,
      amount: num(d.paymentAmount),
      facts: facts(
        ['Cliente', text(d.clientName)],
        ['Factura', text(d.invoiceNumber)],
        ['Pago', PAYMENT[text(d.paymentMethod)] ?? text(d.paymentMethod)],
        ['En efectivo', mixed ? money(d.cashAmount) : ''],
        ['En transferencia', mixed ? money(d.transferAmount) : ''],
        ['Debía antes', d.previousPendingAmount != null ? money(d.previousPendingAmount) : ''],
        ['Quedó debiendo', d.newPendingAmount != null ? money(d.newPendingAmount) : ''],
        ['Total del crédito', d.totalAmount != null ? money(d.totalAmount) : ''],
        ['Nota', text(d.paymentDescription)]
      ),
    }
  }
  if (log.action === 'credit_cancelled') {
    return {
      title: 'Crédito anulado',
      tone: 'cancelled',
      subject,
      amount: num(d.totalAmount),
      saleId: text(d.cancelledSaleId),
      facts: facts(
        ['Cliente', text(d.clientName)],
        ['Factura', text(d.invoiceNumber)],
        ['Ya había abonado', d.paidAmount != null ? money(d.paidAmount) : ''],
        ['Motivo', text(d.reason)]
      ),
    }
  }
  return { title: log.action === 'credit_completed' ? 'Crédito pagado' : 'Crédito', subject, amount: num(d.totalAmount) || undefined }
}

function productActivity(log: LogEntry, d: Data): Partial<Activity> {
  const subject = text(d.productName)
  const identity: [string, string][] = [
    ['Producto', subject],
    ['Referencia', text(d.productReference)],
  ]
  switch (log.action) {
    case 'stock_adjustment': {
      const up = num(d.newQuantity) >= num(d.previousQuantity)
      const place = text(d.locationLabel) || (d.location === 'warehouse' ? 'Bodega' : 'Local')
      return {
        title: 'Ajuste de inventario',
        tone: 'pending',
        subject: `${subject} · ${up ? '+' : '−'}${Math.abs(num(d.newQuantity) - num(d.previousQuantity)).toLocaleString('es-CO')} en ${place}`,
        facts: facts(...identity, ['Motivo', text(d.reason)]),
        changes: change(place, num(d.previousQuantity), num(d.newQuantity), (v) => units(num(v))),
      }
    }
    case 'stock_transfer': {
      const before = obj(d.previousStock)
      const after = obj(d.newStock)
      return {
        title: 'Paso entre bodega y local',
        tone: 'partial',
        subject: `${subject} · ${units(num(d.quantity))} a ${text(d.toLocationLabel)}`,
        facts: facts(...identity, ['Cantidad', units(num(d.quantity))], ['De', text(d.fromLocationLabel)], ['A', text(d.toLocationLabel)]),
        changes: [
          ...change('Bodega', num(before.warehouse), num(after.warehouse), (v) => units(num(v))),
          ...change('Local', num(before.store), num(after.store), (v) => units(num(v))),
        ],
      }
    }
    case 'product_update': {
      const before = obj(d.previousValues)
      const after = obj(d.updatedFields)
      // Solo se compara lo que quedó guardado de antes y de después
      const compare = (label: string, key: string, format?: (value: unknown) => string) =>
        key in before && key in after ? change(label, before[key], after[key], format) : []
      const stockBefore = obj(before.stock)
      const stockAfter = obj(after.stock)
      const changes = [
        ...compare('Nombre', 'name'),
        ...compare('Referencia', 'reference'),
        ...compare('Precio', 'price', money),
        ...compare('Costo', 'cost', money),
        ...compare('Marca', 'brand'),
        ...('stock' in before && 'stock' in after
          ? [
              ...change('Bodega', num(stockBefore.warehouse), num(stockAfter.warehouse), (v) => units(num(v))),
              ...change('Local', num(stockBefore.store), num(stockAfter.store), (v) => units(num(v))),
            ]
          : []),
      ]
      return {
        title: 'Producto editado',
        subject: [subject, changes.map((c) => c.label.toLowerCase()).join(', ')].filter(Boolean).join(' · '),
        facts: facts(...identity),
        changes,
        note: changes.length === 0 ? 'No cambió el nombre, el precio, el costo, la marca ni el inventario.' : undefined,
      }
    }
    case 'product_create':
      return {
        title: 'Producto creado',
        tone: 'completed',
        subject,
        facts: facts(
          ...identity,
          ['Precio', d.price != null ? money(d.price) : ''],
          ['Costo', d.cost != null ? money(d.cost) : ''],
          ['Bodega', units(num(d.stockWarehouse))],
          ['Local', units(num(d.stockStore))]
        ),
      }
    case 'product_delete':
      return { title: 'Producto eliminado', tone: 'cancelled', subject }
    case 'sale_cancellation_stock_return':
    case 'sale_cancellation_stock_return_batch': {
      const items = returnedProducts(d.successfulUpdates ?? [d])
      return {
        title: 'Devolución al inventario',
        subject: items.map((p) => p.name).join(', '),
        products: [{ title: 'Volvieron al inventario', items, more: 0 }],
      }
    }
    default:
      return {}
  }
}

function transferActivity(log: LogEntry, d: Data): Partial<Activity> {
  const route: [string, string][] = [
    ['Traslado', text(d.transferNumber)],
    ['De', text(d.fromStoreName)],
    ['A', text(d.toStoreName)],
  ]
  const items = list(d.products).map((p) => product(p, p.quantity))
  if (log.action === 'transfer_received') {
    const partial = d.isPartial === true
    return {
      title: partial ? 'Traslado recibido incompleto' : 'Traslado recibido',
      tone: partial ? 'pending' : 'completed',
      subject: `${text(d.productName)} · ${units(num(d.quantityReceived))}`,
      facts: facts(
        ...route,
        ['Producto', text(d.productName)],
        ['Referencia', text(d.productReference)],
        ['Se esperaban', units(num(d.quantityExpected))],
        ['Llegaron', units(num(d.quantityReceived))],
        ['Nota', text(d.note)]
      ),
    }
  }
  const cancelled = log.action === 'transfer_cancelled'
  const total = num(d.totalQuantity) || items.reduce((sum, p) => sum + p.quantity, 0)
  return {
    title: cancelled ? 'Traslado anulado' : 'Traslado enviado',
    tone: cancelled ? 'cancelled' : 'partial',
    subject: `${text(d.toStoreName)} · ${units(total)}`,
    amount: num(d.totalAmount) || undefined,
    facts: facts(...route, ['Motivo', text(d.reason)], ['Nota', text(d.transferDescription)]),
    products: [{ title: cancelled ? 'Volvieron al inventario' : 'Productos enviados', items, more: 0 }],
  }
}

function clientActivity(log: LogEntry, d: Data): Partial<Activity> {
  const c = obj(d.changes)
  const compare = (label: string, key: string, format?: (value: unknown) => string) =>
    key in c ? change(label, obj(c[key]).from, obj(c[key]).to, format) : []
  const changes = [
    ...compare('Nombre', 'name'),
    ...compare('Documento', 'document'),
    ...compare('Teléfono', 'phone'),
    ...compare('Correo', 'email'),
    ...compare('Dirección', 'address'),
    ...compare('Ciudad', 'city'),
    ...compare('Departamento', 'state'),
    ...compare('Tipo', 'type', (v) => CLIENT_TYPE[text(v)] ?? text(v)),
    ...compare('Estado', 'status', (v) => (v === 'active' ? 'Activo' : v === 'inactive' ? 'Inactivo' : text(v))),
    ...compare('Cupo de crédito', 'creditLimit', money),
    ...compare('Deuda', 'currentDebt', money),
  ]
  const edited = log.action === 'client_update'
  return {
    title: edited ? 'Cliente editado' : log.action === 'client_delete' ? 'Cliente eliminado' : 'Cliente creado',
    tone: edited ? 'none' : log.action === 'client_delete' ? 'cancelled' : 'completed',
    subject: [text(d.clientName), changes.map((x) => x.label.toLowerCase()).join(', ')].filter(Boolean).join(' · '),
    facts: facts(
      ['Cliente', text(d.clientName)],
      ['Documento', text(d.clientDocument)],
      ['Teléfono', text(d.clientPhone)],
      ['Correo', text(d.clientEmail)],
      ['Tipo', CLIENT_TYPE[text(d.clientType)] ?? text(d.clientType)]
    ),
    changes,
    note: edited && changes.length === 0 ? 'Se guardó sin cambiar ningún dato.' : undefined,
  }
}

function warrantyActivity(log: LogEntry, d: Data): Partial<Activity> {
  if (log.action !== 'warranty_create') return { title: 'Garantía editada', subject: text(d.clientName) }
  const side = (prefix: 'Received' | 'Delivered', stock: string[] = []) =>
    text(d[`product${prefix}Name`])
      ? [product({ productName: d[`product${prefix}Name`], productReference: d[`product${prefix}Reference`] }, d[`quantity${prefix}`] ?? 1, stock)]
      : []
  return {
    title: 'Garantía',
    tone: 'pending',
    subject: text(d.productReceivedName),
    facts: facts(['Cliente', text(d.clientName)], ['Motivo', text(d.reason)], ['Nota', text(d.notes)]),
    products: [
      { title: 'Devolvieron', items: side('Received'), more: 0 },
      { title: 'Se entregó', items: side('Delivered', stockMoves(obj(d.stockInfo))), more: 0 },
    ],
  }
}

const moduleNames = (permissions: unknown) =>
  normalizePermissions(permissions)
    .filter((p) => p.actions.length > 0)
    .map((p) => MODULES.find((m) => m.value === p.module)?.label)
    .filter(Boolean)
    .join(', ')

function userActivity(log: LogEntry, d: Data): Partial<Activity> {
  if (log.module === 'auth') return { title: 'Inicio de sesión', subject: text(d.email), facts: facts(['Correo', text(d.email)]) }
  const created = obj(d.newUser)
  const deleted = obj(d.deletedUser)
  const c = obj(d.changes)
  if (log.action === 'Usuario Creado' || log.action === 'Usuario Eliminado') {
    const isNew = log.action === 'Usuario Creado'
    const user = isNew ? created : deleted
    return {
      title: isNew ? 'Usuario creado' : 'Usuario eliminado',
      tone: isNew ? 'completed' : 'cancelled',
      subject: text(user.name),
      facts: facts(
        ['Usuario', text(user.name)],
        ['Correo', text(user.email)],
        ['Rol', text(user.role) && roleLabel(text(user.role))],
        ['Casillas marcadas', moduleNames(user.permissions)]
      ),
    }
  }
  const TITLES: Record<string, string> = { 'Usuario Desactivado': 'Usuario desactivado', 'Usuario Reactivado': 'Usuario reactivado' }
  return {
    title: TITLES[log.action] ?? 'Usuario editado',
    tone: log.action === 'Usuario Desactivado' ? 'cancelled' : 'none',
    subject: text(d.userName) || text(d.targetUserName),
    facts: facts(
      ['Usuario', text(d.userName) || text(d.targetUserName)],
      ['Nombre guardado', text(c.name) !== text(d.userName) ? text(c.name) : ''],
      ['Correo', text(c.email)],
      ['Rol', text(c.role) && roleLabel(text(c.role))],
      ['Activo', typeof c.isActive === 'boolean' ? (c.isActive ? 'Sí' : 'No') : ''],
      ['Casillas marcadas', moduleNames(c.permissions)]
    ),
    note: 'Así quedó el usuario después de guardar.',
  }
}

export function describeActivity(log: LogEntry): Activity {
  const d = log.details
  const describe =
    log.module === 'credits'
      ? creditActivity
      : log.module === 'transfers'
        ? transferActivity
        : log.module === 'clients'
          ? clientActivity
          : log.module === 'warranties'
            ? warrantyActivity
            : log.module === 'roles' || log.module === 'auth'
              ? userActivity
              : log.module === 'products'
                ? productActivity
                : saleActivity
  const activity = describe(log, d)
  return {
    title: text(d.description) || log.action,
    tone: 'none',
    facts: [],
    changes: [],
    ...activity,
    products: (activity.products ?? []).filter((group) => group.items.length > 0),
    subject: activity.subject || (activity.title ? text(d.description) : ''),
    saleId: activity.saleId || undefined,
  }
}
