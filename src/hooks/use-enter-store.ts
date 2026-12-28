import { useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/auth-context'
import type { Store } from '@/types'

/** Pasa a trabajar en otra tienda y abre sus reportes. La dirección se completa sola con el nombre de la tienda. */
export function useEnterStore() {
  const router = useRouter()
  const { switchStore } = useAuth()
  return useCallback(
    (store: Store) => {
      switchStore(store.id)
      router.push('/reportes')
    },
    [switchStore, router]
  )
}
