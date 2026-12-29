import test from 'node:test'
import assert from 'node:assert/strict'
import type { Data, Txn } from '../src/lib/types.ts'
import { balanceBySms, balances, billStatuses, dharBalances, lastWeek, moneyFlow, planOf, salaryDue } from '../src/lib/plan.ts'
import { cycleOf, dayKey, dueIn } from '../src/lib/dates.ts'
import { THIN, amountText, money, parseAmount, typed } from '../src/lib/money.ts'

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
        assert.ok(due >= c.start && due < c.end, `payday ${payday} month ${m} day ${day}`)
      }
    }
})

test('payday 31: a bill on day 30 is asked for once in every cycle', () => {
  const due = (m: number) => dayKey(dueIn(cycleOf(at(2027, m, 15), 31), 30))
  assert.deepEqual([4, 5, 6, 7].map(due), ['2027-04-29', '2027-05-30', '2027-06-29', '2027-07-30'])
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

test('SMS: pasted in any order, the balance ends up as the newest one says', () => {
  // Three payments from bKash. It holds 1,450 after them.
  const all = [{ at: at(2026, 12, 28, 10), amount: 10000, balance: 170000 }, { at: at(2026, 12, 28, 11), amount: 5000, balance: 165000 }, { at: at(2026, 12, 28, 12), amount: 20000, balance: 145000 }]
  const paste = (d: Data, i: number, day = false): Data => {
    const s = all[i], w = d.wallets[1], next = { ...d, txns: [...d.txns, spend('s' + i, s.amount, s.at, { walletId: 'bk' })] }
    const real = balanceBySms(d, w, s.at, { balance: s.balance, until: day ? at(2026, 12, 29, 0) : s.at })
    return real ? { ...next, wallets: [d.wallets[0], { ...w, base: w.base + real.balance - balances(next).get('bk')!, known: real.known }] } : next
  }
  const start = (known?: number): Data => { const d = data(); return { ...d, wallets: [d.wallets[0], { ...d.wallets[1], base: 150000, known }] } }
  const bk = (d: Data) => balances(d).get('bk')
  for (const order of [[0, 1, 2], [2, 1, 0], [2, 0, 1], [1, 2, 0], [0, 2, 1], [1, 0, 2]]) {
    let d = start()
    for (const i of order) { d = paste(d, i); if (d.txns.some((x) => x.id === 's2')) assert.equal(bk(d), 145000, order.join()) }
  }
  // A balance typed in after an old SMS stays.
  assert.equal(bk(paste(start(at(2026, 12, 28, 18)), 0)), 150000)
  // With only a date, it may be from later that day. Then it counts like any other entry.
  assert.equal(bk(paste(paste(start(), 2), 0, true)), 135000)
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

test('a salary that comes early is not shared over the last days before payday', () => {
  const salary = (id: string, when: number): Txn => ({ id, type: 'income', category: 'salary', amount: 3500000, walletId: 'bk', at: when })
  const s = { monthly: 3500000, payday: 5 }, txns = [salary('1', at(2026, 12, 5)), spend('2', 2900000, at(2026, 12, 20)), salary('3', at(2027, 1, 2))]
  const p = planOf(data({ txns }, s), at(2027, 1, 2, 18))
  assert.deepEqual([p.basis, p.extra, p.daysLeft, p.allowance], ['plan', false, 3, 200000])
  // It counts in the next cycle instead, together with what else comes in there.
  const next = planOf(data({ txns: [...txns, { id: '4', type: 'income', category: 'tuition', amount: 500000, walletId: 'bk', at: at(2027, 1, 10) }] }, s), at(2027, 1, 12))
  assert.deepEqual([next.extra, next.income], [true, 4000000])
})

test('pocket money and tuition can come early too; a gift is for now', () => {
  const s = { monthly: 1000000, payday: 1 }, now = at(2026, 12, 30)
  const got = (id: string, category: string, when: number): Txn => ({ id, type: 'income', category, amount: 1000000, walletId: 'bk', at: when }) as Txn
  const plan = (category: string) => { const d = data({ txns: [got('1', category, at(2026, 12, 1)), got('2', category, at(2026, 12, 29))] }, s); d.wallets[1].base = 9000000; return planOf(d, now) }
  for (const c of ['salary', 'pocket', 'tuition']) assert.deepEqual([plan(c).extra, plan(c).allowance], [false, 500000], c)
  assert.deepEqual([plan('gift').extra, plan('gift').allowance], [true, 1000000])
})

test('plan: what a bill cost beyond its usual amount, or a deleted bill, is money spent', () => {
  const now = at(2026, 12, 27), bill = { id: 'b', kind: 'electricity' as const, name: '', amount: 100000, day: 5 }
  const plan = (paid: number, bills = [bill]) => {
    const d = data({ bills, txns: [spend('1', paid, at(2026, 12, 5), { billId: 'b', category: 'bills' })] }, { monthly: 1000000 })
    d.wallets[1].base = 9000000
    return planOf(d, now).allowance
  }
  assert.deepEqual([plan(100000), plan(80000), plan(400000), plan(100000, [])], [180000, 180000, 120000, 180000])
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
  // Pocket money or tuition, a little less than usual: a "yes" would add it twice.
  const other = (id: string, category: 'pocket' | 'tuition', amount: number): Txn => ({ id, type: 'income', category, amount, walletId: 'bk', at: at(2026, 12, 5) })
  assert.equal(salaryDue(data({ txns: [other('a', 'pocket', 2800000)] }, s), at(2026, 12, 6)), false)
  assert.equal(salaryDue(data({ txns: [other('a', 'tuition', 800000)] }, s), at(2026, 12, 6)), true)
  assert.equal(salaryDue(data({ txns: [other('a', 'tuition', 800000), other('b', 'pocket', 800000)] }, s), at(2026, 12, 6)), false)
})

test('dhar nets per person, ignoring case and spaces', () => {
  const [p] = dharBalances([
    { id: '1', type: 'dhar', dir: 'out', person: 'Rafi', amount: 50000, walletId: 'cash', at: 1 },
    { id: '2', type: 'dhar', dir: 'in', person: ' rafi ', amount: 20000, walletId: 'cash', at: 2 },
  ])
  assert.equal(p.net, 30000)
})

test('money: lakh grouping, Bangla digits, poisha', () => {
  const plain = (s: string) => s.replaceAll(THIN, '')
  assert.equal(plain(money(10234500, 'en')), '৳1,02,345')
  assert.equal(plain(money(10234500, 'bn')), '৳১,০২,৩৪৫')
  assert.equal(plain(money(1850, 'en')), '৳18.50')
  assert.equal(plain(money(-5000, 'en')), '−৳50')
  assert.equal(parseAmount('120.5'), 12050)
  assert.equal(typed('1250.', 'en'), '1,250.')
  assert.equal(amountText(12050), '120.50')
})

test('money flow: both sides always add up, and match the other pages', () => {
  const [from, to] = [at(2026, 12, 1, 0), at(2027, 1, 1, 0)]
  const adds = (d: Data) => {
    const f = moneyFlow(d, from, to)
    assert.equal(f.had + f.came + f.borrowed + f.fromAside, f.bills + f.daily + f.lent + f.aside + f.left + f.unlogged)
    for (const v of Object.values(f)) assert.ok(typeof v !== 'number' || v >= 0)
    return f
  }
  const x = (o: object) => ({ id: Math.random().toString(), walletId: 'bk', at: at(2026, 12, 10), ...o }) as Txn
  // Just started: what's in the wallets is where the money came from.
  assert.deepEqual(adds(data({ txns: [spend('a', 2000, at(2026, 12, 28))] })), { had: 1200000, incomes: [], came: 0, borrowed: 0, fromAside: 0, bills: 0, daily: 2000, lent: 0, aside: 0, left: 1198000, unlogged: 0 })
  const busy = [
    x({ type: 'income', category: 'salary', amount: 3500000, at: at(2026, 11, 5) }),
    x({ type: 'income', category: 'tuition', amount: 300000 }),
    x({ type: 'income', category: 'salary', amount: 3000000, fee: 1000 }),
    x({ type: 'income', category: 'tuition', amount: 200000 }),
    x({ type: 'expense', category: 'bills', billId: 'rent', amount: 800000 }),
    x({ type: 'expense', category: 'food', amount: 120000 }),
    x({ type: 'transfer', toWalletId: 'dps', amount: 500000, fee: 1850 }),
    x({ type: 'transfer', toWalletId: 'cash', amount: 300000, fee: 5550 }),
    x({ type: 'dhar', dir: 'out', person: 'Rafi', amount: 150000 }),
    x({ type: 'dhar', dir: 'in', person: 'Nusrat', amount: 50000 }),
  ]
  const f = adds(data({ txns: busy }))
  assert.deepEqual([f.had, f.came, f.bills, f.daily, f.lent, f.aside], [4700000, 3500000, 800000, 128400, 100000, 500000])
  assert.deepEqual(f.incomes, [['salary', 3000000], ['tuition', 500000]])
  const bal = balances(data({ txns: busy }))
  assert.equal(f.left, bal.get('cash')! + bal.get('bk')!)
  // Living off savings and a loan: those become sources.
  const g = adds(data({ txns: [x({ type: 'transfer', walletId: 'dps', toWalletId: 'cash', amount: 700000 }), x({ type: 'dhar', dir: 'in', person: 'Rafi', amount: 90000 }), x({ type: 'expense', category: 'food', walletId: 'dps', amount: 10000 })] }))
  assert.deepEqual([g.fromAside, g.aside, g.borrowed, g.lent], [710000, 0, 90000, 0])
  // A balance corrected downwards: some of it went where no entry says.
  const one = (base: number, amount: number) => adds({ ...data({ txns: [x({ type: 'income', category: 'salary', walletId: 'cash', amount: 1000000 }), spend('e', amount, at(2026, 12, 12))] }), wallets: [{ id: 'cash', kind: 'cash', name: '', base, spendable: true, order: 0 }] })
  assert.deepEqual([one(-200000, 300000).unlogged, one(-200000, 300000).left, one(-200000, 300000).had], [200000, 500000, 0])
  // More spent than there was: it must have been there before, and nothing is left.
  assert.deepEqual([one(0, 1300000).unlogged, one(0, 1300000).left, one(0, 1300000).had], [0, 0, 300000])
})

test('last 7 days: today last, bills left out, compared up to the same hour', () => {
  const now = at(2026, 12, 28, 18)
  const w = lastWeek(data({ txns: [
    spend('a', 1000, now), spend('b', 500, at(2026, 12, 22, 0)), spend('c', 700, at(2026, 12, 21, 17)), spend('d', 900, at(2026, 12, 21, 20)),
    spend('e', 300, at(2026, 12, 15, 0)), spend('f', 5000, at(2026, 12, 14, 23)), spend('g', 800000, at(2026, 12, 25), { billId: 'rent' }),
  ] }), now)
  assert.deepEqual(w.days.map((d) => d.sum), [500, 0, 0, 0, 0, 0, 1000])
  assert.deepEqual([w.total, w.before, w.billed], [1500, [300, 0, 0, 0, 0, 0, 700], true])
  // Nothing to compare with in the first two weeks.
  assert.equal(lastWeek(data({}, { startedAt: at(2026, 12, 20) }), now).before, undefined)
  assert.deepEqual([28, 26, 20].map((d) => lastWeek(data({}, { startedAt: at(2026, 12, d) }), now).used), [1, 3, 7])
  // Started today, with an entry added for three days ago.
  assert.equal(lastWeek(data({ txns: [spend('a', 1000, at(2026, 12, 25))] }, { startedAt: now }), now).used, 4)
})
