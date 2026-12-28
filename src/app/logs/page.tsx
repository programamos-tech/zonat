'use client'

import { ActivityTable } from '@/components/logs/activity-table'
import { RoleProtectedRoute } from '@/components/auth/role-protected-route'

export default function LogsPage() {
  return (
    <RoleProtectedRoute module="logs" requiredAction="view">
      <div className="bg-white py-4 dark:bg-neutral-950 max-xl:pb-1 md:py-6">
        <ActivityTable />
      </div>
    </RoleProtectedRoute>
  )
}
