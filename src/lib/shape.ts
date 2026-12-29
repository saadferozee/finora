import { arc, dock, root, short, type Dock, type Point } from './dock.ts'

/**
 * The page's shape. Its edge makes room for the nav in its lower right: it turns in above the +, goes round it, runs down
 * beside the bar, and makes way for the coin of the open page. A curve round a coin shares its centre, so the space between
 * them stays even. All of it is measured from the page's lower right corner.
 */
export interface Shape {
  /** The page, and how round its corners are. */
  W: number; H: number; R: number
  /** The middle of the +, and the radius of the curve round it. */
  x: number; y: number; r: number
  /** How far in the edge is beside the bar. */
  w: number
  /** The coin: how high its middle is, the radius of the curve round it, and how much further in than `w` that reaches. */
  cy: number; cr: number; out: number
  /** How round the edge is where it leaves a coin. */
  n: number
  /** The same for where the pocket begins and ends, if that isn't the same as the page's corners. */
  q?: number
}

/** Finora's logo is that same page, small, with nothing but the + in its pocket. */
export const MARK = { W: 288, H: 288, R: 64, x: 76, y: 92, r: 64, w: 140, cy: 70, cr: 64, out: 0, n: 24, q: 48 } satisfies Shape
export const COIN = { x: 228, y: 228, r: 60 }

/** Reads the nav's sizes from the page: the coin is as wide as the bar, and the space is what the nav keeps from the edge of the screen. */
export const dockOf = (nav: HTMLElement, at: number) =>
  dock(parseFloat(getComputedStyle(nav.querySelector('.nav-on')!).width), Math.max(8, parseFloat(getComputedStyle(nav).right) || 0), at)
export const shapeOf = (panel: HTMLElement, { b, g, h, add, on, out }: Dock): Shape => ({
  W: panel.clientWidth, H: panel.clientHeight, R: parseFloat(getComputedStyle(panel).borderTopLeftRadius) || 0,
  x: add.r, y: h - add.y, r: add.r + g, w: b + g, cy: h - on.y, cr: on.r + g, out, n: 0.4 * b,
})

/** A part of a circle, from `a` to `b`. The page is inside of it (`turn`: 1) or, round a coin, outside (0). */
export interface Curve extends Point { r: number; turn: 0 | 1; a: Point; b: Point }

/** The point of a circle that is nearest to `p`. */
const towards = (c: Point, r: number, p: Point) => { const d = Math.hypot(p.x - c.x, p.y - c.y); return { x: c.x + ((p.x - c.x) * r) / d, y: c.y + ((p.y - c.y) * r) / d } }
/** Where a circle round `a` and one round `b` cross. On the way from `a` to `b`, that is on the right (1) or on the left (-1). */
const cross = (a: Point, ra: number, b: Point, rb: number, hand: 1 | -1) => {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), k = (d * d + ra * ra - rb * rb) / (2 * d), h = root(ra * ra - k * k) * hand
  return { x: a.x + (dx * k - dy * h) / d, y: a.y + (dy * k + dx * h) / d }
}

/**
 * The page's edge round the nav, from its right side to its lower one. It is made of parts of circles that touch, or that
 * have a straight piece between them, so there is never a kink. `i` moves it into the page by that much.
 */
export const edge = ({ W, H, R, x, y, r, w, cy, cr, out, n, q = R }: Shape, i = 0): Curve[] => {
  const curves: Curve[] = [], side = W - w, add = { x: W - x, y: H - y }, on = { x: side - out + cr, y: H - cy }, low = { x: side - q, y: H - q }
  const put = (c: Point, r: number, turn: 0 | 1, a: Point, b: Point) => {
    const k = (turn ? r - i : r + i) / r, to = (p: Point) => ({ x: c.x + (p.x - c.x) * k, y: c.y + (p.y - c.y) * k })
    curves.push({ ...c, r: r * k, turn, a: to(a), b: to(b) })
  }
  /** Where a curve that ends or starts at the straight side touches it. */
  const at = (c: Point) => ({ x: side, y: c.y })

  // The turn above the +, as round as the page's own corners. It runs right into the curve round the +, if it is wide enough to reach that.
  const top = { x: W - q, y: add.y - root((q + r) ** 2 - Math.max(0, q - x) ** 2) }, into = towards(top, q, { x: Math.max(top.x, add.x), y: add.y })
  put(top, q, 1, { x: W, y: top.y }, into)
  const start = q < x ? { x: add.x, y: add.y - r } : into

  // `neck` leads from the + to the straight side. The logo has nothing else there.
  const neck = { x: side - n, y: add.y + root((r + n) ** 2 - (w - x + n) ** 2) }
  if (!out) {
    put(add, r, 0, start, towards(add, r, neck))
    put(neck, n, 1, towards(add, r, neck), at(neck))
    put(low, q, 1, at(low), { x: low.x, y: H })
    return curves
  }
  // `up` leads from there to the coin, and `down` back.
  const reach = root((cr + n) ** 2 - (cr + n - out) ** 2), up = { x: side - n, y: on.y - reach }, down = { x: side - n, y: on.y + reach }
  // Right under the + there is no room for a straight piece. There one curve leads from coin to coin.
  const both = neck.y > up.y ? cross(add, r + n, on, cr + n, 1) : null
  // Nor is there any next to the page's lower corner, and it leads from the coin into that.
  const away = down.y > low.y ? cross(on, cr + n, low, q - n, -1) : null, corner = away ? towards(low, q, away) : at(low)

  put(add, r, 0, start, towards(add, r, both ?? neck))
  if (both) put(both, n, 1, towards(add, r, both), towards(on, cr, both))
  else {
    put(neck, n, 1, towards(add, r, neck), at(neck))
    put(up, n, 1, at(up), towards(on, cr, up))
  }
  put(on, cr, 0, towards(on, cr, both ?? up), towards(on, cr, away ?? down))
  put(away ?? down, n, 1, towards(on, cr, away ?? down), away ? corner : at(down))
  put(low, q, 1, corner, { x: low.x, y: H })
  return curves
}

