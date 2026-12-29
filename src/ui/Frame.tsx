import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { Nav, TABS, place, size } from './Nav.tsx'
import { WIDE, useUi } from '../lib/ui.ts'
import { EASE, PAGE_MS, calm, enterPage } from '../lib/motion.ts'
import { dock, type Dock } from '../lib/dock.ts'
import { PAD, SIDE, beside, dockOf, lower, nearly, rim, shapeOf, shoulder, upper, type Shape } from '../lib/shape.ts'
import { comeToRest } from '../lib/rest.ts'

/** The least room Home's wallets and sliding card need. */
const LEAST = 246
/** The outline is this far inside the page, half its own width, so that the page's edge doesn't cut it. */
const IN = 0.7
/** By itself a list goes no further than `REACH`, and rather on (by this much) than back. */
const REACH = 52, ON = 12

/**
 * The page, with the nav set into its lower right. Every block marked `data-flow` is as wide as the page's
 * shape allows where it is: narrow beside the nav, and wider as it rolls over the nav's top. Block heights
 * never depend on width, so nothing jumps. When the scrolling stops, the list glides on until a block ends
 * right above the nav, so there is never a hole there. If the page has a part that stays in place (`.pin`),
 * that ends right above the nav, and everything after it is always beside the nav. A computer-sized window
 * has room for a margin beside the nav, so there the blocks stay put.
 */
