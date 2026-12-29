import { FADE, calm } from './motion.ts'
import { COIN, MARK, dockOf, outline, shapeOf } from './shape.ts'
import { paintStrip } from './strip.ts'

/** How long the logo is seen, at the least, and how long the opening takes. */
const HOLD = 250, MS = 700
/** It starts slowly, because it starts by itself. What follows a finger starts at once. */
const OPEN = 'cubic-bezier(.6, 0, .1, 1)'

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
/** Until frames come on time. A slow phone is still busy with the new page, and would skip the beginning. */
const steady = () => new Promise<void>((done) => {
  const began = performance.now()
  let last = 0
  const frame = (t: number) => {
    if ((last && t - last < 40) || t - began > 500) return done()
    last = t
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
})

/**
 * Opens the app out of its logo screen (#launch in index.html). The logo is the app's own page, small:
 * a page with a pocket, and a coin where the + button is. So it grows into the real page, which is seen
 * through it, while the coin lands on the + button and the rest of the nav unfolds from there.
 * The page is ready under it the whole time, and can already be tapped.
 */
export const launch = async (now: boolean) => {
  const html = document.documentElement, screen = document.getElementById('launch')!
  // The page's own entrances, and the strip behind the clock, wait for this.
  const begin = () => { html.classList.remove('held'); paintStrip(html.dataset.theme === 'dark', !!document.querySelector('.covered')) }
  const done = () => { screen.remove(); html.classList.remove('landing'); delete html.dataset.launch }
  try {
    if (!now) {
      const seen = performance.getEntriesByType('paint')[0]?.startTime ?? performance.now()
      await Promise.all([wait(seen + HOLD - performance.now()), Promise.race([document.fonts.ready, wait(600)])])
    }
    if (document.hidden) { begin(); return done() }
    // With a card on top, or the first page already tapped away, there is nothing for the logo to open into.
    if (now || calm() || document.querySelector('dialog') || !document.querySelector('.nav, .brand')) {
      begin()
      screen.animate({ opacity: [1, 0] }, { duration: 200, easing: FADE, fill: 'forwards' }).onfinish = done
      return
    }
    html.classList.add('landing')
    const play = prepare(screen, done)
    await steady()
    begin()
    play()
  } catch (e) { console.error(e); begin(); done() }
}

/** Sets the opening up. It stands still, looking just like the logo screen, until the function it returns is called. */
const prepare = (screen: HTMLElement, done: () => void) => {
  const svg = screen.querySelector('svg')!, logo = svg.getBoundingClientRect(), k = logo.width / MARK.W, back = getComputedStyle(screen).backgroundColor
  const nav = document.querySelector<HTMLElement>('.nav'), panel = document.querySelector<HTMLElement>('.panel')!
  const waiting: Animation[] = []
  const move = (el: Element, frames: PropertyIndexedKeyframes, how?: KeyframeAnimationOptions) => {
    const a = el.animate(frames, { duration: MS, easing: OPEN, fill: 'forwards', ...how })
    a.pause()
    waiting.push(a)
    return a
  }
  const play = () => waiting.forEach((a) => a.play())

  // The first time there is no nav yet, and the logo goes to its place at the top of the Welcome page.
  if (!nav) {
    const mark = panel.querySelector('.mark')!, to = mark.getBoundingClientRect()
    svg.style.transformOrigin = '0 0'
    move(screen, { backgroundColor: [back, 'transparent'] }, { duration: MS * 0.6, easing: FADE })
    // The rest comes in once the logo has passed.
    for (const x of [mark.nextElementSibling!, ...panel.querySelectorAll('.brand ~ *')]) move(x, { opacity: [0, 1] }, { delay: MS * 0.45, duration: MS * 0.7, easing: FADE, fill: 'backwards' })
    move(svg, { transform: ['none', `translate(${to.x - logo.x}px, ${to.y - logo.y}px) scale(${to.width / logo.width})`] }).onfinish = done
    return play
  }

  const box = screen.getBoundingClientRect(), page = panel.getBoundingClientRect(), open = [...nav.children].findIndex((x) => x.hasAttribute('aria-current')) - 1
  const shape = shapeOf(panel, dockOf(nav, open)), big = { q: shape.R, ...shape, left: page.x - box.x, top: page.y - box.y }
  const small = { ...MARK, left: logo.x - box.x, top: logo.y - box.y } satisfies typeof big
  for (const a of Object.keys(MARK) as (keyof typeof MARK)[]) small[a] *= k

  // The coin turns into the + button on its way there, and the bar unfolds from under it.
  // This nav is a copy. The real one is in place already, and can be tapped.
  const twin = nav.cloneNode(true) as HTMLElement, coin = document.createElement('i')
  const add = nav.querySelector<HTMLElement>('.nav-add')!, to = add.getBoundingClientRect(), d = add.offsetWidth
  twin.inert = true
  twin.style.transformOrigin = `50% ${d / 2}px`
  twin.append(coin)
  coin.className = 'coin'
  coin.style.cssText = `width:${d}px;height:${d}px`
  const dx = logo.x + COIN.x * k - to.x - to.width / 2, dy = logo.y + COIN.y * k - to.y - to.height / 2
  const flight = move(twin, {
    transform: [`translate(${dx}px, ${dy}px) scale(${(2 * COIN.r * k) / d})`, 'none'],
    clipPath: [`inset(0px 0px ${nav.offsetHeight - d}px 0px round 99px)`, 'inset(-24px -24px -24px -24px round 99px)'],
  })

  // What is on the page grows with it.
  const content = panel.querySelector<HTMLElement>('.content')!
  content.style.transformOrigin = '0 0'
  const growth = move(content, { transform: [`translate(${small.left - big.left}px, ${small.top - big.top}px) scale(${small.W / big.W})`, 'none'] })

  // The frame round the page, with a hole that grows. The logo's own colour fades away inside the hole.
  const ink = svg.querySelector('path')!, frame = ink.cloneNode() as SVGPathElement, line = ink.cloneNode() as SVGPathElement
  svg.querySelector('circle')!.remove()
  frame.setAttribute('class', 'frame')
  line.setAttribute('class', 'line')
  ink.before(frame)
  ink.after(line)
  move(frame, { fill: [back, getComputedStyle(document.querySelector('.shell')!).backgroundColor] }, { duration: MS * 0.6, easing: FADE })
  // Left to itself, a phone fades these even while it is too busy to draw the shape. So they follow the shape.
  const fades = [move(ink, { opacity: [1, 0] }, { duration: MS * 0.5, easing: FADE }), move(line, { opacity: [0, 1] }, { duration: MS * 0.5, easing: FADE }),
    move(coin, { opacity: [1, 0] }, { delay: MS * 0.3, duration: MS * 0.4, easing: FADE, fill: 'both' })]
  waiting.splice(-fades.length)

  const draw = (p: number) => {
    const s = { ...big }
    for (const a of Object.keys(big) as (keyof typeof big)[]) s[a] = small[a] + (big[a] - small[a]) * p
    const d = outline(s)
    svg.setAttribute('viewBox', `${-s.left} ${-s.top} ${box.width} ${box.height}`)
    frame.setAttribute('d', `M${-s.left} ${-s.top}h${box.width}v${box.height}h${-box.width}Z${d}`)
    ink.setAttribute('d', d)
    line.setAttribute('d', outline(s, 0.7))
    for (const a of fades) a.currentTime = flight.currentTime
  }
  draw(0)
  screen.append(twin)
  screen.classList.add('opens')
  const step = () => {
    const p = flight.effect!.getComputedTiming().progress ?? 1
    if (p < 1) { draw(p); requestAnimationFrame(step); return }
    growth.cancel()
    content.style.transformOrigin = ''
    done()
  }
  return () => { play(); step() }
}
