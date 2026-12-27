'use client'

import Link from 'next/link'
import { useCallback, useState, type ReactNode } from 'react'
import { ArrowLeft, Check, CreditCard, Edit, Mail, MapPin, MessageCircle, Phone, Store, Trash2, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { UserAvatar } from '@/components/ui/user-avatar'
import { ClientTypeBadge } from '@/components/clients/client-type-badge'
import { IncomeChart } from '@/components/reports/income-chart'
import {
  ReportCard,
  ReportEmpty,
  ReportSkeleton,
  ReportStat,
  ReportTable,
} from '@/components/reports/report-ui'
import { useReportBlocks } from '@/components/reports/use-report-blocks'
import { bogotaDateLabel } from '@/lib/bogota-day'
import {
  daysSince,
  fetchClientPurchases,
  fetchLatestClientSales,
  type ClientPeriod,
  type ClientPurchases,
  type ClientSale,
} from '@/lib/client-insights'
import { CreditStatusBadge } from '@/components/credits/credit-status-badge'
import { formatCreditDueDate, getEffectiveCreditStatus } from '@/lib/credit-status-ui'
import { cn } from '@/lib/utils'
import { Client, Credit } from '@/types'

const MAIN_STORE_ID = '00000000-0000-0000-0000-000000000001'
const LATEST_SALES = 8
const OPEN_CREDITS = 5
const PURCHASE_NAMES = ['De contado', 'A crédito'] as const

const PERIODS: { value: ClientPeriod; label: string; text: string }[] = [
  { value: '30d', label: '30 días', text: 'últimos 30 días' },
  { value: '90d', label: '90 días', text: 'últimos 90 días' },
  { value: '12m', label: '12 meses', text: 'últimos 12 meses' },
]

const TYPES: { value: Client['type']; label: string }[] = [
  { value: 'mayorista', label: 'Mayorista' },
  { value: 'minorista', label: 'Minorista' },
  { value: 'consumidor_final', label: 'Cliente final' },
]

const STATUSES: { value: Client['status']; label: string }[] = [
  { value: 'active', label: 'Activo' },
  { value: 'inactive', label: 'Inactivo' },
]

const METHOD_LABEL: Record<string, string> = {
  cash: 'Efectivo',
  transfer: 'Transferencia',
  mixed: 'Mixto',
  credit: 'Crédito',
  warranty: 'Garantía',
}

const inputClass =
  'h-11 w-full rounded-xl border border-zinc-300 bg-white px-3 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 dark:border-zinc-700 dark:bg-zinc-900/60 dark:text-zinc-100 dark:placeholder:text-zinc-500'

const linkClass = 'text-base font-medium text-emerald-700 hover:underline dark:text-emerald-400'

const currency = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })
const formatCurrency = (amount: number) => currency.format(amount)
const formatDate = (iso: string) => bogotaDateLabel(iso, { day: 'numeric', month: 'short', year: 'numeric' })
const plural = (n: number, one: string, many: string) => `${n.toLocaleString('es-CO')} ${n === 1 ? one : many}`

const agoLabel = (days: number) => (days <= 0 ? 'Hoy' : days === 1 ? 'Ayer' : `Hace ${days} días`)

/** Con qué frecuencia compra; en pasado si lleva mucho más de lo normal sin volver. */
function frequencyLabel(everyDays: number, sinceLast: number): string {
  const verb = sinceLast > Math.max(30, everyDays * 3) ? 'Antes compraba' : 'Compra'
  return everyDays === 1 ? `${verb} casi todos los días` : `${verb} cada ${everyDays} días, en promedio`
}

/** Celular colombiano → enlace de WhatsApp. */
function whatsappUrl(phone: string): string | null {
  const digits = phone.replace(/\D/g, '').replace(/^57(?=3\d{9}$)/, '')
  return /^3\d{9}$/.test(digits) ? `https://wa.me/57${digits}` : null
}

export type ClientDetailEditDraft = Pick<
  Client,
  'name' | 'email' | 'phone' | 'document' | 'address' | 'city' | 'state' | 'type' | 'status'
>

export interface ClientDetailPageViewProps {
  client: Client
  onBack: () => void
  onEdit: () => void
  onDelete: () => void
  canMutate: boolean
  /** Los totales de compras solo los ven los administradores. */
  canSeeTotals: boolean
  credits?: Credit[]
  creditsLoading?: boolean
  creditsFailed?: boolean
  /** Edición en la misma vista */
  editing: boolean
  draft: ClientDetailEditDraft | null
  onDraftChange: (patch: Partial<ClientDetailEditDraft>) => void
  onCancelEdit: () => void
  onSaveEdit: () => void
  saving?: boolean
  editErrors?: Record<string, string>
}

