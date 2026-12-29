/** How far a finger goes before it is clear where to. */
const SURE = 8

interface Drag {
  /** It goes sideways, and everything until the end belongs to us. */
  start?: (e: PointerEvent) => void
  move: (e: PointerEvent) => void
  /** Let go, or taken over by the page. If it never went sideways, a "pointerup" was a tap. */
  end: (e: PointerEvent, went: boolean) => void
}

/** Follows a finger that goes sideways on `el`, or a mouse with its button down. Up and down is for the page. */
export const sideways = (el: HTMLElement, on: Drag) => {
  let press: { id: number; x: number; y: number; went: boolean } | undefined
  const stop = (e?: PointerEvent) => {
    const was = press
    press = undefined
    removeEventListener('pointermove', move)
    removeEventListener('pointerup', up)
    removeEventListener('pointercancel', up)
    if (was && e) on.end(e, was.went)
  }
  const up = (e: PointerEvent) => { if (e.pointerId === press?.id) stop(e) }
  const move = (e: PointerEvent) => {
    if (e.pointerId !== press?.id) return
    if (!press.went) {
      const dx = Math.abs(e.clientX - press.x), dy = Math.abs(e.clientY - press.y)
      if (Math.max(dx, dy) < SURE) return
      // Dragging a mouse never scrolls the page, so it may still turn sideways.
      if (dx <= dy) { if (e.pointerType !== 'mouse') stop(e); return }
      press.went = true
      on.start?.(e)
    }
    on.move(e)
  }
  const down = (e: PointerEvent) => {
    if (!e.isPrimary || e.button) return
    stop()
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, went: false }
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', up)
  }
  // From then on the page keeps still under it. Chrome knows that from touch-action, but Safari has to be told each time.
  const still = (e: TouchEvent) => { if (press?.went && e.cancelable) e.preventDefault() }
  el.addEventListener('pointerdown', down)
  el.addEventListener('touchmove', still, { passive: false })
  return () => { stop(); el.removeEventListener('pointerdown', down); el.removeEventListener('touchmove', still) }
}
