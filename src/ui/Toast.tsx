import { useEffect, useState } from 'react'
import { useUi, clearToast } from '../lib/ui.ts'
import { useData } from '../lib/store.ts'
import { t } from '../lib/i18n.ts'

export const Toast = () => {
  const { toast } = useUi()
  const { settings: { lang } } = useData()
  // Keep the last message just long enough to fade out.
  const [last, setLast] = useState(toast)
  if (toast && toast !== last) setLast(toast)
  useEffect(() => {
    if (toast) return
    const id = setTimeout(() => setLast(null), 260)
    return () => clearTimeout(id)
  }, [toast])
  const show = toast ?? last
  return (
    <div className="toast-slot" role="status">
      {show && (
        <div className={`toast ${show.tone ?? ''} ${toast ? '' : 'out'}`} key={show.id} inert={!toast}>
          <span>{show.text}</span>
          {show.undo && <button onClick={() => { show.undo!(); clearToast() }}>{t(lang, 'undo')}</button>}
        </div>
      )}
    </div>
  )
}
