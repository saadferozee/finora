import test from 'node:test'
import assert from 'node:assert/strict'
import type { Data, Txn } from '../src/lib/types.ts'
import { balances, billStatuses, dharBalances, planOf, salaryDue } from '../src/lib/plan.ts'
import { cycleOf, dayKey, dueIn } from '../src/lib/dates.ts'
import { quickTaps } from '../src/lib/quick.ts'
import { amountText, money, parseAmount, typed } from '../src/lib/money.ts'

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime()
const data = (over: Partial<Data> = {}, settings: Partial<Data['settings']> = {}): Data => ({
  wallets: [
    { id: 'cash', kind: 'cash', name: '', base: 200000, spendable: true, order: 0 },
    { id: 'bk', kind: 'bkash', name: '', base: 1000000, spendable: true, order: 1 },
    { id: 'dps', kind: 'savings', name: '', base: 5000000, spendable: false, order: 2 },
  ],
  txns: [], bills: [],
  ...over,
  settings: {
    lang: 'en', theme: 'light', hidden: false, monthly: 0, payday: 1, saving: 0, onboarded: true,
    startedAt: at(2026, 1, 1), lastWalletId: 'cash', salarySnooze: '', billsHintDone: false,
    navHintDone: false, lastBackup: 0, ...settings,
  },
})
const spend = (id: string, amount: number, when: number, extra: object = {}): Txn =>
  ({ id, type: 'expense', category: 'food', amount, walletId: 'cash', at: when, ...extra }) as Txn

test('cycle: before and after payday', () => {
  const c = cycleOf(at(2026, 12, 27), 5)
  assert.deepEqual([dayKey(c.start), dayKey(c.end)], ['2026-12-05', '2027-01-05'])
  const d = cycleOf(at(2026, 12, 3), 5)
  assert.deepEqual([dayKey(d.start), dayKey(d.end)], ['2026-11-05', '2026-12-05'])
})

test('cycle: payday 31 falls back in short months', () => {
  const c = cycleOf(at(2027, 2, 28), 31)
  assert.deepEqual([dayKey(c.start), dayKey(c.end)], ['2027-02-28', '2027-03-31'])
  const d = cycleOf(at(2027, 2, 27), 31)
  assert.deepEqual([dayKey(d.start), dayKey(d.end)], ['2027-01-31', '2027-02-28'])
})

test('every bill day lands inside every cycle, for every payday', () => {
  for (let payday = 1; payday <= 31; payday++)
    for (let m = 1; m <= 14; m++) {
      const c = cycleOf(at(2026, m, 15), payday)
      assert.ok(c.start <= at(2026, m, 15) && at(2026, m, 15, 0) < c.end)
      for (let day = 1; day <= 31; day++) {
        const due = dueIn(c, day)
        assert.ok(due >= c.start && due <= c.end, `payday ${payday} month ${m} day ${day}`)
      }
    }
})

test('balances: transfer with fee, income, dhar', () => {
  const b = balances(data({ txns: [
    { id: '1', type: 'transfer', amount: 100000, fee: 1850, walletId: 'bk', toWalletId: 'cash', at: 1 },
    { id: '2', type: 'income', category: 'salary', amount: 500000, walletId: 'bk', at: 1 },
    { id: '3', type: 'dhar', dir: 'out', person: 'Rafi', amount: 50000, walletId: 'cash', at: 1 },
    { id: '4', type: 'dhar', dir: 'in', person: 'Rafi', amount: 20000, walletId: 'cash', at: 1 },
  ] }))
  assert.equal(b.get('bk'), 1000000 - 101850 + 500000)
  assert.equal(b.get('cash'), 200000 + 100000 - 50000 + 20000)
  assert.equal(b.get('dps'), 5000000)
})

test('cash basis: money in hand over days left, savings left out', () => {
  const p = planOf(data(), at(2026, 12, 27))
  assert.equal(p.daysLeft, 5)
  assert.equal(p.basis, 'cash')
  assert.equal(p.allowance, 240000)
})

test("spending today lowers what's left, not today's share", () => {
  const now = at(2026, 12, 27)
  const p = planOf(data({ txns: [spend('1', 40000, now)] }), now)
  assert.equal(p.allowance, 240000)
  assert.equal(p.left, 200000)
  assert.equal(p.tomorrow, 290000)
})

test('unpaid bills are held back, a paid bill is not taken twice', () => {
  const now = at(2026, 12, 27)
  const bills = [{ id: 'b1', kind: 'rent' as const, name: '', amount: 500000, day: 30 }]
  const before = planOf(data({ bills }), now)
  assert.equal(before.allowance, 140000)
  const paid = planOf(data({ bills, txns: [spend('1', 500000, now, { billId: 'b1', category: 'bills', walletId: 'bk' })] }), now)
  assert.equal(paid.allowance, 140000)
  assert.equal(paid.spentToday, 0)
  assert.equal(billStatuses(data({ bills }), before.cycle, now)[0].daysLeft, 3)
})

