import { useMemo, useState, type PointerEvent } from 'react'
import { ChevronLeft, ChevronRight, Plus, X } from 'lucide-react'
import { useData, useNow } from '../lib/store.ts'
import { billStatuses, spentBy } from '../lib/plan.ts'
import { cycleOf, dayKey, daysInMonth, startOfDay, startOfMonth } from '../lib/dates.ts'
import { CATEGORY, digits, fmtDate, t } from '../lib/i18n.ts'
import { compact } from '../lib/money.ts'
import { openSheet } from '../lib/ui.ts'
import type { ExpenseCategory, Poisha, Txn } from '../lib/types.ts'
import { CatIcon, TxnRow, billName, dayName, onDay, useMoney, whole } from '../ui/bits.tsx'
import { Seg } from '../ui/Seg.tsx'
import { Flow } from '../ui/Frame.tsx'

const PAGE = 40

export const Month = () => {
  const data = useData()
  const { txns, settings: { lang, monthly, payday, saving } } = data
  const now = useNow()
  const m = useMoney()
  const [offset, setOffset] = useState(0)
  const [view, setView] = useState<'days' | 'months'>('days')
  const [only, setOnly] = useState<ExpenseCategory | null>(null)
  const [shown, setShown] = useState(PAGE)

  const start = startOfMonth(now, offset), end = startOfMonth(now, offset + 1)
  const list = useMemo(() => txns.filter((x) => x.at >= start && x.at < end), [txns, start, end])
  const spent = list.reduce((s, x) => s + spentBy(x), 0)
  const got = list.reduce((s, x) => s + (x.type === 'income' ? x.amount : 0), 0)

  // Charges on cash-outs and transfers belong to "Other", so the parts add up to the total.
  const cats = useMemo(() => {
    const sums = new Map<ExpenseCategory, Poisha>()
    const add = (c: ExpenseCategory, v: Poisha) => { if (v) sums.set(c, (sums.get(c) ?? 0) + v) }
    for (const x of list) add(x.type === 'expense' ? x.category : 'other', spentBy(x))
    return [...sums].sort((a, b) => b[1] - a[1])
  }, [list])

  const inCat = (x: Txn) => (x.type === 'expense' ? x.category === only : only === 'other' && spentBy(x) > 0)
  const filtered = only ? list.filter(inCat) : list
  const move = (d: number) => { setOffset(offset + d); setOnly(null); setShown(PAGE) }
  const statuses = billStatuses(data, cycleOf(now, payday), now)

  return (
    <>
      <Flow className="head">
        <div>
          <h1>{fmtDate(start, lang, { month: 'long' })}</h1>
          <p>{fmtDate(start, lang, { year: 'numeric' })}</p>
        </div>
        <button className="round" aria-label={t(lang, 'prev')} onClick={() => move(-1)}><ChevronLeft size={20} /></button>
        <button className="round" aria-label={t(lang, 'next')} disabled={offset === 0} onClick={() => move(1)}><ChevronRight size={20} /></button>
      </Flow>

      <div className="col">
      <Flow>
        <section className="glass chart-card">
          <Seg small value={view} items={[['days', t(lang, 'days')], ['months', t(lang, 'months')]]} set={setView} />
          {view === 'days' ? <DayChart key={start} start={start} now={now} list={list} /> : <MonthChart now={now} txns={txns} offset={offset} onPick={(o) => { move(o - offset); setView('days') }} />}
        </section>
      </Flow>

      <Flow className="two">
        <div className="stat"><small>{t(lang, 'spentIn')}</small><b>{m(whole(spent))}</b></div>
        <div className="stat"><small>{t(lang, 'gotIn2')}</small><b>{m(whole(got))}</b></div>
      </Flow>

      {cats.length > 0 && <Flow className="sec"><h2>{t(lang, 'whereWent')}</h2></Flow>}
      {cats.map(([c, v]) => (
        <Flow key={c}>
          <button className="row cat" aria-pressed={only === c} onClick={() => { setOnly(only === c ? null : c); setShown(PAGE) }}>
            <span className="disc"><CatIcon c={c} /></span>
            <span className="row-t">
              <span className="cat-l"><b>{CATEGORY[c][lang]}</b><span>{m(whole(v))}</span></span>
              <span className="ticks" aria-hidden="true"><i style={{ width: `${Math.max(3, (v / cats[0][1]) * 100)}%` }} /></span>
            </span>
          </button>
        </Flow>
      ))}

      {offset === 0 && !only && (
        <>
          <Flow className="sec"><h2>{t(lang, 'plan')}</h2></Flow>
          <Flow>
            <button className="row" onClick={() => openSheet({ k: 'monthly' })}>
              <span className="row-t pad"><b>{t(lang, 'monthly')}</b><small>{monthly ? t(lang, 'comes', { n: digits(payday, lang) }) : t(lang, 'monthlySub')}</small></span>
              <span className="row-a">{monthly ? m(monthly) : t(lang, 'notSet')}</span>
            </button>
          </Flow>
          <Flow>
            <button className="row" onClick={() => openSheet({ k: 'saving' })}>
              <span className="row-t pad"><b>{t(lang, 'saving')}</b><small>{t(lang, 'savingSub')}</small></span>
              <span className="row-a">{saving ? m(saving) : t(lang, 'notSet')}</span>
            </button>
          </Flow>
          {statuses.map((b) => (
            <Flow key={b.bill.id}>
              <button className="row" onClick={() => openSheet({ k: 'bill', id: b.bill.id })}>
                <span className="row-t pad"><b>{billName(b.bill, lang)}</b><small>{b.paid ? t(lang, 'paid') : b.past ? t(lang, 'comes', { n: digits(b.bill.day, lang) }) : t(lang, 'due', { d: onDay(b.due, now, lang) })}</small></span>
                <span className={`row-a ${b.paid ? 'dim' : ''}`}>{m(b.bill.amount)}</span>
              </button>
            </Flow>
          ))}
          <Flow><button className="pill wide" onClick={() => openSheet({ k: 'bill' })}><Plus size={17} aria-hidden="true" />{t(lang, 'addBill')}</button></Flow>
        </>
      )}

      </div>

      <div className="col">
      <Flow className="sec">
        <h2>{only ? CATEGORY[only][lang] : t(lang, 'everything')}</h2>
        {only && <button className="link" onClick={() => setOnly(null)}><X size={14} aria-hidden="true" /> {t(lang, 'clear')}</button>}
      </Flow>
      {filtered.length === 0 && <Flow><div className="empty"><p>{t(lang, 'emptyMonth')}</p></div></Flow>}
      {filtered.slice(0, shown).map((x, i) => {
        const newDay = i === 0 || dayKey(filtered[i - 1].at) !== dayKey(x.at)
        return (
          <div key={x.id} className="day-wrap">
            {newDay && <Flow className="day"><span>{dayName(x.at, now, lang)}</span></Flow>}
            <Flow><TxnRow x={x} /></Flow>
          </div>
        )
      })}
      {filtered.length > shown && <Flow><button className="pill wide" onClick={() => setShown(shown + PAGE)}>{t(lang, 'more')}</button></Flow>}
      </div>
    </>
  )
}

