import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { useData } from '../lib/store.ts'
import { monthSoFar, spentBy } from '../lib/plan.ts'
import { startOfDay, startOfMonth } from '../lib/dates.ts'
import { digits, fmtDate, t } from '../lib/i18n.ts'
import { curve, niceTop, stairs, type Point } from '../lib/curve.ts'
import { sideways } from '../lib/sideways.ts'
import type { Poisha } from '../lib/types.ts'
import { useMoney, whole } from '../ui/bits.tsx'
import { Axis, Dot, Read, Sums, Waves, useSize } from '../ui/Chart.tsx'

/** How long a finger rests before it means that day, and how long the day stays after it has let go. */
const REST = 110, STAY = 2500
/** Least space between the numbers of two days. */
const APART = 23

/**
 * One month so far: what was spent and what came in, added up day by day. So the gold between them is what's left.
 * Slide along it to see any day. `named` is for a page that doesn't say which month it is.
 */
export const DayChart = ({ start, now, named }: { start: number; now: number; named?: boolean }) => {
  const data = useData(), { lang } = data.settings
  const m = useMoney()
  const { spent, got, before, average, billed } = useMemo(() => monthSoFar(data, start, now), [data, start, now])
  const n = spent.length - 1
  const { box, w, h } = useSize<HTMLDivElement>()
  const [pick, setPick] = useState<number | null>(null)
  const day = Math.min(pick ?? n, n)

  const pickBy = (d: number) => setPick(Math.max(1, Math.min(n, d)))
  const see = (clientX: number) => { const r = box.current!.getBoundingClientRect(); pickBy(Math.round(((clientX - r.left) / r.width) * n)) }
  const timer = useRef(0)
  const later = (ms: number, what: () => void) => { clearTimeout(timer.current); timer.current = window.setTimeout(what, ms) }
  useEffect(() => {
    const off = sideways(box.current!, {
      move: (e) => { clearTimeout(timer.current); see(e.clientX) },
      end: (e, went) => {
        if (e.pointerType === 'mouse') return
        const meant = went || e.type === 'pointerup'
        if (meant) see(e.clientX)
        later(meant ? STAY : 0, () => setPick(null))
      },
    })
    return () => { off(); clearTimeout(timer.current) }
  }, [n])
  // A finger that goes up or down is scrolling the page. So nothing changes until it rests, goes sideways or taps.
  const press = ({ pointerType, clientX }: PointerEvent) => { if (pointerType !== 'mouse') later(REST, () => see(clientX)) }

  const top = niceTop(Math.max(spent[n], got[n], before?.[n] ?? 0))
  const x = (d: number) => (d / n) * w, y = (v: Poisha) => h * (1 - v / top)
  const points = (l: Poisha[]) => l.map((v, d): Point => [x(d), y(v)])
  // The days under it. The chosen one is always there, and one that would touch it makes way.
  const every = n <= 7 ? 1 : n <= 14 ? 3 : 7, near = (a: number, b: number) => Math.abs(x(a) - x(b)) < APART
  const days = [...Array.from({ length: Math.ceil(n / every) }, (_, i) => 1 + i * every).filter((d) => !near(d, n)), n]

  const at = new Date(start).setDate(day), then = m(spent[day] - spent[day - 1])
  const daily = t(lang, 'perDay', { x: m(whole(average)) }), how = t(lang, billed ? 'noBills' : 'onAvg')
  const [big, small] = pick !== null ? [then, startOfDay(at) === startOfDay(now) ? t(lang, 'lSpentToday') : t(lang, 'onDay', { d: fmtDate(at, lang, { day: 'numeric', month: 'short' }) })]
    : named ? [fmtDate(start, lang, { month: 'long' }), `${daily}, ${how}`] : [daily, how]
  const diff = before ? whole(spent[day]) - whole(before[day]) : 0
  return (
    <>
      <Read big={big} small={small} />
      <Sums spent={spent[day]} got={got[day]} />
      <div className="plot">
        <Axis top={top} />
        <div className="graph" ref={box} role="slider" tabIndex={0} aria-label={t(lang, 'tapBar')} aria-valuemin={1} aria-valuemax={n} aria-valuenow={day}
          aria-valuetext={`${fmtDate(at, lang, { day: 'numeric', month: 'long' })}: ${then}. ${t(lang, 'spentIn')}: ${m(whole(spent[day]))}. ${t(lang, 'gotIn2')}: ${m(whole(got[day]))}`}
          onPointerDown={press} onPointerMove={(e) => { if (e.pointerType === 'mouse') see(e.clientX) }}
          onPointerLeave={(e) => { if (e.pointerType === 'mouse') setPick(null) }} onBlur={() => setPick(null)}
          onKeyDown={(e) => {
            const k = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]
            if (k) { e.preventDefault(); clearTimeout(timer.current); pickBy(day + k) }
          }}>
          {w > 0 && (
            <>
              <Waves h={h} spent={points(spent)} got={got[n] ? stairs(points(got)) : undefined} before={before && curve(points(before))} />
              <svg className="now" aria-hidden="true">
                <line y1="-7" y2={h} style={{ transform: `translateX(${x(day)}px)` }} />
                {got[n] > 0 && <Dot kind={got[day] ? 'got' : 'got off'} at={[x(day), y(got[day])]} />}
                <Dot at={[x(day), y(spent[day])]} />
              </svg>
              {days.map((d) => <em key={d} className={near(d, day) ? 'off' : ''} style={{ left: x(d) }}>{digits(d, lang)}</em>)}
              <em className="on" style={{ transform: `translateX(${x(day)}px)` }}>{digits(day, lang)}</em>
            </>
          )}
        </div>
      </div>
      {before && <p className="chart-foot"><i />{t(lang, diff < 0 ? 'moLess' : diff > 0 ? 'moMore' : 'moSame', { x: m(Math.abs(diff)) })}</p>}
    </>
  )
}

