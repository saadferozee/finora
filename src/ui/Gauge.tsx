import type { ReactNode } from 'react'

const CX = 130, CY = 128, RO = 116, TICKS = 61
const at = (f: number, r: number) => {
  const a = Math.PI * (1 - f)
  return [CX + r * Math.cos(a), CY - r * Math.sin(a)] as const
}
const ticks = Array.from({ length: TICKS }, (_, i) => {
  const f = i / (TICKS - 1), [x1, y1] = at(f, RO - 9), [x2, y2] = at(f, RO - 18)
  return { f, x1, y1, x2, y2 }
})
const [ax, ay] = at(0, RO), [bx, by] = at(1, RO)
const ARC = `M${ax} ${ay}A${RO} ${RO} 0 0 1 ${bx} ${by}`

/** Half-circle meter. `value` 0..1 is the share of today that's still left. */
export const Gauge = ({ value, label, children }: { value: number; label: string; children: ReactNode }) => {
  const v = Math.max(0, Math.min(1, value))
  return (
    <div className="gauge">
      <svg viewBox="0 0 260 134" role="img" aria-label={label}>
        <defs><linearGradient id="cream" gradientUnits="userSpaceOnUse" x1="14" y1="0" x2="246" y2="0"><stop stopColor="#ffb996" /><stop offset=".5" stopColor="#ffe3b0" /><stop offset="1" stopColor="#f6f0dc" /></linearGradient></defs>
        <path className="g-track" d={ARC} pathLength={100} />
        {v > 0.004 && <path className="g-fill" d={ARC} pathLength={100} style={{ strokeDasharray: `${v * 100} 200` }} />}
        {ticks.map((k) => <line key={k.f} className={k.f <= v && v > 0 ? 'g-t on' : 'g-t'} x1={k.x1} y1={k.y1} x2={k.x2} y2={k.y2} />)}
      </svg>
      <div className="g-mid">{children}</div>
    </div>
  )
}
