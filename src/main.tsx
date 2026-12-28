import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/instrument-sans/wght.css'
import '@fontsource-variable/anek-bangla/wght.css'
import '@fontsource/newsreader/latin-400.css'
import './styles/app.css'
import { App } from './App.tsx'
import { getData, load } from './lib/store.ts'
import { openSheet, toast } from './lib/ui.ts'
import { watchTaps } from './lib/motion.ts'
import { native } from './lib/native.ts'
import { watchInstall } from './lib/install.ts'
import { fitScreen } from './lib/screen.ts'
import { launch } from './lib/launch.ts'
import { t } from './lib/i18n.ts'

watchInstall()
watchTaps()
fitScreen()

/** Opened from the icon's long-press menu, or by sharing an SMS to Finora (Android). True if that opened a card. */
const openCard = () => {
  if (!location.search) return false
  const q = new URLSearchParams(location.search)
  history.replaceState(null, '', location.pathname)
  if (!getData().settings.onboarded) return false
  const shared = q.get('text') ?? q.get('title')
  if (shared) openSheet({ k: 'add', sms: shared })
  else if (q.get('do') === 'add') openSheet({ k: 'add' })
  else return false
  return true
}

const start = async () => {
  try { await load() }
  catch (e) { console.error(e); toast({ text: t(getData().settings.lang, 'saveFailed'), tone: 'bad' }) }
  const root = createRoot(document.getElementById('root')!)
  flushSync(() => root.render(<App />))
  void launch(openCard())
}
void start()

if (import.meta.env.PROD && !native && 'serviceWorker' in navigator) {
  addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch((e) => console.error('Offline mode is off:', e)) })
}
