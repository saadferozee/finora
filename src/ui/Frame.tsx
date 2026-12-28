import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Nav } from './Nav.tsx'
import { WIDE, useUi } from '../lib/ui.ts'
import { enterPage } from '../lib/motion.ts'
import { bend, outline, pocket, shapeOf, type Shape } from '../lib/shape.ts'

/** Scroll distance over which a block opens from narrow to full width. */
const RANGE = 40
/** The space round the page's content, and the least room Home's wallets and sliding card need. */
const PAD = 12, LEAST = 246

/** The outline of the whole page, and the pocket cut into its lower right for the nav. */
const Outline = (shape: Shape) => {
  const { W, H } = shape, { y } = bend(shape)
  return (
    <svg className="outline" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <path className="pocket-fill" d={`M${W} ${y}${pocket(shape)}V${H + 2}H${W + 2}V${y}Z`} />
      {/* Moved inwards by half its own width, so the panel's edge doesn't cut it. */}
      <path className="line" d={outline(shape, 0.7)} />
    </svg>
  )
}

/**
 * The notched panel. Every direct block marked `data-flow` is narrow while any
 * part of it sits beside the nav, and opens to full width once it has scrolled
 * clear. Block heights never depend on width, so nothing jumps. If the page has a
 * part that stays in place (`.pin`), it ends right above the nav, and everything
 * after it is always beside the nav. A computer-sized
 * window has room for a margin beside the nav, so there the blocks stay put.
 */
export const Frame = ({ children }: { children: ReactNode }) => {
  const { tab } = useUi()
  const panel = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const nav = useRef<HTMLElement>(null)
  const [shape, setShape] = useState<Shape | null>(null)

  useLayoutEffect(() => {
    const p = panel.current!, s = scroller.current!, c = content.current!, n = nav.current!
    let blocks: { el: HTMLElement; bottom: number; at: number }[] = []
    let top = 0, inset = 0, raf = 0, pinned = false

    const flow = () => {
      raf = 0
      const y = s.scrollTop
      for (const b of blocks) {
        const past = (b.bottom - y - (top - RANGE)) / RANGE
        const k = pinned ? (b.el.closest('.pin') ? 0 : 1) : past <= 0 ? 0 : past >= 1 ? 1 : past * past * (3 - 2 * past)
        const at = Math.round(k * inset)
        if (at !== b.at) { b.at = at; b.el.style.marginRight = `${at}px` }
      }
    }
    const measure = () => {
      const next = shapeOf(p, n), { w, h } = next
      // Undo any scaling, as this can run while the page is opening or behind a sheet.
      const cr = c.getBoundingClientRect(), ck = c.offsetWidth / (cr.width || 1)
      setShape((q) => (q && (Object.keys(next) as (keyof Shape)[]).every((x) => q[x] === next[x]) ? q : next))
      const pad = parseFloat(getComputedStyle(c).paddingRight)
      const wide = matchMedia(WIDE).matches
      top = p.offsetHeight - h - 16
      inset = wide ? 0 : w - pad + 10
      if (wide) p.style.removeProperty('--narrow')
      else p.style.setProperty('--narrow', `${Math.round(p.offsetWidth - 2 * pad - inset)}px`)
      // The card's lower right corner shares its centre with the turn above the nav.
      const pin = c.querySelector<HTMLElement>('.pin'), end = bend(next).y + next.R - PAD
      pinned = !!pin && !wide && end - (pin.firstElementChild as HTMLElement).offsetHeight - 22 >= LEAST
      // On the page itself, so the still picture of it keeps its layout after the tab has changed.
      s.classList.toggle('pinned', pinned)
      p.style.setProperty('--pin', `${end}px`)
      p.style.setProperty('--panel-h', `${p.offsetHeight}px`)
      // Moving by keyboard must not leave the focused row under the part that stays.
      s.style.scrollPaddingTop = pinned ? `${end + 8}px` : ''
      blocks = [...c.querySelectorAll<HTMLElement>('[data-flow]')].map((el) => {
        const r = el.getBoundingClientRect()
        return { el, bottom: (r.bottom - cr.top) * ck, at: -1 }
      })
      // A section title moves together with the block it introduces.
      blocks.forEach((b, i) => { if (b.el.classList.contains('sec') && blocks[i + 1]) b.bottom = blocks[i + 1].bottom })
      flow()
    }
    const onScroll = () => { raf ||= requestAnimationFrame(flow) }

    s.scrollTop = 0
    measure()
    enterPage(s, c)
    const ro = new ResizeObserver(measure)
    ro.observe(p); ro.observe(c); ro.observe(n)
    const mo = new MutationObserver(measure)
    mo.observe(c, { childList: true, subtree: true })
    s.addEventListener('scroll', onScroll, { passive: true })
    return () => { ro.disconnect(); mo.disconnect(); s.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf) }
  }, [tab])

  return (
    <>
      <div className="panel" ref={panel}>
        <main className="scroller" ref={scroller} tabIndex={-1}>
          <div className="content" ref={content} key={tab}>{children}</div>
        </main>
        {shape && <Outline {...shape} />}
      </div>
      <Nav ref={nav} />
    </>
  )
}

export const Flow = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <div data-flow className={`flow ${className}`}>{children}</div>
)
