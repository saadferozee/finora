import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Nav } from './Nav.tsx'
import { WIDE, useUi } from '../lib/ui.ts'
import { enterPage } from '../lib/motion.ts'

/** Corner radius of the panel, and of the pocket's inner curve. */
const R = 30, INNER = 26
/** Scroll distance over which a block opens from narrow to full width. */
const RANGE = 40

interface Pocket { w: number; h: number }

/** Shell-coloured shape laid over the panel's lower right: the pocket the nav sits in. */
const PocketShape = ({ w, h }: Pocket) => {
  const W = w + R, H = h + R
  const edge = `M${W} 0A${R} ${R} 0 0 1 ${W - R} ${R}L${R + INNER} ${R}A${INNER} ${INNER} 0 0 0 ${R} ${R + INNER}L${R} ${H - R}A${R} ${R} 0 0 1 0 ${H}`
  return (
    <svg className="pocket" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <path className="pocket-fill" d={`${edge}L${W + 2} ${H + 2}L${W + 2} 0Z`} />
      <path className="pocket-edge" d={edge} fill="none" />
    </svg>
  )
}

/**
 * The notched panel. Every direct block marked `data-flow` is narrow while any
 * part of it sits beside the nav, and opens to full width once it has scrolled
 * clear. Block heights never depend on width, so nothing jumps. A computer-sized
 * window has room for a margin beside the nav, so there the blocks stay put.
 */
export const Frame = ({ children }: { children: ReactNode }) => {
  const { tab } = useUi()
  const panel = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const nav = useRef<HTMLElement>(null)
  const [pocket, setPocket] = useState<Pocket>({ w: 0, h: 0 })

  useLayoutEffect(() => {
    const p = panel.current!, s = scroller.current!, c = content.current!, n = nav.current!
    let blocks: { el: HTMLElement; bottom: number; at: number }[] = []
    let top = 0, inset = 0, raf = 0

    const flow = () => {
      raf = 0
      const y = s.scrollTop
      for (const b of blocks) {
        const past = (b.bottom - y - (top - RANGE)) / RANGE
        const k = past <= 0 ? 0 : past >= 1 ? 1 : past * past * (3 - 2 * past)
        const at = Math.round(k * inset)
        if (at !== b.at) { b.at = at; b.el.style.marginRight = `${at}px` }
      }
    }
    const measure = () => {
      const pr = p.getBoundingClientRect(), nr = n.getBoundingClientRect()
      // Undo any scaling, as this can run while the page is opening or behind a sheet.
      const k = p.offsetWidth / (pr.width || 1), cr = c.getBoundingClientRect(), ck = c.offsetWidth / (cr.width || 1)
      const w = Math.round((pr.right - nr.left) * k + 8), h = Math.round((pr.bottom - nr.top) * k + 10)
      setPocket((q) => (q.w === w && q.h === h ? q : { w, h }))
      const pad = parseFloat(getComputedStyle(c).paddingRight)
      const wide = matchMedia(WIDE).matches
      top = p.offsetHeight - h - 10
      inset = wide ? 0 : w - pad + 12
      if (wide) p.style.removeProperty('--narrow')
      else p.style.setProperty('--narrow', `${Math.round(p.offsetWidth - 2 * pad - inset)}px`)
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
        {pocket.w > 0 && <PocketShape {...pocket} />}
      </div>
      <Nav ref={nav} />
    </>
  )
}

export const Flow = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <div data-flow className={`flow ${className}`}>{children}</div>
)
