import { Badge } from '@/components/ui/badge'
import { creditStatusBadgeClass } from '@/lib/credit-status-ui'
import { warrantyBadge } from '@/lib/warranty-ui'
import { cn } from '@/lib/utils'
import type { Warranty } from '@/types'

/** Resultado de la garantía, con los mismos colores de Ventas y Créditos. */
export function WarrantyBadge({ warranty }: { warranty: Warranty }) {
  const { label, tone } = warrantyBadge(warranty)
  return (
    <Badge
      className={cn(
        'inline-flex w-fit shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-1 text-sm font-medium',
        creditStatusBadgeClass(tone)
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
      {label}
    </Badge>
  )
}
