import { Fragment, type CSSProperties } from 'react'
import { useData } from '../lib/store.ts'
import { lastWeek, moneyFlow } from '../lib/plan.ts'
import { startOfMonth } from '../lib/dates.ts'
import { compact } from '../lib/money.ts'
import { CATEGORY, fmtDate, t } from '../lib/i18n.ts'
import { curve, type Point } from '../lib/curve.ts'
import type { Poisha } from '../lib/types.ts'
import { useMoney, whole } from '../ui/bits.tsx'
import { Dot, Waves, useSize } from '../ui/Chart.tsx'

/** Everyday spending, one point a day, over the week before. */
export const WeekSlide = ({ now }: { now: number }) => {
  const data = useData()
  const { lang, hidden } = data.settings
  const m = useMoney()
  const { days, total, before, billed, used } = lastWeek(data, now)
  const { box, w, h } = useSize<HTMLSpanElement>()
  const diff = before ? whole(total) - whole(before.reduce((a, b) => a + b, 0)) : 0
  // One very expensive day a week ago must not press this week flat. Such a line leaves at the top.
  const most = Math.max(...days.map((d) => d.sum)), top = Math.max(1, most, Math.min(Math.max(0, ...before ?? []), most * 2.5 || Infinity))
  // Above the highest point there is room for its amount.
  const points = (l: Poisha[]) => l.map((v, i): Point => [((i + 0.5) / 7) * w, h - 5 - (v / top) * (h - 27)])
  const spent = points(days.map((d) => d.sum))
  return (
    <>
      <span className="hero-top"><span><b>{t(lang, 'week')}</b>{billed && <small>{t(lang, 'noBills')}</small>}</span><b>{m(whole(total))}</b></span>
      <span className="week" ref={box} aria-hidden="true">
        {w > 0 && (
          <>
            <Waves h={h} spent={spent} before={before && curve(points(before))} />
            <svg className="now">{spent.map((p, i) => <Dot key={i} i={i} big={i === 6} at={p} />)}</svg>
            {days.map((d, i) => (
              <Fragment key={d.at}>
                {!hidden && d.sum > 0 && <small style={{ left: spent[i][0], top: spent[i][1], '--i': i } as CSSProperties}>{compact(whole(d.sum), lang)}</small>}
                <em className={i === 6 ? 'on' : ''} style={{ left: spent[i][0] }}>{fmtDate(d.at, lang, { weekday: 'short' }).replace('বৃহস্পতি', 'বৃহঃ')}</em>
              </Fragment>
            ))}
          </>
        )}
      </span>
      <span className="hero-foot">
        {before && <i className="was" />}{before ? t(lang, diff < 0 ? 'wkLess' : diff > 0 ? 'wkMore' : 'wkSame', { x: m(Math.abs(diff)) }) : t(lang, 'avgDay', { x: m(whole(total / used)) })}
      </span>
    </>
  )
}

interface Part { name: string; v: Poisha; tone?: string }
/** Income of the kind "Other" and the small ones put together share a name, but not a tone. */
const keyOf = (p: Part) => `${p.tone} ${p.name}`

/** Least height for a line of text, and for a name with its amount above it, out of 100. */
const LINE = 13, PAIR = 28
/** Where the blocks end, and where their streams meet, out of 100. */
const EDGE = 54, MEET = 73
const total = (l: Part[]) => l.reduce((a, p) => a + p.v, 0)

/** Never more than three blocks, so each has room for its name. The small ones are put together. */
const three = (l: Part[], other: string): Part[] => {
  if (l.length <= 3) return l
  const [a, b] = [...l].sort((x, y) => y.v - x.v)
  const rest = { name: other, v: total(l) - a.v - b.v, tone: 'other' }, big = l.filter((p) => p === a || p === b)
  // What was there before always comes last.
  return big[1].tone === 'had' ? [big[0], rest, big[1]] : [...big, rest]
}
/** A stream from one upright edge to another, as thick at each end as it is given. It can start with a flat part. */
const stream = (x1: number, y1: number, h1: number, x2: number, y2: number, h2: number, flat = 0) => {
  const c = (x1 + x2) / 2
  return `M${x1 - flat} ${y1}H${x1}C${c} ${y1} ${c} ${y2} ${x2} ${y2}V${y2 + h2}C${c} ${y2 + h2} ${c} ${y1 + h1} ${x1} ${y1 + h1}H${x1 - flat}Z`
}

