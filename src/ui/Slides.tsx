import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { calm } from '../lib/motion.ts'

export interface Slide { name: string; tap: () => void; body: ReactNode }

/** The same spring as everything else, for a tap. */
const spring = (k: number) => 1 - (1 + 7.5 * k) * Math.exp(-7.5 * k) + 0.0047 * k
/** Already moving, so it only has to settle. For letting go of a drag. */
const settle = (k: number) => 1 - (1 - k) ** 3
const GLIDE_MS = 600

/**
 * Cards side by side in one frame. Fingers use the phone's own scrolling, which nothing we write
 * can match for smoothness. Dots, arrow keys and dragging with a mouse are ours.
 */
export const Slides = ({ items, start }: { items: Slide[]; start: number }) => {
  const box = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState(start)
  // A slide draws itself in the first time it is seen, and then stays.
  const [seen, setSeen] = useState([start])
  const now = useRef(start)
  const raf = useRef(0)

  const show = (i: number) => {
    if (i === now.current) return
    now.current = i
    setAt(i)
    setSeen((s) => (s.includes(i) ? s : [...s, i]))
  }
  const stop = () => { cancelAnimationFrame(raf.current); if (box.current) box.current.style.scrollSnapType = '' }
  const glide = (i: number, curve = spring) => {
    const el = box.current!, to = Math.max(0, Math.min(items.length - 1, i)) * el.clientWidth, from = el.scrollLeft
    stop()
    if (calm()) return void (el.scrollLeft = to)
    // Snapping would jump straight to the end.
    el.style.scrollSnapType = 'none'
    const t0 = performance.now()
    const step = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / GLIDE_MS))
      el.scrollLeft = from + (to - from) * curve(k)
      if (k < 1) raf.current = requestAnimationFrame(step)
      else el.style.scrollSnapType = ''
    }
    raf.current = requestAnimationFrame(step)
  }

  // In place before the first paint, and again whenever the width changes.
  useLayoutEffect(() => {
    const el = box.current!
    let w = 0
    const place = () => { if (el.clientWidth !== w) { w = el.clientWidth; el.scrollLeft = now.current * w } }
    place()
    const ro = new ResizeObserver(place)
    ro.observe(el)
    return () => { ro.disconnect(); cancelAnimationFrame(raf.current) }
  }, [])

  const drag = (e: PointerEvent) => {
    stop()
    if (e.pointerType !== 'mouse' || e.button) return
    const el = box.current!, x = e.clientX, left = el.scrollLeft, from = now.current
    let far = false
    const move = (m: globalThis.PointerEvent) => {
      if (!far && Math.abs(m.clientX - x) < 6) return
      far = true
      el.style.scrollSnapType = 'none'
      el.scrollLeft = left + x - m.clientX
    }
    const up = (m: globalThis.PointerEvent) => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up)
      if (!far) return
      const d = x - m.clientX
      glide(Math.abs(d) > 45 ? from + Math.sign(d) : from, settle)
      // Letting go is not a tap.
      const eat = (c: MouseEvent) => { c.stopPropagation(); c.preventDefault() }
      addEventListener('click', eat, { capture: true, once: true })
      setTimeout(() => removeEventListener('click', eat, true))
    }
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up)
  }
  const keys = (e: KeyboardEvent) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key], next = at + (d ?? 0)
    if (!d || !items[next]) return
    e.preventDefault()
    ;(box.current!.children[next] as HTMLElement).focus({ preventScroll: true })
    glide(next)
  }

  return (
    <>
      <div className="slides" ref={box} onPointerDown={drag} onKeyDown={keys}
        onScroll={(e) => show(Math.round(e.currentTarget.scrollLeft / (e.currentTarget.clientWidth || 1)))}>
        {items.map((s, i) => (
          <button key={i} className={`slide ${seen.includes(i) ? 'seen' : ''}`} tabIndex={i === at ? 0 : -1} aria-hidden={i !== at} onClick={s.tap}>{s.body}</button>
        ))}
      </div>
      <div className="dots">
        {items.map((s, i) => <button key={i} aria-label={s.name} aria-current={i === at} onClick={() => glide(i)}><i /></button>)}
      </div>
    </>
  )
}