/** The page's margin, and the space between its edge and what is beside the nav. */
export const PAD = 12, SIDE = 10

/** Down to here a block can be as wide as the page: as far above the pocket as from the page's edge. */
export const shoulder = (s: Shape) => edge(s)[0].y + s.R - PAD

/**
 * How far to the right a block can reach at each height: `SIDE` away from the page's edge. The page's own lower corner doesn't
 * count, as a block may be as near to that as everywhere else on the page.
 */
export const rim = (s: Shape) => {
  const curves = edge(s, SIDE), last = Math.ceil(s.H - s.R)
  const all = Array.from({ length: last + 1 }, (_, y) => {
    const c = curves.find((c) => y <= c.b.y)!
    return y <= curves[0].a.y ? s.W - SIDE : y < c.a.y ? c.a.x : c.x + (c.turn ? 1 : -1) * root(c.r ** 2 - (y - c.y) ** 2)
  })
  return (y: number) => {
    const k = Math.floor(y)
    return y <= 0 ? all[0] : k >= last ? all[last] : all[k] + (all[k + 1] - all[k]) * (y - k)
  }
}
/**
 * How far before the page's margin (`x`) a block has to end, if its top and its bottom are at these heights and its corners
 * are `c` round. They roll along the page's edge, always the same space away from it.
 */
export const beside = (rim: (y: number) => number, x: number, top: number, bottom: number, c: number) => {
  let most = 0
  for (let y = top; y < bottom + 1.5; y += 1.5) {
    const v = Math.min(y, bottom), k = Math.max(0, top + c - v, v - bottom + c)
    most = Math.max(most, x - rim(v) - c + root(c * c - k * k))
  }
  return most
}
/** A little past the shoulder, a block can still have the full width if its corner keeps clear of the turn there. Ending a hair before the others would look like a mistake. */
export const nearly = ({ R }: Shape, past: number, c: number) =>
  past > 0 && R - c - Math.hypot(Math.max(0, R - PAD - c), R - PAD - c + past) >= 4.5

const near = (a: number, b: number) => Math.abs(a - b) < 0.01
const draw = (curves: Curve[]) => {
  let at = curves[0].a, d = ''
  for (const { r, turn, a, b } of curves) {
    if (near(a.x, b.x) && near(a.y, b.y)) continue
    d += (near(at.y, a.y) ? '' : `V${short(a.y)}`) + (near(at.x, a.x) ? '' : `H${short(a.x)}`) + arc(r, turn, b)
    at = b
  }
  return d
}
/** The rest of the outline: from the start of the page's lower side, all the way round to where it turns in. */
const frame = ({ W, H, R }: Shape, y: number, i: number) => {
  const c = `A${R - i} ${R - i} 0 0 1 `
  return [`M${R} ${i}H${W - R}${c}${W - i} ${R}V${short(y)}`, `H${R}${c}${i} ${H - R}V${R}${c}${R} ${i}`]
}
/** The outline of the whole page. `i` moves the line inwards. */
export const outline = (s: Shape, i = 0) => {
  const curves = edge(s, i), [first, last] = frame(s, curves[0].y, i)
  return `${first}${draw(curves)}${last}Z`
}
/**
 * The page on the screen has it in two parts, each with what the pocket takes from the page. They meet where the curve round
 * the + is furthest left. When the coin moves, only the lower part has to be drawn again.
 */
export const upper = (s: Shape, i: number) => {
  const { W, H } = s, curves = edge(s), inner = edge(s, i), y = short(curves[0].y), [first, last] = frame(s, y, i)
  const side = ([top, plus]: Curve[]) => draw([top, { ...plus, b: { x: plus.x - plus.r, y: plus.y } }])
  return [`M${W} ${y}${side(curves)}v1H${W + 2}V${y}Z`, `M${short(inner[inner.length - 1].b.x)} ${H - i}${last}${first.slice(first.indexOf('H'))}${side(inner)}`]
}
export const lower = (s: Shape, i: number) => {
  const side = ([, plus, ...rest]: Curve[]) => { const a = { x: plus.x - plus.r, y: plus.y }; return `M${short(a.x)} ${short(a.y)}${draw([{ ...plus, a }, ...rest])}` }
  return [`${side(edge(s))}V${s.H + 2}H${s.W + 2}V${short(s.H - s.y)}Z`, side(edge(s, i))]
}
