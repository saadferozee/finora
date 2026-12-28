import { useLayoutEffect, useRef, type CSSProperties } from 'react'
import type { Wallet } from '../lib/types.ts'
import { useData } from '../lib/store.ts'
import { buzz } from '../lib/ui.ts'
import { WalletMark, walletName } from './bits.tsx'

/** Every wallet as its logo, in one row. The line above names the chosen one. */
export const WalletPick = ({ label, wallets, value, set }: { label: string; wallets: Wallet[]; value: string; set: (id: string) => void }) => {
  const { settings: { lang } } = useData()
  const row = useRef<HTMLDivElement>(null)
  const chosen = wallets.find((w) => w.id === value)
  /** Fades the side where there is more to slide to. */
  const edges = () => {
    const el = row.current!, left = el.scrollLeft, right = el.scrollWidth - el.clientWidth - left
    el.style.setProperty('--before', left > 1 ? '22px' : '0px')
    el.style.setProperty('--after', right > 1 ? '22px' : '0px')
  }
  // With many wallets the row slides. Bring the chosen one into view, also once the card has its size.
  useLayoutEffect(() => {
    const el = row.current!
    const show = () => {
      const on = el.querySelector<HTMLElement>('[aria-pressed=true]')
      if (on) el.scrollLeft = on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2
      edges()
    }
    show()
    const ro = new ResizeObserver(show)
    ro.observe(el)
    return () => ro.disconnect()
  }, [value, wallets.length])
  return (
    <div className="w-pick" role="group" aria-label={label}>
      <p>{label} {chosen && <b key={value}>{walletName(chosen, lang)}</b>}</p>
      <div className="w-scroll" ref={row} onScroll={edges} style={{ '--n': wallets.length } as CSSProperties}>
        {wallets.map((w) => (
          <button key={w.id} className={`w-dot pearl k-${w.kind}`} aria-label={walletName(w, lang)} title={walletName(w, lang)} aria-pressed={value === w.id} onClick={() => { buzz(); set(w.id) }}>
            <WalletMark w={w} size={20} />
          </button>
        ))}
      </div>
    </div>
  )
}
