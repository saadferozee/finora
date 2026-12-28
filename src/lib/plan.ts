import type { Bill, Data, IncomeCategory, Poisha, Txn, Wallet } from './types.ts'
import { DAY, addDays, cycleOf, daysBetween, dueIn, startOfDay, type Cycle } from './dates.ts'

/** How one entry changes one wallet. */
export const effect = (t: Txn, walletId: string): Poisha => {
  const fee = t.fee ?? 0
  let v = 0
  if (t.walletId === walletId) {
    if (t.type === 'income') v += t.amount - fee
    else if (t.type === 'dhar' && t.dir === 'in') v += t.amount - fee
    else v -= t.amount + fee
  }
  if (t.type === 'transfer' && t.toWalletId === walletId) v += t.amount
  return v
}

export const balances = (data: Pick<Data, 'wallets' | 'txns'>): Map<string, Poisha> => {
  const m = new Map(data.wallets.map((w) => [w.id, w.base]))
  const add = (id: string, v: Poisha) => { if (m.has(id)) m.set(id, m.get(id)! + v) }
  for (const t of data.txns) {
    add(t.walletId, effect(t, t.walletId))
    if (t.type === 'transfer' && t.toWalletId !== t.walletId) add(t.toWalletId, t.amount)
  }
  return m
}

/** What an entry cost you. Moving or lending money only costs its charge. */
export const spentBy = (t: Txn): Poisha => (t.type === 'expense' ? t.amount : 0) + (t.fee ?? 0)

const isBill = (t: Txn) => t.type === 'expense' && !!t.billId

export interface BillStatus {
  bill: Bill
  due: number
  paid: boolean
  /** Fell due before the bill was added, so today's balances already reflect it. */
  past: boolean
  daysLeft: number
}

export const billStatuses = (data: Data, cycle: Cycle, now: number): BillStatus[] =>
  data.bills
    .map((bill) => {
      const due = dueIn(cycle, bill.day)
      const paid = data.txns.some(
        (t) => t.type === 'expense' && t.billId === bill.id && t.at >= cycle.start && t.at < cycle.end)
      const past = due < startOfDay(Math.max(bill.since ?? 0, data.settings.startedAt))
      return { bill, due, paid, past, daysLeft: daysBetween(now, due) }
    })
    .sort((a, b) => a.due - b.due)

export interface Plan {
  cycle: Cycle
  /** Days to live on, today included. */
  daysLeft: number
  /** Today's share, fixed at the start of the day. */
  allowance: Poisha
  spentToday: Poisha
  /** Can go below zero when today went over. */
  left: Poisha
  /** What tomorrow's share becomes if nothing more is spent today. */
  tomorrow: Poisha
  /** Which number set the limit: the monthly plan, or the money in hand. */
  basis: 'plan' | 'cash'
  /** Monthly money, or what really came in this cycle when that is more. */
  income: Poisha
  extra: boolean
  billsTotal: Poisha
  saving: Poisha
  flexSpent: Poisha
  inHand: Poisha
  unpaidBills: Poisha
  /** First, partial cycle: the plan is scaled to the days that remain. */
  partial: boolean
}

const spendableIds = (wallets: Wallet[]) => new Set(wallets.filter((w) => w.spendable).map((w) => w.id))

/**
 * "Left for today".
 *
 * Two honest limits, and we use the smaller:
 *   plan: this month's money - bills - saving - what's already spent this cycle
 *   cash: money actually in hand - bills still unpaid this cycle
 * divided by the days until the next payday. A late salary, or a mid-month
 * start, is handled by the cash limit without the user doing anything.
 */
export const planOf = (data: Data, now: number): Plan => {
  const { monthly, saving, payday, startedAt } = data.settings
  const cycle = cycleOf(now, payday)
  const today = startOfDay(now), tomorrowStart = addDays(today, 1)
  const daysLeft = Math.max(1, daysBetween(today, cycle.end))

  const spendable = spendableIds(data.wallets)
  const bal = balances(data)
  let inHand = 0
  for (const w of data.wallets) if (w.spendable) inHand += bal.get(w.id)!

  let spentToday = 0, flexSpent = 0, cashSpentToday = 0, came = 0
  const from = Math.max(cycle.start, startOfDay(startedAt))
  for (const t of data.txns) {
    if (isBill(t) || t.at < from || t.at >= tomorrowStart) continue
    if (t.type === 'income') came += t.amount
    const cost = spentBy(t)
    if (t.at >= today) {
      spentToday += cost
      if (spendable.has(t.walletId)) cashSpentToday += cost
    } else flexSpent += cost
  }

  const bills = billStatuses(data, cycle, now)
  const billsTotal = bills.reduce((s, b) => s + b.bill.amount, 0)
  const unpaidBills = bills.reduce((s, b) => s + (b.paid || b.past ? 0 : b.bill.amount), 0)

  const cycleDays = daysBetween(cycle.start, cycle.end)
  const partial = from > cycle.start
  const share = partial ? daysBetween(from, cycle.end) / cycleDays : 1

  const cashPool = inHand + cashSpentToday - unpaidBills
  // Extra tuition or a gift should raise the share, not be ignored.
  const extra = !partial && came > monthly
  const income = extra ? came : monthly
  const planPool = (income - billsTotal - saving) * share - flexSpent
  const basis = monthly > 0 && planPool < cashPool ? 'plan' : 'cash'
  const pool = Math.max(0, basis === 'plan' ? planPool : cashPool)

  // Whole taka reads calmer than poisha.
  const whole = (p: number) => Math.floor(p / 100) * 100
  const allowance = whole(pool / daysLeft)
  const tomorrow = daysLeft > 1 ? whole(Math.max(0, pool - spentToday) / (daysLeft - 1)) : 0

  return {
    cycle, daysLeft, allowance, spentToday, left: allowance - spentToday, tomorrow, basis,
    income, extra, billsTotal, saving, flexSpent, inHand, unpaidBills, partial,
  }
}

