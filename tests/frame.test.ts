import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bar, dock, type Point } from '../src/lib/dock.ts'
import { MARK, PAD, SIDE, beside, edge, lower, nearly, outline, rim, shapeOf, shoulder, upper, type Curve, type Shape } from '../src/lib/shape.ts'

/** The page on some phones (its size, its corners), and the nav on it: how wide its bar is and the space round it. */
const PHONES = {
  'iPhone 13 mini': [356, 752.5, 36, 50, 9.5], 'iPhone SE': [359, 639, 36, 46, 8], 'iPhone 14': [369.2, 786.6, 36.6, 52.3, 10.4], 'iPhone 16': [367, 780, 42, 52, 13],
  'iPhone 16 Pro Max': [414, 881, 49, 56, 13], 'Android 360x740': [344, 724, 36, 48.5, 8], 'Android 412x915': [396, 899, 36, 56, 8], 'Android 320x568': [304, 552, 36, 46, 8], computer: [1420, 880, 40, 56, 10],
}
/** The nav and the page on one of them, with the coin at `at`. */
const on = ([W, H, R, b, g]: number[], at: number) => {
  globalThis.getComputedStyle = (() => ({ borderTopLeftRadius: `${R}px` })) as never
  const d = dock(b, g, at)
  return { d, s: shapeOf({ clientWidth: W, clientHeight: H } as HTMLElement, d) }
}
const each = (run: (name: string, phone: number[]) => void) => Object.entries(PHONES).forEach(([name, p]) => run(name, p))
const PLACES = Array.from({ length: 61 }, (_, i) => i / 20)

/** Points along a path of arcs and straight lines. */
const walk = (d: string): Point[] => {
  const out: Point[] = []
  let x = 0, y = 0, start = { x, y }
  const line = (a: number, b: number) => { const n = Math.ceil(Math.hypot(a - x, b - y) / 2) || 1; for (let i = 1; i <= n; i++) out.push({ x: x + ((a - x) * i) / n, y: y + ((b - y) * i) / n }); x = a; y = b }
  for (const [, c, rest] of d.matchAll(/([MVHAvZ])([^MVHAvZ]*)/g)) {
    const v = rest.trim().split(' ').map(Number)
    if (c === 'M') { [x, y] = v; start = { x, y }; out.push(start) }
    else if (c === 'V') line(x, v[0]); else if (c === 'v') line(x, y + v[0]); else if (c === 'H') line(v[0], y); else if (c === 'Z') line(start.x, start.y)
    else {
      const [r, , , , turn, a, b] = v, dx = a - x, dy = b - y, h = Math.sqrt(Math.max(0, r * r - (dx * dx + dy * dy) / 4)) * (turn ? 1 : -1), l = Math.hypot(dx, dy) || 1
      const cx = x + dx / 2 - (dy / l) * h, cy = y + dy / 2 + (dx / l) * h, from = Math.atan2(y - cy, x - cx), way = (((Math.atan2(b - cy, a - cx) - from) * (turn ? 1 : -1)) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI)
      const n = Math.ceil((way * r) / 2) || 1
      for (let i = 1; i <= n; i++) { const t = from + ((turn ? 1 : -1) * way * i) / n; out.push({ x: cx + r * Math.cos(t), y: cy + r * Math.sin(t) }) }
      x = a; y = b
    }
  }
  return out
}
const inside = (p: Point, shape: Point[]) => shape.reduce((is, a, i) => { const b = shape[(i + 1) % shape.length]; return (a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x ? !is : is }, false)

/** Curves run into each other: where one ends the next one starts, or a straight line leads there, and never with a kink. */
const smooth = (curves: Curve[], name: string) => {
  const seen = curves.filter((c) => Math.hypot(c.a.x - c.b.x, c.a.y - c.b.y) > 0.01)
  for (const [i, c] of seen.entries()) {
    for (const p of [c.a, c.b]) assert.ok(Math.abs(Math.hypot(p.x - c.x, p.y - c.y) - c.r) < 0.02, `${name}: a point beside its circle`)
    const n = seen[i + 1]
    if (!n) continue
    // The way the edge goes at the end of this one and at the start of the next.
    const way = (k: Curve, p: Point) => Math.atan2((k.turn ? 1 : -1) * (p.x - k.x), (k.turn ? -1 : 1) * (p.y - k.y)), gap = Math.hypot(n.a.x - c.b.x, n.a.y - c.b.y)
    const ways = [way(c, c.b), ...(gap > 0.05 ? [Math.atan2(n.a.y - c.b.y, n.a.x - c.b.x)] : []), way(n, n.a)]
    for (let k = 1; k < ways.length; k++) assert.ok(Math.abs(Math.sin((ways[k] - ways[k - 1]) / 2)) < 0.02, `${name}: a kink after curve ${i} of ${seen.length}, ${ways.map((w) => w.toFixed(2))}`)
  }
}

test('the page\'s edge has no kinks and never jumps, wherever the coin is', () => {
  each((name, phone) => {
    let last: ((y: number) => number) | null = null
    for (const at of PLACES) {
      const { s } = on(phone, at), x = rim(s)
      smooth(edge(s), `${name}, ${at}`)
      // From one step to the next the coin moves by about 3px, and so does the edge.
      if (last) for (let y = 0; y < s.H; y += 2) if (Math.abs(x(y) - x(y + 2)) < 8) assert.ok(Math.abs(x(y) - last(y)) < 5, `${name}, ${at}: from ${last(y)} to ${x(y)} at ${y}`)
      last = x
    }
  })
})

test('the logo opens into the page without a kink', () => {
  each((name, phone) => {
    const big = { q: phone[2], ...on(phone, 0).s }, k = 96 / MARK.W
    for (let p = 0; p <= 1; p += 0.02) {
      const s = Object.fromEntries(Object.entries(big).map(([a, v]) => [a, MARK[a as keyof typeof MARK] * k * (1 - p) + v * p])) as unknown as Shape
      assert.ok(!/NaN|Infinity/.test(outline(s) + outline(s, 0.7)), `${name}, ${p}`)
      smooth(edge(s), `${name}, ${p.toFixed(2)} of the way`)
    }
  })
})

test('there is the same space round the +, the coin and the bar', () => {
  each((name, phone) => {
    for (const at of PLACES) {
      const { d, s } = on(phone, at), g = phone[4], say = (what: string) => `${name}, ${at}: ${what}`
      // Where the nav is on the page: right in its lower right corner.
      const put = (p: Point) => ({ x: p.x + s.W - d.w, y: p.y + s.H - d.h }), away = (c: typeof d.on, line: Point[]) => Math.min(...line.map((p) => Math.hypot(p.x - put(c).x, p.y - put(c).y))) - c.r
      const line = walk(outline(s)), whole = [0, 1, 2, 3].includes(at), pieces = bar(d).filter((x) => x.o === 1).map((x) => walk(x.d))
      for (const [what, c] of [['the +', d.add], ['the coin', d.on]] as const) {
        assert.ok(Math.abs(away(c, line) - g) < 0.05, say(`${away(c, line).toFixed(2)} from the page to ${what}`))
        for (const x of pieces) assert.ok(away(c, x.map(put)) > g - 0.05, say(`${away(c, x.map(put)).toFixed(2)} from the bar to ${what}`))
      }
      // The bar keeps to its own width, and the page to its space beside it.
      for (const x of pieces) for (const p of x) assert.ok(p.x > d.axis - d.b / 2 - 0.1 && p.x < d.axis + d.b / 2 + 0.1 && p.y < d.h + 0.1, say('the bar is wider than itself'))
      const beside = line.filter((p) => p.y > s.H - d.h + d.add.y && p.y < s.H - s.R && p.x > s.W / 2)
      assert.ok(Math.max(...beside.map((p) => p.x)) < s.W - d.b - g + 0.05, say('the page is nearer to the bar than that'))
      if (whole) assert.equal(pieces.length, at % 3 ? 2 : 1, say(`${pieces.length} parts of the bar`))
      // No icon is ever cut: the open page's is on the coin, and there is a piece of the bar under all of every other one.
      if (whole) for (const [k, y] of d.tabs.entries()) if (k !== at) for (const [dx, dy] of [[-10, -10], [10, -10], [-10, 10], [10, 10]]) assert.ok(pieces.some((x) => inside({ x: d.axis + dx, y: y + dy }, x)), say(`icon ${k} is not on the bar`))
    }
  })
})

test('the two parts of the outline on the screen make up the whole', () => {
  each((name, phone) => {
    for (const at of [0, 0.4, 1, 2, 2.8, 3]) {
      const { s } = on(phone, at), whole = walk(outline(s, 0.7)), up = upper(s, 0.7), low = lower(s, 0.7), both = [up[1], low[1]].map(walk)
      for (const [i, p] of whole.entries()) if (i % 5 === 0) assert.ok(both.some((l) => l.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < 1.6)), `${name}, ${at}: nothing is drawn at ${p.x.toFixed()},${p.y.toFixed()}`)
      assert.ok(Math.hypot(both[0].at(-1)!.x - both[1][0].x, both[0].at(-1)!.y - both[1][0].y) < 0.05, `${name}, ${at}: the two parts don't meet`)
      // Only the lower one has to be drawn again when the coin moves.
      assert.deepEqual(up, upper(on(phone, 3).s, 0.7))
      assert.ok(!/NaN|Infinity/.test([...up, ...low].join()))
    }
  })
})