export const Frame = ({ children }: { children: ReactNode }) => {
  const { tab } = useUi(), here = TABS.findIndex((x) => x.id === tab)
  const panel = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const nav = useRef<HTMLElement>(null)
  const line = useRef<SVGSVGElement>(null)
  /** Where the coin is drawn: at the open page, or on its way there. */
  const at = useRef(here)

  useLayoutEffect(() => {
    const p = panel.current!, s = scroller.current!, c = content.current!, n = nav.current!
    /**
     * `past` is how far it reaches below the nav's shoulder with nothing scrolled, which costs it no width up to `free`.
     * `c` is how round its corners are. A title has none to see, and is no place to stop at.
     */
    let blocks: { el: HTMLElement; past: number; free: number; tall: number; c: number; solid: boolean; still: boolean; at: number }[] = []
    let mine: Dock, page: Shape, side: (y: number) => number, end = 0, wide = false, raf = 0, drawn = ''
    /** The width follows from the scrolling alone. If not, there is a part that stays. */
    let flows = false

    const inset = (b: (typeof blocks)[0], y: number) => {
      const past = b.past - y
      if (flows && past <= b.free) return 0
      // What goes under the part that stays keeps the width it had beside the +.
      const low = flows ? end + past : Math.max(end + past, page.H - page.y + b.tall / 2), k = flows ? Math.min(1, (past - b.free) / 16) : 1, x = page.W - PAD
      // The first bit is softer, so its end doesn't jerk. What can't be seen yet is as wide as it will come in.
      return low - b.tall > page.H ? x - side(page.H) : beside(side, x, low - b.tall, low, b.c) * k * k * (3 - 2 * k)
    }
    const flow = () => {
      cancelAnimationFrame(raf)
      raf = 0
      const y = s.scrollTop
      for (const b of blocks) {
        const at = wide || b.still ? 0 : Math.round(inset(b, y) * 4) / 4
        if (at !== b.at) { b.at = at; b.el.style.marginRight = `${at}px` }
      }
    }
    /** Where the list comes to rest when it has stopped at `y`. */
    const goal = (y: number, way: number) => {
      // The first block that can't have the full width. If all of it is beside the nav, nothing is missing above that.
      const solid = flows ? blocks.filter((b) => b.solid) : [], i = solid.findIndex((b) => inset(b, y) >= 1), b = solid[i]
      const out = b ? Math.max(0, Math.floor(b.past - b.tall + PAD)) : y
      if (y <= out) return y
      // On until it ends above the nav, or back until the one before it does. If there's a title between them, back until it is beside the nav.
      const on = Math.ceil(b.past), above = i ? Math.ceil(solid[i - 1].past) : 0, back = Math.max(0, out - above > 2 * PAD ? out : above)
      const [near, far] = on - y - ON * way <= y - back + ON * way ? [on, back] : [back, on]
      return Math.abs(near - y) <= REACH ? near : Math.abs(far - y) <= REACH ? far : y
    }
    const rest = comeToRest(s, goal, flow)

    const paths = (d: string[], k: number) => d.forEach((x, i) => line.current!.children[2 * i + k].setAttribute('d', x))
    /** What changes while the coin glides: the nav, and the page's edge below the +. */
    const draw = () => {
      const d = dock(mine.b, mine.g, at.current)
      place(n, d)
      paths(lower({ ...page, cy: d.h - d.on.y }, IN), 1)
    }
    const measure = () => {
      mine = dockOf(n, here)
      page = shapeOf(p, mine)
      end = shoulder(page)
      wide = matchMedia(WIDE).matches
      const all = Object.values(page).join()
      if (all !== drawn) {
        drawn = all
        side = rim(page)
        size(n, mine)
        paths(upper(page, IN), 0)
        draw()
      }
      // Undo any scaling, as this can run while the page is opening or behind a sheet.
      const cr = c.getBoundingClientRect(), ck = c.offsetWidth / (cr.width || 1)
      if (wide) p.style.removeProperty('--narrow')
      else p.style.setProperty('--narrow', `${Math.round(p.offsetWidth - PAD - page.x - page.r - SIDE)}px`)
      // The card's lower right corner shares its centre with the turn above the nav.
      const pin = c.querySelector<HTMLElement>('.pin')
      const pinned = !!pin && !wide && end - (pin.firstElementChild as HTMLElement).offsetHeight - 22 >= LEAST
      flows = !wide && !pinned
      // On the page itself, so the still picture of it keeps its layout after the tab has changed.
      s.classList.toggle('pinned', pinned)
      p.style.setProperty('--pin', `${end}px`)
      p.style.setProperty('--panel-h', `${p.offsetHeight}px`)
      // Moving by keyboard must not leave the focused row under the part that stays.
      s.style.scrollPaddingTop = pinned ? `${end + 8}px` : ''
      blocks = [...c.querySelectorAll<HTMLElement>('[data-flow]')].map((el) => {
        const r = el.getBoundingClientRect(), past = (r.bottom - cr.top) * ck - end
        // What is in its lower right corner. Some hold several buttons.
        const last = (el.lastElementChild ?? el) as HTMLElement, round = parseFloat(getComputedStyle(last).borderBottomRightRadius)
        const corner = Math.min(round || 99, last.offsetHeight / 2)
        return { el, past, free: nearly(page, past, corner) ? past : 0, tall: r.height * ck, c: corner, solid: round > 0, still: pinned && !!el.closest('.pin'), at: -1 }
      })
      // At the end of a list too a block has to end right above the nav, so it scrolls as far as that takes.
      const far = cr.height * ck - s.clientHeight, last = flows && far > 0 && blocks.find((b) => b.solid && b.past >= far)
      s.style.paddingBottom = last ? `${Math.ceil(last.past) - far}px` : ''
      flow()
      rest.again()
    }
    const onScroll = () => { raf ||= requestAnimationFrame(flow) }

    s.scrollTop = 0
    measure()
    enterPage(s, c)

    // The coin glides to the open page, and the bar and the page's edge make way for it.
    const from = at.current, clock = from !== here && !calm() ? n.animate([], { duration: PAGE_MS, easing: EASE }) : null
    let glide = 0
    const go = () => {
      const k = clock?.effect!.getComputedTiming().progress ?? 1
      at.current = from + (here - from) * k
      draw()
      if (k < 1) glide = requestAnimationFrame(go)
    }
    if (from !== here) go()

    const ro = new ResizeObserver(measure)
    ro.observe(p); ro.observe(c); ro.observe(n.querySelector('.nav-on')!)
    const mo = new MutationObserver(measure)
    mo.observe(c, { childList: true, subtree: true })
    s.addEventListener('scroll', onScroll, { passive: true })
    return () => { ro.disconnect(); mo.disconnect(); rest.end(); s.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf); cancelAnimationFrame(glide); clock?.cancel() }
  }, [tab])

  return (
    <>
      <div className="panel" ref={panel}>
        <main className="scroller" ref={scroller} tabIndex={-1}>
          <div className="content" ref={content} key={tab}>{children}</div>
        </main>
        <svg className="outline" ref={line} aria-hidden="true">
          <path className="pocket-fill" /><path className="pocket-fill" /><path className="line" /><path className="line" />
          <linearGradient id="bar" gradientUnits="userSpaceOnUse" x1="0" y1="70" x2="0" y2="290"><stop /><stop offset="1" /></linearGradient>
        </svg>
      </div>
      <Nav ref={nav} />
    </>
  )
}

export const Flow = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <div data-flow className={`flow ${className}`}>{children}</div>
)
