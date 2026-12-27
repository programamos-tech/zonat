import type { Credit } from '@/types'
import { aggregateCreditsDisplayStatus, getEffectiveCreditStatus, isCreditCancelled } from '@/lib/credit-status-ui'

/** Los créditos de un cliente en una sola fila. */
export type ClientCredits = Credit & {
  credits: Credit[]
  /** Facturas con saldo. */
  openCount: number
  overdueAmount: number
}

/** `credits` viene del más reciente al más antiguo; los clientes quedan en ese mismo orden. */
export function groupCreditsByClient(credits: Credit[]): ClientCredits[] {
  const byClient = new Map<string, Credit[]>()
  for (const credit of credits) {
    const list = byClient.get(credit.clientId)
    if (list) list.push(credit)
    else byClient.set(credit.clientId, [credit])
  }

  return Array.from(byClient.values()).map((list) => {
    const valid = list.filter((c) => !isCreditCancelled(c))
    const open = valid.filter((c) => c.pendingAmount > 0)
    const sum = (items: Credit[], key: 'totalAmount' | 'paidAmount' | 'pendingAmount') =>
      items.reduce((total, c) => total + (Number(c[key]) || 0), 0)
    const lastPaid = valid
      .filter((c) => c.lastPaymentDate)
      .reduce<Credit | undefined>(
        (last, c) => (!last || Date.parse(c.lastPaymentDate!) > Date.parse(last.lastPaymentDate!) ? c : last),
        undefined
      )
    return {
      ...list[0],
      credits: list,
      invoiceNumber: `${valid.length} ${valid.length === 1 ? 'factura' : 'facturas'}`,
      totalAmount: sum(valid, 'totalAmount'),
      paidAmount: sum(valid, 'paidAmount'),
      pendingAmount: sum(open, 'pendingAmount'),
      status: valid.length === 0 ? 'cancelled' : aggregateCreditsDisplayStatus(list),
      openCount: open.length,
      overdueAmount: sum(open.filter((c) => getEffectiveCreditStatus(c) === 'overdue'), 'pendingAmount'),
      // Lo primero que se vence de lo que aún debe
      dueDate: open.map((c) => c.dueDate).filter((d): d is string => Boolean(d)).sort()[0],
      lastPaymentDate: lastPaid?.lastPaymentDate,
      lastPaymentAmount: lastPaid?.lastPaymentAmount,
      lastPaymentUser: lastPaid?.lastPaymentUser,
    }
  })
}
