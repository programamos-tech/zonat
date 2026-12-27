/** Dinero que entró en un día (hora de Colombia). */
export type IncomeDay = { date: string; cash: number; transfer: number }

export type IncomeView = 'date' | 'weekday' | 'month'

export type IncomeBar = { label: string; name: string; cash: number; transfer: number; total: number }

/** Con más días que esto, las barras por fecha no se distinguen. */
const MAX_DATE_BARS = 62
const WEEKDAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']
const MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
]

const short = (name: string) => name[0].toUpperCase() + name.slice(1, 3)
const monthOf = (date: string) => Number(date.slice(5, 7)) - 1
const dayOf = (date: string) => Number(date.slice(8, 10))

/** Formas de ver la gráfica que tienen sentido para el período; la primera es la inicial. */
export function availableViews(days: IncomeDay[]): IncomeView[] {
  const views: IncomeView[] = []
  if (days.length <= MAX_DATE_BARS) views.push('date')
  if (days.length > 31) views.push('month')
  if (days.length >= 7) views.push('weekday')
  return views
}

export function groupIncome(days: IncomeDay[], view: IncomeView): IncomeBar[] {
  const bar = (label: string, name: string, cash: number, transfer: number): IncomeBar => ({
    label,
    name,
    cash,
    transfer,
    total: cash + transfer,
  })

  if (view === 'date') {
    return days.map((d) =>
      bar(
        `${dayOf(d.date)} ${short(MONTHS[monthOf(d.date)]).toLowerCase()}`,
        `${dayOf(d.date)} de ${MONTHS[monthOf(d.date)]}`,
        d.cash,
        d.transfer
      )
    )
  }

  if (view === 'month') {
    const months = new Map<string, IncomeBar>()
    const severalYears = days.length > 0 && days[0].date.slice(0, 4) !== days[days.length - 1].date.slice(0, 4)
    for (const d of days) {
      const key = d.date.slice(0, 7)
      const name = MONTHS[monthOf(d.date)]
      const month =
        months.get(key) ||
        bar(
          severalYears ? `${short(name)} ${key.slice(2, 4)}` : short(name),
          severalYears ? `${name} de ${key.slice(0, 4)}` : name,
          0,
          0
        )
      month.cash += d.cash
      month.transfer += d.transfer
      month.total += d.cash + d.transfer
      months.set(key, month)
    }
    return Array.from(months.values())
  }

  // Promedio por día de la semana, desde el primer día con ingresos (la tienda pudo abrir después)
  const first = days.findIndex((d) => d.cash + d.transfer > 0)
  const sums = WEEKDAYS.map(() => ({ cash: 0, transfer: 0, times: 0 }))
  for (const d of first < 0 ? [] : days.slice(first)) {
    const sum = sums[(new Date(`${d.date}T00:00:00Z`).getUTCDay() + 6) % 7]
    sum.cash += d.cash
    sum.transfer += d.transfer
    sum.times += 1
  }
  return WEEKDAYS.map((name, i) => {
    const times = sums[i].times || 1
    return bar(short(name), name, sums[i].cash / times, sums[i].transfer / times)
  })
}

export const bestBar = (bars: IncomeBar[]): IncomeBar | undefined =>
  bars.reduce<IncomeBar | undefined>((best, b) => (b.total > (best?.total ?? 0) ? b : best), undefined)
