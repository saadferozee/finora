import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import {
  BadgePercent, BookOpen, Briefcase, Bus, Coffee, Ellipsis, Gift, GraduationCap, HeartHandshake, House, Landmark, Laptop,
  PiggyBank, Pill, PartyPopper, Plane, ReceiptText, ShoppingBag, ShoppingBasket, Smartphone, Utensils, type LucideIcon,
} from 'lucide-react'
import type { Bill, Category, ExpenseCategory, IncomeCategory, Lang, Poisha, Txn, Wallet, WalletKind } from '../lib/types.ts'
import { BILL, CATEGORY, WALLET, fmtDate, fmtTime, t } from '../lib/i18n.ts'
import { daysBetween } from '../lib/dates.ts'
import { THIN, money } from '../lib/money.ts'
import { useData } from '../lib/store.ts'
import { openSheet } from '../lib/ui.ts'
import { personKey } from '../lib/plan.ts'
import { bankOf } from '../lib/banks.ts'
import { logoOf, type Marked } from './logos.ts'

export const EXPENSES: ExpenseCategory[] = ['food', 'snacks', 'ride', 'bazar', 'recharge', 'shopping', 'hangout', 'bills', 'health', 'study', 'family', 'other']
export const INCOMES: IncomeCategory[] = ['salary', 'pocket', 'tuition', 'freelance', 'remittance', 'gift', 'cashback', 'otherIn']

const ICONS: Record<Category, LucideIcon> = {
  food: Utensils, snacks: Coffee, ride: Bus, bazar: ShoppingBasket, recharge: Smartphone, shopping: ShoppingBag, hangout: PartyPopper,
  bills: ReceiptText, health: Pill, study: BookOpen, family: HeartHandshake, other: Ellipsis,
  salary: Briefcase, pocket: House, tuition: GraduationCap, freelance: Laptop, remittance: Plane, gift: Gift, cashback: BadgePercent, otherIn: Ellipsis,
}
export const CatIcon = ({ c, size = 19 }: { c: Category; size?: number }) => {
  const I = ICONS[c]
  return <I size={size} strokeWidth={1.8} aria-hidden="true" />
}

/** The company's own logo, or a small taka note for cash. A bank we have no logo for shows its first letter. */
export const WalletMark = ({ w, size = 19 }: { w: Marked; size?: number }) => {
  const { kind } = w, logo = logoOf(w)
  if (logo) return <img className="logo" src={logo} style={{ '--w': `${Math.round(size * 1.75)}px` } as CSSProperties} alt="" decoding="sync" draggable={false} />
  if (kind === 'bank' && w.name?.trim()) return <Initial name={w.name} size={size} />
  const I = kind === 'bank' ? Landmark : PiggyBank
  return <I size={size} strokeWidth={1.8} aria-hidden="true" />
}

/** Cash is paper, so a loose stack of taka notes takes the card's place. */
const Notes = () => <span className="notes" aria-hidden="true"><i /><i /><i><b>৳</b></i></span>

/** The gold contacts and tap-to-pay waves of a real card. Savings has none, and cash is notes. */
export const CardChip = ({ kind }: { kind: WalletKind }) => kind === 'cash' ? <Notes /> : kind === 'savings' ? null : (
  <svg className="card-chip" viewBox="0 0 60 28" aria-hidden="true">
    <rect x=".5" y=".5" width="35" height="27" rx="5" fill="#d9b96c" stroke="#8d6f2f" />
    <path d="M1 1h34L1 27z" fill="#fff" opacity=".28" />
    <path d="M1 10h11M1 18h11M24 10h11M24 18h11M12 1v7q0 2 2 2h8q2 0 2-2V1M12 27v-7q0-2 2-2h8q2 0 2 2v7M12 10v8M24 10v8" fill="none" stroke="#7d6128" strokeWidth="1.1" />
    <path d="M43 9.500q3 4.500 0 9M47.500 7q4.600 7 0 14M52 4.500q6.200 9.500 0 19" fill="none" stroke="currentColor" strokeWidth="1.900" strokeLinecap="round" opacity=".7" />
  </svg>
)

export const walletName = (w: Pick<Wallet, 'kind' | 'name' | 'bank'> | undefined, lang: Lang) => (w ? w.name.trim() || bankOf(w)?.name[lang] || WALLET[w.kind][lang] : t(lang, 'gone'))
export const billName = (b: Pick<Bill, 'kind' | 'name'>, lang: Lang) => (b.kind === 'custom' ? b.name : BILL[b.kind][lang])

