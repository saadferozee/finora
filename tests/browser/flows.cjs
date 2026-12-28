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
const wait = (p, ms = 350) => p.waitForTimeout(ms)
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
  async 'one tap logs and undoes'(b) {
    const p = await open(b, { data: seed() })
    const a = await db(p)
    await p.click('.tap >> nth=0')
    await wait(p)
    const d = await db(p)
    assert.equal(d.txns.length, a.txns.length + 1)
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
    await p.click('.w-pick >> nth=0 >> .w-chip:has-text("bKash")')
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
    await p.click('.w-chip:has-text("BRAC")')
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
    assert.ok(await p.isVisible('.bismillah'))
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
    await wait(p, 900)
    assert.equal(await p.locator('dialog, .still-page, .lifted').count(), 0)
    assert.equal(await p.evaluate(() => document.querySelector('.nav-add').style.opacity), '')
    assert.match(await p.textContent('.content'), /All your money/)
    return p
  },
  async 'Bismillah: first opening of the day only, and it never blocks'(b) {
    const p = await open(b, { data: seed() })
    await p.evaluate(() => localStorage.setItem('openedOn', '2000-01-01'))
    await p.reload()
    await p.waitForSelector('.opening .bismillah[aria-label]')
    await p.click('.nav-add', { timeout: 1000 })
    await wait(p, 600)
    assert.ok(await p.isVisible('.keypad'))
    await p.reload()
    await p.waitForSelector('.nav')
    assert.equal(await p.locator('.opening').count(), 0)
    return p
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
  const names = Object.keys(tests)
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
