'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PayableEmpty, PayableLoading } from '@/components/supplier-invoices/payable-ui'
import { WarrantyBadge } from '@/components/warranties/warranty-badge'
import { WarrantyDetailContent } from '@/components/warranties/warranty-detail-content'
import { useAuth } from '@/contexts/auth-context'
import { useGoBack } from '@/hooks/use-go-back'
import { cardShell } from '@/lib/card-shell'
import { WarrantyService } from '@/lib/warranty-service'
import type { Warranty } from '@/types'

export default function WarrantyDetailPage() {
  const params = useParams()
  const id = String(params?.id ?? '')
  const { user } = useAuth()
  const goBack = useGoBack('/warranties')

  /** undefined = cargando, null = no existe o no es de esta tienda. */
  const [warranty, setWarranty] = useState<Warranty | null | undefined>(undefined)
  const [history, setHistory] = useState<Warranty[] | null | undefined>(undefined)
  const [loadFailed, setLoadFailed] = useState(false)

  const userId = user?.id
  const storeId = user?.storeId
  useEffect(() => {
    if (!userId) return
    let cancelled = false
    setWarranty(undefined)
    setHistory(undefined)
    setLoadFailed(false)

    async function load() {
      try {
        const found = await WarrantyService.getWarrantyById(id)
        if (cancelled) return
        setWarranty(found)
        if (!found) return
        // La garantía se ve de una vez; las otras del mismo producto llegan un momento después
        const list = await WarrantyService.getWarrantiesOfProduct(found.productReceivedId).catch(() => null)
        if (!cancelled) setHistory(list)
      } catch (error) {
        if (cancelled) return
        console.error('[Garantías] No cargó la garantía:', error)
        setLoadFailed(true)
        setWarranty(null)
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [id, userId, storeId])

  const backButton = (
    <Button type="button" variant="outline" size="sm" className="h-11 w-full sm:w-auto" onClick={goBack}>
      <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
      Volver
    </Button>
  )

  return (
    <div className="min-h-screen space-y-4 bg-white py-4 pb-28 dark:bg-neutral-950 md:space-y-6 md:py-6 xl:pb-8">
      {!warranty ? (
        <>
          <div className="flex">{backButton}</div>
          <section className={cardShell}>
            {warranty === undefined ? (
              <PayableLoading>Cargando garantía…</PayableLoading>
            ) : (
              <PayableEmpty
                title={loadFailed ? 'No se pudo cargar la garantía' : 'No se encontró esta garantía'}
                hint={loadFailed ? 'Revisa la conexión y vuelve a abrir esta página.' : 'No existe o pertenece a otra tienda.'}
              />
            )}
          </section>
        </>
      ) : (
        <>
          <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h1 className="break-words text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 md:text-3xl">
                Garantía #{warranty.id.slice(-6)}
              </h1>
              <div className="mt-2">
                <WarrantyBadge warranty={warranty} />
              </div>
            </div>
            <div className="shrink-0">{backButton}</div>
          </header>
          <WarrantyDetailContent warranty={warranty} history={history} />
        </>
      )}
    </div>
  )
}
