import type { ReactNode } from 'react'

/** The drawing is 260 wide. RO is the middle of the rod, and T is how thick it is. */
const CX = 130, CY = 128, RO = 116, T = 10, TICKS = 61
const at = (f: number, r: number) => {
  const a = Math.PI * (1 - f)
  return [CX + r * Math.cos(a), CY - r * Math.sin(a)] as const
}
const ticks = Array.from({ length: TICKS }, (_, i) => {
  const f = i / (TICKS - 1), [x1, y1] = at(f, RO - 11), [x2, y2] = at(f, RO - 19)
  return { f, x1, y1, x2, y2 }
})
const [ax, ay] = at(0, RO), [bx, by] = at(1, RO)
const ARC = `M${ax} ${ay}A${RO} ${RO} 0 0 1 ${bx} ${by}`
/** The light on it: a line of it just inside the outer edge, and two bands across it at the upper left. In steps from one side to the other. */
const inner = 1 - T / (RO + T / 2), across = (f: number) => inner + (1 - inner) * f
const lean = Math.PI * 0.7, [gx, gy] = at(0.3, RO), dx = 40 * Math.sin(lean), dy = 40 * Math.cos(lean)
const EDGE = [[0, '#000', 0.26], [0.4, '#000', 0], [0.4, '#fff', 0], [0.78, '#fff', 0.36], [0.95, '#fff', 0.16], [1, '#fff', 0.04]] as const
const BANDS = [[0.1, 0], [0.4, 0.3], [0.48, 0], [0.62, 0], [0.7, 0.3], [0.95, 0]] as const

/** Half-circle meter. `value` 0..1 is the share of today that's still left. */
export const Gauge = ({ value, label, children }: { value: number; label: string; children: ReactNode }) => {
  const v = Math.max(0, Math.min(1, value))
  return (
    <div className="gauge">
      <svg viewBox="0 0 260 134" role="img" aria-label={label}>
        <defs>
          <linearGradient id="cream" gradientUnits="userSpaceOnUse" x1="14" y1="0" x2="246" y2="0"><stop stopColor="#ffb996" /><stop offset=".5" stopColor="#ffe3b0" /><stop offset="1" stopColor="#f6f0dc" /></linearGradient>
          <radialGradient id="g-edge" gradientUnits="userSpaceOnUse" cx={CX} cy={CY} r={RO + T / 2}>{EDGE.map(([f, c, a], i) => <stop key={i} offset={across(f)} stopColor={c} stopOpacity={a} />)}</radialGradient>
          <linearGradient id="g-bands" gradientUnits="userSpaceOnUse" x1={gx - dx} y1={gy - dy} x2={gx + dx} y2={gy + dy}>{BANDS.map(([f, a]) => <stop key={f} offset={f} stopColor="#fff" stopOpacity={a} />)}</linearGradient>
        </defs>
        <path className="g-track" d={ARC} pathLength={100} />
        {v > 0.004 && <g className="g-fill" style={{ strokeDasharray: `${v * 100} 200` }}>{['var(--gauge)', 'url(#g-bands)', 'url(#g-edge)'].map((s) => <path key={s} d={ARC} pathLength={100} style={{ stroke: s }} />)}</g>}
        {ticks.map((k) => <line key={k.f} className={k.f <= v && v > 0 ? 'g-t on' : 'g-t'} x1={k.x1} y1={k.y1} x2={k.x2} y2={k.y2} />)}
      </svg>
      <div className="g-mid">{children}</div>
    </div>
  )
}
