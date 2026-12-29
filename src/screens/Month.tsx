import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus, X } from 'lucide-react'
import { useData, useNow } from '../lib/store.ts'
import { billStatuses, spentBy } from '../lib/plan.ts'
import { cycleOf, dayKey, startOfMonth } from '../lib/dates.ts'
import { CATEGORY, digits, fmtDate, t } from '../lib/i18n.ts'
import { openSheet } from '../lib/ui.ts'
import type { ExpenseCategory, Poisha, Txn } from '../lib/types.ts'
import { CatIcon, TxnRow, billName, dayName, onDay, useMoney, whole } from '../ui/bits.tsx'
import { Seg } from '../ui/Seg.tsx'
import { Flow } from '../ui/Frame.tsx'
import { DayChart, MonthChart } from './MonthCharts.tsx'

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
          {view === 'days' ? <DayChart key={start} start={start} now={now} /> : <MonthChart now={now} offset={offset} onPick={(o) => { move(o - offset); setView('days') }} />}
        </section>
      </Flow>

      {cats.length > 0 && <Flow className="sec"><h2>{t(lang, 'whereWent')}</h2></Flow>}
      {cats.map(([c, v]) => (
        <Flow key={c}>
          <button className="row cat" aria-pressed={only === c} onClick={() => { setOnly(only === c ? null : c); setShown(PAGE) }}>
            <span className="disc"><CatIcon c={c} /></span>
            <span className="row-t">
              <span className="cat-l"><b>{CATEGORY[c][lang]}</b><span>{m(whole(v))}</span></span>
              <span className="share" aria-hidden="true"><i style={{ width: `${Math.max(3, (v / cats[0][1]) * 100)}%` }} /></span>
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
