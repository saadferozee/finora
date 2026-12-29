import { useLayoutEffect, useRef } from 'react'

/** A few choices side by side, with a thumb that slides to the chosen one. */
export const Seg = <T extends string>({ value, items, set, label, small }: {
  value: T; items: [T, string][]; set: (v: T) => void; label?: string; small?: boolean
}) => {
  const box = useRef<HTMLDivElement>(null)
  const thumb = useRef<HTMLElement>(null)
  const ready = useRef(false)
  useLayoutEffect(() => {
    const place = () => {
      const on = box.current!.querySelector<HTMLElement>('[aria-pressed=true]'), t = thumb.current!
      if (!on) return
      t.style.width = `${on.offsetWidth}px`
      t.style.height = `${on.offsetHeight}px`
      t.style.transform = `translate(${on.offsetLeft}px, ${on.offsetTop}px)`
      // The first placement is instant. Later ones slide.
      if (!ready.current && on.offsetWidth) { void t.offsetWidth; t.classList.add('glides'); ready.current = true }
    }
    place()
    const ro = new ResizeObserver(place)
    ro.observe(box.current!)
    return () => ro.disconnect()
  }, [value, items.length])
  return (
    <div className={`seg ${small ? 'small' : ''}`} role="group" aria-label={label} ref={box}>
      <i className="seg-thumb" ref={thumb} aria-hidden="true" />
      {items.map(([k, l]) => <button key={k} aria-pressed={value === k} onClick={() => set(k)}>{l}</button>)}
    </div>
  )
}