function Pills<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1.5">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            'h-10 rounded-full px-4 text-base font-medium transition-colors',
            value === option.value
              ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
              : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

function EditCard({
  draft,
  errors,
  onChange,
}: {
  draft: ClientDetailEditDraft
  errors: Record<string, string>
  onChange: (patch: Partial<ClientDetailEditDraft>) => void
}) {
  const field = (
    key: 'name' | 'document' | 'phone' | 'email' | 'address' | 'city' | 'state',
    label: string,
    type = 'text'
  ) => (
    <div>
      <label htmlFor={`client-${key}`} className="mb-1.5 block text-sm font-medium text-zinc-600 dark:text-zinc-300">
        {label}
      </label>
      <input
        id={`client-${key}`}
        type={type}
        value={draft[key]}
        onChange={(e) => onChange({ [key]: e.target.value })}
        aria-invalid={Boolean(errors[key])}
        className={cn(inputClass, errors[key] && 'border-red-500 dark:border-red-500')}
      />
      {errors[key] && <p className="mt-1 text-sm text-red-600 dark:text-red-400">{errors[key]}</p>}
    </div>
  )

  return (
    <ReportCard title="Editar datos del cliente">
      <div className="grid gap-4 sm:grid-cols-2">
        {field('name', 'Nombre')}
        {field('document', 'Cédula o NIT')}
        {field('phone', 'Teléfono', 'tel')}
        {field('email', 'Correo (opcional)', 'email')}
        {field('address', 'Dirección')}
        <div className="grid grid-cols-2 gap-4">
          {field('city', 'Ciudad')}
          {field('state', 'Departamento')}
        </div>
        <div>
          <p className="mb-1.5 text-sm font-medium text-zinc-600 dark:text-zinc-300">Tipo</p>
          <Pills label="Tipo de cliente" options={TYPES} value={draft.type} onChange={(type) => onChange({ type })} />
        </div>
        <div>
          <p className="mb-1.5 text-sm font-medium text-zinc-600 dark:text-zinc-300">Estado</p>
          <Pills label="Estado" options={STATUSES} value={draft.status} onChange={(status) => onChange({ status })} />
        </div>
      </div>
    </ReportCard>
  )
}

function ContactRow({ icon: Icon, children }: { icon: typeof Phone; children: ReactNode }) {
  return (
    <li className="flex min-w-0 items-start gap-3 text-base text-zinc-900 dark:text-zinc-100">
      <Icon className="mt-1 h-4 w-4 shrink-0 text-zinc-400" strokeWidth={1.75} aria-hidden />
      <span className="min-w-0 flex-1 break-words">{children}</span>
    </li>
  )
}

