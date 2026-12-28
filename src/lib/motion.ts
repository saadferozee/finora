/**
 * Things open out of whatever was tapped, and go back into it when closed.
 * Only transform, clip-path and opacity move, so nothing is laid out again mid-animation.
 */
export const EASE = 'cubic-bezier(.32, .72, 0, 1)'
const FADE = 'cubic-bezier(.45, 0, .55, 1)'
export const OPEN_MS = 440, CLOSE_MS = 340, PAGE_MS = 420

export interface Rect { left: number; top: number; width: number; height: number }
export interface Origin {
  rect: Rect
  radius: number
  /** A picture of the tapped thing, cross-faded with what it turns into. */
  node: HTMLElement
  /** What to go back to. Hidden while its sheet is open. */
  home?: HTMLElement
}

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Where an element sits once the page behind a sheet is back at full size. */
const placeOf = (el: HTMLElement): Rect => {
  const r = el.getBoundingClientRect(), stage = el.closest<HTMLElement>('.stage')
  if (!stage) return r
  const s = stage.getBoundingClientRect(), k = stage.offsetWidth / (s.width || 1)
  const cx = s.left + s.width / 2, cy = s.top + s.height / 2
  return { left: cx + (r.left - cx) * k, top: cy + (r.top - cy) * k, width: r.width * k, height: r.height * k }
}
const radiusOf = (el: HTMLElement, r: Rect) => {
  const v = getComputedStyle(el).borderTopLeftRadius, n = parseFloat(v) || 0
  return Math.min(v.includes('%') ? (n / 100) * r.height : n, r.width / 2, r.height / 2)
}

/* The last button pressed, remembered only for the click that is being handled. */
let tapped: HTMLElement | null = null
export const watchTaps = () => {
  addEventListener('click', (e) => {
    tapped = (e.target as Element).closest?.('button') ?? null
    setTimeout(() => { tapped = null })
  }, true)
}
export const takeOrigin = (previous?: Origin): Origin | undefined => {
  const el = tapped
  if (!el || calm()) return undefined
  const rect = placeOf(el)
  if (!rect.width) return undefined
  // A sheet opened from inside another sheet goes back to where the first one came from.
  const home = el.closest('dialog') ? previous?.home : el
  return { rect, radius: radiusOf(el, rect), node: el.cloneNode(true) as HTMLElement, home }
}

const WHOLE = 'inset(0px 0px 0px 0px round 0px)'
/** Keyframe that makes `box` look exactly like the small shape at `r`. */
const shrunk = (box: Rect, r: Rect, radius: number): Keyframe => {
  const s = Math.max(0.02, Math.min(1, r.width / box.width))
  const w = Math.min(box.width, r.width / s), h = Math.min(box.height, r.height / s)
  const x = r.left + (r.width - w * s) / 2 - box.left
  return {
    transform: `translate(${x}px, ${r.top - box.top}px) scale(${s})`,
    clipPath: `inset(0px ${box.width - w}px ${box.height - h}px 0px round ${radius / s}px)`,
  }
}
/** Lays the picture of the tapped thing over the top left of `el`, at the size it had. */
const picture = (el: HTMLElement, o: Origin, node: HTMLElement) => {
  const g = document.createElement('div')
  g.className = 'lifted'
  g.setAttribute('aria-hidden', 'true')
  g.inert = true
  node.style.cssText += `;width:${o.rect.width}px;height:${o.rect.height}px;margin:0;opacity:1;translate:none;position:relative;inset:auto`
  g.style.top = `${el.scrollTop}px`
  g.style.transform = `scale(${Math.max(1, el.offsetWidth / o.rect.width)})`
  g.append(node)
  el.append(g)
  return g
}