export interface MoneyFlow {
  /** Where it came from. `had` is what daily wallets held when the month began. */
  had: Poisha; came: Poisha; borrowed: Poisha; fromAside: Poisha
  /** What came in, by kind, the largest first. */
  incomes: [IncomeCategory, Poisha][]
  /** Where it went. `left` is what daily wallets hold now. */
  bills: Poisha; daily: Poisha; lent: Poisha; aside: Poisha; left: Poisha
}
/**
 * The month from start to end as one stream: had + came = went + left.
 * Spent and came in match the Month page, and what's left matches the Wallets page.
 */
export const moneyFlow = (data: Pick<Data, 'wallets' | 'txns'>, start: number, end: number): MoneyFlow => {
  const kept = data.wallets.filter((w) => !w.spendable).map((w) => w.id)
  const kinds = new Map<IncomeCategory, Poisha>()
  let came = 0, bills = 0, daily = 0, lent = 0, aside = 0, left = 0
  for (const t of data.txns) {
    if (t.at < start || t.at >= end) continue
    if (t.type === 'income') {
      came += t.amount
      kinds.set(t.category, (kinds.get(t.category) ?? 0) + t.amount)
    }
    if (t.type === 'dhar') lent += t.dir === 'out' ? t.amount : -t.amount
    if (isBill(t)) bills += spentBy(t)
    else daily += spentBy(t)
    for (const id of kept) aside += effect(t, id)
  }
  const bal = balances(data)
  for (const w of data.wallets) if (w.spendable) left += bal.get(w.id)!
  return {
    // Whatever the entries don't explain was there before them.
    had: bills + daily + lent + aside + left - came,
    incomes: [...kinds].sort((a, b) => b[1] - a[1]),
    came, borrowed: Math.max(0, -lent), fromAside: Math.max(0, -aside),
    bills, daily, lent: Math.max(0, lent), aside: Math.max(0, aside), left,
  }
}

export interface Week {
  /** Everyday spending on each of the last 7 days, today last. */
  days: { at: number; sum: Poisha }[]
  total: Poisha
  /** The 7 days before, up to this same hour. Nothing if the app wasn't in use yet. */
  before?: Poisha
  /** A bill was paid in these days. It is not in the sums. */
  billed: boolean
  /** How many of these days the app was in use. */
  used: number
}
export const lastWeek = (data: Pick<Data, 'txns' | 'settings'>, now: number): Week => {
  const days = Array.from({ length: 7 }, (_, i) => ({ at: addDays(now, i - 6), sum: 0 }))
  const end = addDays(now, 1), from = addDays(now, -13)
  let before = 0, billed = false
  for (const t of data.txns) {
    if (t.at < from || t.at >= end) continue
    const day = days[6 - daysBetween(t.at, now)]
    if (isBill(t)) billed ||= !!day
    else if (day) day.sum += spentBy(t)
    else if (t.at <= now - 7 * DAY) before += spentBy(t)
  }
  return { days, total: days.reduce((s, d) => s + d.sum, 0), before: startOfDay(data.settings.startedAt) <= from ? before : undefined, billed, used: Math.max(1, Math.min(7, daysBetween(data.settings.startedAt, now) + 1)) }
}

/** Payday has come but no salary is recorded. Salaries run late, so we ask. */
export const salaryDue = (data: Data, now: number): boolean => {
  const { monthly, payday, startedAt } = data.settings
  if (!monthly) return false
  const { start } = cycleOf(now, payday)
  if (startOfDay(startedAt) >= start) return false
  if (daysBetween(start, now) > 14) return false
  const from = addDays(start, -7)
  return !data.txns.some((t) => t.type === 'income' && t.category === 'salary' && t.at >= from)
}

/** Net per person. Positive: they owe you. Negative: you owe them. */
export const dharBalances = (txns: Txn[]) => {
  const m = new Map<string, { person: string; net: Poisha; last: number }>()
  for (const t of txns) {
    if (t.type !== 'dhar') continue
    const key = personKey(t.person)
    const p = m.get(key) ?? { person: t.person, net: 0, last: 0 }
    p.net += t.dir === 'out' ? t.amount : -t.amount
    if (t.at >= p.last) { p.last = t.at; p.person = t.person }
    m.set(key, p)
  }
  return [...m.values()].sort((a, b) => b.last - a.last)
}

export const personKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase()
