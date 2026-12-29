/** The lines of the charts, as SVG paths. Their corners are round, like everything else in the app. */
import type { Poisha } from './types.ts'

export type Point = [x: number, y: number]
const r = (n: number) => Math.round(n * 100) / 100

/** A smooth line through all the points. Between two of them it stays between them, so it never shows an amount that wasn't there. */
export const curve = (p: Point[]) => {
  if (!p.length) return ''
  const h = p.slice(1).map((q, i) => q[0] - p[i][0]), k = p.slice(1).map((q, i) => (q[1] - p[i][1]) / h[i])
  // How steep it is at each point: flat where it turns, or else a mean of both sides (Fritsch and Butland).
  const m = p.map((_, i) => {
    const a = k[i - 1] ?? k[i], b = k[i] ?? a
    if (i === 0 || i === k.length) return a
    return a * b <= 0 ? 0 : (3 * (h[i - 1] + h[i])) / ((2 * h[i] + h[i - 1]) / a + (h[i] + 2 * h[i - 1]) / b)
  })
  return p.slice(1).reduce((d, q, i) => `${d}C${r(p[i][0] + h[i] / 3)} ${r(p[i][1] + (m[i] * h[i]) / 3)} ${r(q[0] - h[i] / 3)} ${r(q[1] - (m[i + 1] * h[i]) / 3)} ${r(q[0])} ${r(q[1])}`, `M${r(p[0][0])} ${r(p[0][1])}`)
}

/** Stairs, for money that comes all at once: up in the middle between two points, then level. They begin with the first step. */
export const stairs = (p: Point[], round = 9) => {
  const up = p.flatMap(([x, y], i) => (i && y !== p[i - 1][1] ? [{ x: (p[i - 1][0] + x) / 2, from: p[i - 1][1], y }] : []))
  if (!up.length) return ''
  const end = p[p.length - 1][0]
  return up.reduce((d, s, i) => {
    const next = up[i + 1], tall = Math.abs(s.y - s.from) / 2, dir = Math.sign(s.y - s.from)
    // Half of a level part is for each of its corners, and the last level part has only one.
    const a = Math.min(round, tall, i ? (s.x - up[i - 1].x) / 2 : 0), b = Math.min(round, tall, next ? (next.x - s.x) / 2 : end - s.x)
    return `${d}${i ? `H${r(s.x - a)}Q${r(s.x)} ${r(s.from)} ${r(s.x)} ${r(s.from + dir * a)}` : ''}V${r(s.y - dir * b)}Q${r(s.x)} ${r(s.y)} ${r(s.x + b)} ${r(s.y)}`
  }, `M${r(up[0].x)} ${r(up[0].from)}`) + `H${r(end)}`
}

/** Where an axis ends: a round amount that is just enough, and half of it is round as well. */
export const niceTop = (max: Poisha) => {
  if (max <= 0) return 10_000
  const p = 10 ** Math.floor(Math.log10(max))
  return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map((k) => k * p).find((v) => v >= max)!
}
