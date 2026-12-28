import type { Poisha } from '../lib/types.ts'
import { useMoney, whole } from './bits.tsx'

/** Two amounts and their proportion: ticks for the first, solid for the second. */
export const Split = ({ a, b, aLabel, bLabel }: { a: Poisha; b: Poisha; aLabel: string; bLabel: string }) => {
  const m = useMoney()
  const x = Math.max(0, a), y = Math.max(0, b), sum = x + y
  return (
    <section className="glass split">
      <div className="split-n">
        <p><small>{aLabel}</small><b>{m(whole(a))}</b></p>
        <p><small>{bLabel}</small><b>{m(whole(b))}</b></p>
      </div>
      <div className="split-bar" aria-hidden="true">
        {sum === 0 ? <i className="none" /> : <>{x > 0 && <i className="t" style={{ flexGrow: x / sum }} />}{y > 0 && <i className="s" style={{ flexGrow: y / sum }} />}</>}
      </div>
    </section>
  )
}