export const dayName = (ms: number, now: number, lang: Lang) => {
  const d = daysBetween(ms, now)
  if (d === 0) return t(lang, 'today')
  if (d === 1) return t(lang, 'yesterday')
  if (d === -1) return t(lang, 'tomorrow')
  return fmtDate(ms, lang, { day: 'numeric', month: 'short' })
}

/** Same, for the middle of a sentence: "due today", not "due Today". */
export const onDay = (ms: number, now: number, lang: Lang) => {
  const s = dayName(ms, now, lang), d = daysBetween(ms, now)
  return d === 0 || d === 1 ? s.toLowerCase() : s
}

/** An amount that respects "hide amounts". */
export const useMoney = () => {
  const { settings: { lang, hidden } } = useData()
  return (p: Poisha) => (hidden ? `৳${THIN}••••` : money(p, lang))
}

/** Totals don't need poisha. */
export const whole = (p: Poisha): Poisha => Math.round(p / 100) * 100

export const txnTitle = (x: Txn, wallets: Wallet[], bills: Bill[], lang: Lang) => {
  if (x.type === 'dhar') return x.person
  if (x.type === 'transfer') {
    const n = (id: string) => walletName(wallets.find((w) => w.id === id), lang)
    return `${n(x.walletId)} → ${n(x.toWalletId)}`
  }
  if (x.type === 'expense' && x.billId) {
    const b = bills.find((y) => y.id === x.billId)
    if (b) return billName(b, lang)
  }
  return x.note || CATEGORY[x.category][lang]
}

export const TxnRow = ({ x, walletId }: { x: Txn; walletId?: string }) => {
  const { wallets, bills, settings: { lang } } = useData()
  const m = useMoney()
  const plus = x.type === 'income' || (x.type === 'dhar' && x.dir === 'in') || (x.type === 'transfer' && x.toWalletId === walletId)
  // Spending is the normal case and needs no sign. Only money coming in is marked.
  const title = txnTitle(x, wallets, bills, lang)
  const parts = walletId ? [fmtDate(x.at, lang, { day: 'numeric', month: 'short' })] : [
    x.type === 'expense' || x.type === 'income' ? (title === x.note ? CATEGORY[x.category][lang] : '') : '',
    x.type === 'dhar' ? t(lang, x.dir === 'out' ? 'gave' : 'took') : '',
    x.type === 'transfer' ? '' : walletName(wallets.find((w) => w.id === x.walletId), lang),
  ].filter(Boolean)
  // The time only when there's room for it.
  const sub = (parts.length < 2 ? [...parts, fmtTime(x.at, lang)] : parts).join(' · ')
  return (
    <button className="row" onClick={() => openSheet(x.type === 'dhar' ? { k: 'person', key: personKey(x.person) } : { k: 'add', edit: x })}>
      <span className="disc">
        {x.type === 'expense' || x.type === 'income' ? <CatIcon c={x.category} />
          : x.type === 'dhar' ? <Initial name={x.person} />
          : <WalletMark w={wallets.find((w) => w.id === x.toWalletId) ?? { kind: 'cash' }} />}
      </span>
      <span className="row-t"><b>{title}</b><small>{sub}</small></span>
      <span className={`row-a ${plus ? 'plus' : ''}`}>{plus && `+${THIN}`}{m(x.amount)}</span>
    </button>
  )
}

/** Nothing can be saved without a wallet, so say so and offer one. */
export const NoWallets = () => {
  const { settings: { lang } } = useData()
  return <div className="empty"><b>{t(lang, 'noWallets')}</b><p>{t(lang, 'noWalletsSub')}</p><button className="pill" onClick={() => openSheet({ k: 'newWallet' })}>{t(lang, 'addWallet')}</button></div>
}

export const Initial = ({ name, size = 17 }: { name: string; size?: number }) => <b className="letter" style={{ fontSize: size }} aria-hidden="true">{[...name.trim()][0]?.toLocaleUpperCase() ?? '?'}</b>

export const Switch = ({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) => (
  <button role="switch" aria-checked={on} aria-label={label} className="switch" onClick={() => set(!on)}><i /></button>
)

/** Asks for a second tap before doing something that can't be undone. */
export const SureButton = ({ children, sure, onSure, className = 'pill ghost' }: { children: ReactNode; sure: string; onSure: () => void; className?: string }) => {
  const [armed, setArmed] = useState(false)
  const timer = useRef(0)
  return (
    <button className={`${className} ${armed ? 'armed' : ''}`} onClick={() => {
      clearTimeout(timer.current)
      if (armed) { setArmed(false); onSure() }
      else { setArmed(true); timer.current = window.setTimeout(() => setArmed(false), 4000) }
    }}>{armed ? sure : children}</button>
  )
}