/** Round axis top: 1, 2, 2.5 or 5 times a power of ten, in taka. */
const niceTop = (max: Poisha) => {
  if (max <= 0) return 10_000
  const p = 10 ** Math.floor(Math.log10(max))
  return [1, 2, 2.5, 5, 10].map((k) => k * p).find((v) => v >= max)!
}

const Axis = ({ top }: { top: Poisha }) => {
  const { settings: { lang, hidden } } = useData()
  return <div className="axis" aria-hidden="true">{[1, 0.5, 0].map((f) => <span key={f} style={{ bottom: `${f * 100}%` }}><em>{hidden ? '' : compact(top * f, lang)}</em></span>)}</div>
}

export const DayChart = ({ start, now, list }: { start: number; now: number; list: Txn[] }) => {
  const { settings: { lang } } = useData()
  const m = useMoney()
  const d = new Date(start), n = daysInMonth(d.getFullYear(), d.getMonth())
  const isNow = startOfMonth(now) === start
  const today = isNow ? new Date(now).getDate() : 0
  const sums = Array<Poisha>(n).fill(0)
  // Rent would flatten every other bar, so this chart is everyday spending only.
  let billed = false
  for (const x of list) {
    if (x.type === 'expense' && x.billId) billed = true
    else sums[new Date(x.at).getDate() - 1] += spentBy(x)
  }
  const top = niceTop(Math.max(...sums))
  const best = sums.indexOf(Math.max(...sums)) + 1
  const [pick, setPick] = useState<number | null>(null)
  const sel = pick ?? (isNow ? today : best)
  const at = (day: number) => new Date(d.getFullYear(), d.getMonth(), day).getTime()
  const passed = isNow ? today : n
  const avg = sums.slice(0, passed).reduce((a, b) => a + b, 0) / passed

  const scrub = (e: PointerEvent<HTMLDivElement>) => {
    if (e.type === 'pointermove' && e.pointerType !== 'mouse' && !e.buttons) return
    const r = e.currentTarget.getBoundingClientRect()
    setPick(Math.max(1, Math.min(n, Math.ceil(((e.clientX - r.left) / r.width) * n))))
  }
  return (
    <>
      <p className="chart-read" aria-live="polite">
        <b>{m(sums[sel - 1])}</b>
        <span>{startOfDay(at(sel)) === startOfDay(now) ? t(lang, 'lSpentToday') : t(lang, 'onDay', { d: fmtDate(at(sel), lang, { day: 'numeric', month: 'short' }) })}</span>
      </p>
      <div className="plot">
        <Axis top={top} />
        <div className="bars" role="slider" tabIndex={0} aria-label={t(lang, 'tapBar')} aria-valuemin={1} aria-valuemax={n} aria-valuenow={sel}
          aria-valuetext={`${fmtDate(at(sel), lang, { day: 'numeric', month: 'long' })}: ${m(sums[sel - 1])}`}
          onPointerDown={scrub} onPointerMove={scrub}
          onKeyDown={(e) => {
            const k = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]
            if (k) { e.preventDefault(); setPick(Math.max(1, Math.min(n, sel + k))) }
          }}>
          {sums.map((v, i) => <span key={i} className={`bar ${i + 1 === sel ? 'on' : ''}`}><i style={{ transform: `scaleY(${Math.max(v / top, i + 1 === sel ? 0.025 : 0)})` }} /></span>)}
        </div>
      </div>
      <div className="x-axis" aria-hidden="true">{[1, 8, 15, 22, n].map((x) => <span key={x} style={{ left: `${((x - 0.5) / n) * 100}%` }}>{digits(x, lang)}</span>)}</div>
      <p className="chart-foot">{t(lang, billed ? 'avgDayBills' : 'avgDay', { x: m(whole(avg)) })}</p>
    </>
  )
}

