export const DAY = 86_400_000

export const startOfDay = (ms: number) => {
  const d = new Date(ms)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

export const addDays = (ms: number, n: number) => {
  const d = new Date(ms)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime()
}

/** Whole calendar days from a to b. Rounded, so clock changes can't skew it. */
export const daysBetween = (a: number, b: number) => Math.round((startOfDay(b) - startOfDay(a)) / DAY)

export const startOfMonth = (ms: number, offset = 0) => {
  const d = new Date(ms)
  return new Date(d.getFullYear(), d.getMonth() + offset, 1).getTime()
}

export const daysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate()

/** The given day of month, pulled back to the last day in short months. */
export const dayOfMonth = (year: number, month: number, day: number) => {
  const first = new Date(year, month, 1)
  const y = first.getFullYear(), m = first.getMonth()
  return new Date(y, m, Math.min(day, daysInMonth(y, m))).getTime()
}

export const dayKey = (ms: number) => {
  const d = new Date(ms)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export interface Cycle { start: number; end: number }

/** The pay cycle containing `now`: from the last payday up to the next one. */
export const cycleOf = (now: number, payday: number): Cycle => {
  const d = new Date(now), y = d.getFullYear(), m = d.getMonth()
  const thisMonth = dayOfMonth(y, m, payday)
  return startOfDay(now) >= thisMonth
    ? { start: thisMonth, end: dayOfMonth(y, m + 1, payday) }
    : { start: dayOfMonth(y, m - 1, payday), end: thisMonth }
}

/**
 * When a bill falls due inside a cycle: exactly once in each. With a payday of 29 to 31, short months can put
 * the due day of two months in one cycle, and none in another. Then it's the later one, or the day before payday.
 */
export const dueIn = (cycle: Cycle, day: number) => {
  const s = new Date(cycle.start)
  const [first, second] = [0, 1].map((n) => dayOfMonth(s.getFullYear(), s.getMonth() + n, day))
  return second < cycle.end ? second : first >= cycle.start ? first : addDays(cycle.end, -1)
}
