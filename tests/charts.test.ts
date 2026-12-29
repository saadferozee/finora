import test from 'node:test'
import assert from 'node:assert/strict'
import type { Settings, Txn } from '../src/lib/types.ts'
import { monthSoFar } from '../src/lib/plan.ts'
import { curve, niceTop, stairs, type Point } from '../src/lib/curve.ts'

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime()
const spend = (amount: number, when: number, more: object = {}): Txn => ({ id: `${when}`, type: 'expense', category: 'food', amount, walletId: 'cash', at: when, ...more }) as Txn
const come = (amount: number, when: number) => ({ ...spend(amount, when), type: 'income', category: 'salary' }) as Txn
const month = (txns: Txn[], y: number, m: number, now: number, startedAt = at(2026, 1, 1)) => monthSoFar({ txns, settings: { startedAt } as Settings }, at(y, m, 1, 0), now)

test('a month so far: added up day by day, up to today, with charges but without moved money', () => {
  const now = at(2026, 12, 5, 18)
  const m = month([
    spend(1000, at(2026, 12, 1, 0)), spend(500, at(2026, 12, 3), { fee: 20 }), spend(300, now), come(9000, at(2026, 12, 2)), spend(700, at(2026, 11, 30, 23)),
    { ...spend(4000, at(2026, 12, 4)), type: 'transfer', toWalletId: 'bk', fee: 10 } as Txn, { ...spend(6000, at(2026, 12, 4)), type: 'dhar', dir: 'out', person: 'Rafi' } as Txn,
  ], 2026, 12, now)
  assert.deepEqual(m.spent, [0, 1000, 1000, 1520, 1530, 1830])
  assert.deepEqual(m.got, [0, 0, 9000, 9000, 9000, 9000])
  assert.deepEqual([m.average, m.billed], [366, false])
})

test('a month so far is compared with a month earlier, up to the same hour', () => {
  const now = at(2026, 12, 5, 18), old = [spend(100, at(2026, 11, 1)), spend(200, at(2026, 11, 5, 17)), spend(400, at(2026, 11, 5, 19)), spend(800, at(2026, 11, 20))]
  assert.deepEqual(month(old, 2026, 12, now).before, [0, 100, 100, 100, 100, 300])
  // Only if Finora was there for all of that month, and something was written down.
  assert.equal(month(old, 2026, 12, now, at(2026, 11, 2)).before, undefined)
  assert.deepEqual(month(old, 2026, 12, now, at(2026, 11, 1, 20)).before?.at(-1), 300)
  assert.equal(month([], 2026, 12, now).before, undefined)
})

test('months of different lengths: nothing is lost and nothing counts twice', () => {
  const days = (y: number, m: number, n: number) => Array.from({ length: n }, (_, i) => spend(100, at(y, m, i + 1)))
  const jan = days(2027, 1, 31), feb = days(2027, 2, 28), mar = days(2027, 3, 31)
  // February is over, and January was longer. So its last three days are on the last one.
  const f = month([...jan, ...feb], 2027, 2, at(2027, 3, 9))
  assert.deepEqual([f.spent.length, f.spent[28], f.before![27], f.before![28]], [29, 2800, 2700, 3100])
  // The end of March, when February has long been over. The first days of March are not taken for it.
  const m = month([...feb, ...mar], 2027, 3, at(2027, 3, 31, 18))
  assert.deepEqual([m.spent.length, m.spent[31], m.before![28], m.before![31]], [32, 3100, 2800, 2800])
})

test('an average day leaves out bills, and the time before Finora', () => {
  const rent = spend(800000, at(2026, 12, 7), { billId: 'rent' }), food = [spend(3000, at(2026, 12, 20)), spend(6000, at(2026, 12, 28))]
  assert.deepEqual([month([rent, ...food], 2026, 12, at(2026, 12, 30)).average, month([rent], 2026, 12, at(2026, 12, 30)).billed], [300, true])
  // It started on the 25th, but an entry was added for the 20th. That makes 11 days.
  assert.equal(Math.round(month(food, 2026, 12, at(2026, 12, 30), at(2026, 12, 25)).average), Math.round(9000 / 11))
  // The first day of a month, and a month before Finora.
  assert.deepEqual([month([spend(500, at(2026, 12, 1))], 2026, 12, at(2026, 12, 1, 20)).average, month([], 2026, 3, at(2026, 12, 30), at(2026, 12, 25)).average], [500, 0])
})

/** Every number of a path, and the points along its curves. */
const along = (d: string) => {
  const out: Point[] = []
  let [x, y] = d.match(/^M(\S+) (\S+?)(?=[A-Z])/)!.slice(1).map(Number)
  for (const [, , nums] of d.slice(1).matchAll(/([CHVQ])([^CHVQ]+)/g)) {
    const n = nums.trim().split(' ').map(Number)
    if (n.length !== 6) continue
    for (let t = 0; t <= 1.0001; t += 0.05) out.push([0, 1].map((i) => (1 - t) ** 3 * [x, y][i] + 3 * (1 - t) ** 2 * t * n[i] + 3 * (1 - t) * t * t * n[2 + i] + t ** 3 * n[4 + i]) as Point);
    [x, y] = n.slice(4)
  }
  return out
}

test('a curve goes through its points and never past them', () => {
  const p: Point[] = [[0, 100], [10, 100], [20, 5], [30, 5], [40, 60], [55, 58], [60, 0], [70, 90]]
  const line = along(curve(p))
  for (const q of p) assert.ok(line.some(([x, y]) => Math.hypot(x - q[0], y - q[1]) < 0.02), `through ${q}`)
  for (const [x, y] of line) {
    const i = Math.max(1, p.findIndex((q) => q[0] >= x - 0.011)), [a, b] = [p[i - 1][1], p[i][1]]
    assert.ok(y >= Math.min(a, b) - 0.02 && y <= Math.max(a, b) + 0.02, `at ${x} it is ${y}, not between ${a} and ${b}`)
  }
  assert.deepEqual([curve([]), curve([[5, 6]])], ['', 'M5 6'])
})

test('stairs begin with the first step, turn round corners and end where the days end', () => {
  const p: Point[] = [[0, 100], [10, 100], [20, 100], [30, 40], [40, 40], [50, 20]]
  const d = stairs(p, 4)
  assert.match(d, /^M25 100V44Q25 40 29 40H/)
  assert.match(d, /H50$/)
  assert.ok(!/NaN|undefined|Infinity/.test(d), d)
  // Two steps side by side: their corners share the space between them.
  const tight = [...stairs([[0, 90], [6, 60], [12, 30], [18, 30]], 9).matchAll(/H([\d.]+)/g)].map((m) => +m[1])
  assert.deepEqual(tight, [...tight].sort((a, b) => a - b))
  // No money came in, so there is no line.
  assert.equal(stairs([[0, 100], [10, 100]]), '')
})

test('an axis ends just above the highest amount, at a round one', () => {
  assert.deepEqual([4_100_000, 1_000_000, 1_000_001, 28_916_400, 95_000, 0].map(niceTop), [5_000_000, 1_000_000, 1_500_000, 30_000_000, 100_000, 10_000])
  for (let v = 100; v < 1e9; v = Math.ceil(v * 1.07)) assert.ok(niceTop(v) >= v && niceTop(v) <= v * 2, `${v}`)
})
