import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'

/**
 * Página, filtros y orden de una lista guardados en la dirección, para que al
 * volver de un detalle la lista quede como estaba.
 */
export function useListParams() {
  const searchParams = useSearchParams()

  /** Cambia solo lo indicado; null o vacío lo quita de la dirección. */
  const setParams = useCallback((changes: Record<string, string | number | null>) => {
    const params = new URLSearchParams(window.location.search)
    for (const [key, value] of Object.entries(changes)) {
      if (value === null || value === '') params.delete(key)
      else params.set(key, String(value))
    }
    const query = params.toString()
    window.history.replaceState(null, '', query ? `${window.location.pathname}?${query}` : window.location.pathname)
  }, [])

  const page = Math.max(1, Number.parseInt(searchParams.get('page') ?? '', 10) || 1)
  const setPage = useCallback((next: number) => setParams({ page: next > 1 ? next : null }), [setParams])

  return { searchParams, setParams, page, setPage }
}

/** Texto de búsqueda: responde al instante y se guarda en la dirección al dejar de escribir. */
export function useSearchParam(
  searchParams: { get(key: string): string | null },
  setParams: (changes: Record<string, string | number | null>) => void
) {
  const saved = searchParams.get('search') ?? ''
  const [value, setValue] = useState(saved)
  const lastSaved = useRef(saved)

  // La dirección cambió por fuera (un enlace a esta misma lista)
  useEffect(() => {
    if (saved === lastSaved.current) return
    lastSaved.current = saved
    setValue(saved)
  }, [saved])

  useEffect(() => {
    if (value === lastSaved.current) return
    const timer = setTimeout(() => {
      lastSaved.current = value
      setParams({ search: value, page: null })
    }, 300)
    return () => clearTimeout(timer)
  }, [value, setParams])

  return [value, setValue] as const
}
