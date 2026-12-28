import type { ReactNode } from 'react'
import Link from 'next/link'
import { ArrowDownLeft, ArrowUpRight, type LucideIcon } from 'lucide-react'
import { ReportSkeleton } from '@/components/reports/report-ui'
import { WarrantyBadge } from '@/components/warranties/warranty-badge'
import { cardShell } from '@/lib/card-shell'
import { units, warrantyClient, warrantyDate, warrantyOutcome, warrantyTime } from '@/lib/warranty-ui'
import { cn } from '@/lib/utils'
import type { Warranty } from '@/types'

const muted = 'text-sm text-zinc-500 dark:text-zinc-400'
const linkClass = 'font-medium text-emerald-700 hover:underline dark:text-emerald-400'

function ProductCard({ title, icon: Icon, tone, children }: { title: string; icon: LucideIcon; tone: string; children: ReactNode }) {
  return (
    <section className={cn(cardShell, 'p-4 md:p-6')}>
      <div className="flex items-center gap-3">
        <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', tone)}>
          <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden />
        </span>
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">{title}</h2>
      </div>
      <div className="mt-4">{children}</div>
    </section>
  )
}

function ProductInfo({ name, reference, quantity }: { name: string; reference?: string; quantity?: number }) {
  return (
    <>
      <p className="break-words text-xl font-semibold text-zinc-900 dark:text-zinc-50">{name}</p>
      <p className="mt-1 text-base text-zinc-500 dark:text-zinc-400">
        {[reference && `Ref. ${reference}`, units(quantity)].filter(Boolean).join(' · ')}
      </p>
    </>
  )
}

/** `history`: garantías del mismo producto; undefined = cargando, null = no cargaron. */
export function WarrantyDetailContent({ warranty, history }: { warranty: Warranty; history: Warranty[] | null | undefined }) {
  const outcome = warrantyOutcome(warranty)
  const refunded = outcome === 'none' && Boolean(warranty.notes?.includes('Devolución de dinero'))
  const client = warrantyClient(warranty)
  const others = history?.filter((w) => w.id !== warranty.id)

  const details: { label: string; value: ReactNode }[] = [
    {
      label: 'Fecha',
      value: (
        <>
          {warrantyDate(warranty.createdAt)}
          <span className={cn('block font-normal', muted)}>{warrantyTime(warranty.createdAt)}</span>
        </>
      ),
    },
    ...(warranty.createdByName ? [{ label: 'La registró', value: warranty.createdByName }] : []),
    {
      label: 'Cliente',
      value: client ? (
        <>
          {warranty.clientId ? (
            <Link href={`/clients/${warranty.clientId}`} className={linkClass}>
              {client}
            </Link>
          ) : (
            client
          )}
          {warranty.client?.phone && <span className={cn('block font-normal', muted)}>{warranty.client.phone}</span>}
        </>
      ) : (
        <span className={cn('font-normal', muted)}>Sin cliente registrado</span>
      ),
    },
    ...(warranty.originalSaleId
      ? [
          {
            label: 'Factura',
            value: (
              <Link
                href={`/sales/${warranty.originalSaleId}?from=${encodeURIComponent(`/warranties/${warranty.id}`)}`}
                className={linkClass}
              >
                Ver factura
              </Link>
            ),
          },
        ]
      : []),
    ...(warranty.productReceivedSerial ? [{ label: 'Número de serie', value: warranty.productReceivedSerial }] : []),
    // El motivo es el mismo texto automático en casi todas: solo se muestra si alguien escribió otro
    ...(warranty.reason && warranty.reason.trim().toLowerCase() !== 'garantía por producto'
      ? [{ label: 'Motivo', value: <span className="whitespace-pre-wrap font-normal">{warranty.reason}</span> }]
      : []),
    {
      label: 'Nota',
      value: warranty.notes?.trim() ? (
        <span className="whitespace-pre-wrap font-normal">{warranty.notes.trim()}</span>
      ) : (
        <span className={cn('font-normal', muted)}>Sin nota</span>
      ),
    },
    { label: 'Número de garantía', value: `#${warranty.id.slice(-6)}` },
  ]

  return (
    <div className="grid items-start gap-4 md:gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-4 md:space-y-6">
        <div className="grid gap-4 md:grid-cols-2 md:gap-6">
          <ProductCard title="Volvió" icon={ArrowDownLeft} tone="bg-red-500/10 text-red-600 dark:text-red-400">
            <ProductInfo
              name={warranty.productReceivedName}
              reference={warranty.productReceived?.reference}
              quantity={warranty.quantityReceived}
            />
          </ProductCard>
          <ProductCard
            title="Se entregó"
            icon={ArrowUpRight}
            tone="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
          >
            {outcome === 'none' ? (
              <p className="text-base text-zinc-500 dark:text-zinc-400">
                {refunded ? 'Se devolvió el dinero.' : 'No se entregó ningún producto.'}
              </p>
            ) : (
              <ProductInfo
                name={warranty.productDeliveredName || 'Producto sin nombre'}
                reference={warranty.productDelivered?.reference}
                quantity={warranty.quantityDelivered}
              />
            )}
          </ProductCard>
        </div>

        <section className={cn(cardShell, 'overflow-hidden')}>
          <h2 className="px-4 pt-4 text-lg font-semibold text-zinc-900 dark:text-zinc-50 md:px-6 md:pt-5">
            Otras veces que volvió este producto{others?.length ? ` (${others.length})` : ''}
          </h2>
          {others === undefined && history !== null ? (
            <div className="space-y-3 px-4 pb-5 pt-4 md:px-6">
              <ReportSkeleton className="h-10 w-full" />
              <ReportSkeleton className="h-10 w-full" />
            </div>
          ) : !others?.length ? (
            <p className="px-4 pb-5 pt-2 text-base text-zinc-500 dark:text-zinc-400 md:px-6">
              {history === null ? 'No se pudieron cargar. Vuelve a abrir esta página.' : 'Es la única vez que ha vuelto.'}
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-zinc-100 border-t border-zinc-200 dark:divide-zinc-800/80 dark:border-zinc-800">
              {others.map((w) => (
                <li key={w.id}>
                  <Link
                    href={`/warranties/${w.id}`}
                    prefetch={false}
                    className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/30 md:px-6"
                  >
                    <span className="min-w-0">
                      <span className="block text-base font-medium text-zinc-900 dark:text-zinc-50">
                        {warrantyDate(w.createdAt)}
                      </span>
                      <span className={cn('block truncate', muted)}>
                        {[units(w.quantityReceived), w.createdByName, w.notes?.trim()].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <WarrantyBadge warranty={w} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className={cn(cardShell, 'p-4 md:p-6')}>
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">Datos de la garantía</h2>
        <dl className="mt-4 space-y-4 text-base">
          {details.map(({ label, value }) => (
            <div key={label}>
              <dt className={muted}>{label}</dt>
              <dd className="mt-0.5 break-words font-medium text-zinc-900 dark:text-zinc-50">{value}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  )
}