test('plan basis: salary minus bills minus saving minus spent', () => {
  const now = at(2026, 12, 27)
  const d = data({ txns: [spend('1', 300000, at(2026, 12, 10))] }, { monthly: 1000000, saving: 200000 })
  d.wallets[1].base = 9000000
  const p = planOf(d, now)
  assert.equal(p.basis, 'plan')
  assert.equal(p.allowance, 100000)
})

test('extra income above the monthly amount raises the share', () => {
  const now = at(2026, 12, 27)
  const tx = (id: string, category: string, amount: number): Txn => ({ id, type: 'income', category, amount, walletId: 'bk', at: at(2026, 12, 5) }) as Txn
  const d = data({ txns: [tx('1', 'salary', 1000000)] }, { monthly: 1000000 })
  d.wallets[1].base = 9000000
  assert.equal(planOf(d, now).allowance, 200000)
  const more = planOf({ ...d, txns: [...d.txns, tx('2', 'tuition', 500000)] }, now)
  assert.equal(more.extra, true)
  assert.equal(more.allowance, 300000)
})

test('a bill due before it was added is not held back a second time', () => {
  const now = at(2026, 12, 27)
  const bill = { id: 'b', kind: 'rent' as const, name: '', amount: 500000, day: 5 }
  assert.equal(planOf(data({ bills: [{ ...bill, since: now }] }), now).allowance, 240000)
  assert.equal(planOf(data({ bills: [bill] }, { startedAt: now }), now).allowance, 240000)
  assert.equal(planOf(data({ bills: [bill] }), now).allowance, 140000)
  assert.equal(planOf(data({ bills: [{ ...bill, since: now }] }), at(2027, 1, 2)).unpaidBills, 500000)
})

test('late salary: falls back to the money actually in hand', () => {
  const p = planOf(data({}, { monthly: 9000000 }), at(2026, 12, 27))
  assert.equal(p.basis, 'cash')
})

test('first partial cycle scales the plan', () => {
  const d = data({}, { monthly: 3100000, startedAt: at(2026, 12, 27) })
  d.wallets[1].base = 90000000
  const p = planOf(d, at(2026, 12, 27))
  assert.equal(p.partial, true)
  assert.equal(p.allowance, 100000)
})

test('never negative share when broke', () => {
  const d = data(); d.wallets[0].base = 0; d.wallets[1].base = 0
  const p = planOf(d, at(2026, 12, 27))
  assert.equal(p.allowance, 0)
  assert.equal(p.left, 0)
})

test('salary question appears after payday and stops once recorded', () => {
  const s = { monthly: 3000000, payday: 5, startedAt: at(2026, 11, 20) }
  assert.equal(salaryDue(data({}, s), at(2026, 12, 4)), false)
  assert.equal(salaryDue(data({}, s), at(2026, 12, 6)), true)
  const got: Txn = { id: 's', type: 'income', category: 'salary', amount: 3000000, walletId: 'bk', at: at(2026, 12, 5) }
  assert.equal(salaryDue(data({ txns: [got] }, s), at(2026, 12, 6)), false)
  assert.equal(salaryDue(data({}, { ...s, startedAt: at(2026, 12, 6) }), at(2026, 12, 7)), false)
})

test('dhar nets per person, ignoring case and spaces', () => {
  const [p] = dharBalances([
    { id: '1', type: 'dhar', dir: 'out', person: 'Rafi', amount: 50000, walletId: 'cash', at: 1 },
    { id: '2', type: 'dhar', dir: 'in', person: ' rafi ', amount: 20000, walletId: 'cash', at: 2 },
  ])
  assert.equal(p.net, 30000)
})

test('quick taps: the habit at this hour comes first, bills never', () => {
  const now = at(2026, 12, 27, 9)
  const t: Txn[] = []
  for (let i = 1; i <= 5; i++) {
    t.push(spend(`r${i}`, 4000, at(2026, 12, 27 - i, 9), { category: 'ride' }))
    t.push(spend(`l${i}`, 12000, at(2026, 12, 27 - i, 14)))
  }
  t.push(spend('b', 500000, at(2026, 12, 26, 9), { billId: 'x' }))
  const q = quickTaps(t, new Set(['cash']), now)
  assert.deepEqual(q.map((x) => x.amount), [4000, 12000])
})

test('money: lakh grouping, Bangla digits, poisha', () => {
  const plain = (s: string) => s.replaceAll('\u2009', '')
  assert.equal(plain(money(10234500, 'en')), '৳1,02,345')
  assert.equal(plain(money(10234500, 'bn')), '৳১,০২,৩৪৫')
  assert.equal(plain(money(1850, 'en')), '৳18.50')
  assert.equal(plain(money(-5000, 'en')), '−৳50')
  assert.equal(parseAmount('120.5'), 12050)
  assert.equal(typed('1250.', 'en'), '1,250.')
  assert.equal(amountText(12050), '120.50')
})
