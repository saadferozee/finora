import { useEffect, useState, useSyncExternalStore } from 'react'
import type { Bill, Data, Poisha, Settings, Txn, Wallet, WalletKind } from './types.ts'
import * as db from './db.ts'
import { balances } from './plan.ts'
import { addDays } from './dates.ts'
import { toast } from './ui.ts'
import { t } from './i18n.ts'

const defaults = (): Settings => ({
  lang: /^bn/i.test(navigator.language) ? 'bn' : 'en',
  theme: 'auto', hidden: false, monthly: 0, payday: 1, saving: 0,
  onboarded: false, startedAt: Date.now(), lastWalletId: '', salarySnooze: '',
  billsHintDone: false, navHintDone: false, lastBackup: 0,
})

let data: Data = { wallets: [], txns: [], bills: [], settings: defaults() }
const listeners = new Set<() => void>()
const set = (next: Data) => { data = next; listeners.forEach((l) => l()) }

export const getData = () => data
export const useData = () =>
  useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, getData)

const byOrder = (a: Wallet, b: Wallet) => a.order - b.order
const newest = (a: Txn, b: Txn) => b.at - a.at || (a.id < b.id ? 1 : -1)

/** False if what is on disk couldn't be read. Writing then would replace entries that are still there. */
let loaded = false
/** Everything being written right now, whether it works out or not. */
let writing: Promise<unknown> = Promise.resolve()

/** Memory first for speed, disk right behind. A failed write is always said out loud. */
const write = (save: () => Promise<void>) => {
  const p = loaded ? save() : Promise.reject(new Error('Nothing is written until the saved entries could be read'))
  writing = Promise.all([writing, p.then(tellOthers, (e) => { console.error(e); toast({ text: t(data.settings.lang, 'saveFailed'), tone: 'bad' }) })])
}

const read = async (): Promise<Data> => {
  const d = await db.loadAll()
  const { id: _id, ...saved } = (d.settings ?? {}) as Partial<Settings> & { id?: string }
  return { wallets: d.wallets.sort(byOrder), txns: d.txns.sort(newest), bills: d.bills, settings: { ...defaults(), ...saved } }
}
export const load = async () => { set(await read()); loaded = true }

/**
 * The installed app and a browser tab can be open side by side, with the same entries. When one has saved something,
 * the other reads them all again. Otherwise it would go on with old balances, and save those.
 */
const windows = new BroadcastChannel('finora')
const tellOthers = () => windows.postMessage('saved')
let reads = 0
windows.onmessage = async () => {
  const mine = ++reads
  try {
    let next: Data, before: unknown
    // What was just added here has to be on disk first, or it would go missing.
    do { before = writing; await writing; next = await read() } while (before !== writing)
    if (mine === reads) set(next)
  } catch (e) { console.error(e) }
}

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8)

export const setSettings = (patch: Partial<Settings>) => {
  const settings = { ...data.settings, ...patch }
  set({ ...data, settings })
  write(() => db.put('kv', { id: 'settings', ...settings }))
}

export const saveTxn = (txn: Txn) => {
  set({ ...data, txns: [...data.txns.filter((x) => x.id !== txn.id), txn].sort(newest) })
  write(() => db.put('txns', txn))
  if (txn.walletId !== data.settings.lastWalletId && txn.type === 'expense') setSettings({ lastWalletId: txn.walletId })
}
export const deleteTxn = (id: string) => {
  set({ ...data, txns: data.txns.filter((x) => x.id !== id) })
  write(() => db.del('txns', id))
}

export const saveWallet = (w: Wallet) => {
  set({ ...data, wallets: [...data.wallets.filter((x) => x.id !== w.id), w].sort(byOrder) })
  write(() => db.put('wallets', w))
}
export const deleteWallet = (id: string) => {
  set({ ...data, wallets: data.wallets.filter((x) => x.id !== id) })
  write(() => db.del('wallets', id))
}
export const makeWallet = (kind: WalletKind, base: Poisha, name = '', bank?: string): Wallet => ({
  id: newId(), kind, name, base, ...(bank ? { bank } : {}),
  // The first balance is often a guess, so an SMS from today or yesterday still wins over it.
  ...(base ? { known: addDays(Date.now(), -1) } : {}),
  spendable: kind !== 'savings',
  order: Math.max(-1, ...data.wallets.map((w) => w.order)) + 1,
})
/** Make a wallet's balance equal `target` without inventing an entry. `known` is when it had that balance. */
export const setBalance = (id: string, target: Poisha, known = Date.now()) => {
  const w = data.wallets.find((x) => x.id === id)
  if (w) saveWallet({ ...w, base: w.base + (target - balances(data).get(id)!), known })
}

export const saveBill = (b: Bill) => {
  set({ ...data, bills: [...data.bills.filter((x) => x.id !== b.id), b] })
  write(() => db.put('bills', b))
}
export const deleteBill = (id: string) => {
  set({ ...data, bills: data.bills.filter((x) => x.id !== id) })
  write(() => db.del('bills', id))
}

export const replaceData = async (d: Data) => {
  await db.replaceAll(d)
  loaded = true
  tellOthers()
  set({ ...d, wallets: [...d.wallets].sort(byOrder), txns: [...d.txns].sort(newest) })
}
export const wipe = () => replaceData({ wallets: [], txns: [], bills: [], settings: { ...defaults(), lang: data.settings.lang } })

/** The current time, refreshed each minute and whenever the app is reopened. */
export const useNow = () => {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const tick = () => { if (!document.hidden) setNow(Date.now()) }
    const id = setInterval(tick, 60_000)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick) }
  }, [])
  // An entry can be saved between ticks; never treat it as the future.
  const latest = useData().txns[0]?.at ?? 0
  return Math.max(now, Math.min(latest, Date.now()))
}
