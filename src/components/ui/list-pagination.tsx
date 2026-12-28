import { ChevronLeft, ChevronRight } from 'lucide-react'

const buttonClass =
  'flex h-10 w-10 items-center justify-center rounded-lg text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 disabled:cursor-not-allowed disabled:opacity-40 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'

/** Pie de una lista: cuántos se ven y botones para cambiar de página. */
export function ListPagination({
  page,
  pageSize,
  total,
  onPageChange,
}: {
  page: number
  pageSize: number
  total: number
  onPageChange: (page: number) => void
}) {
  if (total === 0) return null
  const totalPages = Math.ceil(total / pageSize)
  const start = (page - 1) * pageSize

  const goTo = (next: number) => {
    onPageChange(next)
    // El que se desplaza es el panel de la app, no la ventana
    document.querySelector('.zonat-app-scroll')?.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="flex flex-col items-center gap-2 border-t border-zinc-100 px-4 py-3 text-sm tabular-nums text-zinc-500 dark:border-zinc-800 dark:text-zinc-400 sm:flex-row sm:justify-between md:px-6">
      <p>
        Mostrando{' '}
        <span className="font-medium text-zinc-700 dark:text-zinc-300">
          {start + 1}–{Math.min(start + pageSize, total)}
        </span>{' '}
        de <span className="font-medium text-zinc-700 dark:text-zinc-300">{total}</span>
      </p>
      {totalPages > 1 && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => goTo(page - 1)}
            disabled={page <= 1}
            className={buttonClass}
            aria-label="Página anterior"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <span className="min-w-[7.5rem] text-center">
            Página {page} de {totalPages}
          </span>
          <button
            type="button"
            onClick={() => goTo(page + 1)}
            disabled={page >= totalPages}
            className={buttonClass}
            aria-label="Página siguiente"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      )}
    </div>
  )
}
