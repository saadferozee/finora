import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useData } from './lib/store.ts'
import { closeSheet, listenBack, useUi, type OpenSheet } from './lib/ui.ts'
import { native } from './lib/native.ts'
import { paintStrip } from './lib/strip.ts'
import { CLOSE_MS, OPEN_MS, calm } from './lib/motion.ts'
import { Frame } from './ui/Frame.tsx'
import { Toast } from './ui/Toast.tsx'
import { SheetContext } from './ui/Sheet.tsx'
import { Home } from './screens/Home.tsx'
import { Month } from './screens/Month.tsx'
import { Wallets } from './screens/Wallets.tsx'
import { Dhar } from './screens/Dhar.tsx'
import { Welcome } from './screens/Welcome.tsx'
import { Add } from './screens/Add.tsx'
import { BillSheet, DharAdd, Install, Monthly, NewWallet, Person, Saving, Settings, WalletSheet, Why } from './screens/Sheets.tsx'

const Body = ({ view, closing }: { view: OpenSheet['view']; closing: boolean }) => {
  switch (view.k) {
    case 'add': return <Add view={view} closing={closing} />
    case 'settings': return <Settings view={view} closing={closing} />
    case 'why': return <Why view={view} closing={closing} />
    case 'monthly': return <Monthly view={view} closing={closing} />
    case 'saving': return <Saving view={view} closing={closing} />
    case 'bill': return <BillSheet view={view} closing={closing} />
    case 'wallet': return <WalletSheet view={view} closing={closing} />
    case 'newWallet': return <NewWallet view={view} closing={closing} />
    case 'dhar': return <DharAdd view={view} closing={closing} />
    case 'person': return <Person view={view} closing={closing} />
    case 'install': return <Install view={view} closing={closing} />
  }
}

const Sheets = () => {
  const { sheet } = useUi()
  const [current, setCurrent] = useState(sheet)
  // The one before stays mounted while it shrinks away, or while the next one grows over it.
  const [old, setOld] = useState<{ sheet: OpenSheet; closing: boolean } | null>(null)
  if (sheet !== current) {
    setCurrent(sheet)
    if (current) setOld({ sheet: current, closing: !sheet })
  }
  useEffect(() => {
    if (!old) return
    const id = setTimeout(() => setOld(null), old.closing ? CLOSE_MS : OPEN_MS)
    return () => clearTimeout(id)
  }, [old])
  const layers = [...(old ? [{ ...old, under: !old.closing }] : []), ...(sheet ? [{ sheet, closing: false, under: false }] : [])]
  return layers.map((l) => (
    <SheetContext key={l.sheet.id} value={{ from: l.sheet.from, under: l.under }}>
      <Body view={l.sheet.view} closing={l.closing} />
    </SheetContext>
  ))
}

const useTheme = () => {
  const { settings: { theme, lang } } = useData()
  const first = useRef(true)
  // Before the first paint, so the dark theme never flashes light.
  useLayoutEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'auto' && mq.matches)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
      paintStrip(dark, !!document.querySelector('.covered'))
    }
    // Changing it later cross-fades the whole screen, where the browser can.
    if (first.current || calm() || !document.startViewTransition) apply()
    else document.startViewTransition(apply)
    first.current = false
    // For the logo screen of the next start, which comes before the entries are read (public/first.js).
    try { localStorage.setItem('theme', theme) } catch { /* storage is blocked */ }
    native?.look(theme)
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme])
  useEffect(() => { document.documentElement.lang = lang }, [lang])
}

export const App = () => {
  const { settings: { onboarded } } = useData()
  const { tab, sheet } = useUi()
  useTheme()
  useEffect(listenBack, [])
  useLayoutEffect(() => paintStrip(document.documentElement.dataset.theme === 'dark', !!sheet), [!sheet])
  useEffect(() => { if (!onboarded) closeSheet() }, [onboarded])

  return (
    <div className={`shell ${sheet ? 'covered' : ''}`}>
      <div className="stage">
        {onboarded ? (
          <Frame>
            {tab === 'home' ? <Home /> : tab === 'month' ? <Month /> : tab === 'wallets' ? <Wallets /> : <Dhar />}
          </Frame>
        ) : <div className="panel plain"><Welcome /></div>}
      </div>
      <div className="scrim" />
      {onboarded && <Sheets />}
      <Toast />
    </div>
  )
}
