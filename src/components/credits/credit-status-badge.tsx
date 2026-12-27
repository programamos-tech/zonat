import { Badge } from '@/components/ui/badge'
import { creditStatusBadgeClass, creditStatusLabel } from '@/lib/credit-status-ui'
import { cn } from '@/lib/utils'
import type { Credit } from '@/types'

/** Estado de un crédito, con los mismos colores que los estados de Ventas. */
export function CreditStatusBadge({
  status,
  credit,
  className,
}: {
  status: string
  credit?: Credit | null
  className?: string
}) {
  return (
    <Badge
      className={cn(
        'inline-flex w-fit shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-1 text-sm font-medium',
        creditStatusBadgeClass(status, credit),
        className
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
      {creditStatusLabel(status, credit)}
    </Badge>
  )
}
