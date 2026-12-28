import { useCallback } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { previousUrl } from '@/lib/back-navigation'

/** Regresa a la vista de donde vino el usuario; si entró directo, va a `fallback`. */
export function useGoBack(fallback: string) {
  const router = useRouter()
  const pathname = usePathname()
  return useCallback(() => router.push(previousUrl(pathname) ?? fallback), [router, pathname, fallback])
}