const MonthChart = ({ now, txns, offset, onPick }: { now: number; txns: Txn[]; offset: number; onPick: (offset: number) => void }) => {
  const { settings: { lang } } = useData()
  const m = useMoney()
  const months = Array.from({ length: 6 }, (_, i) => i - 5).map((o) => ({ o, start: startOfMonth(now, o), end: startOfMonth(now, o + 1), sum: 0 }))
  for (const x of txns) {
    const b = months.find((k) => x.at >= k.start && x.at < k.end)
    if (b) b.sum += spentBy(x)
  }
  const top = niceTop(Math.max(...months.map((k) => k.sum)))
  const sel = months.find((k) => k.o === offset) ?? months[5]
  const active = months.filter((k) => k.sum > 0)
  return (
    <>
      <p className="chart-read"><b>{m(whole(sel.sum))}</b><span>{t(lang, 'inMonth', { d: fmtDate(sel.start, lang, { month: 'long' }) })}</span></p>
      <div className="plot">
        <Axis top={top} />
        <div className="bars six">
          {months.map((k) => (
            <button key={k.o} className={`bundle ${k === sel ? 'on' : ''}`} onClick={() => onPick(k.o)}
              aria-label={`${fmtDate(k.start, lang, { month: 'long' })}: ${m(k.sum)}`}><i style={{ transform: `scaleY(${k.sum / top})` }} /></button>
          ))}
        </div>
      </div>
      <div className="x-axis" aria-hidden="true">{months.map((k, i) => <span key={k.o} className={k === sel ? 'on' : ''} style={{ left: `${((i + 0.5) / 6) * 100}%` }}>{fmtDate(k.start, lang, { month: 'short' })}</span>)}</div>
      <p className="chart-foot">{active.length ? t(lang, 'avgMonth', { x: m(whole(active.reduce((s, k) => s + k.sum, 0) / active.length)) }) : ' '}</p>
    </>
  )
}
