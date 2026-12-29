/**
 * The nav's shape: the + on top, a slim bar under it, and the coin of the open page, which the bar opens up for. The coin
 * stands out beside the bar by a little, so that it is right under the +. Everything follows from how wide the bar is (`b`)
 * and from the one space there is round everything (`g`).
 */
export interface Point { x: number; y: number }
export interface Coin extends Point { r: number }
export interface Dock {
  w: number; h: number; b: number; g: number
  /** The bar's middle, and the middle of each page's icon on it. */
  axis: number; tabs: number[]
  add: Coin; on: Coin
  /** How far the coin stands out. */
  out: number
}

/** As parts of the bar's width: how far the coin stands out, how far it is from one icon to the next, and how round the bar's tips are. */
const OUT = 0.16, STEP = 1.1, TIP = 0.14

/** `at` is the open page, from 0 to 3, and in between while the coin is on its way. */
export const dock = (b: number, g: number, at: number): Dock => {
  const out = OUT * b, r = b / 2 + out, y = (k: number) => 2 * r + g + b / 2 + k * STEP * b
  return { w: 2 * r, h: y(3) + b / 2, b, g, out, axis: r + out, tabs: [0, 1, 2, 3].map(y), add: { x: r, y: r, r }, on: { x: r, y: y(at), r: b / 2 } }
}

export const root = (v: number) => Math.sqrt(Math.max(0, v))
export const short = (v: number) => Math.round(v * 100) / 100
/** Part of a circle, as a piece of an SVG path. `turn` is 1 if it goes round clockwise. */
export const arc = (r: number, turn: 0 | 1, to: Point) => `A${short(r)} ${short(r)} 0 0 ${turn} ${short(to.x)} ${short(to.y)}`

/**
 * The two parts of the bar, above the coin and below it. Their ends go round the coins, that same space away. `i` draws them
 * smaller by that much: half of the line along their edge. `o` is how much of a part can be seen, as one that has almost gone fades.
 */
export const bar = ({ h, b, g, axis, add, on }: Dock, i = 0): { d: string; o: number }[] => {
  const half = b / 2 - i, low = h - b / 2, most = TIP * b - i, plus = { ...add, r: add.r + g + i }, coin = { ...on, r: on.r + g + i }
  /** Where a side of the bar (`z`: -1 is the left one) turns into the curve round a coin, below it (`s`: 1) or above it. `t` is how round that tip is. */
  const tip = (k: Coin, s: 1 | -1, z: 1 | -1, t = most) => {
    let x = axis + z * (half - t), y = k.y + s * root((k.r + t) ** 2 - (x - k.x) ** 2), side = { x: axis + z * half, y }
    // Down there the side has turned into the bar's round end.
    const round = s > 0 && y > low
    if (round) {
      const dx = k.x - axis, dy = k.y - low, d = Math.hypot(dx, dy), a = half - t, m = (d * d + a * a - (k.r + t) ** 2) / (2 * d), e = root(a * a - m * m) * z
      x = axis + (dx * m - dy * e) / d
      y = low + (dy * m + dx * e) / d
      side = { x: axis + ((x - axis) * half) / a, y: low + ((y - low) * half) / a }
    }
    const f = k.r / (k.r + t)
    return { side, round, cut: { x: k.x + (x - k.x) * f, y: k.y + (y - k.y) * f } }
  }
  const from = (p: Point) => `M${short(p.x)} ${short(p.y)}`, gone = { d: '', o: 0 }

  const above = () => {
    const l = tip(plus, 1, -1), r = tip(plus, 1, 1), l2 = tip(coin, -1, -1), r2 = tip(coin, -1, 1), left = l2.side.y - l.side.y
    if (left <= 0) return gone
    return { o: Math.min(1, left / 16), d: from(l.side) + arc(most, 1, l.cut) + arc(plus.r, 0, r.cut) + arc(most, 1, r.side) + `V${short(r2.side.y)}` + arc(most, 1, r2.cut) + arc(coin.r, 0, l2.cut) + arc(most, 1, l2.side) + 'Z' }
  }
  const below = () => {
    const thick = Math.hypot(axis - on.x, low - on.y) + half - coin.r
    if (thick < 0.5 || low - on.y < 1) return gone
    const t = Math.min(most, thick * 0.42), l = tip(coin, 1, -1, t), r = tip(coin, 1, 1, t)
    return { o: Math.min(1, thick / 8), d: from(l.side) + arc(t, 1, l.cut) + arc(coin.r, 0, r.cut) + arc(t, 1, r.side) + (r.round ? '' : `V${short(low)}`) + arc(half, 1, l.round ? l.side : { x: axis - half, y: low }) + 'Z' }
  }
  return [above(), below()]
}
