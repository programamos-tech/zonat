import type { Credit } from '@/types'

/** "ZT-18657", "zt 18657" y "#18657" se comparan sin signos ni espacios. */
const compact = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '')

/** Quita los ceros de relleno: "tcs01392" → "tcs1392". */
const withoutPadding = (value: string) => value.replace(/^([a-z]*)0+(?=\d)/, '$1')

/** 2 = número de factura exacto, 1 = coincide en parte (cliente o factura), 0 = no coincide. */
function matchLevel(credit: Credit, search: string): 0 | 1 | 2 {
  const number = compact(search)
  let level: 0 | 1 | 2 = credit.clientName.toLowerCase().includes(search.toLowerCase()) ? 1 : 0

  if (/\d/.test(number)) {
    const target = withoutPadding(number)
    // La fila agrupa por cliente: los números reales están en `credits`
    for (const { invoiceNumber } of credit.credits ?? [credit]) {
      const invoice = compact(invoiceNumber || '')
      const unpadded = withoutPadding(invoice)
      if (unpadded === target || unpadded.replace(/^[a-z]+0*/, '') === target) return 2
      if (invoice.includes(number)) level = 1
    }
  }
  return level
}

/** Busca por cliente o número de factura; las facturas exactas quedan de primeras. */
export function searchCredits(credits: Credit[], query: string): Credit[] {
  const search = query.trim()
  if (!search) return credits
  return credits
    .map((credit) => ({ credit, level: matchLevel(credit, search) }))
    .filter(({ level }) => level > 0)
    .sort((a, b) => b.level - a.level)
    .map(({ credit }) => credit)
}
