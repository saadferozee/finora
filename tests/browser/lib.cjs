/** Shared by the browser checks: opens the built app on a fake phone, filled with sample data. */
const { chromium, webkit } = require('playwright-core')

/** WebKit is Safari's engine. Pass "webkit" to use it; Chrome is the default. */
const SAFARI = process.argv.includes('webkit')
const URL0 = 'http://localhost:4179/'
const day = 86400000

/**
 * The app always believes it is 6 PM, so results don't depend on when you run this.
 * Set FINORA_DATE=2027-01-01 to try another day.
 */
const NOW = (() => {
  const d = process.env.FINORA_DATE ? new Date(process.env.FINORA_DATE + 'T00:00') : new Date()
  return d.setHours(18, 0, 0, 0)
})()
const SHIFT = NOW - Date.now()
const shiftClock = (shift) => {
  const Real = Date
  /** Lets time pass, as if the phone had been put away and picked up again. */
  window.__later = (ms) => {
    shift += ms
    document.dispatchEvent(new Event('visibilitychange'))
  }
  window.Date = class extends Real {
    constructor(...a) {
      if (a.length) super(...a)
      else super(Real.now() + shift)
    }
    static now() {
      return Real.now() + shift
    }
  }
}

/** Two months of believable entries. All names are made up. */
function seed(o = {}, now = NOW) {
  const at = (d, h, m = 0) => {
    const x = new Date(now - d * day)
    x.setHours(h, m, 0, 0)
    return x.getTime()
  }
  const T = (n) => Math.round(n * 100)
  let i = 0
  const id = () => 's' + ++i
  const wallets = [
    ['cash', '', 15800],
    ['bkash', '', 9200],
    ['bank', 'BRAC Bank', 6200],
    ['nagad', '', 2100],
    ['savings', '', 24000],
  ].map(([kind, name, b], k) => ({ id: kind, kind, name, base: T(b), spendable: kind !== 'savings', order: k }))
  const txns = []
  const e = (c, a, w, d, h, x = {}) =>
    txns.push({ id: id(), type: 'expense', category: c, amount: T(a), walletId: w, at: at(d, h), ...x })
  for (let d = 0; d < 60; d++) {
    if (d % 7 !== 5) e('ride', d % 3 ? 40 : 60, 'cash', d, 9)
    e('snacks', 15 + (d % 3) * 10, 'cash', d, 11)
    if (d % 2) e('food', 120 + (d % 5) * 30, 'bkash', d, 14)
    if (d % 6 === 3) e('bazar', 640 + d * 9, 'cash', d, 18)
    if (d % 9 === 4) e('hangout', 450, 'bkash', d, 20, { note: 'Dhanmondi with friends' })
    if (d % 15 === 6) e('recharge', 199, 'bkash', d, 12)
    if (d % 20 === 8) e('shopping', 1850, 'bank', d, 17)
  }
  txns.push({ id: id(), type: 'income', category: 'salary', amount: T(35000), walletId: 'bank', at: at(22, 11) })
  txns.push({ id: id(), type: 'income', category: 'tuition', amount: T(6000), walletId: 'bkash', at: at(12, 19) })
  txns.push({ id: id(), type: 'transfer', amount: T(3000), fee: T(55.5), walletId: 'bkash', toWalletId: 'cash', at: at(5, 16) })
  txns.push({ id: id(), type: 'dhar', dir: 'out', person: 'Rafi', amount: T(1500), walletId: 'cash', at: at(6, 21) })
  txns.push({ id: id(), type: 'dhar', dir: 'out', person: 'Nusrat', amount: T(500), walletId: 'bkash', at: at(3, 13) })
  txns.push({ id: id(), type: 'dhar', dir: 'in', person: 'Tanvir Bhai', amount: T(800), walletId: 'cash', at: at(9, 13) })
  const past = txns.filter((t) => t.at <= now)
  const bills = [
    { id: 'b1', kind: 'rent', name: '', amount: T(8000), day: 7 },
    { id: 'b2', kind: 'wifi', name: '', amount: T(800), day: 10 },
  ]
  for (const [b, a] of [
    ['b1', 8000],
    ['b2', 800],
  ])
    past.push({
      id: id(),
      type: 'expense',
      category: 'bills',
      billId: b,
      amount: T(a),
      walletId: 'bank',
      at: at(b === 'b1' ? 20 : 17, 10),
    })
  return {
    wallets,
    txns: past,
    bills,
    settings: {
      id: 'settings',
      lang: 'en',
      theme: 'light',
      hidden: false,
      monthly: T(35000),
      payday: 5,
      saving: T(5000),
      onboarded: true,
      startedAt: now - 58 * day,
      lastWalletId: 'cash',
      salarySnooze: '',
      billsHintDone: true,
      navHintDone: true,
      lastBackup: 0,
      ...o,
    },
  }
}
async function open(browser, { w = 390, h = 844, data, ua, touch = true, clip, sharp = 2, screen } = {}) {
  const ctx = await browser.newContext({
    viewport: { width: w, height: h },
    screen,
    deviceScaleFactor: sharp,
    hasTouch: touch,
    isMobile: touch,
    userAgent: ua,
  })
  await ctx.addInitScript(shiftClock, SHIFT)
  const page = await ctx.newPage()
  page.errs = []
  page.setDefaultTimeout(8000)
  // A private clipboard: the real one is shared by every test running at the same time.
  if (clip)
    await page.addInitScript(() => {
      let c = ''
      window.__clip = (t) => {
        c = t
      }
      navigator.clipboard.readText = async () => c
    })
  // Safari prints a notice about the Android-only viewport setting. It is harmless.
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('interactive-widget')) page.errs.push(m.text())
  })
  page.on('pageerror', (e) => page.errs.push('PAGEERR ' + e.message))
  await page.addInitScript(() => localStorage.setItem('installLater', '1'))
  await page.goto(URL0)
  await page.waitForSelector('.shell')
  if (data) {
    await page.evaluate(
      (d) =>
        new Promise((res, rej) => {
          const r = indexedDB.open('finora', 1)
          r.onsuccess = () => {
            const db = r.result,
              tx = db.transaction(['wallets', 'txns', 'bills', 'kv'], 'readwrite')
            d.wallets.forEach((x) => tx.objectStore('wallets').put(x))
            d.txns.forEach((x) => tx.objectStore('txns').put(x))
            d.bills.forEach((x) => tx.objectStore('bills').put(x))
            tx.objectStore('kv').put(d.settings)
            tx.oncomplete = () => {
              db.close()
              res()
            }
            tx.onerror = rej
          }
        }),
      data,
    )
    await page.reload()
    await page.waitForSelector('.nav')
  }
  // The logo screen opens first. It has tests of its own.
  await page.waitForSelector('#launch', { state: 'detached' })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(1000)
  return page
}
/** The nav's buttons by name, from the top down. */
const NAV = Object.fromEntries(['add', 'home', 'month', 'wallets', 'dhar'].map((name, i) => [name, `.nav > .nav-b:nth-child(${i + 1})`]))
/** FINORA_CHROME=path/to/chrome.exe takes another version of Chrome, such as the oldest one that the Android app works with. */
const CHROME = process.env.FINORA_CHROME ? { executablePath: process.env.FINORA_CHROME } : { channel: 'chrome' }
const launch = () => (SAFARI ? webkit.launch() : chromium.launch(CHROME))
module.exports = { launch, open, seed, URL0, NOW, SAFARI, NAV }
