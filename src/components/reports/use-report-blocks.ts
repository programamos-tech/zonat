import { useEffect, useState } from 'react'

type Loaders<T> = { [K in keyof T]: () => Promise<T[K]> }

/**
 * Carga varios bloques al mismo tiempo y entrega cada uno apenas llega.
 * - Si cambia `key` (tienda o período), los datos anteriores dejan de mostrarse.
 * - Si solo cambia `refresh`, se conservan hasta que llegan los nuevos.
 * - Las respuestas de una carga vieja se descartan.
 * `load` debe ser estable (useCallback).
 */
export function useReportBlocks<T extends object>(
  key: string | null,
  refresh: number,
  load: (isCurrent: () => boolean) => Loaders<T>
) {
  const run = `${key}#${refresh}`
  const [state, setState] = useState<{
    key: string | null
    run: string
    data: Partial<T>
    pending: number
    failed: boolean
  }>({ key: null, run: '', data: {}, pending: 0, failed: false })

  useEffect(() => {
    if (key === null) return
    let current = true
    const loaders = load(() => current)
    const names = Object.keys(loaders) as (keyof T)[]

    const settle = (update: Partial<T>, failed: boolean) => {
      if (!current) return
      setState((prev) => {
        const sameRun = prev.run === run
        return {
          key,
          run,
          data: { ...(prev.key === key ? prev.data : {}), ...update },
          pending: (sameRun ? prev.pending : names.length) - 1,
          failed: failed || (sameRun && prev.failed),
        }
      })
    }

    for (const name of names) {
      loaders[name]().then(
        (value) => settle({ [name]: value } as unknown as Partial<T>, false),
        (error) => {
          console.error(`[Reportes] No cargó "${String(name)}":`, error)
          settle({}, true)
        }
      )
    }
    return () => {
      current = false
    }
  }, [key, run, load])

  const loading = key !== null && (state.run !== run || state.pending > 0)
  return {
    data: state.key === key ? state.data : ({} as Partial<T>),
    loading,
    failed: state.run === run && state.failed,
  }
}
