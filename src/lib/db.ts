import type { Bill, Data, Settings, Txn, Wallet } from './types.ts'

/** Thin IndexedDB layer. One record per item, so saving one entry writes one row. */
const NAME = 'finora'
const STORES = ['wallets', 'txns', 'bills', 'kv'] as const
type Store = (typeof STORES)[number]

let opening: Promise<IDBDatabase> | undefined
const open = () =>
  (opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(NAME, 1)
    req.onupgradeneeded = () => { for (const s of STORES) req.result.createObjectStore(s, { keyPath: 'id' }) }
    req.onsuccess = () => {
      req.result.onclose = () => { opening = undefined }
      resolve(req.result)
    }
    req.onerror = () => { opening = undefined; reject(req.error) }
  }))

/** iPhones can drop the connection while the app is in the background. So what fails is tried once more, on a new one. */
const using = async <T,>(work: (db: IDBDatabase) => Promise<T>): Promise<T> => {
  const tried = open()
  try { return await work(await tried) }
  catch {
    if (opening === tried) opening = undefined
    return work(await open())
  }
}

const run = (stores: Store[], work: (tx: IDBTransaction) => void) =>
  using((db) => new Promise<void>((resolve, reject) => {
    const tx = db.transaction(stores, 'readwrite')
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
    work(tx)
  }))

export const put = (store: Store, item: object) => run([store], (tx) => tx.objectStore(store).put(item))
export const del = (store: Store, id: string) => run([store], (tx) => tx.objectStore(store).delete(id))

/** Replace everything in one transaction: it all lands, or none of it does. */
export const replaceAll = (d: Data) =>
  run([...STORES], (tx) => {
    for (const s of STORES) tx.objectStore(s).clear()
    for (const w of d.wallets) tx.objectStore('wallets').put(w)
    for (const t of d.txns) tx.objectStore('txns').put(t)
    for (const b of d.bills) tx.objectStore('bills').put(b)
    tx.objectStore('kv').put({ id: 'settings', ...d.settings })
  })

export const loadAll = () => using(async (db) => {
  const all = <T,>(s: Store) =>
    new Promise<T[]>((resolve, reject) => {
      const r = db.transaction(s).objectStore(s).getAll()
      r.onsuccess = () => resolve(r.result as T[])
      r.onerror = () => reject(r.error)
    })
  const [wallets, txns, bills, kv] = await Promise.all([
    all<Wallet>('wallets'), all<Txn>('txns'), all<Bill>('bills'), all<Settings & { id: string }>('kv'),
  ])
  return { wallets, txns, bills, settings: kv.find((x) => x.id === 'settings') }
})
