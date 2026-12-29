import type { Bill, Data, Settings, Txn, Wallet } from './types.ts'
import { dayKey } from './dates.ts'
import { native, saveFile } from './native.ts'

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const str = (x: unknown): x is string => typeof x === 'string'
const int = (x: unknown): x is number => Number.isSafeInteger(x)
const oneOf = (x: unknown, list: readonly string[]) => str(x) && list.includes(x)

const KINDS = ['cash', 'bkash', 'nagad', 'rocket', 'upay', 'bank', 'savings']
const EXPENSE = ['food', 'snacks', 'ride', 'bazar', 'recharge', 'shopping', 'hangout', 'bills', 'health', 'study', 'family', 'other']
const INCOME = ['salary', 'pocket', 'tuition', 'freelance', 'remittance', 'gift', 'cashback', 'otherIn']
const BILLS = ['rent', 'wifi', 'mess', 'electricity', 'dps', 'fees', 'subscription', 'home', 'custom']

const okWallet = (w: unknown): w is Wallet =>
  isObj(w) && str(w.id) && oneOf(w.kind, KINDS) && str(w.name) && int(w.base) && typeof w.spendable === 'boolean' && int(w.order) && (w.bank === undefined || str(w.bank)) && (w.known === undefined || int(w.known))

const okTxn = (t: unknown): t is Txn => {
  if (!isObj(t) || !str(t.id) || !int(t.amount) || t.amount < 0 || !str(t.walletId) || !int(t.at)) return false
  if (t.fee !== undefined && !int(t.fee)) return false
  if (t.note !== undefined && !str(t.note)) return false
  if (t.trx !== undefined && !str(t.trx)) return false
  switch (t.type) {
    case 'expense': return oneOf(t.category, EXPENSE)
    case 'income': return oneOf(t.category, INCOME)
    case 'transfer': return str(t.toWalletId)
    case 'dhar': return str(t.person) && (t.dir === 'in' || t.dir === 'out')
    default: return false
  }
}
const okBill = (b: unknown): b is Bill =>
  isObj(b) && str(b.id) && oneOf(b.kind, BILLS) && str(b.name) && int(b.amount) && int(b.day) && b.day >= 1 && b.day <= 31 && (b.since === undefined || int(b.since))

/** Returns null unless every single record is sound. A half-good file is a bad file. */
export const readBackup = (text: string, current: Settings): Data | null => {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { return null }
  if (!isObj(raw) || raw.app !== 'finora' || raw.version !== 1) return null
  const { wallets, txns, bills, settings: s } = raw
  if (!Array.isArray(wallets) || !Array.isArray(txns) || !Array.isArray(bills) || !isObj(s)) return null
  if (!wallets.every(okWallet) || !txns.every(okTxn) || !bills.every(okBill)) return null
  const n = (x: unknown, or: number) => (int(x) && x >= 0 ? x : or)
  return {
    wallets, txns, bills,
    settings: {
      ...current,
      monthly: n(s.monthly, 0),
      saving: n(s.saving, 0),
      payday: int(s.payday) && s.payday >= 1 && s.payday <= 31 ? s.payday : 1,
      startedAt: n(s.startedAt, Date.now()),
      lastWalletId: str(s.lastWalletId) ? s.lastWalletId : '',
      onboarded: true, billsHintDone: true, navHintDone: true,
    },
  }
}

export const makeBackup = (d: Data) => JSON.stringify({ app: 'finora', version: 1, savedAt: new Date().toISOString(), ...d })

/** Share sheet on phones (Drive, WhatsApp, Files), plain download elsewhere. */
export const sendBackup = async (d: Data): Promise<boolean> => {
  const name = `finora-${dayKey(Date.now())}.json`
  if (native) return saveFile(name, makeBackup(d))
  const file = new File([makeBackup(d)], name, { type: 'application/json' })
  if (navigator.maxTouchPoints > 0 && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return true }
    catch (e) { if ((e as Error).name === 'AbortError') return false }
  }
  const url = URL.createObjectURL(file)
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return true
}
