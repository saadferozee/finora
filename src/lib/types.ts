/** All money is stored as whole poisha (1 taka = 100) so sums never drift. */
export type Poisha = number

export type Lang = 'en' | 'bn'
export type Theme = 'light' | 'dark' | 'auto'

export type WalletKind = 'cash' | 'bkash' | 'nagad' | 'rocket' | 'upay' | 'bank' | 'savings'

export interface Wallet {
  id: string
  kind: WalletKind
  /** Empty means "use the kind's own name", so it follows the app language. */
  name: string
  /** Which bank it is, when it's one we know (src/lib/banks.ts). */
  bank?: string
  /** Balance before any entry in the app. Current balance = base + entries. */
  base: Poisha
  /** When the balance was last known, typed in or from an SMS (ms). An SMS from before that is already counted in it. */
  known?: number
  /** False for money you don't want counted in "left for today". */
  spendable: boolean
  order: number
}

export type ExpenseCategory =
  | 'food' | 'snacks' | 'ride' | 'bazar'
  | 'recharge' | 'shopping' | 'hangout' | 'bills'
  | 'health' | 'study' | 'family' | 'other'

export type IncomeCategory =
  | 'salary' | 'pocket' | 'tuition' | 'freelance'
  | 'remittance' | 'gift' | 'cashback' | 'otherIn'

export type Category = ExpenseCategory | IncomeCategory

interface TxnBase {
  id: string
  amount: Poisha
  /** Cash-out or transfer charge, paid from walletId on top of the amount. */
  fee?: Poisha
  walletId: string
  note?: string
  /** When it happened (ms). */
  at: number
  /** TrxID from a pasted SMS, or a mark made from its words. Used to stop the same SMS being added twice. */
  trx?: string
}
export interface ExpenseTxn extends TxnBase { type: 'expense'; category: ExpenseCategory; billId?: string }
export interface IncomeTxn extends TxnBase { type: 'income'; category: IncomeCategory }
export interface TransferTxn extends TxnBase { type: 'transfer'; toWalletId: string }
/** Dhar: money lent ('out') or borrowed ('in'), and the paying back of it. */
export interface DharTxn extends TxnBase { type: 'dhar'; dir: 'out' | 'in'; person: string }
export type Txn = ExpenseTxn | IncomeTxn | TransferTxn | DharTxn

export type BillKind = 'rent' | 'wifi' | 'mess' | 'electricity' | 'dps' | 'fees' | 'subscription' | 'home' | 'custom'
export interface Bill {
  id: string
  kind: BillKind
  /** Only used when kind is 'custom'. */
  name: string
  amount: Poisha
  /** Day of month, 1-31. Short months use their last day. */
  day: number
  /** When it was added. Due dates before this are already behind the user. */
  since?: number
}

export interface Settings {
  lang: Lang
  theme: Theme
  hidden: boolean
  /** Monthly money: salary, pocket money, tuition. 0 = not set. */
  monthly: Poisha
  payday: number
  /** What to keep aside every month. */
  saving: Poisha
  onboarded: boolean
  startedAt: number
  lastWalletId: string
  /** Day the "did your salary arrive?" card was snoozed, as YYYY-MM-DD. */
  salarySnooze: string
  billsHintDone: boolean
  navHintDone: boolean
  lastBackup: number
}

export interface Data {
  wallets: Wallet[]
  txns: Txn[]
  bills: Bill[]
  settings: Settings
}