/** The month as one stream: each kind of money that came in, meeting, then dividing into where it went. */
export const FlowSlide = ({ now }: { now: number }) => {
  const data = useData()
  const { lang } = data.settings
  const m = useMoney()
  const f = moneyFlow(data, startOfMonth(now), startOfMonth(now, 1))
  const real = (l: Part[]) => l.filter((p) => p.v > 0)
  const from = three(real([
    ...f.incomes.map(([c, v], i) => ({ name: CATEGORY[c][lang], v, tone: i ? 'in2' : 'in1' })),
    { name: t(lang, 'fBorrowed'), v: f.borrowed, tone: 'other' }, { name: t(lang, 'fFromAside'), v: f.fromAside, tone: 'other' }, { name: t(lang, 'fHad'), v: f.had, tone: 'had' },
  ]), t(lang, 'fOther'))
  const to = real([
    { name: t(lang, 'lBills'), v: f.bills }, { name: t(lang, 'fDaily'), v: f.daily }, { name: t(lang, 'fLent'), v: f.lent },
    { name: t(lang, 'aside'), v: f.aside }, { name: t(lang, 'fUnlogged'), v: f.unlogged }, { name: t(lang, 'fLeft'), v: f.left, tone: 'left' },
  ])
  // On the right every part keeps its true thickness, and thin ones still get room for their name.
  // So the stream is as thick as it can be with all of that fitting.
  const out = total(to) || 1
  let thick = 88
  const room = (p: Part) => Math.max(LINE, (p.v / out) * thick + 3)
  const used = () => to.reduce((a, p) => a + room(p), 0)
  while (thick > 20 && used() > 100) thick -= 1
  const spare = (100 - used()) / (to.length || 1)
  let y = 0, meet = 50 - thick / 2
  const right = to.map((p) => {
    const h = Math.max(0.8, (p.v / out) * thick), r = room(p) + spare, mid = y + r / 2, d = stream(MEET, meet, h, 100, mid - h / 2, h)
    y += r
    meet += (p.v / out) * thick
    return { ...p, mid, d }
  })
  // On the left each block has room for its name, and narrows to its true share where the streams meet.
  const all = total(from) || 1, gaps = (from.length - 1) * 2.5
  // One block on its own stays small, as a wall of dark would be heavy.
  const tall = from.length === 1 ? 56 : Math.min(100, Math.max(thick, from.length * PAIR + gaps)), extra = tall - gaps - from.length * PAIR
  y = 50 - tall / 2
  meet = 50 - thick / 2
  const left = from.map((p) => {
    const h = PAIR + extra * (p.v / all), w = (p.v / all) * thick, part = { ...p, top: y, h, d: stream(EDGE, y, h, MEET + 0.4, meet, Math.max(0.8, w), 10.3) }
    y += h + 2.5
    meet += w
    return part
  })
  const grad = (id: string, a: string, b: string, x1: number, x2: number, from = 0) => <linearGradient id={id} gradientUnits="userSpaceOnUse" x1={x1} y1="0" x2={x2} y2="0"><stop className={a} offset={from} /><stop className={b} offset="1" /></linearGradient>
  return (
    <>
      <span className="hero-top"><b>{t(lang, 'flow')}</b><small>{fmtDate(now, lang, { month: 'long' })}</small></span>
      {!from.length || !to.length ? <span className="flow-none">{t(lang, 'noMoneyYet')}</span> : (
        <span className="stream">
          <span className="stream-in">
            <svg aria-hidden="true">
            {/* The round left ends. Their right ends are cut off, and the streams go on from there. */}
            <svg width={`${EDGE - 10}%`} height="100%">{left.map((p) => <rect key={keyOf(p)} className={`tone-${p.tone}`} y={`${p.top}%`} width="150%" height={`${p.h}%`} rx="11" />)}</svg>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none">
              <defs>
                {['in1', 'in2', 'had', 'other'].map((k) => <Fragment key={k}>{grad(`fl-${k}`, `tone-${k}`, 'tone-had', EDGE, MEET, 0.1)}</Fragment>)}
                {grad('fl-out', 'tone-had', 'tone-out', MEET, 100, 0.1)}{grad('fl-left', 'tone-had', 'tone-left', MEET, 100, 0.15)}
              </defs>
              {left.map((p) => <path key={keyOf(p)} fill={`url(#fl-${p.tone})`} d={p.d} />)}
              {right.map((p) => <path key={p.name} fill={p.tone ? 'url(#fl-left)' : 'url(#fl-out)'} d={p.d} />)}
            </svg>
            </svg>
            {left.map((p) => <span key={keyOf(p)} className={`tone-${p.tone}`} style={{ top: `${p.top}%`, height: `${p.h}%`, width: `${EDGE}%` }}><b style={{ '--n': m(whole(p.v)).length } as CSSProperties}>{m(whole(p.v))}</b><small>{p.name}</small></span>)}
          </span>
          <span className="stream-to">
            {right.map((p) => <span key={p.name} className={p.tone ? 'on' : ''} style={{ top: `${p.mid}%` }}><small>{p.name}</small><b>{m(whole(p.v))}</b></span>)}
          </span>
        </span>
      )}
    </>
  )
}
