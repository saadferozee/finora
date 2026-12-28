import type { ExpenseCategory, ExpenseTxn, Poisha, Txn } from './types.ts'
import { DAY } from './dates.ts'

export interface QuickTap {
  category: ExpenseCategory
  amount: Poisha
  walletId: string
  note?: string
}

const hourGap = (a: number, b: number) => {
  const d = Math.abs(new Date(a).getHours() - new Date(b).getHours())
  return Math.min(d, 24 - d)
}

/**
 * What the user is most likely to log right now, learned only from their own
 * entries: how often, how recently, and at what time of day.
 */
export const quickTaps = (txns: Txn[], walletIds: Set<string>, now: number, max = 4): QuickTap[] => {
  const seen = new Map<string, { t: ExpenseTxn; score: number }>()
  for (const t of txns) {
    if (t.type !== 'expense' || t.billId || !walletIds.has(t.walletId)) continue
    const age = (now - t.at) / DAY
    if (age > 45 || age < 0) continue
    const key = `${t.category}|${t.amount}|${t.note ?? ''}`
    const score = Math.exp(-age / 14) * (hourGap(t.at, now) <= 3 ? 1 : 0.35)
    const hit = seen.get(key)
    if (!hit) seen.set(key, { t, score })
    else { hit.score += score; if (t.at > hit.t.at) hit.t = t }
  }
  return [...seen.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .map(({ t }) => ({ category: t.category, amount: t.amount, walletId: t.walletId, note: t.note }))
}