function ContactCard({ client }: { client: Client }) {
  const missing = (text: string) => <span className="text-zinc-500 dark:text-zinc-400">{text}</span>
  const place = [client.address, client.city, client.state].map((v) => v?.trim()).filter(Boolean).join(', ')
  const whatsapp = whatsappUrl(client.phone || '')
  return (
    <ReportCard title="Contacto">
      <ul className="space-y-3">
        <ContactRow icon={Phone}>
          {client.phone ? (
            <a href={`tel:${client.phone.replace(/\s/g, '')}`} className="tabular-nums hover:underline">
              {client.phone}
            </a>
          ) : (
            missing('Sin teléfono')
          )}
        </ContactRow>
        <ContactRow icon={Mail}>
          {client.email ? (
            <a href={`mailto:${client.email}`} className="hover:underline">
              {client.email}
            </a>
          ) : (
            missing('Sin correo')
          )}
        </ContactRow>
        <ContactRow icon={MapPin}>{place || missing('Sin dirección')}</ContactRow>
        <ContactRow icon={Store}>
          {!client.storeId || client.storeId === MAIN_STORE_ID ? 'Tienda principal' : 'Microtienda'}
          <span className="block text-sm text-zinc-500 dark:text-zinc-400">
            Cliente desde el {formatDate(client.createdAt)}
          </span>
        </ContactRow>
      </ul>
      {whatsapp && (
        <a
          href={whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-white text-base font-medium text-zinc-800 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900/60 dark:text-zinc-100 dark:hover:bg-zinc-800"
        >
          <MessageCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" strokeWidth={1.75} aria-hidden />
          Escribir por WhatsApp
        </a>
      )}
    </ReportCard>
  )
}

const isOpenCredit = (credit: Credit) => credit.status !== 'cancelled' && credit.pendingAmount > 0
const sumPending = (credits: Credit[]) => credits.reduce((sum, c) => sum + c.pendingAmount, 0)

function DebtCard({
  client,
  credits,
  loading,
  failed,
}: {
  client: Client
  credits: Credit[]
  loading: boolean
  failed: boolean
}) {
  const open = credits.filter(isOpenCredit)
  // Primero lo que vence antes
  const byDueDate = [...open].sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'))
  const debt = sumPending(open)
  const usage = client.creditLimit > 0 ? Math.round((debt / client.creditLimit) * 100) : 0
  const lastPayment = credits
    .filter((c) => c.lastPaymentDate && c.status !== 'cancelled')
    .sort((a, b) => Date.parse(b.lastPaymentDate!) - Date.parse(a.lastPaymentDate!))[0]

  return (
    <ReportCard
      title="Lo que debe"
      subtitle={
        lastPayment
          ? `Último abono: ${lastPayment.lastPaymentAmount ? `${formatCurrency(lastPayment.lastPaymentAmount)}, ` : ''}${formatDate(lastPayment.lastPaymentDate!)}`
          : undefined
      }
    >
      {loading ? (
        <ReportSkeleton className="h-32 w-full" />
      ) : failed ? (
        <ReportEmpty>No se pudieron cargar los créditos.</ReportEmpty>
      ) : (
        <>
          {client.creditLimit > 0 && (
            <div className="mb-4">
              <div className="flex justify-between gap-2 text-sm text-zinc-500 dark:text-zinc-400">
                <span>Cupo {formatCurrency(client.creditLimit)}</span>
                <span className="tabular-nums">{usage}% usado</span>
              </div>
              <div className="zonat-preserve-surface mt-1.5 h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                <div
                  className={cn('h-full rounded-full', usage >= 100 ? 'bg-red-600' : 'bg-emerald-600')}
                  style={{ width: `${Math.min(100, usage)}%` }}
                />
              </div>
              <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
                Disponible: {formatCurrency(Math.max(0, client.creditLimit - debt))}
              </p>
            </div>
          )}
          {open.length === 0 ? (
            <ReportEmpty>No debe nada.</ReportEmpty>
          ) : (
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {byDueDate.slice(0, OPEN_CREDITS).map((credit) => {
                const status = getEffectiveCreditStatus(credit)
                return (
                  <li key={credit.id}>
                    <Link
                      href={`/payments/${client.id}/credit/${credit.id}`}
                      className="-mx-2 flex items-center justify-between gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                    >
                      <span className="min-w-0">
                        <span className="block text-base font-medium text-zinc-900 dark:text-zinc-50">
                          {credit.invoiceNumber}
                        </span>
                        <span className="block text-sm text-zinc-500 dark:text-zinc-400">
                          {credit.dueDate
                            ? `${status === 'overdue' ? 'Venció' : 'Vence'} el ${formatCreditDueDate(credit.dueDate)}`
                            : 'Sin fecha de vencimiento'}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block text-base font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">
                          {formatCurrency(credit.pendingAmount)}
                        </span>
                        <CreditStatusBadge status={status} credit={credit} className="mt-1" />
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
          {credits.length > 0 && (
            <Link href={`/payments/${client.id}`} className={cn(linkClass, 'mt-3 inline-block')}>
              Ver todos sus créditos ({credits.length.toLocaleString('es-CO')})
            </Link>
          )}
        </>
      )}
    </ReportCard>
  )
}

function LatestSales({ sales, loading }: { sales: ClientSale[] | undefined; loading: boolean }) {
  return (
    <ReportCard title="Últimas facturas">
      {!sales ? (
        loading ? <ReportSkeleton className="h-64 w-full" /> : <ReportEmpty>No se pudieron cargar las facturas.</ReportEmpty>
      ) : sales.length === 0 ? (
        <ReportEmpty>Todavía no tiene facturas.</ReportEmpty>
      ) : (
        <ReportTable
          headers={['Factura', 'Pago', 'Total']}
          rows={sales.map((sale) => {
            const cancelled = sale.status === 'cancelled'
            return {
              id: sale.id,
              cells: [
                <Link key="factura" href={`/sales/${sale.id}`} className="group block">
                  <span className="block font-medium text-zinc-900 group-hover:underline dark:text-zinc-50">
                    {sale.invoice_number || 'Sin número'}
                  </span>
                  <span className="block text-sm text-zinc-500 dark:text-zinc-400">{formatDate(sale.created_at)}</span>
                </Link>,
                <span key="pago" className="text-zinc-600 dark:text-zinc-300">
                  {METHOD_LABEL[sale.payment_method] || sale.payment_method}
                </span>,
                <span key="total">
                  <span className={cn('font-semibold', cancelled && 'font-normal text-zinc-400 line-through')}>
                    {formatCurrency(Number(sale.total) || 0)}
                  </span>
                  {cancelled && <span className="block text-sm text-red-600 dark:text-red-400">Anulada</span>}
                </span>,
              ],
            }
          })}
        />
      )}
    </ReportCard>
  )
}

function TopProducts({
  purchases,
  periodText,
  loading,
  showMoney,
}: {
  purchases: ClientPurchases | undefined
  periodText: string
  loading: boolean
  showMoney: boolean
}) {
  return (
    <ReportCard title="Productos que más compra" subtitle={`Por unidades, ${periodText}`}>
      {!purchases ? (
        loading ? <ReportSkeleton className="h-64 w-full" /> : <ReportEmpty>No se pudieron cargar los productos.</ReportEmpty>
      ) : purchases.topProducts.length === 0 ? (
        <ReportEmpty>No compró productos en este período.</ReportEmpty>
      ) : (
        <ReportTable
          headers={showMoney ? ['Producto', 'Unidades', 'Total'] : ['Producto', 'Unidades']}
          rows={purchases.topProducts.map((product) => ({
            id: product.id,
            cells: [
              product.name,
              product.quantity.toLocaleString('es-CO'),
              ...(showMoney ? [formatCurrency(product.revenue)] : []),
            ],
          }))}
        />
      )}
    </ReportCard>
  )
}

export function ClientDetailPageView({
  client,
  onBack,
  onEdit,
  onDelete,
  canMutate,
  canSeeTotals,
  credits = [],
  creditsLoading = false,
  creditsFailed = false,
  editing,
  draft,
  onDraftChange,
  onCancelEdit,
  onSaveEdit,
  saving = false,
  editErrors = {},
}: ClientDetailPageViewProps) {
  const [period, setPeriod] = useState<ClientPeriod>('12m')
  const periodText = PERIODS.find((p) => p.value === period)!.text

  const loadLatest = useCallback(
    () => ({ sales: () => fetchLatestClientSales(client.id, LATEST_SALES) }),
    [client.id]
  )
  const loadPurchases = useCallback(
    (isCurrent: () => boolean) => ({ purchases: () => fetchClientPurchases(client.id, period, isCurrent) }),
    [client.id, period]
  )
  const latest = useReportBlocks<{ sales: ClientSale[] }>(client.id, 0, loadLatest)
  const bought = useReportBlocks<{ purchases: ClientPurchases }>(`${client.id}:${period}`, 0, loadPurchases)
  const purchases = bought.data.purchases

  const open = credits.filter(isOpenCredit)
  const overdue = open.filter((c) => getEffectiveCreditStatus(c) === 'overdue')
  const lastSale = latest.data.sales?.find((sale) => sale.status !== 'cancelled')
  /** Si la carga falló, un guion; nunca un cero que parezca real. */
  const purchaseValue = (value: (p: ClientPurchases) => string) =>
    purchases ? value(purchases) : bought.failed ? '—' : undefined

  return (
    <div className="min-h-screen space-y-4 bg-white py-4 pb-28 dark:bg-neutral-950 md:space-y-6 md:py-6 xl:pb-8">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <UserAvatar name={client.name} seed={client.id} size="lg" className="shrink-0" />
          <div className="min-w-0">
            <h1 className="break-words text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 md:text-3xl">
              {client.name}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-base text-zinc-500 dark:text-zinc-400">
              <span className="tabular-nums">{client.document}</span>
              <ClientTypeBadge type={client.type} />
              <Badge
                className={cn(
                  'inline-flex items-center gap-1.5 px-3 py-1 text-sm font-medium',
                  client.status === 'active'
                    ? 'bg-green-100 text-green-800 hover:bg-green-100 dark:bg-green-900/20 dark:text-green-400 dark:hover:bg-green-900/20'
                    : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-100 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800'
                )}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
                {client.status === 'active' ? 'Activo' : 'Inactivo'}
              </Badge>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          {editing ? (
            <>
              <Button type="button" variant="outline" size="sm" className="h-11" onClick={onCancelEdit} disabled={saving}>
                <X className="h-4 w-4 shrink-0" aria-hidden />
                Cancelar
              </Button>
              <Button type="button" size="sm" className="h-11" onClick={onSaveEdit} disabled={saving}>
                <Check className="h-4 w-4 shrink-0" aria-hidden />
                {saving ? 'Guardando…' : 'Guardar'}
              </Button>
            </>
          ) : (
            <>
              <Button type="button" variant="outline" size="sm" className="h-11" onClick={onBack}>
                <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
                Volver
              </Button>
              <Link
                href={`/payments/${client.id}`}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-white px-3.5 text-base font-medium text-zinc-800 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900/60 dark:text-zinc-100 dark:hover:bg-zinc-800"
              >
                <CreditCard className="h-4 w-4 shrink-0" aria-hidden />
                Créditos
              </Link>
              {canMutate && (
                <>
                  <Button type="button" variant="outline" size="sm" className="h-11" onClick={onEdit}>
                    <Edit className="h-4 w-4 shrink-0" aria-hidden />
                    Editar
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-11 text-red-700 dark:text-red-400"
                    onClick={onDelete}
                  >
                    <Trash2 className="h-4 w-4 shrink-0" aria-hidden />
                    Eliminar
                  </Button>
                </>
              )}
            </>
          )}
        </div>
      </header>

      {editing && draft && <EditCard draft={draft} errors={editErrors} onChange={onDraftChange} />}

      <Pills label="Período de las compras" options={PERIODS} value={period} onChange={setPeriod} />

      <div className={cn('grid grid-cols-2 gap-3', canSeeTotals && 'xl:grid-cols-4')}>
        <ReportStat
          label="Debe hoy"
          value={creditsFailed ? '—' : creditsLoading ? undefined : formatCurrency(sumPending(open))}
          hint={
            overdue.length > 0 ? (
              <span className="font-medium text-red-600 dark:text-red-400">
                {formatCurrency(sumPending(overdue))} ya vencido
              </span>
            ) : open.length > 0 ? (
              plural(open.length, 'factura pendiente', 'facturas pendientes')
            ) : creditsFailed ? (
              'No se pudo cargar'
            ) : (
              'Está al día'
            )
          }
        />
        {canSeeTotals && (
          <>
            <ReportStat
              label="Ha comprado"
              value={purchaseValue((p) => formatCurrency(p.total))}
              hint={purchases ? `${plural(purchases.count, 'compra', 'compras')}, ${periodText}` : 'No se pudo cargar'}
            />
            <ReportStat
              label="Compra promedio"
              value={purchaseValue((p) => (p.count ? formatCurrency(p.total / p.count) : '—'))}
              hint={
                purchases?.total
                  ? `${Math.round((purchases.onCredit / purchases.total) * 100)}% de lo comprado fue a crédito`
                  : 'Sin compras en el período'
              }
            />
          </>
        )}
        <ReportStat
          label="Última compra"
          value={
            latest.data.sales
              ? lastSale
                ? agoLabel(daysSince(lastSale.created_at))
                : '—'
              : latest.failed
                ? '—'
                : undefined
          }
          hint={
            purchases?.everyDays && lastSale
              ? frequencyLabel(purchases.everyDays, daysSince(lastSale.created_at))
              : lastSale
                ? formatDate(lastSale.created_at)
                : 'Sin compras recientes'
          }
        />
      </div>

      <div className="grid items-start gap-4 md:gap-6 xl:grid-cols-3">
        <div className="min-w-0 space-y-4 md:space-y-6 xl:col-span-2">
          {canSeeTotals && (
            <ReportCard title="Cuánto compra" subtitle={periodText[0].toUpperCase() + periodText.slice(1)}>
              {!purchases ? (
                bought.loading ? (
                  <ReportSkeleton className="h-[320px] w-full" />
                ) : (
                  <ReportEmpty>No se pudieron cargar las compras.</ReportEmpty>
                )
              ) : purchases.count === 0 ? (
                <ReportEmpty>No compró en este período.</ReportEmpty>
              ) : (
                <IncomeChart
                  days={purchases.days}
                  hideValues={false}
                  formatCurrency={formatCurrency}
                  names={PURCHASE_NAMES}
                />
              )}
            </ReportCard>
          )}
          <TopProducts
            purchases={purchases}
            periodText={periodText}
            loading={bought.loading}
            showMoney={canSeeTotals}
          />
        </div>
        <div className="min-w-0 space-y-4 md:space-y-6">
          <DebtCard client={client} credits={credits} loading={creditsLoading} failed={creditsFailed} />
          <ContactCard client={client} />
          <LatestSales sales={latest.data.sales} loading={latest.loading} />
        </div>
      </div>

      {!canMutate && (
        <p className="text-center text-sm text-zinc-500 dark:text-zinc-400">
          Este perfil corresponde a una tienda del sistema. Los datos se gestionan desde{' '}
          <span className="font-medium text-zinc-700 dark:text-zinc-300">Tiendas</span>.
        </p>
      )}
    </div>
  )
}
