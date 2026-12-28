import { Eye, EyeOff, Settings2, X } from 'lucide-react'
import { useState, type CSSProperties, type ReactNode } from 'react'
import { saveTxn, deleteTxn, newId, setSettings, useData, useNow } from '../lib/store.ts'
import { billStatuses, planOf, salaryDue, type BillStatus } from '../lib/plan.ts'
import { quickTaps } from '../lib/quick.ts'
import { dayKey, startOfDay, startOfMonth } from '../lib/dates.ts'
import { CATEGORY, digits, fmtDate, t } from '../lib/i18n.ts'
import { buzz, go, openSheet, toast, useWide } from '../lib/ui.ts'
import { inAppBrowser, isInstalled, platform, promptInstall, useCanPrompt } from '../lib/install.ts'
import type { ExpenseCategory, Lang, Txn, Wallet } from '../lib/types.ts'
import { CardChip, CatIcon, TxnRow, WalletMark, billName, onDay, useMoney, walletName } from '../ui/bits.tsx'
import { Flow } from '../ui/Frame.tsx'
import { Gauge } from '../ui/Gauge.tsx'
import { DayChart } from './Month.tsx'

export const Home = () => {
  const data = useData()
  const { settings: { lang, hidden }, wallets, txns } = data
  const now = useNow()
  const m = useMoney()
  const wide = useWide()
  const month = startOfMonth(now)
  const plan = planOf(data, now)
  const over = plan.left < 0
  const share = plan.allowance > 0 ? plan.left / plan.allowance : 0
  const state = over ? 'stOver' : share < 0.25 ? 'stEasy' : 'stGood'
  const empty = plan.allowance === 0 && plan.spentToday === 0
  const todays = txns.filter((x) => x.at >= startOfDay(now) && x.at <= now)
  const big = m(Math.abs(plan.left))

  return (
    <>
      <Flow className="head">
        <div>
          <h1>{t(lang, 'home')}</h1>
          <p>{fmtDate(now, lang, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        </div>
        <button className="round" aria-label={t(lang, hidden ? 'show' : 'hide')} aria-pressed={hidden} onClick={() => setSettings({ hidden: !hidden })}>
          {hidden ? <EyeOff size={19} strokeWidth={1.8} /> : <Eye size={19} strokeWidth={1.8} />}
        </button>
        <button className="round" aria-label={t(lang, 'settings')} onClick={() => openSheet({ k: 'settings' })}><Settings2 size={19} strokeWidth={1.8} /></button>
      </Flow>

      <div className="col">
      <Flow className="hero">
        <Fan wallets={wallets} />
        <button className="glass hero-glass" onClick={() => openSheet({ k: 'why' })}>
          <span className="hero-top">
            <b>{t(lang, over ? 'overToday' : 'leftToday')}</b>
            {!empty && <span className={`tag ${over ? 'bad' : ''}`}>{t(lang, state)}</span>}
          </span>
          <Gauge value={share} label={`${t(lang, over ? 'overToday' : 'leftToday')}: ${big}`}>
            <strong className={`big ${over ? 'bad' : ''}`} style={{ '--n': big.length } as CSSProperties}>{big}</strong>
            <span>{t(lang, 'spentToday', { x: m(plan.spentToday) })}</span>
          </Gauge>
          <span className="hero-foot">
            {empty ? t(lang, 'noMoneyYet') : over ? t(lang, 'overCalm', { x: m(plan.tomorrow) })
              : <>{t(lang, 'perDay', { x: m(plan.allowance) })}<i />{plan.daysLeft === 1 ? t(lang, 'nextPay1') : t(lang, 'nextPay', { n: digits(plan.daysLeft, lang) })}</>}
          </span>
        </button>
      </Flow>

      <Nudge now={now} bills={billStatuses(data, plan.cycle, now)} />
      <Quick now={now} />
      </div>

      <div className="col">
      {wide && <Flow><section className="glass chart-card"><DayChart start={month} now={now} list={txns.filter((x) => x.at >= month && x.at <= now)} /></section></Flow>}

      <Flow className="sec">
        <h2>{t(lang, 'todayList')}</h2>
        <button className="link" onClick={() => go('month')}>{t(lang, 'seeAll')}</button>
      </Flow>
      {todays.length === 0 && (
        <Flow><div className="empty"><b>{t(lang, 'nothingYet')}</b><p>{t(lang, 'nothingYetSub')}</p></div></Flow>
      )}
      {todays.map((x) => <Flow key={x.id}><TxnRow x={x} /></Flow>)}
      </div>
    </>
  )
}

/** Up to five wallets tucked behind the glass, first one in the middle. */
export const FanCards = ({ items, lang }: { items: Pick<Wallet, 'kind' | 'name'>[]; lang: Lang }) => (
  <>
    {items.slice(0, 5).map((w, i, all) => {
      const off = (i % 2 ? -1 : 1) * Math.ceil(i / 2) + (all.length % 2 ? 0 : 0.5)
      const depth = Math.floor(Math.abs(off))
      return (
        <span key={i} className={`fan-card pearl k-${w.kind} ${off >= 1 ? 'r' : off <= -1 ? 'l' : ''}`} style={{ '--o': off, '--d': depth, zIndex: 9 - 2 * depth - (off > 0 ? 1 : 0) } as CSSProperties}>
          <em>{walletName(w, lang)}</em>
          <WalletMark kind={w.kind} size={13} />
          <CardChip kind={w.kind} />
        </span>
      )
    })}
  </>
)

const Fan = ({ wallets }: { wallets: Wallet[] }) => {
  const { settings: { lang } } = useData()
  return (
    <button className="fan" onClick={() => go('wallets')} aria-label={t(lang, 'wallets')}>
      <FanCards items={wallets} lang={lang} />
    </button>
  )
}

const Card = ({ title, sub, onClose, children }: { title: string; sub: string; onClose?: () => void; children: ReactNode }) => {
  const { settings: { lang } } = useData()
  return (
    <Flow>
      <section className="ask">
        <b>{title}</b><p>{sub}</p>
        {onClose && <button className="ask-x" aria-label={t(lang, 'close')} onClick={onClose}><X size={16} /></button>}
        <div className="btns">{children}</div>
      </section>
    </Flow>
  )
}

/** One question at a time, the most useful one. Never a stack of banners. */
const Nudge = ({ now, bills }: { now: number; bills: BillStatus[] }) => {
  const data = useData()
  const { settings: s, wallets } = data
  const { lang } = s
  const m = useMoney()
  const canPrompt = useCanPrompt()
  // The first visit stays quiet: suggestions wait until the user comes back to this screen.
  const [firstVisit] = useState(!s.navHintDone)
  const log = (x: Txn, name: string) => {
    buzz(14)
    saveTxn(x)
    toast({ text: t(lang, 'saved', { x: name }), undo: () => deleteTxn(x.id) })
  }
  const wallet = (wallets.find((w) => w.id === s.lastWalletId && w.spendable) ?? wallets.find((w) => w.spendable) ?? wallets[0])?.id

  if (salaryDue(data, now) && s.salarySnooze !== dayKey(now) && wallet) {
    const into = [...data.txns].find((x) => x.type === 'income' && x.category === 'salary')?.walletId
      ?? wallets.find((w) => w.kind === 'bank')?.id ?? wallet
    const start = planOf(data, now).cycle.start
    return (
      <Card title={t(lang, 'salaryQ', { x: m(s.monthly) })} sub={`${t(lang, 'salarySub', { d: onDay(start, now, lang) })} ${walletName(wallets.find((w) => w.id === into), lang)}`}>
        <button className="pill dark" onClick={() => log({ id: newId(), type: 'income', category: 'salary', amount: s.monthly, walletId: into, at: Date.now() }, CATEGORY.salary[lang])}>{t(lang, 'yesAdd')}</button>
        <button className="pill" onClick={() => setSettings({ salarySnooze: dayKey(now) })}>{t(lang, 'notYet')}</button>
      </Card>
    )
  }
  const due = bills.find((b) => !b.paid && !b.past && b.daysLeft <= 2)
  if (due && wallet) {
    const name = billName(due.bill, lang)
    // Pay from where it was paid last time. The first time, ask.
    const last = data.txns.find((x) => x.type === 'expense' && x.billId === due.bill.id)?.walletId
    const from = wallets.find((w) => w.id === last) ?? (wallets.length === 1 ? wallets[0] : undefined)
    const pay = () => {
      if (!from) return openSheet({ k: 'add', billId: due.bill.id })
      log({ id: newId(), type: 'expense', category: 'bills', billId: due.bill.id, amount: due.bill.amount, walletId: from.id, at: Date.now() }, name)
    }
    return (
      <Card title={t(lang, due.daysLeft < 0 ? 'billLate' : 'billDue', { name, d: onDay(due.due, now, lang) })}
        sub={[m(due.bill.amount), from && walletName(from, lang)].filter(Boolean).join(' · ')}>
        <button className="pill dark" onClick={pay}>{t(lang, 'pay')}</button>
        <button className="pill" onClick={() => openSheet({ k: 'bill', id: due.bill.id })}>{t(lang, 'editBill')}</button>
      </Card>
    )
  }
  if (firstVisit) return null
  if (!isInstalled() && platform() !== 'desktop' && localStorage.getItem('installLater') !== '1') {
    return (
      <Card title={t(lang, 'installHint')} sub={t(lang, 'installHintSub')} onClose={() => { localStorage.setItem('installLater', '1'); toast({ text: t(lang, 'installApp') + ': ' + t(lang, 'settings') }) }}>
        <button className="pill dark" onClick={() => { if (canPrompt && !inAppBrowser()) void promptInstall(); else openSheet({ k: 'install' }) }}>{t(lang, 'install')}</button>
      </Card>
    )
  }
  if (!data.bills.length && !s.billsHintDone) {
    return (
      <Card title={t(lang, 'billsHint')} sub={t(lang, 'billsHintSub')}>
        <button className="pill dark" onClick={() => { setSettings({ billsHintDone: true }); openSheet({ k: 'bill' }) }}>{t(lang, 'addBill')}</button>
        <button className="pill" onClick={() => setSettings({ billsHintDone: true })}>{t(lang, 'notNow')}</button>
      </Card>
    )
  }
  return null
}

const STARTERS: ExpenseCategory[] = ['ride', 'food', 'snacks', 'recharge']

/** Habits become one-tap buttons. Until there are any, shortcuts into Add. */
const Quick = ({ now }: { now: number }) => {
  const { txns, wallets, settings: { lang } } = useData()
  const m = useMoney()
  const taps = quickTaps(txns, new Set(wallets.map((w) => w.id)), now)
  const fill = STARTERS.filter((c) => !taps.some((q) => q.category === c)).slice(0, 4 - taps.length)
  if (!wallets.length) return null
  return (
    <>
      <Flow className="sec"><h2>{t(lang, taps.length ? 'oneTap' : 'oneTapNew')}</h2>{taps.length > 0 && <small>{t(lang, 'oneTapSub')}</small>}</Flow>
      <Flow className="quick">
        {taps.map((q) => {
          const name = q.note || CATEGORY[q.category][lang]
          return (
            <button key={`${q.category}${q.amount}${q.note}`} className="tap" onClick={() => {
              const id = newId()
              buzz(14)
              saveTxn({ id, type: 'expense', category: q.category, amount: q.amount, walletId: q.walletId, at: Date.now(), ...(q.note ? { note: q.note } : {}) })
              toast({ text: t(lang, 'saved', { x: `${name} ${m(q.amount)}` }), undo: () => deleteTxn(id) })
            }}>
              <span className="disc"><CatIcon c={q.category} /></span>
              <span className="row-t"><b>{m(q.amount)}</b><small>{name}</small></span>
            </button>
          )
        })}
        {fill.map((c) => (
          <button key={c} className="tap plain-tap" onClick={() => openSheet({ k: 'add', category: c })}>
            <span className="disc"><CatIcon c={c} /></span>
            <span className="row-t"><b>{CATEGORY[c][lang]}</b></span>
          </button>
        ))}
      </Flow>
    </>
  )
}
