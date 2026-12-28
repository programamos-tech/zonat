import { Badge } from '@/components/ui/badge'
import { creditStatusBadgeClass } from '@/lib/credit-status-ui'
import type { PayableStatus } from '@/lib/supplier-payables'
import { cn } from '@/lib/utils'

const LABELS: Record<PayableStatus, string> = {
  pending: 'Pendiente',
  partial: 'Parcial',
  overdue: 'Vencida',
  paid: 'Pagada',
  cancelled: 'Anulada',
}

/** Estado de una factura de proveedor, con los mismos colores de Ventas y Créditos. */
export function PayableStatusBadge({ status, label }: { status: PayableStatus; label?: string }) {
  return (
    <Badge
      className={cn(
        'inline-flex w-fit shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-1 text-sm font-medium',
        creditStatusBadgeClass(status === 'paid' ? 'completed' : status)
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
      {label ?? LABELS[status]}
    </Badge>
  )
}
