/** Uses the app like a person would, and checks what really got saved. */
const fs = require('fs')
const os = require('os')
const path = require('path')
const assert = require('assert/strict')
const { launch, open, seed, URL0, NOW } = require('./lib.cjs')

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
const nav = (p, n) => p.click(`.nav > .nav-b:nth-child(${n})`)
/** Opening takes 0.7s and closing 0.56s. Very short waits are there to interrupt them, so they stay as written. */
const wait = (p, ms = 350) => p.waitForTimeout(ms <= 100 ? ms : ms + 250)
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
    await nav(p, 3)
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
    await nav(p, 3)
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
    await nav(p, 3)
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
    await nav(p, 3)
    await wait(p)
    await p.click('text=Paste SMS')
    await wait(p)
    assert.match(await p.textContent('.say'), /already added/)
    await p.goBack()
    await wait(p, 400)
    await p.evaluate(() =>
      window.__clip('Cash Out Tk 1,000.00 to 01712000099 successful. Fee Tk 18.50. Balance Tk 3,981.50. TrxID ST34UV56WX'),
    )
    await nav(p, 3)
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
    await nav(p, 3)
    await wait(p)
    await p.click('text=Paste SMS')
    await wait(p)
    await p.click('.sheet-head .round')
    await wait(p)
    assert.equal((await db(p)).wallets.length, a.wallets.length)
    await nav(p, 3)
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
    await nav(p, 3)
    await wait(p)
    await p.click('text=Paste SMS')
    await wait(p)
    assert.match(await p.textContent('.say'), /Couldn't read/)
    assert.ok(await p.isVisible('textarea'))
    return p
  },
  async 'move money with charge; edit; delete'(b) {
    const p = await open(b, { data: seed() })
    const a = await db(p)
    await nav(p, 4)
    await wait(p)
    await p.click('text=Move money')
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
    await nav(p, 1)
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
  async 'dhar: give to new person, settle, undo'(b) {
    const s = seed()
    s.txns = s.txns.filter((t) => t.type !== 'dhar')
    const p = await open(b, { data: s })
    const a = await db(p)
    await nav(p, 5)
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
  async 'bill: add, asked when due, paid once'(b) {
    const s = seed()
    s.bills = []
    s.txns = s.txns.filter((t) => !t.billId)
    const p = await open(b, { data: s })
    await nav(p, 2)
    await wait(p)
    await p.click('text=Add a bill')
    await wait(p)
    await p.click('.chip:has-text("Electricity")')
    await keys(p, '900')
    await p.click(`.days button:text-is("${new Date(NOW).getDate()}")`)
    await p.click('.key.go')
    await wait(p, 500)
    await nav(p, 1)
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
  async 'backup, wipe, restore; damaged file refused'(b) {
    const p = await open(b, { data: seed(), touch: false })
    const a = await db(p)
    await p.click('[aria-label="Settings"]')
    await wait(p)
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
    await nav(p, 3)
    await wait(p)
    assert.ok(await p.isVisible('.keypad'))
    assert.ok(await p.evaluate(() => document.fonts.load('16px "Instrument Sans Variable"').then((f) => f.length > 0)))
    assert.deepEqual(out, [])
    return p
  },
  async 'share target and shortcut open Add; back closes it'(b) {
    const p = await open(b, { data: seed() })
    await p.goto(URL0 + '?text=' + encodeURIComponent('Payment Tk 90.00 to Pathao Food successful. TrxID ZZ12CD34EF'))
    await wait(p, 700)
    assert.match(await p.textContent('.amt'), /90/)
    // The Android app's Back button relies on this marker.
    assert.equal(await p.evaluate(() => history.state?.sheet), true)
    await p.goBack()
    await wait(p, 500)
    assert.equal(await p.locator('dialog').count(), 0)
    assert.ok(await p.isVisible('.nav'))
    await p.goto(URL0 + '?do=add')
    await p.waitForSelector('.keypad')
    await wait(p, 500)
    await p.keyboard.type('75')
    assert.match(await p.textContent('.amt'), /75/)
    await p.keyboard.press('Escape')
    await wait(p, 500)
    assert.equal(await p.locator('dialog').count(), 0)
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
  async 'home card: slides both ways by dots, mouse and keys; a drag is never a tap; sums match the Month page'(b) {
    const p = await open(b, { touch: false, data: seed() })
    const at = () => p.evaluate(() => { const s = document.querySelector('.slides'); return s.scrollLeft / s.clientWidth })
    const is = async (n) => {
      await p.waitForFunction((n) => { const s = document.querySelector('.slides'); return Math.abs(s.scrollLeft / s.clientWidth - n) < 0.01 && !s.style.scrollSnapType }, n)
      assert.equal(await p.locator('.dots [aria-current="true"]').getAttribute('aria-label'), ['Last 7 days', 'Left for today', 'Money flow'][n])
    }
    await is(1)
    const box = await p.locator('.hero-glass').boundingBox(), x = box.x + box.width / 2, y = box.y + 90
    const drag = async (dx) => {
      await p.mouse.move(x, y)
      await p.mouse.down()
      await p.mouse.move(x + dx / 2, y, { steps: 4 })
      await p.mouse.move(x + dx, y, { steps: 4 })
      await p.mouse.up()
    }
    await drag(-120)
    await is(2)
    await drag(120)
    await is(1)
    await drag(25)
    await is(1)
    assert.equal(await p.locator('dialog').count(), 0)
    await p.click('.dots button:nth-child(1)')
    await is(0)
    await p.focus('.slide[tabindex="0"]')
    await p.keyboard.press('ArrowRight')
    await is(1)
    await p.keyboard.press('ArrowRight')
    await is(2)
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
    const month = await p.locator('.two').innerText()
    assert.ok(Math.abs(spent - n(/Spent ৳ ?(\d+)/, month)) <= 1, flow + month)
    assert.ok(Math.abs(got - n(/Got ৳ ?(\d+)/, month)) <= 1, flow + month)
    await nav(p, 1)
    await wait(p, 900)
    assert.equal(await at(), 1)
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
      document.querySelector('.nav > .nav-b:nth-child(2)').click()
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
        const page = at('.panel'), card = at('.hero-glass'), nav = at('.nav'), but = at('.nav-b'), tap = at('.tap'), coin = at('.tap .disc'), row = at('.row'), mark = at('.row .disc')
        const line = document.querySelector('.outline .line').getAttribute('d'), arcs = [...line.matchAll(/A([\d.]+)/g)].map((m) => Number(m[1]))
        const turn = Number(/V([\d.]+)A/.exec(line)[1]) + page.t // the height of the centre of the turn above the nav
        return [
          ['every corner of the page is the same', Math.max(...arcs.filter((_, i) => i !== 2)) - Math.min(...arcs.filter((_, i) => i !== 2)), 0],
          ['page and card, radius', arcs[1] + 0.7 - card.round, page.r - card.r],
          ['page and card, centre', card.b - card.round, turn],
          ['pocket and nav', arcs[2] - 0.7 - nav.round, innerWidth - nav.r],
          ['nav and its button', nav.round - but.round, nav.r - but.r],
          ['button and its icon', tap.round - coin.round, coin.l - tap.l],
          ['button and its icon, above', coin.t - tap.t, coin.l - tap.l],
          ['row and its icon', row.round - mark.round, mark.l - row.l],
        ]
      })
      for (const [what, a, z] of pairs) assert.ok(Math.abs(a - z) < 0.6, `${o.w}x${o.h} ${what}: ${a} and ${z}`)
      await nav(p, 3)
      await wait(p, 700)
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
    await nav(p, 3)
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
    for (const n of [2, 4, 5, 1, 2, 4]) await p.evaluate((n) => document.querySelectorAll('.nav > .nav-b')[n - 1].click(), n)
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
      const hits = Array.from({ length: 24 }, (_, i) => (i * Math.PI) / 12).filter((a) => page.isPointInFill(new DOMPoint(x + w / 2 + (w / 2) * Math.cos(a) + v.x, y + w / 2 + (w / 2) * Math.sin(a) + v.y))).length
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
  async 'paid with: the wallets stay inside the padding, however many there are'(b) {
    let p
    const errs = []
    for (const [n, w, h] of [[4, 375, 762], [7, 375, 762], [10, 375, 762], [7, 320, 568]]) {
      if (p) { errs.push(...p.errs); await p.context().close() }
      const d = seed(), kinds = ['cash', 'bkash', 'nagad', 'rocket', 'upay', 'savings']
      d.wallets = Array.from({ length: n }, (_, i) => ({ id: kinds[i] ?? 'bank' + i, kind: kinds[i] ?? 'bank', name: kinds[i] ? '' : 'Bank ' + i, base: 1000000, spendable: true, order: i }))
      p = await open(b, { data: d, w, h })
      await nav(p, 3)
      await wait(p, 600)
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
      await nav(p, 3)
      await wait(p, 600)
      const q = await p.locator('dialog').boundingBox()
      const gap = { above: q.y, below: 762 - q.y - q.height, left: q.x, right: 375 - q.x - q.width }
      assert.ok(gap[side] >= 13, side + ' has only ' + gap[side])
      await p.mouse.click(side === 'left' ? 4 : side === 'right' ? 371 : 180, side === 'above' ? 5 : side === 'below' ? 757 : 380)
      await wait(p, 600)
      assert.equal(await p.locator('dialog').count(), 0, side)
    }
    // Tapping on it does not, and the page can be used while it is still closing.
    await nav(p, 3)
    await wait(p, 600)
    await p.click('.w-dot[aria-label="Nagad"]')
    assert.match(await p.textContent('.w-pick p'), /Paid with Nagad/)
    await p.keyboard.press('Escape')
    await wait(p, 60)
    await p.locator('.nav > .nav-b:nth-child(2)').click({ force: true, timeout: 400 })
    await wait(p, 900)
    assert.equal(await p.locator('dialog').count(), 0)
    assert.equal(await p.getAttribute('.nav > .nav-b:nth-child(2)', 'aria-current'), 'page')
    return p
  },
  async 'banks: picked by logo, or typed and shown by first letter; old names find their logo'(b) {
    const p = await open(b, { data: seed() })
    await nav(p, 4)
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
        const a = box('.panel'), n = box('.nav'), fill = document.querySelector('.pocket-fill'), line = document.querySelector('.outline .line')
        const hit = (path, x, y) => path.isPointInFill(new DOMPoint(x - a.left, y - a.top))
        // Where the pocket's edge really is, straight above the nav's middle and beside it.
        let up = n.top, side = n.left
        while (hit(fill, n.left + n.width / 2, up - 1)) up--
        while (hit(fill, side - 1, n.top + n.height / 2)) side--
        const l = line.getBBox(), css = getComputedStyle(line)
        return {
          page: [a.left, innerWidth - a.right, innerHeight - a.bottom], top: a.top, corner: parseFloat(getComputedStyle(document.querySelector('.panel')).borderTopLeftRadius),
          nav: [n.top - up, n.left - side, innerWidth - n.right, innerHeight - n.bottom],
          line: [l.x, l.y, a.width - l.x - l.width, a.height - l.y - l.height], drawn: css.stroke !== 'none' && parseFloat(css.strokeWidth) > 1,
          // The line goes round the nav: the middle of the page is inside it, and the nav is not.
          inside: hit(line, a.left + a.width / 2, a.top + a.height / 2), round: !hit(line, n.left + n.width / 2, n.top + n.height / 2),
          strip: [getComputedStyle(document.body).backgroundColor, document.querySelector('meta[name=theme-color]').content],
          shell: getComputedStyle(document.documentElement).getPropertyValue('--shell').trim(),
        }
      })
      const all = [...r.page, ...r.nav, ...(strip ? [] : [r.top])]
      assert.ok(Math.max(...all) - Math.min(...all) <= 1.5, all.join())
      assert.equal(r.top, strip ? 0 : r.page[0])
      assert.equal(r.corner, 44 - r.page[0]) // it shares its centre with the phone's own corner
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
    await nav(p, 3)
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
          console.log('FAIL ' + n + '\n     ' + e.message.split('\n').slice(0, 5).join('\n     '))
        }
      }
    }),
  )
  await b.close()
  fs.rmSync(TMP, { recursive: true, force: true })
  console.log(bad ? bad + ' failed' : 'all ' + names.length + ' passed')
  process.exit(bad ? 1 : 0)
})()