test('rows roll along the page\'s edge: as wide as the page above the nav, always clear of its edge, and never with a jerk', () => {
  each((name, phone) => {
    for (const at of [0, 1, 2, 3]) for (const [c, tall] of [[22, 44], [30, 60], [Math.min(phone[2] - PAD, 28), 76], [phone[2] - PAD, 307]]) {
      const { s } = on(phone, at), x = rim(s), end = shoulder(s), X = s.W - PAD, say = (what: string) => `${name}, page ${at}, corners of ${c}: ${what}`
      // The lower corner of the page is left out, as there a row may be as near as everywhere else.
      const line = walk(outline(s)).filter((p, i) => i % 2 && p.x > s.W / 2 && p.y > 40 && p.y < s.H - s.R)
      const space = (low: number, inset: number) => Math.min(...line.map((p) => Math.hypot(Math.max(0, p.x - (X - inset - c)), Math.max(low - tall + c - p.y, 0, p.y - low + c)) - c))
      let last = 0
      for (let past = 0; end + past - tall < s.H; past++) {
        const low = end + past, k = Math.min(1, past / 16), inset = beside(x, X, low - tall, low, c) * k * k * (3 - 2 * k)
        assert.ok(Math.abs(inset - last) < 5, say(`from ${last.toFixed(1)} to ${inset.toFixed(1)} at ${past}`))
        if (low < s.H - s.R && past % 3 === 0) assert.ok(space(low, inset) > (past < 16 ? 4 : SIDE - 0.2), say(`${space(low, inset).toFixed(1)} from the edge at ${past}`))
        last = inset
      }
      // A little too low doesn't matter, but how little depends on how round the page is.
      for (let past = 0; past < 12; past += 0.1) if (nearly(s, past, c)) assert.ok(past < 8 && space(end + past, 0) > 4, say(`${space(end + past, 0).toFixed(1)} from the edge at ${past.toFixed(1)}, as wide as the page`))
    }
  })
})
