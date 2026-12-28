import { useEffect, type CSSProperties, type Ref } from 'react'
import { ChartNoAxesColumn, Handshake, LayoutGrid, Plus, Wallet, type LucideIcon } from 'lucide-react'
import { buzz, go, openSheet, useUi, type Tab } from '../lib/ui.ts'
import { setSettings, useData } from '../lib/store.ts'
import { t, type Key } from '../lib/i18n.ts'

const ITEMS: { id: Tab | 'add'; icon: LucideIcon; label: Key }[] = [
  { id: 'home', icon: LayoutGrid, label: 'home' },
  { id: 'month', icon: ChartNoAxesColumn, label: 'month' },
  { id: 'add', icon: Plus, label: 'add' },
  { id: 'wallets', icon: Wallet, label: 'wallets' },
  { id: 'dhar', icon: Handshake, label: 'dhar' },
]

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
  return (
    <nav className={`nav ${navHintDone ? '' : 'nav-hint'}`} ref={ref} aria-label="Finora" style={{ '--i': ITEMS.findIndex((x) => x.id === tab) } as CSSProperties}>
      {ITEMS.map(({ id, icon: Icon, label }) => (
        <button key={id} className={`nav-b ${id === 'add' ? 'nav-add' : ''}`} aria-label={t(lang, label)}
          aria-current={tab === id ? 'page' : undefined} onClick={() => press(id)}>
          <Icon size={id === 'add' ? 24 : 21} strokeWidth={id === 'add' ? 2.2 : 1.8} aria-hidden="true" />
          <span className="nav-l" aria-hidden="true">{t(lang, label)}</span>
        </button>
      ))}
      <i className="nav-on" aria-hidden="true" />
    </nav>
  )
}
