import { useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { useData } from '../lib/store.ts'
import { compact } from '../lib/money.ts'
import { t } from '../lib/i18n.ts'
import { curve, type Point } from '../lib/curve.ts'
import type { Poisha } from '../lib/types.ts'
import { useMoney, whole } from './bits.tsx'

/** A box and its size, which is known before it is first painted. */
export const useSize = <T extends HTMLElement>() => {
  const box = useRef<T>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = box.current!
    const measure = () => setSize((s) => (s.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight }))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return { box, ...size }
}

/** Two short lines beside the switch. They get smaller where there isn't much room. */
export const Read = ({ big, small }: { big: string; small: string }) => (
  <p className="chart-read"><b style={{ '--n': big.length } as CSSProperties}>{big}</b><span style={{ '--n': small.length } as CSSProperties}>{small}</span></p>
)

/** The two amounts of a chart. The short line beside each name says which wave it is. */
export const Sums = ({ spent, got }: { spent: Poisha; got: Poisha }) => {
  const { settings: { lang } } = useData()
  const m = useMoney()
  const sum = (kind: 'spent' | 'got', v: string) => (
    <p className={kind}><small><i />{t(lang, kind === 'spent' ? 'spentIn' : 'gotIn2')}</small><b style={{ '--n': v.length } as CSSProperties}>{v}</b></p>
  )
  return <div className="sums">{sum('spent', m(whole(spent)))}{sum('got', m(whole(got)))}</div>
}

/** What the three lines behind a chart stand for. */
export const Axis = ({ top }: { top: Poisha }) => {
  const { settings: { lang, hidden } } = useData()
  return <div className="axis" aria-hidden="true">{[1, 0.5, 0].map((f) => <span key={f}>{hidden ? '' : compact(top * f, lang)}</span>)}</div>
}

/**
 * What was spent, as a dark wave, and what came in, as a gold line behind it. The gold only fills what lies above the wave,
 * so that is what's left, and the two colours never mix. The dotted line is the time before, to compare with.
 * From `open` on it is faint, because that part isn't over yet. Otherwise the beginning of a month would look like a fall.
 */
export const Waves = ({ h, spent, got, before, open }: { h: number; spent: Point[]; got?: string; before?: string; open?: number }) => {
  const id = useId(), line = curve(spent), x = spent[0][0]
  const fade = (kind: string) => <linearGradient id={id + kind} className={kind} x2="0" y2="1"><stop /><stop offset="1" /></linearGradient>
  return (
    <svg className={`pour ${open === undefined ? '' : 'open'}`} style={{ '--open': `${open}px` } as CSSProperties} aria-hidden="true">
      <defs>
        {fade('spent')}{fade('got')}
        <clipPath id={`${id}above`}><path d={`${line}V-20H${x}Z`} /></clipPath>
      </defs>
      {got && <path d={`${got}V${h}H${x}Z`} fill={`url(#${id}got)`} clipPath={`url(#${id}above)`} />}
      <path d={`${line}V${h}H${x}Z`} fill={`url(#${id}spent)`} />
      {got && <path className="wave got" d={got} />}
      {before && <path className="wave before" d={before} />}
      <path className="wave" d={line} />
    </svg>
  )
}

/** A point on a wave. It glides when it gets another place. */
export const Dot = ({ at: [x, y], kind = '', big = true, i = 0 }: { at: Point; kind?: string; big?: boolean; i?: number }) => (
  <circle className={`dot ${kind}`} r="4.5" style={{ transform: `translate(${x}px, ${y}px) scale(${big ? 1 : 0.76})`, '--i': i } as CSSProperties} />
)
