/**
 * Makes the README's moving picture: the real app, from its logo screen to a saved expense.
 *   npm run build && npm run demo               about a minute
 * The app's clock and every animation in it are moved on by hand, one frame at a time, so no frame is ever
 * missed. Each frame goes on a board with a caption, and only what changed since the last one is stored.
 */
import { CORNER, CSS, H, NAV, NOW, TOP, W, app, browser, draw, finish, mark, paged, statusBar, write } from './studio.mjs'

const FPS = 30
/** Two boards: one for computers, one for phones. x, y and k place the phone's screen. */
const BOARDS = {
  demo: { w: 1400, h: 1000, x: 772, y: 52, k: 1.05, say: { x: 80, y: 510, size: 136, line: 126, middle: true }, brand: 'left:84px;top:78px', lines: 2 },
  'demo-tall': { w: 900, h: 1330, x: 236, y: 366, k: 1.086, say: { x: 58, y: 214, size: 97, line: 97 }, brand: 'left:60px;top:54px', lines: 1 },
}
/** What the captions say, on one line or on two. */
const SAY = { open: 'Open it.', plus: 'Tap +', type: 'Type it.', what: 'Say what|it was.', done: 'Done.', flow: 'See where|it goes.', wallets: 'Every|wallet.', month: 'The whole|month.' }

/* ---- Filming ---- */
const p = await app({}, { clock: true, dpr: 2 })
await p.addInitScript(() => {
  const mine = new Map()
  // An animation the app itself has paused is left alone until the app plays it.
  const adopt = () => { for (const a of document.getAnimations()) if (!mine.has(a) && a.playState === 'running') { a.pause(); a.currentTime = 0; mine.set(a, 0) } }
  window.__step = (dt) => {
    adopt()
    for (const [a, t] of mine) {
      const end = a.effect.getComputedTiming().endTime
      if (a.playState === 'idle') mine.delete(a)
      else if (t + dt < end) { a.currentTime = t + dt; mine.set(a, t + dt) }
      else { mine.delete(a); a.finish() }
    }
  }
  window.__settle = async () => {
    for (let i = 0; i < 3; i++) await new Promise((done) => { const c = new MessageChannel(); c.port1.onmessage = done; c.port2.postMessage(0) })
    adopt()
    return getComputedStyle(document.body).backgroundColor
  }
})
await p.clock.pauseAt(NOW + 20_000)
await p.reload({ waitUntil: 'commit' })
await p.waitForSelector('.nav', { state: 'attached' })
const cdp = await p.context().newCDPSession(p)

let n = 0, say = 'open', dot = null
const boards = await Promise.all(Object.entries(BOARDS).map(([name, b]) => makeBoard(name, b)))
let queue = Promise.resolve()
const frame = async () => {
  const dt = Math.round((n + 1) * 1000 / FPS) - Math.round(n * 1000 / FPS)
  if (n++) { await p.evaluate((dt) => window.__step(dt), dt); await p.clock.runFor(dt) }
  const strip = await p.evaluate(() => window.__settle())
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true })
  await queue
  // The boards are put together while the next frame is being filmed.
  const what = { png: data, strip, dot: dot && { ...dot }, say, dt }
  queue = Promise.all(boards.map((b) => b.add(what)))
}
const hold = async (ms) => { for (let i = Math.round(ms * FPS / 1000); i > 0; i--) await frame() }
/** Moves the dot in and out, like a finger. */
const fade = async (to, frames, also) => { const from = dot.on; for (let i = 1; i <= frames; i++) { dot.on = from + (to - from) * i / frames; await also?.(i / frames); await frame() } }
const tap = async (target, after = 0) => {
  const b = await target.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2
  dot = { x, y, on: 0 }
  await fade(1, 3)
  await p.mouse.move(x, y)
  await p.mouse.down()
  await hold(70)
  await p.mouse.up()
  await fade(0, 4)
  dot = null
  await hold(after)
}
const nav = (name) => p.locator(NAV[name]), key = (k) => p.locator('.key', { hasText: new RegExp(`^${k}$`) })
/** A finger that slides over something: from and to are shares of its width. The app does the rest, as it would for a real one. */
const slide = async (target, from, to, frames, ease) => {
  const b = await target.boundingBox(), at = (k) => b.x + b.width * (from + (to - from) * ease(k)), y = b.y + b.height * 0.62
  dot = { x: at(0), y, on: 0 }
  await fade(1, 3)
  await p.mouse.move(at(0), y)
  await p.mouse.down()
  for (let i = 1; i <= frames; i++) { dot.x = at(i / frames); await p.mouse.move(dot.x, y); await frame() }
  await p.mouse.up()
  await fade(0, 4)
  dot = null
}

