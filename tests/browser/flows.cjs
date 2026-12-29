/** Uses the app like a person would, and checks what really got saved. */
const fs = require('fs')
const os = require('os')
const path = require('path')
const assert = require('assert/strict')
const { launch, open, seed, URL0, NOW, SAFARI, NAV } = require('./lib.cjs')
const { version } = require('../../package.json')

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'finora-test-'))
const GOOD = path.join(TMP, 'backup.json')
const DAMAGED = path.join(TMP, 'damaged.json')
const T = (n) => Math.round(n * 100)
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1'
const db = (p) =>
  p.evaluate(
    () =>
      new Promise((res) => {
        const r = indexedDB.open('finora', 1)
        r.onsuccess = async () => {
          const d = r.result,
            o = {}
          for (const s of ['wallets', 'txns', 'bills', 'kv'])
            o[s] = await new Promise((k) => {
              const q = d.transaction(s).objectStore(s).getAll()
              q.onsuccess = () => k(q.result)
            })
          d.close()
          res(o)
        }
      }),
  )
const bal = (d, id) => {
  let v = d.wallets.find((w) => w.id === id).base
  for (const t of d.txns) {
    const f = t.fee || 0
    if (t.walletId === id) v += t.type === 'income' || (t.type === 'dhar' && t.dir === 'in') ? t.amount - f : -(t.amount + f)
    if (t.type === 'transfer' && t.toWalletId === id) v += t.amount
  }
  return v
}
const keys = async (p, t) => {
  for (const c of t) await p.click(`.key:text-is("${c}")`)
}
const nav = (p, name) => p.click(NAV[name])
/** Opening takes 0.7s and closing 0.56s. Very short waits are there to interrupt them, so they stay as written. */
const wait = (p, ms = 350) => p.waitForTimeout(ms <= 100 ? ms : ms + 250)
/** Waits until a card is open and stands still, before anything on it is measured. Safari's engine draws so slowly here that a fixed time isn't enough. */
const opened = (p) => p.waitForFunction(() => { const d = document.querySelector('dialog'); return d && !d.getAnimations().length && !document.querySelector('.lifted') })
const text = async (p, sel) => (await p.innerText(sel)).replace(/[\s\u2009]+/g, ' ').trim()
/** Copies an SMS and pastes it into an Add card that is open. */
const paste = async (p, sms) => {
  await p.evaluate((t) => window.__clip(t), sms)
  await p.click('text=Paste SMS')
  await wait(p)
}
/** When an SMS says it was sent: this many hours ago. */
const sent = (h) => {
  const d = new Date(NOW - h * 3600000), two = (n) => String(n).padStart(2, '0')
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()} ${two(d.getHours())}:${two(d.getMinutes())}`
}
/** The card on Home that slides: which slide it shows, once it stands still. */
const slide = (p, n) =>
  p.waitForFunction((n) => {
    const box = document.querySelector('.slides'), l = [...box.querySelectorAll('.slide')].map((s) => s.getBoundingClientRect().left - box.getBoundingClientRect().left)
    return !box.firstElementChild.getAnimations().length && Math.abs(l[n]) < 1 && document.querySelector('.dots [aria-current="true"]').ariaLabel === ['Last 7 days', 'Left for today', 'Money flow'][n] && !box.scrollLeft
  }, n)
/** A finger. In Chrome these are real touches. Safari's engine can't make any here, so there it only gets the events. */
const finger = async (p) => {
  const cdp = SAFARI ? null : await p.context().newCDPSession(p)
  const send = (type, x, y) => cdp
    ? cdp.send('Input.dispatchTouchEvent', { type: { down: 'touchStart', move: 'touchMove', up: 'touchEnd' }[type], touchPoints: type === 'up' ? [] : [{ x, y }] })
    : p.evaluate(([type, x, y]) => {
        if (type === 'down') window.__under = document.elementFromPoint(x, y)
        window.__under.dispatchEvent(new PointerEvent('pointer' + type, { bubbles: true, cancelable: true, pointerId: 5, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y }))
      }, [type, x, y])
  return {
    send,
    /** More than half of the card, so it moves on however slowly this computer sends it. */
    async swipe([x, y], dx, dy = 0) {
      const steps = 10
      await send('down', x - dx / 2, y - dy / 2)
      for (let i = 1; i <= steps; i++) await send('move', x + dx * (i / steps - 0.5), y + dy * (i / steps - 0.5))
      await send('up', x + dx / 2, y + dy / 2)
    },
  }
}
/** Events with times of their own, for what depends on speed: [type, x, y or deltas, ms since the first one]. */
const timed = (p, list) =>
  p.evaluate((list) => {
    const at = document.querySelector('.slides'), t0 = performance.now()
    for (const [type, x, y, ms] of list) {
      const e = type === 'wheel' ? new WheelEvent(type, { bubbles: true, cancelable: true, deltaX: x, deltaY: y })
        : new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 6, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y })
      Object.defineProperty(e, 'timeStamp', { value: t0 + ms })
      at.dispatchEvent(e)
    }
  }, list)
/** Stops the opening the moment it begins. `__to(ms)` then moves everything in it to that time. */
const freeze = (p) =>
  p.addInitScript(() => {
    new MutationObserver(() => {
      const c = document.documentElement?.classList
      if (window.__to || !c?.contains('landing') || c.contains('held')) return
      window.__to = (t) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = t })
      window.__to(0)
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] })
  })
const tests = {
  async 'type, tap category, saved, survives reload, undo'(b) {
    const p = await open(b, { data: seed() })
    const a = await db(p)
    await nav(p, 'add')
    await wait(p)
    await keys(p, '185')
    await p.click('.cat-b:has-text("Food")')
    await wait(p, 500)
    let d = await db(p)
    assert.equal(d.txns.length, a.txns.length + 1)
    assert.equal(bal(d, 'cash'), bal(a, 'cash') - T(185))
    assert.equal(await p.locator('dialog').count(), 0)
    assert.match(await p.textContent('.toast'), /Food.*185.*Undo/)
    await p.click('.toast button')
    await wait(p)
    assert.equal((await db(p)).txns.length, a.txns.length)
    await nav(p, 'add')
    await wait(p)
    await p.click('.cat-b:has-text("Study")')
    await keys(p, '60')
    await p.click('.key.go')
    await wait(p, 500)
    await p.reload()
    await wait(p, 600)
    assert.match(await p.textContent('.content'), /Study/)
    return p
  },
  async 'what did you spend on: opens Add with that chosen, saves, undoes'(b) {
    const p = await open(b, { data: seed() })
    const a = await db(p)
    assert.deepEqual(await p.locator('.tap').allInnerTexts(), ['Transport', 'Food', 'Cha-nasta', 'Recharge'])
    await p.click('.tap >> nth=1')
    await wait(p, 700)
    assert.equal((await db(p)).txns.length, a.txns.length, 'opening it must not log anything')
    assert.match(await p.textContent('.cat-b[aria-pressed="true"]'), /Food/)
    for (const k of ['8', '0']) await p.click(`.key:text-is("${k}")`)
    await p.click('.key.go')
    await wait(p)
    const d = await db(p), x = d.txns.find((t) => !a.txns.some((o) => o.id === t.id))
    assert.equal(d.txns.length, a.txns.length + 1)
    assert.deepEqual([x.category, x.amount], ['food', 8000])
    await p.click('.toast button')
    await wait(p)
    assert.equal((await db(p)).txns.length, a.txns.length)
    return p
  },
  async 'paste SMS: fill, match balance, block duplicate, undo restores'(b) {
    const p = await open(b, { data: seed(), clip: true })
    const a = await db(p)
    const sms = 'Payment Tk 300.00 to SHOPNO-RM12345 successful. Fee Tk 0.00. Balance Tk 5,000.00. TrxID AB12CD34EF'
    await p.evaluate((t) => window.__clip(t), sms)
    await nav(p, 'add')
    await wait(p)
    await p.click('text=Paste SMS')
    await wait(p)
    assert.match(await p.textContent('.say'), /Filled from bKash/)
    assert.equal(await p.getAttribute('.cat-b:has-text("Bazar")', 'aria-pressed'), 'true')
    // The shop's name is on the Note button, and Save is in view without scrolling, on an iPhone 13 mini too.
    assert.equal(await p.textContent('.chip:has-text("SHOPNO")'), 'SHOPNO')
    for (const [width, height] of [[375, 762], [402, 812], [390, 844]]) {
      await p.setViewportSize({ width, height })
      await wait(p, 200)
      assert.equal(await p.evaluate(() => { const d = document.querySelector('dialog'); return d.scrollHeight - d.clientHeight }), 0, `${width}x${height} scrolls`)
    }

    await p.click('.key.go')
    await wait(p, 500)
    let d = await db(p)
    assert.equal(bal(d, 'bkash'), T(5000))
    assert.match(await p.textContent('.toast'), /matches the SMS/)
    await nav(p, 'add')
    await wait(p)
    await p.click('text=Paste SMS')
    await wait(p)
    assert.match(await p.textContent('.say'), /already added/)
    await p.goBack()
    await wait(p, 400)
    await p.evaluate(() =>
      window.__clip('Cash Out Tk 1,000.00 to 01712000099 successful. Fee Tk 18.50. Balance Tk 3,981.50. TrxID ST34UV56WX'),
    )
    await nav(p, 'add')
    await wait(p)
    await p.click('text=Paste SMS')
    await wait(p)
    await p.click('.key.go')
    await wait(p, 500)
    const e = await db(p)
    assert.equal(bal(e, 'cash'), bal(d, 'cash') + T(1000))
    assert.equal(bal(e, 'bkash'), T(3981.5))
    await p.click('.toast button')
    await wait(p)
    d = await db(p)
    assert.equal(bal(d, 'bkash'), T(5000))
    return p
  },
  async 'SMS for a new wallet: cancel leaves nothing, save creates it right'(b) {
    const p = await open(b, { data: seed(), clip: true })
    const a = await db(p)
    await p.evaluate(() => window.__clip('upay: Payment Tk 200.00 to KFC successful. Balance Tk 750.00. TrxID UP12CD34EF'))
    await nav(p, 'add')
    await wait(p)
    await p.click('text=Paste SMS')
    await wait(p)
    await p.click('.sheet-head .round')
    await wait(p)
    assert.equal((await db(p)).wallets.length, a.wallets.length)
    await nav(p, 'add')
    await wait(p)
    await p.click('text=Paste SMS')
    await wait(p)
    await p.click('.key.go')
    await wait(p, 500)
    const d = await db(p)
    const w = d.wallets.find((x) => x.kind === 'upay')
    assert.ok(w)
    assert.equal(bal(d, w.id), T(750))
    await p.click('.toast button')
    await wait(p)
    assert.equal((await db(p)).wallets.length, a.wallets.length)
    await p.evaluate(() => window.__clip('hello bhai kal dekha hobe'))
    await nav(p, 'add')
    await wait(p)
    await p.click('text=Paste SMS')
    await wait(p)
    assert.match(await p.textContent('.say'), /Couldn't read/)
    assert.ok(await p.isVisible('textarea'))
    return p
  },
  async 'SMS newest first, an old one, and one without an ID twice: the balance stays the real one'(b) {
    const s = seed()
    s.txns = s.txns.filter((t) => t.walletId !== 'bkash' && t.toWalletId !== 'bkash')
    const p = await open(b, { data: s, clip: true })
    const add = async (sms) => { await nav(p, 'add'); await wait(p); await paste(p, sms); await p.click('.key.go'); await wait(p, 500); return db(p) }
    const pay = (amount, balance, id, hours) => `Payment Tk ${amount} to SHOPNO successful. Fee Tk 0.00. Balance Tk ${balance}. TrxID ${id} at ${sent(hours)}`
    assert.equal(bal(await add(pay('200.00', '1,500.00', 'AAAA1111', 3)), 'bkash'), T(1500))
    // Older ones are counted in that already.
    assert.equal(bal(await add(pay('100.00', '1,700.00', 'BBBB2222', 6)), 'bkash'), T(1500))
    // A balance typed in is not undone by an SMS of last week.
    await nav(p, 'wallets')
    await wait(p)
    await p.click('.w-row:has-text("bKash")')
    await wait(p)
    await p.click('.w-big')
    for (let i = 0; i < 4; i++) await p.click('.key[aria-label="Backspace"]')
    await keys(p, '1200')
    await p.click('.key.go')
    await wait(p, 500)
    const d = await add(pay('50.00', '9,000.00', 'CCCC3333', 170))
    assert.equal(bal(d, 'bkash'), T(1200))
    assert.equal(d.txns.filter((t) => t.walletId === 'bkash').length, 3)
    // Many banks put no ID in theirs.
    const bank = 'AC 101***111 is debited with BDT 2,000.00 NPSB Fund Transfer to 1234****5678. Balance is BDT 4,000.00'
    assert.equal(bal(await add(bank), 'bank'), T(4000))
    await nav(p, 'add')
    await wait(p)
    await paste(p, bank)
    assert.match(await p.textContent('.say'), /already added/)
    return p
  },
  async 'pasting with the charge open: the keys change the amount again'(b) {
    const p = await open(b, { data: seed(), clip: true })
    await nav(p, 'add')
    await wait(p)
    await p.click('button:text-is("Move")')
    await p.click('.chip:has-text("Charge")')
    await paste(p, 'Payment Tk 150.00 to SHOPNO successful. Balance Tk 900.00. TrxID DDDD4444')
    await p.click('.key[aria-label="Backspace"]')
    await p.click('.key.go')
    await wait(p, 500)
    const x = (await db(p)).txns.find((t) => t.trx === 'DDDD4444')
    assert.deepEqual([x.amount, x.fee], [T(15), undefined])
    // Cleared, the charge stays in sight for as long as the keys change it.
    await nav(p, 'add')
    await wait(p)
    await paste(p, 'Cash Out Tk 1,000.00 to 01700000000 successful. Fee Tk 9.00. Balance Tk 500.00. TrxID EEEE5555')
    await p.click('button:text-is("Spent")')
    await p.click('.chip:has-text("Charge")')
    for (let i = 0; i < 4; i++) await p.click('.key[aria-label="Backspace"]')
    assert.match(await text(p, '.chip[aria-pressed=true]'), /Charge ৳ 0/)
    await p.click('.amt')
    assert.equal(await p.locator('.chip:has-text("Charge")').count(), 0)
    return p
  },
  async 'typing a date by hand: the entry lands on that day'(b) {
    const p = await open(b, { data: seed(), w: 1280, h: 860, touch: false })
    // Only Chrome has a box here that takes a date in parts. The year comes last in it.
    if (SAFARI) return p
    await nav(p, 'add')
    await wait(p)
    const box = p.locator('.chip.date input')
    await box.focus()
    for (const k of ['ArrowRight', 'ArrowRight', ...String(new Date(NOW).getFullYear() - 1)]) await p.keyboard.press(k)
    await keys(p, '77')
    await p.click('.cat-b:has-text("Food")')
    await wait(p, 500)
    const at = new Date((await db(p)).txns.find((t) => t.amount === T(77)).at), now = new Date(NOW)
    assert.equal(at.getFullYear(), now.getFullYear() - 1)
    assert.equal(at.getMonth(), now.getMonth())
    return p
  },
  async 'two windows: what one saves, the other shows and builds on'(b) {
    const p = await open(b, { data: seed() })
    const q = await p.context().newPage(), errs = []
    q.on('pageerror', (e) => errs.push(e.message))
    await q.goto(URL0)
    await q.waitForSelector('#launch', { state: 'detached' })
    await nav(q, 'wallets')
    await wait(q, 600)
    const a = await db(p)
    await nav(p, 'add')
    await wait(p)
    await keys(p, '500')
    await p.click('.cat-b:has-text("Food")')
    await wait(p, 500)
    assert.match((await text(q, '.w-row >> nth=0')).replace(/\D/g, ''), new RegExp('^' + (bal(a, 'cash') - T(500)) / 100))
    // It now corrects that balance. It used to put the 500 back.
    await q.click('.w-row >> nth=0')
    await wait(q)
    await q.click('.w-big')
    for (let i = 0; i < 8; i++) await q.click('.key[aria-label="Backspace"]')
    await keys(q, '1000')
    await q.click('.key.go')
    await wait(q, 500)
    assert.equal(bal(await db(p), 'cash'), T(1000))
    // Many at once from both sides: none goes missing.
    await Promise.all([p, q].map((x, i) => x.evaluate(async (i) => {
      for (let n = 0; n < 6; n++) {
        document.querySelector('[aria-label="' + (n % 2 ? 'Show' : 'Hide') + ' amounts"], .nav > .nav-b:nth-child(2)').click()
        await new Promise((k) => setTimeout(k, 40 + i * 17))
      }
    }, i)))
    await wait(p, 700)
    assert.equal(await text(p, '.pin'), await text(q, '.pin'))
    p.errs.push(...errs)
    return p
  },
  async 'the phone drops the database: the entry is saved all the same'(b) {
    const p = await open(b, { data: seed() })
    // What iPhones do to an app that was in the background for a while.
    await p.evaluate(() => {
      const real = IDBDatabase.prototype.transaction
      let calls = 0
      IDBDatabase.prototype.transaction = function (...a) {
        if (calls++) return real.apply(this, a)
        this.close()
        throw new DOMException('Connection to Indexed Database server lost', 'InvalidStateError')
      }
    })
    await nav(p, 'add')
    await wait(p)
    await keys(p, '77')
    await p.click('.cat-b:has-text("Food")')
    await wait(p, 500)
    assert.match(await text(p, '.toast'), /Food ৳ 77 saved/)
    assert.ok((await db(p)).txns.some((t) => t.amount === T(77)))
    return p
  },
  async 'midnight passes while it is open: a new day'(b) {
    const p = await open(b, { data: seed() })
    await nav(p, 'add')
    await wait(p)
    await keys(p, '321')
    await p.click('.cat-b:has-text("Food")')
    await wait(p, 500)
    const was = await text(p, '.head p')
    assert.equal(await p.locator('.row:has-text("321")').count(), 1)
    await p.evaluate(() => window.__later(7 * 3600000))
    await wait(p)
    assert.notEqual(await text(p, '.head p'), was)
    assert.match(await text(p, '.slide >> nth=1'), /Spent ৳ 0/)
    assert.equal(await p.locator('.row:has-text("321")').count(), 0)
    assert.match(await text(p, '.content'), /Nothing logged today/)
    return p
  },
  async 'a used-up budget, a first day, a corrected balance and a look far back: the numbers make sense'(b) {
    const errs = [], look = async (d) => { const p = await open(b, { data: d }); errs.push(p.errs); return p }
    const early = (d) => d.txns.filter((t) => t.type === 'expense' && new Date(t.at).getDate() !== new Date(NOW).getDate() && t.at < NOW)
    // More spent than the plan allows, with money still there.
    const used = seed({ monthly: T(100), saving: 0 })
    used.txns = early(used)
    used.wallets[0].base += T(90000)
    used.bills = []
    let p = await look(used)
    assert.match(await text(p, '.slide >> nth=1'), /৳ 0 a day/)
    await p.context().close()
    // Nothing anywhere: then it asks.
    const none = seed()
    none.txns = none.bills = []
    none.wallets.forEach((w) => { w.base = 0 })
    p = await look(none)
    assert.match(await text(p, '.slide >> nth=1'), /Add your balances/)
    await p.context().close()
    // The first day: Home and Month agree on the average. And a balance corrected from 7,000 to 5,000.
    const first = seed({ startedAt: NOW - 3600000 })
    first.bills = []
    first.wallets = [{ ...first.wallets[0], base: T(-2000) }]
    first.txns = [{ id: 'i', type: 'income', category: 'salary', amount: T(10000), walletId: 'cash', at: NOW - 2000 }, { id: 'e', type: 'expense', category: 'food', amount: T(3000), walletId: 'cash', at: NOW - 1000 }]
    p = await look(first)
    assert.match(await text(p, '.slide >> nth=0'), /৳ 3,000 a day on average/)
    assert.match(await text(p, '.stream'), /10,000 Salary.*Spending ৳ 3,000.*Not logged ৳ 2,000.*Left now ৳ 5,000/)
    await nav(p, 'month')
    await wait(p, 600)
    assert.match(await text(p, '.chart-read'), /৳ 3,000 a day on average/)
    // Seven months back, the six months go that far too.
    for (let i = 0; i < 7; i++) await p.click('[aria-label="Previous month"]')
    await p.click('text=6 months')
    await wait(p)
    assert.match(await p.locator('.graph button:has(.on)').getAttribute('aria-label'), new RegExp('^' + (await text(p, '.head h1')) + '\\.'))
    p.errs = errs.flat()
    return p
  },
  async 'move money with charge; edit; delete'(b) {
    const p = await open(b, { data: seed() })
    const a = await db(p)
    await nav(p, 'wallets')
    await wait(p)
    // Both buttons are at the top, side by side. There are none at the bottom.
    const [move, add] = await Promise.all(['Move money', 'Add wallet'].map((n) => p.locator(`.head [aria-label="${n}"]`).boundingBox()))
    assert.ok(move.x + move.width < add.x && Math.abs(move.y + move.height / 2 - add.y - add.height / 2) < 1 && move.height >= 40)
    assert.equal(await p.locator('.content .btns, .content [data-flow] ~ .pill').count(), 0)
    await p.click('[aria-label="Move money"]')
    await wait(p)
    await p.click('.w-pick >> nth=0 >> .w-dot[aria-label="bKash"]')
    await keys(p, '500')
    await p.click('.chip:has-text("Charge")')
    await keys(p, '9.25')
    await p.click('.key.go')
    await wait(p, 500)
    let d = await db(p)
    assert.equal(bal(d, 'bkash'), bal(a, 'bkash') - T(509.25))
    assert.equal(bal(d, 'cash'), bal(a, 'cash') + T(500))
    await nav(p, 'home')
    await wait(p)
    await p.click('.row:has-text("Transport") >> nth=0')
    await wait(p)
    assert.match(await p.textContent('.amt'), /60/)
    await p.click('.key[aria-label="Backspace"]')
    await p.click('.key.go')
    await wait(p, 500)
    assert.equal((await db(p)).txns.find((t) => t.id === 's1').amount, T(6))
    await p.click('.row:has-text("Transport") >> nth=0')
    await wait(p)
    await p.click('.chip:has-text("Delete")')
    await wait(p, 500)
    assert.ok(!(await db(p)).txns.some((t) => t.id === 's1'))
    return p
  },
  async 'the bar on Wallets and Dhar: each part as long as its share, under its own amount, and it moves with the money'(b) {
    const p = await open(b, { data: seed() })
    /** How long the parts are, out of 1, and how far each amount is from its own end of the bar. */
    const bar = () =>
      p.evaluate(() => {
        const box = document.querySelector('.bar').getBoundingClientRect()
        const [l, r] = [...document.querySelectorAll('.split .sums b')].map((x) => {
          const words = document.createRange()
          words.selectNodeContents(x)
          return words.getBoundingClientRect()
        })
        const parts = [...document.querySelectorAll('.bar i')]
        return { parts: parts.map((x) => x.getBoundingClientRect().width / box.width), gold: parts.map((x) => x.classList.contains('gold')), ends: [l.left - box.left, box.right - r.right] }
      })
    const near = (a, b) => assert.ok(Math.abs(a - b) < 0.012, `${a} instead of ${b}`)
    await nav(p, 'wallets')
    await wait(p, 1300)
    const d = await db(p), aside = bal(d, 'savings'), all = d.wallets.reduce((n, w) => n + bal(d, w.id), 0)
    let now = await bar()
    near(now.parts[0], 1 - aside / all)
    near(now.parts[1], aside / all)
    assert.ok(now.ends.every((x) => Math.abs(x) < 2), `the amounts are ${now.ends} away from their ends`)
    // 5,000 goes to Savings, and the bar follows.
    await p.click('[aria-label="Move money"]')
    await wait(p)
    await p.click('.w-pick >> nth=0 >> .w-dot[aria-label="BRAC Bank"]')
    await p.click('.w-pick >> nth=1 >> .w-dot[aria-label="Savings"]')
    await keys(p, '5000')
    await p.click('.key.go')
    await wait(p, 900)
    now = await bar()
    near(now.parts[1], (aside + T(5000)) / all)
    assert.deepEqual(now.gold, [false, true])
    // On Dhar the gold is what comes back.
    await nav(p, 'dhar')
    await wait(p, 1300)
    now = await bar()
    near(now.parts[0], 2000 / 2800)
    assert.deepEqual(now.gold, [true, false])
    return p
  },
  async 'dhar: give to new person, settle, undo'(b) {
    const s = seed()
    s.txns = s.txns.filter((t) => t.type !== 'dhar')
    const p = await open(b, { data: s })
    const a = await db(p)
    await nav(p, 'dhar')
    await wait(p)
    await p.click('text=I gave')
    await wait(p)
    await keys(p, '700')
    await p.fill('.field', 'Sadia')
    await p.press('.field', 'Enter')
    await wait(p, 500)
    assert.match(await p.textContent('.content'), /Sadia.*owes you/)
    await p.click('.row:has-text("Sadia")')
    await wait(p)
    await p.click('text=Paid back')
    await wait(p, 500)
    const d = await db(p)
    assert.equal(bal(d, 'cash'), bal(a, 'cash'))
    assert.match(await p.textContent('.content'), /Settled/)
    await p.click('.toast button')
    await wait(p)
    assert.equal(bal(await db(p), 'cash'), bal(a, 'cash') - T(700))
    assert.match(await p.textContent('.content'), /Sadia.*owes you/)
    return p
  },
  async 'dhar: a name from Contacts can be seen before it is saved'(b) {
    const p = await open(b, { data: seed() })
    await p.evaluate(() => Object.defineProperty(navigator, 'contacts', { value: { select: async () => [{ name: ['Karim'] }] } }))
    await nav(p, 'dhar')
    await wait(p)
    await p.click('text=I gave')
    await wait(p)
    await p.click('.chip:has-text("Contacts")')
    await wait(p)
    assert.equal(await p.inputValue('dialog .field'), 'Karim')
    await keys(p, '50')
    await p.click('.key.go')
    await wait(p, 500)
    assert.match(await p.textContent('.content'), /Karim.*owes you/)
    return p
  },
  async 'bill: add, asked when due, paid once'(b) {
    const s = seed()
    s.bills = []
    s.txns = s.txns.filter((t) => !t.billId)
    const p = await open(b, { data: s })
    await nav(p, 'month')
    await wait(p)
    await p.click('text=Add a bill')
    await wait(p)
    await p.click('.chip:has-text("Electricity")')
    await keys(p, '900')
    await p.click(`.days button:text-is("${new Date(NOW).getDate()}")`)
    await p.click('.key.go')
    await wait(p, 500)
    await nav(p, 'home')
    await wait(p)
    assert.match(await p.textContent('.ask'), /Electricity is due today/)
    await p.click('text=Paid it')
    await wait(p)
    assert.match(await p.textContent('.amt'), /900/)
    await p.click('.w-dot[aria-label="BRAC Bank"]')
    await p.click('.key.go')
    await wait(p, 500)
    assert.equal(await p.locator('.ask').count(), 0)
    assert.equal((await db(p)).txns.find((t) => t.billId).walletId, 'bank')
    assert.equal((await db(p)).txns.filter((t) => t.billId).length, 1)
    return p
  },
  async 'two bills due: a double tap on "Paid it" pays only the first'(b) {
    const s = seed()
    s.settings.monthly = 0
    s.bills = ['rent', 'wifi'].map((kind) => ({ id: kind, kind, name: '', amount: T(800), day: new Date(NOW).getDate() }))
    // Paid from the bank before, so it isn't asked again.
    s.txns = [
      ...s.txns.filter((t) => !t.billId),
      ...s.bills.map((x) => ({ id: 'old ' + x.id, type: 'expense', category: 'bills', billId: x.id, amount: x.amount, walletId: 'bank', at: NOW - 40 * 86400000 })),
    ]
    const p = await open(b, { data: s })
    const paid = async () => (await db(p)).txns.filter((t) => t.billId).length - 2
    const { x, y, width, height } = await p.locator('.ask .pill.dark').boundingBox()
    for (const ms of [150, 700]) {
      await p.mouse.click(x + width / 2, y + height / 2)
      await p.waitForTimeout(ms)
    }
    assert.equal(await paid(), 1)
    assert.match(await p.textContent('.ask'), /WiFi is due today/)
    await p.click('text=Paid it')
    await wait(p)
    assert.equal(await paid(), 2)
    return p
  },
  async 'without wallets: Add and Dhar say so, and lead to a new one'(b) {
    const s = seed()
    s.wallets = []
    const p = await open(b, { data: s })
    const add = '.sheet .empty .pill'
    await nav(p, 'add')
    await wait(p)
    assert.match(await p.textContent('.sheet .empty'), /No wallets yet/)
    await p.keyboard.press('Escape')
    await wait(p, 500)
    await nav(p, 'dhar')
    await wait(p)
    await p.click('.row:has-text("Rafi")')
    await wait(p)
    await p.click('text=Paid back')
    await wait(p, 500)
    assert.match(await p.textContent('.sheet'), /Add wallet/)
    await p.keyboard.press('Escape')
    await wait(p, 500)
    await p.click('text=I gave')
    await wait(p)
    assert.match(await p.textContent('.sheet .empty'), /No wallets yet/)
    await p.click(add)
    await wait(p, 500)
    await p.click('.sheet .k-cash')
    await wait(p)
    await keys(p, '500')
    await p.click('.key.go')
    await wait(p, 500)
    assert.equal((await db(p)).wallets.length, 1)
    return p
  },
  async 'backup, wipe, restore; damaged file refused'(b) {
    const p = await open(b, { data: seed(), touch: false })
    const a = await db(p)
    await p.click('[aria-label="Settings"]')
    await wait(p)
    assert.match(await p.textContent('.about'), new RegExp(`^Finora ${version}.+Owned by Saad Ferozee$`))
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('.set-row:has-text("Back up") button')])
    await dl.saveAs(GOOD)
    const j = JSON.parse(fs.readFileSync(GOOD, 'utf8'))
    j.txns[3].amount = 'lots'
    fs.writeFileSync(DAMAGED, JSON.stringify(j))
    await p.setInputFiles('input[type=file]', DAMAGED)
    await wait(p)
    assert.match(await p.textContent('.say'), /isn't a Finora backup/)
    assert.equal((await db(p)).txns.length, a.txns.length)
    await p.click('text=Delete everything')
    await p.click('text=Tap again')
    await wait(p, 600)
    assert.equal((await db(p)).txns.length, 0)
    assert.ok(await p.isVisible('.brand .mark'))
    await p.click('button:text-is("English")')
    await wait(p)
    await p.click('text=Continue')
    await wait(p)
    await p.click('.key.go')
    await p.click('.key.go')
    await wait(p)
    await p.click('text=Skip')
    await wait(p, 500)
    await p.click('[aria-label="Settings"]')
    await wait(p)
    await p.setInputFiles('input[type=file]', GOOD)
    await wait(p)
    await p.click('button:text-is("Replace")')
    await wait(p, 600)
    const d = await db(p)
    assert.equal(d.txns.length, a.txns.length)
    assert.equal(bal(d, 'bank'), bal(a, 'bank'))
    return p
  },
  async 'offline reload works, nothing leaves the site'(b) {
    const p = await open(b, { data: seed() })
    const out = []
    p.on('request', (r) => {
      if (!r.url().startsWith(URL0) && !/^(data|blob):/.test(r.url())) out.push(r.url())
    })
    await p.evaluate(() => navigator.serviceWorker.ready)
    await wait(p, 800)
    await p.reload()
    await wait(p)
    await p.context().setOffline(true)
    await p.reload()
    await p.waitForSelector('.nav')
    assert.match(await p.textContent('h1'), /Today/)
    await nav(p, 'add')
    await wait(p)
    assert.ok(await p.isVisible('.keypad'))
    assert.ok(await p.evaluate(() => document.fonts.load('16px "Instrument Sans Variable"').then((f) => f.length > 0)))
    assert.deepEqual(out, [])
    return p
  },
  async 'share target and shortcut open Add; back closes it'(b) {
    const p = await open(b, { data: seed() })
    await p.goto(URL0 + '?text=' + encodeURIComponent('Payment Tk 90.00 to Pathao Food successful. TrxID ZZ12CD34EF'))
    await p.waitForFunction(() => /90/.test(document.querySelector('.amt')?.textContent ?? ''))
    await wait(p, 700)
    // The Android app's Back button relies on this marker.
    assert.equal(await p.evaluate(() => history.state?.sheet), true)
    await p.goBack()
    await p.waitForSelector('dialog', { state: 'detached' })
    assert.ok(await p.isVisible('.nav'))
    await p.goto(URL0 + '?do=add')
    await p.waitForSelector('.keypad')
    await wait(p, 500)
    await p.keyboard.type('75')
    assert.match(await p.textContent('.amt'), /75/)
    await p.keyboard.press('Escape')
    await p.waitForSelector('dialog', { state: 'detached' })
    return p
  },
  async 'salary question: not yet snoozes it, yes adds it'(b) {
    const s = seed()
    s.txns = s.txns.filter((t) => t.category !== 'salary')
    s.settings.payday = Math.max(1, new Date(NOW).getDate() - 2)
    const p = await open(b, { data: s })
    assert.match(await p.textContent('.ask'), /35,000 arrive/)
    await p.click('text=Not yet')
    await wait(p)
    assert.equal(await p.locator('.ask:has-text("arrive")').count(), 0)
    const again = await open(b, { data: s })
    const a = await db(again)
    await again.click('text=Yes, add it')
    await wait(again)
    const d = await db(again)
    assert.equal(bal(d, 'bank'), bal(a, 'bank') + T(35000))
    assert.equal(d.txns.filter((t) => t.category === 'salary').length, 1)
    assert.equal(await again.locator('.ask:has-text("arrive")').count(), 0)
    p.errs.push(...again.errs)
    await again.context().close()
    return p
  },
  async 'home card: Left for today is first, and swipes go round and round both ways'(b) {
    const p = await open(b, { data: seed(), w: 375, h: 762, screen: { width: 375, height: 812 }, ua: IPHONE }), f = await finger(p)
    await slide(p, 1)
    const box = await p.locator('.slides').boundingBox(), mid = [box.x + box.width / 2, box.y + 120]
    // To the right of it is Money flow, to the left are the last 7 days, and after those it begins again.
    for (const [dx, n] of [[-220, 2], [-220, 0], [-220, 1], [-220, 2], [220, 1], [220, 0], [220, 2], [220, 1]]) {
      await f.swipe(mid, dx)
      await slide(p, n)
    }
    // A short one counts if it is quick, and goes back if it is slow. Two quick ones are two slides.
    const flick = (dx, ms, from = 0) => [['pointerdown', 180, 300, from], ...[1, 2, 3, 4, 5].map((i) => ['pointermove', 180 + (dx * i) / 5, 300, from + (ms * i) / 5]), ['pointerup', 180 + dx, 300, from + ms + 5]]
    await timed(p, flick(-60, 90))
    await slide(p, 2)
    await timed(p, flick(-60, 900))
    await slide(p, 2)
    await timed(p, [...flick(-60, 90), ...flick(-60, 90, 180)])
    await slide(p, 1)
    await timed(p, [...flick(-60, 90), ...flick(60, 90, 180)])
    await slide(p, 1)
    await f.swipe(mid, 220)
    await slide(p, 0)
    assert.equal(await p.locator('dialog').count(), 0, 'a swipe is not a tap')
    if (!SAFARI) {
      const top = () => p.evaluate(() => document.querySelector('.scroller').scrollTop)
      await f.swipe(mid, 20, -160)
      await wait(p)
      assert.ok((await top()) > 60, 'up and down is for the page')
      await slide(p, 0)
      await p.evaluate(() => document.querySelector('.scroller').scrollTo(0, 0))
    }
    // The next start begins with Left for today again, and so does coming back from another page.
    await p.reload()
    await p.waitForSelector('#launch', { state: 'detached' })
    await slide(p, 1)
    await f.swipe(mid, 220)
    await slide(p, 0)
    await nav(p, 'wallets')
    await wait(p)
    await nav(p, 'home')
    await wait(p)
    await slide(p, 1)
    return p
  },
  async 'home card: one swipe on a touchpad is one slide, however long it runs out'(b) {
    const p = await open(b, { data: seed(), w: 1280, h: 800, touch: false })
    const push = (dir, from = 0) => [3, 12, 28, 34, 30, 26, 21, 17, 13, 10, 8, 6, 5, 4, 3, 2, 2, 1, 1, 1].map((d, i) => ['wheel', d * dir, 0, from + i * 16])
    for (const [dir, n] of [[1, 2], [1, 0], [1, 1], [-1, 0], [-1, 2]]) {
      await timed(p, push(dir))
      await slide(p, n)
    }
    // The second one comes before the first has run out.
    await timed(p, [...push(1).slice(0, 16), ...push(1, 400)])
    await slide(p, 1)
    // Up and down is for the page.
    await timed(p, [['wheel', 2, 60, 0], ['wheel', 3, 80, 16]])
    await slide(p, 1)
    return p
  },
  async 'chart: slide along it to see any day; it goes back by itself, and never holds the page'(b) {
    const s = seed()
    s.txns.push({ id: 'in', type: 'income', category: 'tuition', amount: T(6000), walletId: 'bkash', at: NOW - 3600000 })
    const month = async (p) => { await nav(p, 'month'); await p.waitForSelector('.still-page', { state: 'detached' }); await wait(p) }
    const says = (p, what) => p.waitForFunction((t) => new RegExp(t).test(document.querySelector('.chart-read').innerText.replace(/\s+/g, ' ')), what)
    let p = await open(b, { data: s })
    const f = await finger(p), n = new Date(NOW).getDate(), read = () => text(p, '.chart-read'), day = () => p.locator('.graph').getAttribute('aria-valuenow').then(Number)
    await month(p)
    const g = await p.locator('.graph').boundingBox(), x = (d) => g.x + (d / n) * g.width, y = g.y + g.height / 2, calm = await read()
    assert.match(calm, /^৳ [\d,]+ a day (bills left out|on average)$/)
    assert.equal(await day(), n)
    // It adds up to what the month has, whatever day it is.
    const d = await db(p), first = new Date(new Date(NOW).setDate(1)).setHours(0, 0, 0, 0), sum = (l) => Math.round(l.reduce((a, t) => a + t.amount + (t.fee ?? 0), 0) / 100)
    const spent = d.txns.filter((t) => t.at >= first && t.type === 'expense'), fees = d.txns.filter((t) => t.at >= first && t.type !== 'expense' && t.fee).reduce((a, t) => a + t.fee, 0) / 100
    const shown = (await text(p, '.sums')).replace(/,/g, '').match(/Spent ৳ (\d+) Got ৳ (\d+)/).slice(1).map(Number)
    assert.ok(Math.abs(shown[0] - sum(spent) - fees) <= 1, `${shown[0]} is not ${sum(spent) + fees}`)
    assert.equal(shown[1], sum(d.txns.filter((t) => t.at >= first && t.type === 'income')))
    // Resting shows a day, sliding shows others. It stays for a while afterwards.
    const to = Math.max(1, n - 3)
    await f.send('down', x(n) - 2, y)
    await says(p, 'Spent today')
    for (let i = 1; i <= 12; i++) await f.send('move', x(n) - 2 - ((x(n) - x(to)) * i) / 12, y)
    await says(p, n > 1 ? `Spent on ${to} ` : 'Spent today')
    assert.equal(await day(), to)
    await f.send('up', x(to), y)
    await p.waitForTimeout(1200)
    assert.equal(await day(), to)
    await says(p, 'a day')
    if (!SAFARI) {
      await f.swipe([x(n) - 20, y], 6, -170)
      await wait(p, 500)
      assert.ok((await p.evaluate(() => document.querySelector('.scroller').scrollTop)) > 60, 'the page scrolls from here too')
      assert.equal(await read(), calm)
    }
    const errs = p.errs
    await p.context().close()
    // A mouse shows the day under it. The arrow keys work too, and six months open the month that is clicked.
    p = await open(b, { data: s, w: 1280, h: 800, touch: false })
    await month(p)
    const c = await p.locator('.graph').boundingBox()
    await p.mouse.move(c.x + c.width / n, c.y + 40)
    assert.equal(await day(), 1)
    await p.mouse.move(c.x - 100, c.y - 200)
    assert.equal(await read(), calm)
    await p.focus('.graph')
    await p.keyboard.press('ArrowLeft')
    assert.equal(await day(), Math.max(1, n - 1))
    await p.keyboard.press('Tab')
    assert.equal(await read(), calm)
    await p.click('text=6 months')
    await wait(p)
    await p.click('.graph button >> nth=4')
    await wait(p)
    assert.equal(await text(p, '.head h1'), new Date(new Date(NOW).getFullYear(), new Date(NOW).getMonth() - 1, 1).toLocaleString('en-GB', { month: 'long' }))
    assert.equal(await p.locator('.graph[role="slider"]').count(), 1)
    p.errs.push(...errs)
    return p
  },
  async 'home card: dots, mouse and keys go round too; a drag is never a tap; sums match the Month page'(b) {
    const s = seed()
    // Money in and a bill today, or there would be none yet on the first of a month.
    s.txns.push(
      { id: 'in', type: 'income', category: 'tuition', amount: T(6000), walletId: 'bkash', at: NOW - 3600000 },
      { id: 'bill', type: 'expense', category: 'bills', billId: 'b2', amount: T(800), walletId: 'bank', at: NOW - 3600000 },
    )
    const p = await open(b, { touch: false, data: s })
    const is = (n) => slide(p, n)
    await is(1)
    const box = await p.locator('.hero-glass').boundingBox(), x = box.x + box.width / 2, y = box.y + 90
    // The long ones are more than half of the card, so they move on at any speed.
    const drag = async (dx, hold = 0) => {
      await p.mouse.move(x - dx / 2, y)
      await p.mouse.down()
      await p.mouse.move(x + dx / 2, y, { steps: 8 })
      await p.waitForTimeout(hold)
      await p.mouse.up()
    }
    for (const [dx, n] of [[-260, 2], [-260, 0], [260, 2], [260, 1]]) {
      await drag(dx)
      await is(n)
    }
    await drag(25, 200)
    await is(1)
    assert.equal(await p.locator('dialog').count(), 0)
    await p.click('.dots button:nth-child(1)')
    await is(0)
    await p.focus('.slide[tabindex="0"]')
    await p.keyboard.press('ArrowRight')
    await is(1)
    await p.keyboard.press('ArrowLeft')
    await p.keyboard.press('ArrowLeft')
    await is(2)
    assert.equal(await p.evaluate(() => document.activeElement === document.querySelector('.slide:nth-child(3)')), true)
    const flow = await p.locator('.stream').innerText()
    const n = (re, text) => Number(re.exec(text.replace(/[\s,]+/g, ' ').replace(/(\d) (?=\d)/g, '$1'))[1])
    const spent = n(/Bills ৳ ?(\d+)/, flow) + n(/Spending ৳ ?(\d+)/, flow)
    // Every kind of money that came in has a block of its own, and none of them share a place.
    const blocks = await p.locator('.stream-in > span').evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return { name: e.lastChild.textContent, v: Number(e.firstChild.textContent.replace(/\D/g, '')), top: r.top, bottom: r.bottom } }))
    assert.ok(blocks.length > 1, flow)
    blocks.forEach((x, i) => assert.ok(!i || x.top > blocks[i - 1].bottom, x.name + ' touches the one above'))
    const got = blocks.filter((x) => !['From before', 'Borrowed', 'From savings'].includes(x.name)).reduce((a, x) => a + x.v, 0)
    const out = await p.locator('.stream-to b').evaluateAll((l) => l.reduce((a, e) => a + Number(e.textContent.replace(/\D/g, '')), 0))
    assert.ok(Math.abs(blocks.reduce((a, x) => a + x.v, 0) - out) <= 4, flow)
    // A tap still opens it, and the page grows out of the slide that was showing.
    await p.click('.slide:nth-child(3)')
    assert.ok((await p.locator('.still-page .slide:nth-child(3)').evaluate((e) => Math.abs(e.getBoundingClientRect().left - e.closest('.hero-glass').getBoundingClientRect().left))) < 4)
    await wait(p, 900)
    const month = await p.locator('.sums').innerText()
    assert.ok(Math.abs(spent - n(/Spent ৳ ?(\d+)/, month)) <= 1, flow + month)
    assert.ok(Math.abs(got - n(/Got ৳ ?(\d+)/, month)) <= 1, flow + month)
    await nav(p, 'home')
    await wait(p, 900)
    await is(1)
    return p
  },
  async 'Home: the card stays in place and fills the space down to the nav; the rest scrolls under it'(b) {
    const d = seed()
    for (let i = 0; i < 6; i++) d.txns.push({ id: 'more' + i, type: 'expense', category: 'food', amount: 5000 + i, walletId: 'cash', at: NOW - 1000 })
    const p = await open(b, { data: d })
    const look = (q = '.scroller .hero-glass') => p.evaluate((q) => {
      const c = document.querySelector(q).getBoundingClientRect(), nav = document.querySelector('.nav').getBoundingClientRect()
      return { top: c.top, bottom: c.bottom, right: c.right, nav: nav.top, y: document.querySelector('.scroller').scrollTop, row: document.querySelector('.scroller .tap').getBoundingClientRect().top }
    }, q)
    const a = await look()
    assert.ok(a.right > (await p.locator('.nav').boundingBox()).x, 'the card is as wide as the page')
    assert.ok(a.nav - a.bottom > 14 && a.nav - a.bottom < 32, 'space above the nav: ' + (a.nav - a.bottom))
    await p.evaluate(() => { document.querySelector('.scroller').scrollTop = 90 })
    await wait(p, 150)
    const c = await look()
    assert.ok(c.y > 40, 'there is something to scroll')
    assert.ok(Math.abs(c.top - a.top) < 0.6 && Math.abs(c.bottom - a.bottom) < 0.6, 'the card moved')
    assert.ok(Math.abs(a.row - c.row - c.y) < 0.6, 'the rest did not scroll')
    assert.ok(await p.evaluate(({ x, y }) => !!document.elementFromPoint(x, y).closest('.pin'), { x: 60, y: c.bottom - 6 }), 'a row shows through the card')
    // By keyboard, a row that was under the card comes out from under it.
    await p.evaluate(() => { const s = document.querySelector('.scroller'); s.scrollTop = 1e4; document.querySelector('.scroller .tap').focus() })
    await wait(p, 400)
    const f = await look()
    assert.ok(f.row >= f.bottom - 1, 'the focused button is under the card')
    // Leaving a scrolled page: the picture of it left behind has the card in the same place.
    await p.evaluate(() => { document.querySelector('.scroller').scrollTop = 90 })
    await wait(p, 150)
    const still = await p.evaluate(async () => {
      document.querySelector('.nav > .nav-b:nth-child(3)').click()
      await new Promise((r) => setTimeout(r))
      const old = document.querySelector('.still-page')
      for (const x of old.getAnimations()) { x.pause(); x.currentTime = 0 }
      const top = old.querySelector('.hero-glass').getBoundingClientRect().top
      for (const x of old.getAnimations()) x.play()
      return top
    })
    assert.ok(Math.abs(still - a.top) < 1, 'the picture jumped by ' + (still - a.top))
    await wait(p, 900)
    // A very short phone has no room for that, so there the whole page scrolls.
    const small = await open(b, { w: 320, h: 568, data: seed() })
    const top = () => small.evaluate(() => document.querySelector('.hero-glass').getBoundingClientRect().top)
    const before = await top()
    await small.evaluate(() => { document.querySelector('.scroller').scrollTop = 90 })
    await wait(small, 150)
    assert.ok(before - (await top()) > 80)
    p.errs.push(...small.errs)
    await small.context().close()
    return p
  },
  async 'scrolling: rows make room for the nav, and where it stops nothing is missing above it'(b) {
    const y = (p) => p.evaluate(() => document.querySelector('.scroller').scrollTop)
    /** Once the list has stood still for longer than it ever waits: where it is, how far the first row that isn't as wide as the page starts above the nav, and where the one before it ends. */
    const rest = (p) => p.evaluate(() => new Promise((done) => {
      const s = document.querySelector('.scroller'), panel = document.querySelector('.panel')
      let was = s.scrollTop, t = performance.now()
      const look = () => {
        if (s.scrollTop !== was) { was = s.scrollTop; t = performance.now() }
        if (performance.now() - t < 450) return requestAnimationFrame(look)
        const end = panel.getBoundingClientRect().top + parseFloat(panel.style.getPropertyValue('--pin')), side = document.querySelector('.content').getBoundingClientRect().right - 13.5
        const rows = [...document.querySelectorAll('.scroller [data-flow] > :is(.row, .w-row, .glass, .pill)')].map((e) => e.getBoundingClientRect()), i = rows.findIndex((r) => r.right < side)
        done({ y: was, hole: end - rows[i].top, over: end - rows[i - 1].bottom })
      }
      look()
    }))
    /** Moves the list slowly and lets go of it, with a finger in Chrome and with a wheel in Safari's engine. Tells where that was. */
    const push = async (p, dy) => {
      if (SAFARI) { await p.mouse.wheel(0, dy); await wait(p, 50); return y(p) }
      const f = p.finger ??= await finger(p), slop = 15 * Math.sign(dy)
      await f.send('down', 120, 420)
      for (let i = 1; i <= 12; i++) { await f.send('move', 120, 420 - ((dy + slop) * i) / 12); await p.waitForTimeout(8) }
      await p.waitForTimeout(120)
      const at = await y(p)
      await f.send('up', 120, 420 - dy - slop)
      return at
    }
    const month = async (ready) => {
      const p = await open(b, { w: 375, h: 762, data: seed(), touch: !SAFARI })
      if (ready) { await p.addInitScript(ready); await p.reload() }
      await nav(p, 'month')
      await wait(p, 900)
      if (SAFARI) await p.mouse.move(120, 420)
      return p
    }
    const p = await month()
    // Until somebody has scrolled, it stays where it was put.
    await p.evaluate(() => { document.querySelector('.scroller').scrollTop = 150 })
    assert.equal((await rest(p)).y, 150)
    // On the first day of a month the list is short, so near its end the pushes turn round.
    const end = await p.evaluate(() => { const s = document.querySelector('.scroller'); return s.scrollHeight - s.clientHeight })
    let glides = 0
    for (const far of [32, 40, 47, 90, 33, -30, -45, 61, 52, -38, 200, 41]) {
      const from = await y(p), dy = from + far > end - 52 ? -Math.abs(far) : far, at = await push(p, dy), r = await rest(p)
      assert.ok(Math.abs(at - from) > 15, `pushed by ${dy}, it only went from ${from} to ${at}`)
      assert.ok(r.hole < 13.5, `let go at ${at}, it stopped at ${r.y} with ${r.hole.toFixed(1)}px empty above the nav`)
      assert.ok(Math.abs(r.y - at) <= 52 && (r.y - at) * Math.sign(dy) > -24, `let go at ${at}, it went to ${r.y}`)
      if (Math.abs(r.y - at) > 3) glides++
    }
    assert.ok(glides >= 4, `it only had to glide ${glides} times`)
    // At the end of the list a row ends right above the nav too.
    await p.evaluate(() => { document.querySelector('.scroller').scrollTop = 1e6 })
    const last = await rest(p)
    assert.ok(last.hole < 13.5 && Math.abs(last.over) < 1.1, `at the end: ${last.hole.toFixed(1)} empty, the row above ends ${last.over.toFixed(1)} higher`)
    if (!SAFARI) {
      // A finger that rests on it holds it.
      await p.evaluate((y) => { document.querySelector('.scroller').scrollTop = y }, Math.min(1000, end / 2))
      await rest(p)
      const f = p.finger, from = await y(p)
      await f.send('down', 120, 420)
      for (let i = 1; i <= 8; i++) await f.send('move', 120, 420 - 6 * i)
      await wait(p, 100)
      const held = await y(p)
      await wait(p, 500)
      assert.ok(held > from + 10 && (await y(p)) === held, 'it moved under the finger')
      await f.send('up', 120, 372)
      await rest(p)
    }
    // Less motion: it stays where it was let go.
    await p.emulateMedia({ reducedMotion: 'reduce' })
    for (const dy of [40, 47]) { const at = await push(p, dy); assert.equal((await rest(p)).y, at) }
    // An iPhone does the glide itself.
    const q = await month(() => { const real = CSS.supports.bind(CSS); CSS.supports = (...a) => a[0] === '-webkit-touch-callout' || real(...a) })
    for (const dy of [150, 40, 47, -45]) {
      const at = await push(q, dy), r = await rest(q)
      assert.ok(r.hole < 13.5, `iPhone: let go at ${at}, it stopped at ${r.y} with ${r.hole.toFixed(1)}px empty above the nav`)
    }
    p.errs.push(...q.errs)
    await q.context().close()
    return p
  },
  async 'curves: one inside another always shares its centre'(b) {
    const errs = []
    let p
    for (const o of [{ w: 375, h: 762, screen: { width: 375, height: 812 } }, { w: 402, h: 812, screen: { width: 402, height: 874 } }, { w: 375, h: 667 }]) {
      if (p) { errs.push(...p.errs); await p.context().close() }
      p = await open(b, { ...o, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1', data: seed() })
      const pairs = await p.evaluate(() => {
        const at = (q) => {
          const e = document.querySelector(q), r = e.getBoundingClientRect(), v = getComputedStyle(e).borderBottomRightRadius
          return { l: r.left, t: r.top, r: r.right, b: r.bottom, round: Math.min(v.includes('%') ? 1e3 : parseFloat(v), r.width / 2, r.height / 2) }
        }
        const page = at('.panel'), card = at('.hero-glass'), add = at('.nav-add'), on = at('.nav-on'), tap = at('.tap'), coin = at('.tap .disc'), row = at('.row'), mark = at('.row .disc'), gap = innerWidth - add.r
        // The outline has two parts. The first goes from the lower side round to the +, the second from there down along the bar.
        const [first, second] = [...document.querySelectorAll('.outline .line')].map((x) => x.getAttribute('d')), radii = (d) => [...d.matchAll(/A([\d.]+)/g)].map((m) => Number(m[1])), corners = radii(first), round = corners.pop(), last = radii(second)
        const turn = Number([...first.matchAll(/V([\d.]+)A/g)].at(-1)[1]) + page.t // the height of the centre of the turn above the nav
        return [
          ['every corner of the page is the same', Math.max(...corners, last.at(-1)) - Math.min(...corners, last.at(-1)), 0],
          ['page and card, radius', corners[1] + 0.7 - card.round, page.r - card.r],
          ['page and card, centre', card.b - card.round, turn],
          ['pocket and +', round - 0.7 - add.round, gap],
          ['pocket and coin', last[2] - 0.7 - on.round, gap],
          ['+ and coin, one under the other', add.l + add.r, on.l + on.r],
          ['+ and coin, between them', on.t - add.b, gap],
          ['button and its icon', tap.round - coin.round, coin.l - tap.l],
          ['button and its icon, above', coin.t - tap.t, coin.l - tap.l],
          ['row and its icon', row.round - mark.round, mark.l - row.l],
        ]
      })
      for (const [what, a, z] of pairs) assert.ok(Math.abs(a - z) < 0.6, `${o.w}x${o.h} ${what}: ${a} and ${z}`)
      await nav(p, 'add')
      await opened(p)
      const [out, key, gap] = await p.evaluate(() => {
        const d = document.querySelector('dialog'), k = document.querySelector('.keys .key:nth-child(10)'), a = d.getBoundingClientRect(), z = k.getBoundingClientRect()
        return [parseFloat(getComputedStyle(d).borderBottomLeftRadius), parseFloat(getComputedStyle(k).borderBottomLeftRadius), z.left - a.left]
      })
      assert.ok(Math.abs(out - key - gap) < 0.6, `pop-up ${out}, key ${key}, space ${gap}`)
    }
    p.errs.push(...errs)
    return p
  },
  async 'a sheet opens out of what was tapped and goes back into it'(b) {
    const p = await open(b, { data: seed() })
    const first = await p.evaluate(async () => {
      const row = document.querySelector('.row'), r = row.getBoundingClientRect()
      row.click()
      await new Promise((k) => setTimeout(k))
      const d = document.querySelector('dialog')
      for (const a of d.getAnimations()) { a.pause(); a.currentTime = 0 }
      const q = d.getBoundingClientRect(), hidden = row.style.opacity
      for (const a of d.getAnimations()) a.play()
      return { x: q.left - r.left, y: q.top - r.top, w: q.width - r.width, hidden }
    })
    for (const k of ['x', 'y', 'w']) assert.ok(Math.abs(first[k]) < 1, k + ' is off by ' + first[k])
    assert.equal(first.hidden, '0')
    await wait(p, 600)
    assert.equal(await p.locator('.lifted').count(), 0)
    await p.keyboard.press('Escape')
    await wait(p, 600)
    assert.equal(await p.locator('dialog').count(), 0)
    assert.equal(await p.evaluate(() => document.querySelector('.row').style.opacity), '')
    // A second sheet opened from inside the first, then closed.
    await p.click('[aria-label="Settings"]')
    await wait(p, 600)
    await p.click('dialog .pill:has-text("35,000")')
    await wait(p, 700)
    assert.equal(await p.locator('dialog').count(), 1)
    await p.keyboard.press('Escape')
    await wait(p, 600)
    assert.equal(await p.locator('dialog').count(), 0)
    assert.equal(await p.evaluate(() => document.querySelector('[aria-label="Settings"]').style.opacity), '')
    return p
  },
  async 'closing quickly, twice or half way: one entry, nothing left behind'(b) {
    const p = await open(b, { data: seed() })
    const a = await db(p)
    await nav(p, 'add')
    await wait(p, 600)
    await p.keyboard.type('45')
    await p.keyboard.press('Enter')
    await p.keyboard.press('Enter')
    await wait(p, 700)
    assert.equal((await db(p)).txns.length, a.txns.length + 1)
    for (let i = 0; i < 4; i++) {
      await p.evaluate(() => document.querySelector('.nav-add').click())
      await wait(p, 90)
      await p.keyboard.press('Escape')
      await wait(p, 60)
    }
    for (const x of ['month', 'wallets', 'dhar', 'home', 'month', 'wallets']) await p.evaluate((q) => document.querySelector(q).click(), NAV[x])
    // However busy the computer is, all of it must go away by itself.
    await p.waitForFunction(() => !document.querySelector('dialog, .still-page, .lifted'), null, { timeout: 5000 })
    assert.equal(await p.evaluate(() => document.querySelector('.nav-add').style.opacity), '')
    assert.match(await p.textContent('.content'), /All your money/)
    return p
  },
  async 'starting: the logo opens into the page, lands exactly on it, and a tap always gets through'(b) {
    const p = await open(b, { data: seed(), w: 375, h: 762 })
    await freeze(p)
    await p.reload()
    await p.waitForFunction(() => window.__to)
    const look = (t) => p.evaluate(async (t) => {
      window.__to(t)
      for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame)
      const box = (e) => { const r = (typeof e === 'string' ? document.querySelector(e) : e).getBoundingClientRect(); return [r.x, r.y, r.width, r.height] }
      const svg = document.querySelector('#launch svg'), page = svg.querySelector('path:not([class])'), v = svg.viewBox.baseVal, [x, y, w] = box('.coin')
      // Points all round the coin, in the drawing's own numbers.
      const hits = Array.from({ length: 24 }, (_, i) => (i * Math.PI) / 12).filter((a) => page.isPointInFill(Object.assign(svg.createSVGPoint(), { x: x + w / 2 + (w / 2) * Math.cos(a) + v.x, y: y + w / 2 + (w / 2) * Math.sin(a) + v.y }))).length
      return { page: box(page), coin: box('.coin'), nav: box('#launch .nav'), hits }
    }, t)
    const near = (a, b, why, by = 0.6) => a.forEach((n, i) => assert.ok(Math.abs(n - b[i]) <= by, `${why}: ${a.map(Math.round)}, not ${b.map(Math.round)}`))
    // From the 96px logo in the middle of the screen, where its picture was.
    const first = await look(0), mid = [139.5, 333]
    near(first.page, [...mid, 96, 96], 'the page starts as the logo')
    near(first.coin, [mid[0] + 56, mid[1] + 56, 40, 40], 'the coin starts as the logo\'s')
    let size = 0
    for (const t of [120, 200, 260, 320, 400, 500, 600]) {
      const s = await look(t)
      assert.equal(s.hits, 0, `at ${t} ms the coin touches the page`)
      assert.ok(s.page[3] >= size, 'it only ever grows')
      size = s.page[3]
    }
    const last = await look(699.9)
    const real = await p.evaluate(() => ['.panel', '.nav-add', '.nav'].map((s) => { const r = document.querySelector('#root ' + s).getBoundingClientRect(); return [r.x, r.y, r.width, r.height] }))
    near(last.page, real[0], 'the page')
    near(last.coin, real[1], 'the + button')
    near(last.nav, real[2], 'the nav')
    // In the middle of it all, a tap where the button is going to be.
    await look(150)
    await p.mouse.click(real[1][0] + 20, real[1][1] + 20)
    await p.waitForSelector('dialog .keypad')
    await p.evaluate(() => document.getAnimations().forEach((a) => a.finish()))
    await p.waitForSelector('#launch', { state: 'detached' })
    assert.deepEqual(await p.evaluate(() => [document.documentElement.className, document.documentElement.dataset.launch, document.querySelector('.content').getAttribute('style')]), ['', undefined, ''])
    assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.nav')).opacity), '1')
    return p
  },
  async 'starting: the logo is there before the app, in the right look, and is not in the way'(b) {
    const p = await open(b, { data: seed({ theme: 'dark' }) }), errs = p.errs
    // A second page, where the app itself never arrives: what is left is the logo screen.
    const q = await p.context().newPage()
    await p.evaluate(async () => { for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister() })
    await q.route(/assets\/.*\.js/, (r) => r.abort())
    await q.goto(URL0)
    const bare = await q.evaluate(() => { const s = document.getElementById('launch'), r = s.querySelector('svg').getBoundingClientRect(); return { logo: [r.x, r.y, r.width], root: document.getElementById('root').childElementCount, back: getComputedStyle(s).backgroundColor, strip: document.querySelector('meta[name=theme-color]').content } })
    assert.deepEqual(bare, { logo: [147, 374, 96], root: 0, back: 'rgb(20, 17, 14)', strip: '#14110e' })
    await q.close()
    await freeze(p)
    // On the home screen a phone has just shown its own light picture. The strip stays light with it, and turns dark as the app opens.
    await p.addInitScript(() => { Object.defineProperty(navigator, 'standalone', { value: true }); window.__strip = []; document.addEventListener('DOMContentLoaded', () => window.__strip.push(document.querySelector('meta[name=theme-color]').content)) })
    await p.reload()
    await p.waitForFunction(() => window.__to)
    assert.deepEqual(await p.evaluate(() => [window.__strip[0], document.documentElement.dataset.launch, document.querySelector('meta[name=theme-color]').content, document.documentElement.dataset.theme]), ['#f4f5fa', 'light', '#14110e', 'dark'])
    // Straight to Add from the icon's menu: no waiting for the logo.
    await p.goto(URL0 + '?do=add')
    await p.waitForSelector('dialog .keypad')
    await p.waitForSelector('#launch', { state: 'detached', timeout: 3000 })
    assert.equal(await p.evaluate(() => !!window.__to), false, 'the long opening must not run under a card')
    // Less movement: a short fade.
    await p.emulateMedia({ reducedMotion: 'reduce' })
    await p.goto(URL0)
    await p.waitForSelector('#launch', { state: 'detached', timeout: 3000 })
    assert.equal(await p.evaluate(() => !!window.__to), false)
    p.errs = errs.filter((e) => !/Failed to load resource|ERR_FAILED|access control checks/.test(e))
    return p
  },
  async 'starting for the first time: the logo goes to its place on the first page'(b) {
    const p = await open(b, { w: 375, h: 762 })
    await freeze(p)
    await p.reload()
    await p.waitForFunction(() => window.__to)
    const at = (t) => p.evaluate(async (t) => {
      window.__to(t)
      await new Promise(requestAnimationFrame)
      const box = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x, r.y, r.width] }
      return { logo: box('#launch svg'), place: box('.brand .mark'), text: +getComputedStyle(document.querySelector('.hello h1').parentElement).opacity }
    }, t)
    const a = await at(0), m = await at(250), z = await at(699.9)
    assert.deepEqual(a.logo, [139.5, 333, 96])
    assert.equal(m.text, 0, 'the words wait until the logo has passed')
    z.logo.forEach((n, i) => assert.ok(Math.abs(n - z.place[i]) < 0.5, `${z.logo}, not ${z.place}`))
    await p.evaluate(() => document.getAnimations().forEach((x) => x.finish()))
    await p.waitForSelector('#launch', { state: 'detached' })
    assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.brand .mark')).opacity), '1')
    await p.click('button:text-is("বাংলা")')
    await p.waitForSelector('.kinds')
    return p
  },
  async 'starting for the first time: it looks like the phone does, until something else is chosen'(b) {
    const errs = [], look = (p) => p.evaluate(() => [document.documentElement.dataset.theme, document.querySelector('meta[name=theme-color]').content])
    const DARK = ['dark', '#14110e'], LIGHT = ['light', '#f4f5fa']
    const start = async (colorScheme) => {
      const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, colorScheme })).newPage()
      p.errs = errs
      p.on('pageerror', (e) => errs.push(e.message))
      await p.goto(URL0)
      await p.waitForSelector('#launch', { state: 'detached' })
      return p
    }
    const l = await start('light')
    assert.deepEqual(await look(l), LIGHT)
    await l.context().close()
    const p = await start('dark')
    assert.deepEqual(await look(p), DARK)
    await p.click('text=English')
    await p.click('text=Continue')
    await p.click('.key.go')
    await p.click('.key.go')
    await p.click('text=Skip')
    await p.waitForSelector('.nav')
    await wait(p)
    assert.equal((await db(p)).kv[0].theme, 'auto')
    // The phone turns light in the morning, and the open app with it.
    await p.emulateMedia({ colorScheme: 'light' })
    await wait(p)
    assert.deepEqual(await look(p), LIGHT)
    await p.emulateMedia({ colorScheme: 'dark' })
    await wait(p)
    assert.deepEqual(await look(p), DARK)
    await p.click('[aria-label="Settings"]')
    await wait(p, 500)
    assert.equal(await p.locator('.seg [aria-pressed="true"]:text-is("Auto")').count(), 1)
    await p.click('.seg button:text-is("Light")')
    await wait(p)
    await p.reload()
    await p.waitForSelector('.nav')
    await p.waitForSelector('#launch', { state: 'detached' })
    assert.deepEqual(await look(p), LIGHT)
    return p
  },
  async 'starting for the first time: a language tapped while the logo is still there'(b) {
    const p = await open(b, { w: 375, h: 762 })
    await p.addInitScript(() => {
      navigator.vibrate = () => true // Chrome refuses it for a tap that isn't real, and says so
      new MutationObserver((_, o) => {
        const e = document.querySelector('.langs button')
        if (e) { o.disconnect(); e.click() }
      }).observe(document, { subtree: true, childList: true })
    })
    await p.reload()
    await p.waitForSelector('.kinds')
    await p.waitForSelector('#launch', { state: 'detached', timeout: 3000 })
    assert.equal(await p.evaluate(() => document.documentElement.className), '')
    return p
  },
  async 'paid with: the wallets stay inside the padding, however many there are'(b) {
    let p
    const errs = []
    for (const [n, w, h] of [[4, 375, 762], [7, 375, 762], [10, 375, 762], [7, 320, 568]]) {
      if (p) { errs.push(...p.errs); await p.context().close() }
      const d = seed(), kinds = ['cash', 'bkash', 'nagad', 'rocket', 'upay', 'savings']
      d.wallets = Array.from({ length: n }, (_, i) => ({ id: kinds[i] ?? 'bank' + i, kind: kinds[i] ?? 'bank', name: kinds[i] ? '' : 'Bank ' + i, base: 1000000, spendable: true, order: i }))
      p = await open(b, { data: d, w, h })
      await nav(p, 'add')
      await opened(p)
      const look = () => p.evaluate(() => {
        const box = (e) => e.getBoundingClientRect(), row = document.querySelector('.w-scroll'), keys = box(document.querySelector('.keypad')), on = box(row.querySelector('[aria-pressed="true"]')), r = box(row)
        const past = [...document.querySelectorAll('.sheet-in *')].filter((e) => !e.closest('.w-dot') && box(e).width && (box(e).left < keys.left - 0.6 || box(e).right > keys.right + 0.6)).map((e) => e.className || e.tagName)
        return { past, dot: on.width, seen: on.left >= r.left + 3 && on.right <= r.right - 3, slides: row.scrollWidth > row.clientWidth + 1, after: row.style.getPropertyValue('--after') }
      })
      const a = await look()
      assert.deepEqual(a.past, [], `${n} wallets at ${w}px`)
      assert.ok(a.dot >= 36 && a.seen)
      assert.equal(a.slides, n > 7 || w < 350)
      assert.equal(a.after, a.slides ? '22px' : '0px', 'the fade shows if there is more')
      // One that was out of sight can be chosen, and is then in full view.
      await p.locator('.w-dot').last().click()
      await wait(p, 300)
      assert.ok((await look()).seen)
    }
    p.errs.push(...errs)
    return p
  },
  async 'tapping outside closes the card, and it stays clear of every edge'(b) {
    const p = await open(b, { data: seed(), w: 375, h: 762 })
    for (const side of ['above', 'below', 'left', 'right']) {
      await nav(p, 'add')
      await opened(p)
      const q = await p.locator('dialog').boundingBox()
      const gap = { above: q.y, below: 762 - q.y - q.height, left: q.x, right: 375 - q.x - q.width }
      assert.ok(gap[side] >= 13, side + ' has only ' + gap[side])
      await p.mouse.click(side === 'left' ? 4 : side === 'right' ? 371 : 180, side === 'above' ? 5 : side === 'below' ? 757 : 380)
      await wait(p, 600)
      assert.equal(await p.locator('dialog').count(), 0, side)
    }
    // Tapping on it does not, and the page can be used while it is still closing.
    await nav(p, 'add')
    await opened(p)
    await p.click('.w-dot[aria-label="Nagad"]')
    assert.match(await p.textContent('.w-pick p'), /Paid with Nagad/)
    await p.keyboard.press('Escape')
    await wait(p, 60)
    const under = await p.evaluate((q) => {
      const r = document.querySelector(q).getBoundingClientRect()
      return [!!document.querySelector('dialog'), document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('button')?.ariaLabel]
    }, NAV.month)
    assert.deepEqual(under, [true, 'Month'], 'the card is still closing, and the button is free')
    await nav(p, 'month')
    await wait(p, 900)
    assert.equal(await p.locator('dialog').count(), 0)
    assert.equal(await p.getAttribute(NAV.month, 'aria-current'), 'page')
    return p
  },
  async 'banks: picked by logo, or typed and shown by first letter; old names find their logo'(b) {
    const p = await open(b, { data: seed() })
    await nav(p, 'wallets')
    await wait(p, 600)
    assert.equal(await p.locator('.w-row:has-text("BRAC Bank") .logo').count(), 1)
    const add = async () => {
      await p.click('.head .round')
      await wait(p, 600)
      assert.equal(await p.locator('.bank-b').count(), 0)
      await p.click('dialog .w-row:has-text("Bank")')
      await wait(p)
    }
    await add()
    // Every picture really loads.
    const broken = await p.evaluate(async () => {
      const all = [...document.querySelectorAll('.bank-b img')]
      await Promise.all(all.map((i) => i.decode().catch(() => {})))
      return [all.length, all.filter((i) => !i.naturalWidth).length]
    })
    assert.ok(broken[0] > 25 && broken[1] === 0, broken.join())
    await p.fill('dialog .field', 'dutch')
    await p.click('.bank-b:has-text("Dutch-Bangla")')
    await keys(p, '900')
    await p.click('.key.go')
    await wait(p, 500)
    await add()
    await p.fill('dialog .field', 'Modhumoti')
    await p.press('dialog .field', 'Enter')
    await wait(p)
    await p.click('.key.go')
    await wait(p, 500)
    const d = await db(p)
    assert.equal(d.wallets.find((w) => w.bank === 'dbbl').base, T(900))
    assert.equal(d.wallets.find((w) => w.name === 'Modhumoti').bank, undefined)
    assert.equal(await p.locator('.w-row:has-text("Dutch-Bangla Bank") .logo').count(), 1)
    assert.equal(await p.textContent('.w-row:has-text("Modhumoti") .letter'), 'M')
    return p
  },
  async 'the page has its outline, with the same space on every side and round the nav'(b) {
    // An installed app on a 13 mini, whose clock has a strip of its own, and the same size without one.
    for (const strip of [50, 0]) {
      const p = await open(b, { data: seed(), w: 375, h: 812 - strip, screen: { width: 375, height: 812 }, ua: IPHONE })
      const r = await p.evaluate(() => {
        const box = (s) => document.querySelector(s).getBoundingClientRect()
        const a = box('.panel'), n = box('.nav'), all = (q) => [...document.querySelectorAll(q)], fill = all('.pocket-fill'), line = all('.outline .line'), css = getComputedStyle(line[0])
        const hit = (paths, x, y) => paths.some((path) => path.isPointInFill(Object.assign(path.ownerSVGElement.createSVGPoint(), { x: x - a.left, y: y - a.top })))
        /** How far it is from a spot to the pocket's edge, in one direction. */
        const until = (x, y, dx, dy) => { let i = 0; while (i < 99 && hit(fill, x + dx * (i + 0.5), y + dy * (i + 0.5))) i += 0.5; return i }
        // From the +, the coin and the bar.
        const add = box('.nav-add'), on = box('.nav-on'), bars = all('.nav-bar path').filter((x) => x.getAttribute('opacity') === '1').map((x) => x.getBoundingClientRect()), bar = bars[0], mid = (r) => (r.top + r.bottom) / 2
        const boxes = line.map((x) => x.getBBox()), l = { x: Math.min(...boxes.map((b) => b.x)), y: Math.min(...boxes.map((b) => b.y)), right: Math.max(...boxes.map((b) => b.x + b.width)), bottom: Math.max(...boxes.map((b) => b.y + b.height)) }
        return {
          page: [a.left, innerWidth - a.right, innerHeight - a.bottom], top: a.top, corner: parseFloat(getComputedStyle(document.querySelector('.panel')).borderTopLeftRadius),
          nav: [until((add.left + add.right) / 2, add.top, 0, -1), until(add.left, mid(add), -1, 0), until(on.left, mid(on), -1, 0), until(bar.left, bar.bottom - 60, -1, 0), on.top - add.bottom, innerWidth - n.right, innerHeight - n.bottom],
          line: [l.x, l.y, a.width - l.right, a.height - l.bottom], drawn: css.stroke !== 'none' && parseFloat(css.strokeWidth) > 1,
          // The coin of the open page stands out beside the bar, but only a little.
          out: bar.left - on.left,
          // The pocket is where the nav is, and nowhere near the middle of the page.
          inside: !hit(fill, a.left + a.width / 2, a.top + a.height / 2), round: hit(fill, n.left + n.width / 2, n.top + n.height / 2),
          strip: [getComputedStyle(document.body).backgroundColor, document.querySelector('meta[name=theme-color]').content],
          shell: getComputedStyle(document.documentElement).getPropertyValue('--shell').trim(),
        }
      })
      const all = [...r.page, ...r.nav, ...(strip ? [] : [r.top])]
      assert.ok(Math.max(...all) - Math.min(...all) <= 1.1, all.join())
      assert.ok(Math.abs(r.top - (strip ? 0 : r.page[0])) < 0.1, r.top)
      assert.ok(Math.abs(r.corner - 44 + r.page[0]) < 0.1, r.corner) // it shares its centre with the phone's own corner
      assert.ok(r.out > 6 && r.out < 10, r.out)
      assert.ok(r.line.every((x) => x >= 0 && x < 1.5), r.line.join())
      assert.ok(r.drawn && r.inside && r.round)
      // The strip behind the clock matches the frame, or a line would show between them.
      assert.equal(r.strip[1], r.shell)
      assert.equal(r.strip[0], 'rgb(' + r.shell.match(/\w\w/g).map((x) => parseInt(x, 16)).join(', ') + ')')
      if (!strip) return p
      await p.context().close()
    }
  },
  async 'computer layout: two columns, centred sheet, resizing back to a phone'(b) {
    const p = await open(b, { data: seed(), w: 1280, h: 800, touch: false })
    const cols = () => p.evaluate(() => [...document.querySelectorAll('.col')].map((c) => c.getBoundingClientRect().left | 0))
    const [l, r] = await cols()
    assert.ok(r > l + 300)
    await nav(p, 'add')
    await wait(p, 700)
    const q = await p.locator('dialog').boundingBox()
    assert.ok(Math.abs(q.x + q.width / 2 - 640) < 2 && q.y > 20)
    await p.keyboard.press('Escape')
    await wait(p, 600)
    await p.setViewportSize({ width: 390, height: 844 })
    await wait(p, 500)
    const box = await p.locator('.row').first().boundingBox()
    const n = await p.locator('.nav').boundingBox()
    assert.ok(box.x + box.width < n.x)
    return p
  },
}
;(async () => {
  const b = await launch()
  // ONLY='home card' runs just the flows with that in their name.
  const names = Object.keys(tests).filter((n) => n.includes(process.env.ONLY ?? ''))
  let bad = 0
  const q = [...names]
  await Promise.all(
    Array.from({ length: 5 }, async () => {
      while (q.length) {
        const n = q.shift()
        try {
          const p = await tests[n](b)
          const errs = p.errs.filter((e) => !/ERR_INTERNET_DISCONNECTED/.test(e))
          if (errs.length) throw new Error('console: ' + errs.join(' | '))
          console.log('ok   ' + n)
          await p.context().close()
        } catch (e) {
          bad++
          console.log('FAIL ' + n + '\n     ' + e.message.split('\n').slice(0, 14).join('\n     '))
        }
      }
    }),
  )
  await b.close()
  fs.rmSync(TMP, { recursive: true, force: true })
  console.log(bad ? bad + ' failed' : 'all ' + names.length + ' passed')
  process.exit(bad ? 1 : 0)
})()
