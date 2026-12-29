/** Shared by pictures.mjs and demo.mjs: opens the built app with made-up entries, and holds the brand's look. */
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { MARK, outline } from '../src/lib/shape.ts'

export const root = fileURLToPath(new URL('..', import.meta.url))
export const { seed, NOW, NAV } = createRequire(import.meta.url)('../tests/browser/lib.cjs')
/** An iPhone 16: its screen, the strip behind the clock and the corner. */
export const W = 393, H = 852, TOP = 59, CORNER = 55
const PORT = 4189, HOME = `http://localhost:${PORT}/`
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1'
const SMS = 'Payment Tk 300.00 to SHOPNO-RM12345 successful. Fee Tk 0.00. Balance Tk 1,998.50. TrxID AB12CD34EF'

const server = await preview({ root, logLevel: 'error', preview: { port: PORT, strictPort: true, host: 'localhost' } })
export const browser = await chromium.launch({ channel: 'chrome' })
export const finish = async (code = 0) => { await browser.close(); await server.close(); process.exit(code) }

/** Opens the app as an iPhone would show it, or on a computer. `clock` stops its time, to be moved on by hand. */
export const app = async (settings = {}, { desk = false, tall = 0, dpr = 3, clock = false } = {}) => {
  const ctx = await browser.newContext(desk ? { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 }
    : { viewport: { width: W, height: tall || H - TOP }, screen: { width: W, height: H }, deviceScaleFactor: dpr, hasTouch: true, isMobile: true, userAgent: IOS })
  const p = await ctx.newPage()
  p.setDefaultTimeout(8000)
  p.on('pageerror', (e) => console.error('In the app:', e.message))
  if (!desk) await (await ctx.newCDPSession(p)).send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: 34, bottomMax: 34 } })
  if (clock) await p.clock.install({ time: NOW })
  await p.addInitScript(([shift, sms]) => {
    const Real = Date
    if (shift) window.Date = class extends Real { constructor(...a) { a.length ? super(...a) : super(Real.now() + shift) } static now() { return Real.now() + shift } }
    localStorage.setItem('installLater', '1')
    navigator.clipboard.readText = async () => sms
  }, [clock ? 0 : NOW - Date.now(), SMS])
  await p.goto(HOME)
  await p.waitForSelector('.shell')
  await p.evaluate((d) => new Promise((done) => {
    const r = indexedDB.open('finora', 1)
    r.onsuccess = () => {
      const db = r.result, tx = db.transaction(['wallets', 'txns', 'bills', 'kv'], 'readwrite')
      for (const s of ['wallets', 'txns', 'bills']) d[s].forEach((x) => tx.objectStore(s).put(x))
      tx.objectStore('kv').put(d.settings)
      tx.oncomplete = () => { db.close(); done() }
    }
  }), seed(settings))
  if (clock) return p
  await p.reload()
  await p.waitForSelector('.nav')
  await p.waitForSelector('#launch', { state: 'detached' })
  await p.waitForTimeout(1500)
  return p
}

const b64 = (file) => readFileSync(root + file).toString('base64')
const svg = (file) => `data:image/svg+xml;base64,${b64(file)}`
export const mark = (size) => `<svg width="${size}" height="${size}" viewBox="0 0 288 288"><path fill="url(#ch)" d="M64 0H224A64 64 0 0 1 288 64V84A48 48 0 0 1 240 132H212A64 64 0 0 0 148 196V240A48 48 0 0 1 100 288H64A64 64 0 0 1 0 224V64A64 64 0 0 1 64 0Z"/><circle fill="url(#pe)" cx="228" cy="228" r="60"/></svg>`
export const statusBar = '<div class="bar"><span>6:00</span><b></b><svg width="27" height="13" fill="none" stroke="currentColor"><rect x=".5" y=".5" width="22" height="12" rx="3.8" opacity=".45"/><rect x="2" y="2" width="16" height="9" rx="2.4" fill="currentColor" stroke="none"/><path d="M24.5 4.6v4" stroke-width="1.6" stroke-linecap="round" opacity=".5"/></svg></div>'
/** The app's own shape: a page with a pocket in its corner, and the + button in there. */
export const paged = (w, h, inside, pocket = 176) => {
  const gap = 18, d = pocket - gap
  return `<div class="abs board" style="inset:0;clip-path:path('${outline({ ...MARK, W: w, H: h, x: d / 2, y: d / 2, r: d / 2 + gap, w: pocket, q: 64 })}')">${inside}</div>
    <div class="abs coin" style="right:0;bottom:0;width:${d}px;height:${d}px;box-shadow:inset 0 0 0 1.5px rgb(255 255 255/.8)"><svg width="${d * 0.4}" viewBox="0 0 24 24" fill="none" stroke="#1a1a1c" stroke-width="2.3" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></div>`
}