try {
  await hold(420)
  await p.waitForFunction(() => document.fonts.status === 'loaded')
  for (let i = 0; i < 60 && await p.evaluate(() => !!document.getElementById('launch')); i++) await frame()
  await hold(850)
  say = 'plus'; await tap(nav('add'), 560)
  say = 'type'; await tap(key(1)); await tap(key(8)); await tap(key(5), 260)
  say = 'what'; await tap(p.locator('.cat-b', { hasText: 'Food' }), 420)
  say = 'done'; await hold(1500)
  say = 'flow'; await slide(p.locator('.slides'), 0.8, 0.25, 8, (k) => k ** 1.6); await hold(1900)
  say = 'wallets'; await tap(nav('wallets'), 1500)
  say = 'month'; await tap(nav('month'), 1300); await slide(p.locator('.graph'), 0.97, 0.36, 26, (k) => k * k * (3 - 2 * k)); await hold(1100)
  say = 'open'
  await queue
  await Promise.all(boards.map((b) => b.end()))
  await finish()
} catch (e) { console.error(e); await finish(1) }

/* ---- Putting it together ---- */
async function makeBoard(name, { w, h, x, y, k, say, brand, lines }) {
  const at = `left:${x / k}px;top:${y / k}px;zoom:${k}`
  const under = await draw(w, h, paged(w, h, `<div class="abs brand" style="${brand}">${mark(58)}Finora</div><div class="phone" style="${at};filter:drop-shadow(0 40px 50px rgb(30 32 45/.28))"><i class="slab"></i></div>`))
  const over = await draw(w, h, `<div class="phone" style="${at}">${statusBar}<i class="home"></i></div>`)
  const page = await browser.newPage()
  await page.setContent(`<style>${CSS}</style><canvas></canvas>`)
  await page.evaluate(async (o) => {
    await document.fonts.load('700 100px Sans')
    const load = async (png) => createImageBitmap(await (await fetch('data:image/png;base64,' + png)).blob())
    const c = document.querySelector('canvas'), g = c.getContext('2d', { willReadFrequently: true }), under = await load(o.under), over = await load(o.over)
    c.width = o.w; c.height = o.h
    g.imageSmoothingQuality = 'high'
    const phone = [o.x, o.y, o.W * o.k, o.H * o.k].map(Math.round)
    let last, wide = 0, said = { now: null, was: null, k: 1 }
    const text = (s, alpha, dy) => {
      if (!s || alpha <= 0) return
      const rows = o.lines === 1 ? [s.replace('|', ' ')] : s.split('|'), { x, y, size, line, middle } = o.say
      g.globalAlpha = alpha
      g.fillStyle = '#161618'
      g.font = `700 ${size}px Sans`
      g.letterSpacing = `${-0.062 * size}px`
      g.textBaseline = 'alphabetic'
      rows.forEach((r, i) => {
        g.fillText(r, x, y + dy + (middle ? size * 0.36 - (rows.length - 1) * line / 2 : size * 0.36) + i * line)
        wide = Math.max(wide, g.measureText(r).width)
      })
      g.globalAlpha = 1
    }
    const encode = async (x, y, w, h, q) => {
      const t = new OffscreenCanvas(w, h)
      t.getContext('2d').drawImage(c, x, y, w, h, 0, 0, w, h)
      const bytes = new Uint8Array(await (await t.convertToBlob({ type: 'image/webp', quality: q })).arrayBuffer())
      let s = ''
      for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768))
      return btoa(s)
    }
    window.paint = (screen, { strip, dot, say }) => {
      if (say !== said.now) said = { was: said.now, now: say, k: said.now ? 0 : 1 }
      else said.k = Math.min(1, said.k + 1 / 8)
      g.clearRect(0, 0, o.w, o.h)
      g.drawImage(under, 0, 0)
      g.save()
      g.beginPath()
      g.roundRect(...phone, o.corner * o.k)
      g.clip()
      g.fillStyle = strip
      g.fillRect(...phone)
      g.drawImage(screen, o.x, o.y + o.top * o.k, o.W * o.k, (o.H - o.top) * o.k)
      if (dot && dot.on > 0) {
        g.globalAlpha = dot.on
        g.beginPath()
        g.arc(o.x + dot.x * o.k, o.y + (o.top + dot.y) * o.k, (30 - 6 * dot.on) * o.k, 0, 7)
        g.fillStyle = 'rgb(40 42 52 / .4)'; g.fill()
        g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke()
        g.globalAlpha = 1
      }
      g.restore()
      g.drawImage(over, 0, 0)
      const e = said.k * said.k * (3 - 2 * said.k)
      text(said.was, 1 - e * 2.8, -26 * e)
      text(said.now, (e - 0.36) / 0.64, 26 * (1 - e))
    }
    /** The changed box since the last frame, or nothing. */
    window.add = async (f) => {
      paint(await load(f.png), f)
      const now = new Uint32Array(g.getImageData(0, 0, o.w, o.h).data.buffer)
      let l = o.w, t = o.h, r = -1, b = -1
      if (!last) { l = t = 0; r = o.w - 1; b = o.h - 1 }
      else for (let y = 0; y < o.h; y++) {
        const row = y * o.w
        let x = 0
        while (x < o.w && now[row + x] === last[row + x]) x++
        if (x === o.w) continue
        let z = o.w - 1
        while (now[row + z] === last[row + z]) z--
        if (x < l) l = x
        if (z > r) r = z
        if (y < t) t = y
        b = y
      }
      const first = !last
      last = now
      if (r < 0) return null
      l &= ~1; t &= ~1
      return { x: l, y: t, w: r - l + 1, h: b - t + 1, data: await encode(l, t, r - l + 1, b - t + 1, first ? 0.86 : o.quality) }
    }
    /** The way back to the first frame, so that it can start over. */
    window.back = async (f, k) => {
      const old = window.still ??= await createImageBitmap(c)
      paint(await load(f.png), f)
      g.globalAlpha = 1 - k
      g.drawImage(old, 0, 0)
      g.globalAlpha = 1
      // The captions, even the longest one, and the phone, but not the corners: those are see-through.
      const x = o.say.x & ~1, y = Math.min(o.y, o.say.y - o.say.size) & ~1, w = Math.round(Math.max(o.x + o.W * o.k, o.say.x + wide)) + 2 - x, h = Math.round(o.y + o.H * o.k) + 2 - y
      return { x, y, w, h, data: await encode(x, y, w, h, o.quality) }
    }
    window.still1 = () => encode(0, 0, o.w, o.h, 0.86)
  }, { under, over, w, h, x, y, k, say, lines, W, H, top: TOP, corner: CORNER, quality: 0.5 })
  const frames = []
  let first
  return {
    async add(f) {
      const { say: s, ...rest } = f, what = { ...rest, say: SAY[s] }
      first ??= what
      const part = await page.evaluate((f) => window.add(f), what)
      if (part) frames.push({ ...part, ms: f.dt }); else frames.at(-1).ms += f.dt
      if (s === 'done' && !this.calm && frames.length > 5 && ++this.seen === 30) { this.calm = true; write(`${name}-still`, Buffer.from(await page.evaluate(() => window.still1()), 'base64'), w, h) }
    },
    seen: 0,
    async end() {
      for (let i = 1; i <= 9; i++) frames.push({ ...await page.evaluate(([f, k]) => window.back(f, k), [first, i / 9]), ms: 33 })
      const bytes = join(frames, w, h)
      write(name, bytes, w, h)
      console.log(`   ${frames.length} frames, ${(frames.reduce((s, f) => s + f.ms, 0) / 1000).toFixed(1)} seconds`)
    },
  }
}
/** Joins single WebP pictures into a moving one. https://developers.google.com/speed/webp/docs/riff_container */
function join(frames, w, h) {
  const u24 = (v) => Buffer.from([v & 255, (v >> 8) & 255, (v >> 16) & 255])
  const chunk = (id, ...parts) => {
    const body = Buffer.concat(parts), size = Buffer.alloc(4)
    size.writeUInt32LE(body.length)
    return Buffer.concat([Buffer.from(id), size, body, Buffer.alloc(body.length % 2)])
  }
  /** Only the picture itself out of a single WebP: its colours, and how see-through it is. */
  const inside = (file) => {
    const out = []
    for (let i = 12; i < file.length;) {
      const id = file.toString('latin1', i, i + 4), size = file.readUInt32LE(i + 4), end = i + 8 + size + (size % 2)
      if (['VP8 ', 'VP8L', 'ALPH'].includes(id)) out.push(file.subarray(i, end))
      i = end
    }
    return Buffer.concat(out)
  }
  const body = Buffer.concat([
    Buffer.from('WEBP'),
    chunk('VP8X', Buffer.from([0x12, 0, 0, 0]), u24(w - 1), u24(h - 1)),
    chunk('ANIM', Buffer.alloc(4), Buffer.alloc(2)),
    ...frames.map((f) => chunk('ANMF', u24(f.x / 2), u24(f.y / 2), u24(f.w - 1), u24(f.h - 1), u24(f.ms), Buffer.from([2]), inside(Buffer.from(f.data, 'base64')))),
  ])
  const size = Buffer.alloc(4)
  size.writeUInt32LE(body.length)
  return Buffer.concat([Buffer.from('RIFF'), size, body])
}
