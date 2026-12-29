/**
 * Scrolls every screen on several phone and computer sizes. Fails if anything comes too close to
 * the nav, leaves the panel, or is too small to tap. Shortened text is only noted, except on Home's four
 * buttons, whose words are always the same.
 */
const { launch, open, seed, SAFARI, NAV } = require('./lib.cjs')
const SERIOUS = /under nav|past panel|small target|too wide|no room/
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1'
let failed = 0
const run = async (b, w, h, lang, more) => {
  const p = await open(b, { w, h, touch: w < 860, sharp: 1, data: seed({ lang }), ...more })
  const bad = new Set()
  let checks = 0
  for (const tab of ['home', 'month', 'wallets', 'dhar']) {
    await p.click(NAV[tab])
    await p.waitForTimeout(900)
    const r = await p.evaluate(async () => {
      const s = document.querySelector('.scroller'),
        out = []
      let n = 0
      const nav = document.querySelector('.nav').getBoundingClientRect(),
        panel = document.querySelector('.panel').getBoundingClientRect()
      // The page's edge as it is drawn, every 3px, from a little above the nav down to the page's own lower corner. There a list is cut off, as it is all along the page's lower side.
      const edge = [],
        low = panel.bottom - parseFloat(getComputedStyle(document.querySelector('.panel')).borderTopLeftRadius)
      for (const line of document.querySelectorAll('.outline .line'))
        for (let i = 0, l = line.getTotalLength(); i < l; i += 3) {
          const q = line.getPointAtLength(i),
            x = panel.left + q.x,
            y = panel.top + q.y
          if (x > nav.left - 12 && y > nav.top - 60 && y < low) edge.push([x, y])
        }
      /** How far a block with round corners is from that edge. */
      const space = (q, c) =>
        Math.min(...edge.map(([x, y]) => Math.hypot(Math.max(q.left + c - x, 0, x - q.right + c), Math.max(q.top + c - y, 0, y - q.bottom + c)) - c))
      const max = s.scrollHeight - s.clientHeight
      for (let y = 0; y <= max; y += 23) {
        s.scrollTop = y
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
        for (const el of document.querySelectorAll('[data-flow] > *')) {
          const q = el.getBoundingClientRect()
          if (q.bottom < panel.top || q.top > panel.bottom) continue
          n++
          if (q.right > nav.left - 20 && q.bottom > nav.top - 60) {
            const far = space(q, Math.min(parseFloat(getComputedStyle(el).borderBottomRightRadius) || 0, q.height / 2))
            if (far < 4) out.push(`under nav: ${el.className} y=${y} is ${far.toFixed(1)} from the edge, right=${q.right | 0} bottom=${q.bottom | 0}`)
          }
          if (q.right > panel.right - 8) out.push('past panel: ' + el.className)
        }
      }
      s.scrollTop = 0
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      for (const el of document.querySelectorAll(
        '.content b, .content small, .content h1, .content h2, .content span, .content p, .content button',
      ))
        if (
          el.scrollWidth > el.clientWidth + 1 &&
          el.clientWidth &&
          getComputedStyle(el).display !== 'inline' &&
          !el.closest('[aria-hidden]') &&
          !el.querySelector('.notes') // the tilted paper sticks out; the text inside is checked by itself
        )
          out.push(`cut text: "${el.textContent.slice(0, 24)}" ${el.scrollWidth}>${el.clientWidth}`)
      // To the tenth of a pixel, as a phone may draw letters a little wider.
      for (const el of document.querySelectorAll('.tap b')) {
        const words = document.createRange(),
          tap = el.closest('.tap')
        words.selectNodeContents(el)
        const room =
          tap.getBoundingClientRect().right - parseFloat(getComputedStyle(tap).paddingRight) - el.getBoundingClientRect().left - words.getBoundingClientRect().width
        if (room < 2) out.push(`no room: "${el.textContent}" has ${room.toFixed(1)}`)
      }
      const tm = document.querySelector('.g-mid .big')
      if (tm) {
        const t = tm.getBoundingClientRect(),
          g = document.querySelector('.gauge').getBoundingClientRect()
        if (t.width > g.width * 0.72) out.push('gauge number too wide ' + (t.width / g.width).toFixed(2))
      }
      for (const el of document.querySelectorAll('.shell button, dialog button')) {
        const q = el.getBoundingClientRect()
        if (q.width && (q.height < 34 || q.width < 34)) out.push(`small target: ${el.className} ${q.width | 0}x${q.height | 0}`)
      }
      return { out, n }
    })
    checks += r.n
    r.out.forEach((x) => bad.add(`${tab}: ${x}`))
  }
  await p.click('.nav-add')
  await p.waitForTimeout(900)
  await p.waitForFunction(() => !document.querySelector('.lifted'), null, { timeout: 3000 }).catch(() => {})
  const over = await p.evaluate(() => {
    const d = document.querySelector('dialog')
    const o = []
    if (d.querySelector('.lifted')) o.push('small target: animation left something behind')
    if (d.scrollHeight > d.clientHeight + 1) o.push(`add sheet scrolls by ${d.scrollHeight - d.clientHeight}`)
    const q = d.getBoundingClientRect()
    if (q.left < 13 || innerWidth - q.right < 13 || q.top < 13 || innerHeight - q.bottom < 13) o.push('past panel: the add card touches an edge')
    for (const el of d.querySelectorAll('.cat-b, .chip, .hint'))
      if (el.scrollWidth > el.clientWidth + 1) o.push('cut in add: ' + el.textContent)
    return o
  })
  over.forEach((x) => bad.add(x))
  const all = [...bad],
    serious = [...all.filter((x) => SERIOUS.test(x)), ...p.errs]
  failed += serious.length
  console.log(`${serious.length ? 'FAIL' : 'ok  '} ${w}x${h} ${lang}: ${checks} positions checked`)
  serious.slice(0, 12).forEach((x) => console.log('     ' + x))
  all
    .filter((x) => !SERIOUS.test(x))
    .slice(0, 12)
    .forEach((x) => console.log('     note: ' + x))
  if (!checks) {
    failed++
    console.log('     nothing was checked')
  }
  await p.context().close()
}
;(async () => {
  const b = await launch()
  const phones = [
    [320, 568, 'bn'],
    [360, 740, 'bn'],
    [360, 640, 'en'],
    [375, 667, 'bn'],
    [390, 844, 'en'],
    [375, 762, 'en', { ua: IPHONE, screen: { width: 375, height: 812 } }], // an iPhone 13 mini with the app installed
    [430, 932, 'bn'],
    [860, 600, 'bn'],
    [1440, 900, 'en'],
  ]
  const q = SAFARI ? phones.slice(3) : phones
  await Promise.all(
    [0, 1, 2, 3, 4].map(async () => {
      while (q.length) await run(b, ...q.shift())
    }),
  )
  await b.close()
  process.exit(failed ? 1 : 0)
})()
