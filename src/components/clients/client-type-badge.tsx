import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import type { Client } from '@/types'

const TYPE: Record<Client['type'], { label: string; color: string }> = {
  mayorista: {
    label: 'Mayorista',
    color: 'bg-sky-100 text-sky-800 hover:bg-sky-100 dark:bg-sky-900/30 dark:text-sky-300 dark:hover:bg-sky-900/30',
  },
  minorista: {
    label: 'Minorista',
    color:
      'bg-amber-100 text-amber-800 hover:bg-amber-100 dark:bg-amber-900/30 dark:text-amber-300 dark:hover:bg-amber-900/30',
  },
  consumidor_final: {
    label: 'Cliente final',
    color:
      'bg-violet-100 text-violet-800 hover:bg-violet-100 dark:bg-violet-900/30 dark:text-violet-300 dark:hover:bg-violet-900/30',
  },
}

export function ClientTypeBadge({ type, className }: { type: Client['type']; className?: string }) {
  const { label, color } = TYPE[type] ?? TYPE.consumidor_final
  return (
    <Badge className={cn('inline-flex w-fit shrink-0 whitespace-nowrap px-3 py-1 text-sm font-medium', color, className)}>
      {label}
    </Badge>
  )
}
