import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { COIN, MARK, bend, outline } from '../src/lib/shape.ts'
import { IPHONES, logoScreen } from '../src/lib/iphones.ts'

const read = (file: string) => readFileSync(new URL('../' + file, import.meta.url), 'utf8')
/** The logo's shapes in the icon files, which leave 112 round them. */
const PAGE = 'M176 112H336A64 64 0 0 1 400 176V196A48 48 0 0 1 352 244H324A64 64 0 0 0 260 308V352A48 48 0 0 1 212 400H176A64 64 0 0 1 112 336V176A64 64 0 0 1 176 112Z'
const inIcon = (d: string) => d.replace(/([MHVA])([^MHVAZ]*)/g, (_, c: string, n: string) => {
  const v = n.trim().split(' ').map(Number), m = (i: number) => (v[i] += 112)
  if (c === 'A') { m(5); m(6) } else v.forEach((_, i) => m(i))
  return c + v.join(' ')
})

test('the logo is the same one everywhere', () => {
  assert.equal(inIcon(outline(MARK)), PAGE)
  assert.ok(read('index.html').includes(`d="${outline(MARK)}"`), 'index.html')
  assert.ok(read('index.html').includes(`cx="${COIN.x}" cy="${COIN.y}" r="${COIN.r}"`), 'the coin in index.html')
  for (const f of ['public/icons/icon.svg', ...['icon_front', 'icon_mono', 'logo', 'logo_dark'].map((x) => `android/res/drawable/${x}.xml`)]) assert.ok(read(f).includes(PAGE), f)
})

test('the outline has no kinks, for any page and on the way from the logo to it', () => {
  for (const q of [36, 44, 53]) for (const w of [70, 78, 90]) for (const h of [220, 300]) for (const r of [30, 37]) {
    const s = { W: 351, H: 742, R: q, w, h, r }, { x, t } = bend(s)
    // The two curves touch where both their centres point at it.
    assert.ok(Math.abs(Math.hypot(x, t) - 1) < 1e-9)
    assert.ok(!/NaN|Infinity/.test(outline(s)) && outline(s, 0.7) !== outline(s))
  }
})

test('every iPhone has a logo screen in its exact size', () => {
  const seen = new Set<string>()
  for (const p of IPHONES) {
    const file = new URL('../public/' + logoScreen(p), import.meta.url)
    assert.ok(existsSync(file), `${logoScreen(p)} is missing: npm run logo-screens`)
    const png = readFileSync(file)
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [p.w * p.dpr, p.h * p.dpr], logoScreen(p))
    seen.add(logoScreen(p).replace('launch/', ''))
  }
  assert.deepEqual(readdirSync(new URL('../public/launch/', import.meta.url)).sort(), [...seen].sort(), 'and there are no others')
})

test('the logo screen, the strip behind the clock and the frame share their colours', () => {
  for (const f of ['src/lib/strip.ts', 'src/styles/app.css', 'public/first.js', 'android/res/values/values.xml']) for (const c of ['#f4f5fa', '#14110e']) assert.ok(read(f).includes(c), `${c} in ${f}`)
  const { background_color, theme_color } = JSON.parse(read('public/manifest.webmanifest'))
  assert.deepEqual([background_color, theme_color], ['#f4f5fa', '#f4f5fa'])
  assert.ok(read('index.html').includes('<meta name="theme-color" content="#f4f5fa" />') && read('tools/logo-screens.mjs').includes('background: #f4f5fa'))
})
