import { Badge } from '@/components/ui/badge'
import { UserAvatar } from '@/components/ui/user-avatar'
import { mutedClass } from '@/components/supplier-invoices/payable-ui'
import type { Activity } from '@/lib/activity-log'
import { bogotaDateLabel, isSameBogotaDay } from '@/lib/bogota-day'
import { creditStatusBadgeClass } from '@/lib/credit-status-ui'
import type { LogEntry } from '@/lib/logs-service'
import { cn } from '@/lib/utils'

export function ActivityBadge({ activity }: { activity: Activity }) {
  return (
    <Badge className={cn('inline-flex w-fit items-center px-3 py-1 text-sm font-medium', creditStatusBadgeClass(activity.tone))}>
      {activity.title}
    </Badge>
  )
}

export function ActivityUser({ log }: { log: LogEntry }) {
  if (!log.user_name) return <span className={mutedClass}>Sin registrar</span>
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <UserAvatar name={log.user_name} seed={log.user_id || log.user_name} size="sm" className="shrink-0 ring-1 ring-zinc-200 dark:ring-zinc-700" />
      <span className="min-w-0 break-words">{log.user_name}</span>
    </span>
  )
}

export const activityDay = (date: string) =>
  isSameBogotaDay(date) ? 'Hoy' : bogotaDateLabel(date, { day: 'numeric', month: 'short', year: 'numeric' })

export const activityTime = (date: string) => bogotaDateLabel(date, { hour: 'numeric', minute: '2-digit' })
