import type { CSSProperties } from 'react'
import type { Poisha } from '../lib/types.ts'
import { useMoney, whole } from './bits.tsx'

/**
 * Two amounts, each at its own end of one bar that shows how they share the whole.
 * The two metals mean the same as in the charts: gold is money that comes in or stays, dark is money to use or to give back.
 */
export const Split = ({ a, b, aLabel, bLabel, gold }: { a: Poisha; b: Poisha; aLabel: string; bLabel: string; gold: 'a' | 'b' }) => {
  const m = useMoney()
  const parts = [{ id: 'a', v: a, label: aLabel }, { id: 'b', v: b, label: bLabel }]
    .map((p) => ({ ...p, size: Math.max(0, p.v), text: m(whole(p.v)), rod: `rod ${p.id} ${p.id === gold ? 'gold' : ''}` }))
  const all = parts[0].size + parts[1].size
  return (
    <section className="glass split">
      <div className="sums">
        {parts.map((p) => <p key={p.id}><small><i className={p.rod} />{p.label}</small><b style={{ '--n': p.text.length } as CSSProperties}>{p.text}</b></p>)}
      </div>
      <div className={`bar ${all ? '' : 'none'}`} aria-hidden="true">
        {parts.map((p) => p.size > 0 && <i key={p.id} className={p.rod} style={{ flexGrow: p.size / all }} />)}
      </div>
    </section>
  )
}
