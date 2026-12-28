import { createContext, use, useLayoutEffect, useRef, type PointerEvent, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { closeSheet } from '../lib/ui.ts'
import { EASE, calm, grow, shrink, type Origin } from '../lib/motion.ts'
import { useData } from '../lib/store.ts'
import { t } from '../lib/i18n.ts'

/** `under`: another sheet is opening on top of this one. */
export const SheetContext = createContext<{ from?: Origin; under: boolean }>({ under: false })

/** A pop-up card with space all round it, on a native dialog. Tapping outside, Esc and back close it, and focus stays inside. */
export const Sheet = ({ title, head, children, closing }: { title: string; head?: ReactNode; children: ReactNode; closing: boolean }) => {
  const { settings: { lang } } = useData()
  const ref = useRef<HTMLDialogElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const { from, under } = use(SheetContext)
  const drag = useRef<{ y: number; dy: number; at: number; speed: number } | null>(null)

  useLayoutEffect(() => {
    const d = ref.current!, home = from?.home
    if (!d.open) d.showModal()
    // Fields that asked for focus keep it.
    if (!d.contains(document.activeElement) || document.activeElement?.tagName === 'BUTTON') d.focus({ preventScroll: true })
    grow(d, inner.current!, from)
    if (home) home.style.opacity = '0'
    return () => {
      d.close()
      if (home) home.style.opacity = ''
    }
  }, [])
  useLayoutEffect(() => {
    if (!closing) return
    const d = ref.current!, y = d.scrollTop
    // Let go of the page at once: it can be used again while this is still shrinking.
    d.close()
    d.setAttribute('open', '')
    d.scrollTop = y
    shrink(d, inner.current!, from)
  }, [closing])
  // When its content gets taller, the card opens up to the new size instead of jumping.
  const tall = useRef(0)
  useLayoutEffect(() => {
    const d = ref.current!, was = tall.current
    tall.current = d.offsetHeight
    const more = (tall.current - was) / 2
    if (was && more > 6 && !closing && !calm() && !d.getAnimations().length) {
      const round = getComputedStyle(d).borderTopLeftRadius
      d.animate({ clipPath: [`inset(${more}px 0px ${more}px 0px round ${round})`, `inset(-60px -60px -60px -60px round ${round})`] }, { duration: 400, easing: EASE })
    }
  })

  const down = (e: PointerEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest('button')) return
    drag.current = { y: e.clientY, dy: 0, at: e.timeStamp, speed: 0 }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const move = (e: PointerEvent) => {
    const g = drag.current
    if (!g) return
    const dy = Math.max(0, e.clientY - g.y), dt = e.timeStamp - g.at
    if (dt > 0) g.speed = (dy - g.dy) / dt
    g.dy = dy
    g.at = e.timeStamp
    ref.current!.style.translate = `0 ${dy}px`
  }
  const up = () => {
    if (!drag.current) return
    const { dy, speed } = drag.current
    drag.current = null
    // A quick flick closes it too, like on a phone's own sheets.
    if (dy > 90 || (dy > 16 && speed > 0.5)) return closeSheet()
    const d = ref.current!
    d.style.translate = ''
    if (dy && !calm()) d.animate({ translate: [`0 ${dy}px`, '0 0'] }, { duration: 400, easing: EASE })
  }
  return (
    <dialog ref={ref} tabIndex={-1} aria-label={title} className="sheet" inert={closing || under}
      onCancel={(e) => { e.preventDefault(); closeSheet() }}
      // Chrome may close it by itself on a repeated Esc. Put it back, then close it properly.
      onClose={() => { if (ref.current && !closing && !under) { ref.current.showModal(); closeSheet() } }}
      onClick={(e) => { if (e.target === e.currentTarget) closeSheet() }}>
      <div className="sheet-in" ref={inner}>
        <header className="sheet-head" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          {head ?? <h2>{title}</h2>}
          <button className="round" aria-label={t(lang, 'close')} onClick={closeSheet}><X size={20} aria-hidden="true" /></button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
