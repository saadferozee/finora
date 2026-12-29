import { useEffect, type Ref } from 'react'
import { ChartNoAxesColumn, Handshake, LayoutGrid, Plus, Wallet, type LucideIcon } from 'lucide-react'
import { buzz, go, openSheet, useUi, type Tab } from '../lib/ui.ts'
import { setSettings, useData } from '../lib/store.ts'
import { t, type Key } from '../lib/i18n.ts'
import { bar, short, type Dock } from '../lib/dock.ts'

export const TABS: { id: Tab; icon: LucideIcon; label: Key }[] = [
  { id: 'home', icon: LayoutGrid, label: 'home' },
  { id: 'month', icon: ChartNoAxesColumn, label: 'month' },
  { id: 'wallets', icon: Wallet, label: 'wallets' },
  { id: 'dhar', icon: Handshake, label: 'dhar' },
]

/** How big the nav and its + are. */
export const size = (nav: HTMLElement, { w, h, add }: Dock) => {
  const plus = nav.firstElementChild as HTMLElement
  nav.style.width = `${w}px`
  nav.style.height = `${h}px`
  plus.style.width = plus.style.height = `${2 * add.r}px`
}
const placed = new WeakMap<Element, string>()
/** Moves something, if it isn't there already. This runs on every frame while the coin glides. */
const move = (el: Element, x: number, y: number) => {
  const to = `translate(${short(x)}px, ${short(y)}px)`
  if (placed.get(el) === to) return
  placed.set(el, to)
  ;(el as HTMLElement).style.transform = to
}
/** Puts the coin and the icons in their places. The coin has a light copy of each icon, which stays right over the real one, so an icon changes colour exactly where the coin covers it. */
export const place = (nav: HTMLElement, d: Dock) => {
  const { axis, tabs, on } = d, [, a, b, c, e, art, coin] = nav.children, light = coin.firstElementChild!, x = on.x - on.r, y = on.y - on.r
  move(coin, x, y)
  move(light, -x, -y)
  for (const [k, el] of [a, b, c, e].entries()) {
    // The nearer the coin is, the more an icon goes along with it.
    const at = axis - d.out * Math.max(0, 1 - Math.abs(tabs[k] - on.y) / (tabs[1] - tabs[0]))
    move(el, at, tabs[k])
    move(light.children[k], at, tabs[k])
  }
  for (const [k, { d: path, o }] of bar(d, 0.5).entries()) {
    art.children[k].setAttribute('d', path)
    art.children[k].setAttribute('opacity', `${o}`)
  }
}

export const Nav = ({ ref }: { ref: Ref<HTMLElement> }) => {
  const { tab } = useUi()
  const { settings: { lang, navHintDone } } = useData()

  // Name the icons the first time, then get out of the way.
  useEffect(() => {
    if (navHintDone) return
    const id = setTimeout(() => setSettings({ navHintDone: true }), 7000)
    return () => clearTimeout(id)
  }, [navHintDone])

  const press = (id: Tab | 'add') => {
    buzz()
    if (!navHintDone) setSettings({ navHintDone: true })
    if (id === 'add') openSheet({ k: 'add' })
    else go(id)
  }
  const name = (label: Key) => <span className="nav-l" aria-hidden="true">{t(lang, label)}</span>
  return (
    <nav className={`nav ${navHintDone ? '' : 'nav-hint'}`} ref={ref} aria-label="Finora">
      <button className="nav-b nav-add" aria-label={t(lang, 'add')} onClick={() => press('add')}><Plus size={27} strokeWidth={2} aria-hidden="true" />{name('add')}</button>
      {TABS.map(({ id, icon: Icon, label }) => (
        <button key={id} className="nav-b" aria-label={t(lang, label)} aria-current={tab === id ? 'page' : undefined} onClick={() => press(id)}>
          <Icon size={21} strokeWidth={1.8} aria-hidden="true" />{name(label)}
        </button>
      ))}
      <svg className="nav-bar" aria-hidden="true"><path /><path /></svg>
      <span className="nav-on" aria-hidden="true"><b>{TABS.map(({ id, icon: Icon }) => <i key={id}><Icon size={21} strokeWidth={1.8} /></i>)}</b></span>
    </nav>
  )
}
