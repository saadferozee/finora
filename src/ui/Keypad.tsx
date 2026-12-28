import { useEffect, useRef } from 'react'
import { Check, Delete } from 'lucide-react'
import type { Lang } from '../lib/types.ts'
import { toBnDigits } from '../lib/money.ts'
import { buzz } from '../lib/ui.ts'
import { t } from '../lib/i18n.ts'

/** Apply one key to the typed amount. Up to 8 digits and 2 decimals. */
export const press = (v: string, k: string): string => {
  if (k === 'back') return v.slice(0, -1)
  if (k === '.') return v.includes('.') ? v : `${v || '0'}.`
  const [i, f] = v.split('.')
  if (f !== undefined) return f.length + k.length > 2 ? v : v + k
  if (i === '' || i === '0') return /^0+$/.test(k) ? (i === '0' ? '0' : '') : k
  return i.length + k.length > 8 ? v : v + k
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '00']

export const Keypad = ({ value, onChange, onDone, canDone, lang, doneLabel }: {
  value: string; onChange: (v: string) => void; onDone: () => void; canDone: boolean; lang: Lang; doneLabel: string
}) => {
  const box = useRef<HTMLDivElement>(null)
  const live = useRef({ value, onChange, onDone, canDone })
  live.current = { value, onChange, onDone, canDone }

  // Real keyboards work too.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      // A sheet that is closing, or sits under another, no longer listens.
      if (!box.current || box.current.closest('[inert]') || el.closest('input, textarea') || e.ctrlKey || e.metaKey || e.altKey) return
      const s = live.current
      if (/^[0-9.]$/.test(e.key)) s.onChange(press(s.value, e.key))
      else if (e.key === 'Backspace') s.onChange(press(s.value, 'back'))
      else if (e.key === 'Enter' && s.canDone && el.tagName !== 'BUTTON') s.onDone()
      else return
      e.preventDefault()
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])

  const hit = (k: string) => { buzz(); onChange(press(value, k)) }
  return (
    <div className="keypad" ref={box}>
      <div className="keys">
        {KEYS.map((k) => <button key={k} className="key" onClick={() => hit(k)}>{lang === 'bn' ? toBnDigits(k) : k}</button>)}
      </div>
      <div className="key-side">
        <button className="key soft" aria-label={t(lang, 'back')} onClick={() => hit('back')}><Delete size={22} strokeWidth={1.8} aria-hidden="true" /></button>
        <button className="key go" aria-label={doneLabel} disabled={!canDone} onClick={onDone}><Check size={26} strokeWidth={2.2} aria-hidden="true" /></button>
      </div>
    </div>
  )
}
