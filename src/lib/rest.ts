import { calm } from './motion.ts'

/** Nothing has moved for this long (ms), so the scrolling is over. A wheel goes in steps, and there's a pause between them. */
const STILL = 60, WHEEL = 200
/** A page can move an iPhone's list by whole pixels only, which shows at the end of a glide. The phone itself can do better. */
const iphone = CSS.supports('-webkit-touch-callout', 'none')

/**
 * Where a list comes to rest. When a finger or a wheel has moved it and it has stopped, it glides on to
 * `goal`, which gets the place and the way it went (1 is down the page). `drawn` runs after every step.
 */
export const comeToRest = (s: HTMLElement, goal: (y: number, way: number) => number, drawn: () => void) => {
  let held = false, own = false, hand = -1e9, y = 0, way = 0, raf = 0, pause = STILL
  let timer: ReturnType<typeof setTimeout> | undefined
  const halt = () => { clearTimeout(timer); cancelAnimationFrame(raf); raf = 0 }

  const rest = () => {
    const from = s.scrollTop, to = goal(from, way)
    if (calm() || Math.abs(to - from) < 1) return
    if (iphone) return s.scrollTo({ top: to, behavior: 'smooth' })
    const t0 = performance.now()
    let was = from
    const step = () => {
      // Whatever else scrolls it comes first.
      if (Math.abs(s.scrollTop - was) > 2) return void (raf = 0)
      // The app's spring, the same as EASE in motion.ts. The screen can only show whole dots.
      const k = (performance.now() - t0) / 80, left = Math.round((from - to) * (1 + k) * Math.exp(-k) * devicePixelRatio) / devicePixelRatio
      s.scrollTop = to + left
      was = s.scrollTop
      drawn()
      raf = left ? requestAnimationFrame(step) : 0
    }
    raf = requestAnimationFrame(step)
  }
  /** Looks again once nothing moves, for example when the list has changed. Until somebody has scrolled, it stays where it is. */
  const again = () => { clearTimeout(timer); if (own && !held && !raf) timer = setTimeout(rest, pause) }

  const on = {
    scroll: () => {
      const now = s.scrollTop
      if (now !== y) way = Math.sign(now - y)
      y = now
      own ||= held || performance.now() - hand < 300
      again()
    },
    touchstart: () => { held = true; pause = STILL; halt() },
    touchend: (e: TouchEvent) => { held = e.touches.length > 0; hand = performance.now(); again() },
    wheel: () => { hand = performance.now(); pause = WHEEL; halt() },
  }
  const list = Object.entries({ ...on, touchcancel: on.touchend }) as [string, EventListener][]
  for (const [k, f] of list) s.addEventListener(k, f, { passive: true })
  return { again, end: () => { halt(); for (const [k, f] of list) s.removeEventListener(k, f) } }
}
