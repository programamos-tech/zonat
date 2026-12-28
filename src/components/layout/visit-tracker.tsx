'use client'

import { useEffect } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { trackVisit } from '@/lib/back-navigation'

/** Anota cada vista visitada para que "Volver" sepa a dónde regresar. */
export function VisitTracker() {
  const pathname = usePathname()
  const query = useSearchParams().toString()

  useEffect(() => {
    if (pathname) trackVisit(query ? `${pathname}?${query}` : pathname)
  }, [pathname, query])

  return null
}
