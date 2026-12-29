import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { calm } from '../lib/motion.ts'
import { sideways } from '../lib/sideways.ts'

export interface Slide { name: string; tap: () => void; body: ReactNode }

/** The same spring as everything else. PULL is how hard it pulls, for each millisecond. */
const GLIDE_MS = 600, PULL = 7.5 / GLIDE_MS
/** From this speed on, in pixels for each millisecond, letting go is a throw to the next slide. */
const THROW = 0.25
const between = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

/**
 * Moves the row. Places lie next to each other on an endless line, and every slide is always put at the one nearest
 * to where the row is. So there is no first and no last slide: it goes round, both ways.
 * Nothing here scrolls, as Safari can put a scrolled row back to its beginning when the page is laid out again.
 * Needs three slides or more.
 */
const rail = (box: HTMLElement, start: number, on: { at: (i: number) => void; seen: (i: number) => void }) => {
  const row = box.firstElementChild as HTMLElement, slides = [...row.children] as HTMLElement[], n = slides.length
  const slideAt = (place: number) => ((place % n) + n) % n
  /** Where the row is, and the place it is at or on its way to. */
  let pos = start, goal = start
  /** Its way there, while it moves by itself. */
  let way: { a: Animation; at: (ms: number) => number } | undefined

  const put = (p: number) => { pos = p; row.style.transform = `translateX(${-100 * p}%)` }
  /** Stops it where it is right now. */
  const halt = () => {
    if (!way) return
    const p = way.at(Number(way.a.currentTime))
    way.a.cancel()
    way = undefined
    put(p)
  }
  /** Lays the slides out round one place, and starts counting at the beginning again. Gives back that place's new number. */
  const lay = (mid: number) => {
    const at = slideAt(mid)
    goal += at - mid
    put(pos + at - mid)
    slides.forEach((el, i) => { el.style.left = `${100 * (i + n * Math.round((at - i) / n))}%` })
    return at
  }
  /** Lets it go to a place, with the speed it already has (in places for each millisecond). */
  const glide = (to: number, v = 0) => {
    halt()
    // Three slides can't show a way that is longer than two of them.
    if (Math.abs(to - pos) > 2) put(to - 2 * Math.sign(to - pos))
    goal = to
    lay(Math.floor(Math.min(pos, to)) + 1)
    on.at(slideAt(goal))
    on.seen(slideAt(goal))
    const end = goal, a = pos - end, most = PULL * Math.abs(a), b = between(v, -most, most) + PULL * a
    put(end)
    if (calm() || !a) return void (row.style.willChange = '')
    // At the end of the time a spring is still a hair away. That is spread over the whole way.
    const rest = (a + b * GLIDE_MS) * Math.exp(-PULL * GLIDE_MS)
    const at = (ms: number) => end + (a + b * ms) * Math.exp(-PULL * ms) - (rest * ms) / GLIDE_MS
    way = { at, a: row.animate({ transform: Array.from({ length: 51 }, (_, i) => `translateX(${-100 * at((i / 50) * GLIDE_MS)}%)`) }, GLIDE_MS) }
    way.a.onfinish = () => { way = undefined; row.style.willChange = '' }
  }
  const step = (d: number) => { glide(goal + d); return slideAt(goal) }

  /* A finger or a mouse. */
  let from = 0, x0 = 0, p0 = 0, w = 1, track: [ms: number, x: number][] = []
  const off = sideways(box, {
    start: (e) => {
      halt()
      row.style.willChange = 'transform'
      // Caught on its way, it counts from where it was going. So two quick swipes are two slides.
      from = lay(between(goal, Math.floor(pos), Math.ceil(pos)))
      x0 = e.clientX; p0 = pos; w = box.clientWidth; track = []
    },
    move: (e) => {
      put(between(p0 + (x0 - e.clientX) / w, from - 1, from + 1))
      track = [...track.filter(([ms]) => e.timeStamp - ms < 90), [e.timeStamp, e.clientX]]
      on.at(slideAt(Math.round(pos)))
      if (Math.abs(pos - from) > 0.12) on.seen(slideAt(from + Math.sign(pos - from)))
    },
    end: (e, went) => {
      if (!went) return
      const [a, b] = [track[0], track.at(-1)!], v = e.type === 'pointerup' && b[0] > a[0] && e.timeStamp - b[0] < 80 ? (a[1] - b[1]) / (b[0] - a[0]) : 0
      const by = pos - p0, to = Math.abs(v) < THROW ? Math.round(pos) : from + (v > 0 ? Math.ceil(by) : Math.floor(by))
      glide(between(to, from - 1, from + 1), v / w)
      // Letting go is not a tap.
      const eat = (c: MouseEvent) => { c.stopPropagation(); c.preventDefault() }
      addEventListener('click', eat, { capture: true, once: true })
      setTimeout(() => removeEventListener('click', eat, true))
    },
  })

  /* Two fingers on a laptop's touchpad. One swipe is one slide, however long it runs out afterwards. */
  let sum = 0, last = 0, size = 0, moved = 0, dir = 0
  const wheel = (e: WheelEvent) => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return
    e.preventDefault()
    const d = e.deltaX * (e.deltaMode ? 16 : 1), t = e.timeStamp
    // The next one comes after a pause, turns round, or pushes harder while the last one is running out.
    if (t - last > 150 || (moved && (d * dir < -4 || (t - moved > 350 && Math.abs(d) > size * 1.5 + 4)))) sum = moved = 0
    last = t
    size = Math.abs(d)
    if (moved || Math.abs(sum += d) < 24) return
    moved = t
    dir = Math.sign(sum)
    step(dir)
  }
  box.addEventListener('wheel', wheel, { passive: false })

  lay(start)
  return {
    step,
    /** The shorter way round. */
    go: (i: number) => glide(i + n * Math.round((goal - i) / n)),
    stop: () => { off(); box.removeEventListener('wheel', wheel); way?.a.cancel() },
  }
}

/** Cards side by side in one frame, for fingers, a mouse, a touchpad, the arrow keys and the dots under them. */
export const Slides = ({ items, start }: { items: Slide[]; start: number }) => {
  const box = useRef<HTMLDivElement>(null), moves = useRef<ReturnType<typeof rail>>(null)
  const [at, setAt] = useState(start)
  // A slide draws itself in the first time it is seen, and then stays.
  const [seen, setSeen] = useState([start])

  useLayoutEffect(() => {
    const r = moves.current = rail(box.current!, start, { at: setAt, seen: (i) => setSeen((s) => (s.includes(i) ? s : [...s, i])) })
    return r.stop
  }, [start])

  const keys = (e: KeyboardEvent) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (!d) return
    e.preventDefault()
    const i = moves.current!.step(d)
    ;(box.current!.firstElementChild!.children[i] as HTMLElement).focus({ preventScroll: true })
  }

  return (
    <>
      <div className="slides" ref={box} onKeyDown={keys}>
        {/* Only the first position comes from here. After that `rail` moves them. */}
        <div className="slide-row" style={{ transform: `translateX(${-100 * start}%)` }}>
          {items.map((s, i) => (
            <button key={i} className={`slide ${seen.includes(i) ? 'seen' : ''}`} style={{ left: `${100 * i}%` }} tabIndex={i === at ? 0 : -1} aria-hidden={i !== at} onClick={s.tap}>{s.body}</button>
          ))}
        </div>
      </div>
      <div className="dots">
        {items.map((s, i) => <button key={i} aria-label={s.name} aria-current={i === at} onClick={() => moves.current!.go(i)}><i /></button>)}
      </div>
    </>
  )
}