export const CSS = `
@font-face { font-family: Sans; font-weight: 400 700; src: url(data:font/woff2;base64,${b64('node_modules/@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2')}) }
@font-face { font-family: Bangla; font-weight: 100 800; src: url(data:font/woff2;base64,${b64('node_modules/@fontsource-variable/anek-bangla/files/anek-bangla-bengali-wght-normal.woff2')}) }
* { box-sizing: border-box; margin: 0 } body { font: 500 30px/1.28 Sans, Bangla, sans-serif; color: #161618; -webkit-font-smoothing: antialiased; background: transparent }
svg, img { display: block } .abs, .phone, .note, .spend { position: absolute }
.board { overflow: hidden; background: radial-gradient(80% 90% at 82% 34%, #fbf8ee 0, #ece8dc 34%, transparent 70%), linear-gradient(118deg, #f4f5f9, #dcdde3 62%, #cfd0d8) }
h1 { font-weight: 700; letter-spacing: -.066em; line-height: .88 } h2 { font-weight: 700; letter-spacing: -.055em; line-height: .95 } p { letter-spacing: -.02em; color: #44454c }
.phone { width: ${W}px; height: ${H}px; perspective: 1900px } .body { position: absolute; inset: 0; transform-style: preserve-3d }
.slab { position: absolute; inset: -10px; border-radius: ${CORNER + 10}px; background: linear-gradient(100deg, #a9a9af, #55555b 18%, #3a3a3e 50%, #6d6d74 84%, #b9b9bf) } .slab:first-child { background: #101011; box-shadow: inset 0 0 0 2px #77777d }
.face { position: absolute; inset: 0; border-radius: ${CORNER}px; overflow: hidden; transform: translateZ(.6px) } .face img { width: ${W}px }
.bar { height: ${TOP}px; padding: 4px 30px 0 44px; display: flex; justify-content: space-between; align-items: center; font: 600 17px/1 Sans; letter-spacing: -.02em } .bar b { position: absolute; left: 50%; top: 13px; width: 122px; height: 35px; margin-left: -61px; border-radius: 99px; background: #050505 }
.home { position: absolute; left: 50%; bottom: 8px; width: 136px; height: 5px; margin-left: -68px; border-radius: 9px; background: currentColor }
.note { width: 300px; height: 132px; border-radius: 7px; outline: 1.5px solid rgb(23 101 63 / .5); outline-offset: -7px; box-shadow: inset 0 0 0 1px rgb(255 255 255 / .5), 0 16px 34px rgb(30 50 38 / .22);
  background: url(${svg('src/art/shapla.svg')}) right 26px center / auto 84% no-repeat, linear-gradient(90deg, rgb(23 101 63 / .35) 1px, rgb(255 255 255 / .6) 1px 5px, rgb(23 101 63 / .35) 5px) 40% 0 / 6px 100% no-repeat, url(${svg('src/art/waves.svg')}) center / cover, linear-gradient(100deg, #a4cfa9, #e4ebcb 38%, #f2e2ca 60%, #a9d2ab) }
.coin { border-radius: 50%; display: grid; place-items: center; background: radial-gradient(110% 80% at 105% 0, rgb(255 255 255 / .85) 30%, transparent 62%), linear-gradient(140deg, #f3ecd8, #d3c8a8) }
.spend { display: flex; align-items: center; gap: 14px; height: 78px; padding: 0 28px 0 11px; border-radius: 99px; background: #fafafc; box-shadow: 0 18px 40px rgb(40 42 55 / .16), 0 2px 5px rgb(40 42 55 / .08); font-size: 27px; letter-spacing: -.03em; white-space: nowrap }
.spend i { width: 56px; height: 56px; border-radius: 50%; background: #ecedf1; display: grid; place-items: center } .spend svg { width: 29px } .spend b { font-weight: 560 } .spend span { font-weight: 650; margin-left: 8px }
.brand { display: flex; align-items: center; gap: 18px; font-size: 40px; font-weight: 650; letter-spacing: -.045em }`
const DEFS = '<svg width="0" height="0" style="position:absolute"><defs><linearGradient id="ch" x2=".7" y2="1"><stop stop-color="#505053"/><stop offset="1" stop-color="#2c2c2f"/></linearGradient><linearGradient id="pe" x2="1" y2="1"><stop stop-color="#fbf6e6"/><stop offset=".55" stop-color="#e2d8bb"/><stop offset="1" stop-color="#c9bc96"/></linearGradient></defs></svg>'

/** Draws a picture, and gives it back as a PNG with see-through corners. */
export const draw = async (w, h, body, css = '', scale = 1) => {
  const p = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: scale })
  await p.setContent(`<style>${CSS}${css}</style>${DEFS}${body}`)
  await p.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]))
  await p.waitForTimeout(250)
  const png = await p.screenshot({ omitBackground: true })
  await p.close()
  return png.toString('base64')
}
/** Saves it for the README. */
export const save = async (name, w, h, body, css, { quality = 0.86, scale = 1 } = {}) => {
  const png = await draw(w, h, body, css, scale), p = await browser.newPage()
  const webp = await p.evaluate(async ([png, q]) => {
    const i = new Image()
    i.src = 'data:image/png;base64,' + png
    await i.decode()
    const c = document.createElement('canvas')
    c.width = i.width; c.height = i.height
    c.getContext('2d').drawImage(i, 0, 0)
    return c.toDataURL('image/webp', q).split(',')[1]
  }, [png, quality])
  await p.close()
  write(name, Buffer.from(webp, 'base64'), w * scale, h * scale)
}
export const write = (name, bytes, w, h) => {
  writeFileSync(`${root}docs/images/${name}.webp`, bytes)
  console.log(`${name}.webp`.padEnd(20), `${w}x${h}`.padEnd(12), `${Math.round(bytes.length / 1024)} KB`)
}