/** Six months of the same two waves. A tap on a month opens it. */
export const MonthChart = ({ now, offset, onPick }: { now: number; offset: number; onPick: (offset: number) => void }) => {
  const { txns, settings: { lang } } = useData()
  const m = useMoney()
  const { box, w, h } = useSize<HTMLDivElement>()
  const [over, setOver] = useState<number | null>(null)
  // Until now, or until later than the chosen month if that is further back. It is always one of the six.
  const last = Math.min(0, offset + 5)
  const months = useMemo(() => {
    const l = Array.from({ length: 6 }, (_, i) => last + i - 5).map((o) => ({ o, start: startOfMonth(now, o), end: startOfMonth(now, o + 1), spent: 0, got: 0 }))
    for (const x of txns) {
      const k = l.find((k) => x.at >= k.start && x.at < k.end)
      if (!k) continue
      k.spent += spentBy(x)
      if (x.type === 'income') k.got += x.amount
    }
    return l
  }, [txns, now, last])
  const on = over ?? months.findIndex((k) => k.o === offset), sel = months[on]
  const active = months.filter((k) => k.spent > 0), average = active.reduce((s, k) => s + k.spent, 0) / (active.length || 1)

  const top = niceTop(Math.max(...months.flatMap((k) => [k.spent, k.got])))
  const x = (i: number) => ((i + 0.5) / 6) * w, y = (v: Poisha) => h * (1 - v / top)
  // The waves rise out of the last month without entries. The ones before it have nothing to show.
  const from = Math.max(0, months.findIndex((k) => k.spent || k.got) - 1), income = months.some((k) => k.got > 0)
  const points = (what: 'spent' | 'got') => months.map((k, i): Point => [x(i), y(k[what])]).slice(from)
  const spent = points('spent'), got = income ? points('got') : []
  // Where the names would touch, every other one makes way.
  const tight = w / 6 < (lang === 'bn' ? 36 : 27)
  const name = (k: { start: number }, month: 'long' | 'short') => fmtDate(k.start, lang, { month })
  return (
    <>
      {over === null ? <Read big={t(lang, 'perMonth', { x: m(whole(average)) })} small={t(lang, 'onAvg')} /> : <Read big={name(sel, 'long')} small={fmtDate(sel.start, lang, { year: 'numeric' })} />}
      <Sums spent={sel.spent} got={sel.got} />
      <div className="plot">
        <Axis top={top} />
        <div className="graph" ref={box}>
          {w > 0 && (
            <>
              <Waves h={h} spent={spent} got={curve(got)} open={last ? undefined : x(4)} />
              <svg className="now" aria-hidden="true">
                <line y1="-7" y2={h} style={{ transform: `translateX(${x(on)}px)` }} />
                {got.map((p, i) => <Dot key={i} kind="got" big={i + from === on} at={p} />)}
                {spent.map((p, i) => <Dot key={i} big={i + from === on} at={p} />)}
              </svg>
            </>
          )}
          {months.map((k, i) => (
            <button key={k.o} style={{ left: `${(i / 6) * 100}%` }} aria-label={`${name(k, 'long')}. ${t(lang, 'spentIn')}: ${m(whole(k.spent))}. ${t(lang, 'gotIn2')}: ${m(whole(k.got))}`} onClick={() => onPick(k.o)}
              onPointerEnter={(e) => { if (e.pointerType === 'mouse') setOver(i) }} onPointerLeave={() => setOver(null)} onFocus={() => setOver(i)} onBlur={() => setOver(null)}>
              <em className={i === on ? 'on' : tight && (i - on) % 2 ? 'off' : ''}>{name(k, 'short')}</em>
            </button>
          ))}
        </div>
      </div>
    </>
  )
}