/** Opens `el` out of `o`. `inner` is its content, which fades in as it grows. */
export const grow = (el: HTMLElement, inner: HTMLElement, o: Origin | undefined, ms = OPEN_MS) => {
  if (calm()) return void el.animate({ opacity: [0, 1] }, 160)
  if (!o) return void el.animate({ transform: ['translateY(100%)', 'none'] }, { duration: ms, easing: EASE })
  const box = el.getBoundingClientRect()
  const cs = getComputedStyle(el)
  const round = [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius].join(' ')
  const g = picture(el, o, o.node)
  el.animate([shrunk(box, o.rect, o.radius), { transform: 'translate(0px, 0px) scale(1)', clipPath: `inset(0px 0px 0px 0px round ${round})` }], { duration: ms, easing: EASE })
  inner.animate({ opacity: [0, 1] }, { duration: ms * 0.5, easing: FADE })
  g.animate({ opacity: [1, 0] }, { duration: ms * 0.42, easing: FADE, fill: 'forwards' }).onfinish = () => g.remove()
}

/** Sends `el` back into what it came from, starting from wherever it is right now. */
export const shrink = (el: HTMLElement, inner: HTMLElement, o: Origin | undefined) => {
  const now = getComputedStyle(el)
  const from = { transform: now.transform, clipPath: now.clipPath === 'none' ? WHOLE : now.clipPath, translate: now.translate }
  const shown = getComputedStyle(inner).opacity
  for (const a of [...el.getAnimations(), ...inner.getAnimations()]) a.cancel()
  el.style.translate = ''
  el.querySelector(':scope > .lifted')?.remove()
  const opt = { duration: CLOSE_MS, easing: EASE, fill: 'forwards' as const }
  if (calm()) return void el.animate({ opacity: [1, 0] }, { duration: 140, fill: 'forwards' })
  const home = o?.home
  const rect = home?.isConnected ? placeOf(home) : undefined
  const seen = rect && rect.width > 0 && rect.top < innerHeight && rect.top + rect.height > 0
  if (!home || !seen) {
    return void el.animate([{ transform: from.transform, translate: from.translate }, { transform: 'translateY(105%)', translate: '0px' }], opt)
  }
  const node = home.cloneNode(true) as HTMLElement
  const g = picture(el, { ...o, rect, node }, node)
  g.style.opacity = '0'
  el.animate([{ ...from }, { ...shrunk(el.getBoundingClientRect(), rect, radiusOf(home, rect)), translate: '0px' }], opt)
  inner.animate({ opacity: [shown, 0] }, { duration: CLOSE_MS * 0.6, easing: FADE, fill: 'forwards' })
  g.animate({ opacity: [0, 1] }, { duration: CLOSE_MS * 0.4, delay: CLOSE_MS * 0.12, easing: FADE, fill: 'forwards' })
}

/* Page changes: the old page stays behind as a still picture while the new one opens over it. */
let pageFrom: Origin | undefined
let still: HTMLElement | null = null
export const leavePage = () => {
  still?.remove()
  still = null
  pageFrom = takeOrigin()
  const s = document.querySelector<HTMLElement>('.scroller')
  if (!s || !pageFrom) return
  const y = s.scrollTop
  still = s.cloneNode(true) as HTMLElement
  still.classList.add('still-page')
  still.removeAttribute('tabindex')
  still.setAttribute('aria-hidden', 'true')
  still.inert = true
  still.querySelector('.lifted')?.remove()
  ;(still.firstElementChild as HTMLElement).style.transform = `translateY(${-y}px)`
  s.after(still)
}
export const enterPage = (scroller: HTMLElement, content: HTMLElement) => {
  const from = pageFrom, old = still
  pageFrom = undefined
  if (!from) return
  scroller.getAnimations().forEach((a) => a.cancel())
  scroller.querySelector(':scope > .lifted')?.remove()
  grow(scroller, content, from, PAGE_MS)
  const a = old?.animate({ opacity: [1, 0], transform: ['none', 'scale(.94)'] }, { duration: PAGE_MS, easing: EASE, fill: 'forwards' })
  if (a) a.onfinish = () => { old!.remove(); if (still === old) still = null }
}
