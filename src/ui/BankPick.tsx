import { useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { bankNamed, searchBanks } from '../lib/banks.ts'
import { useData } from '../lib/store.ts'
import { t } from '../lib/i18n.ts'
import { buzz } from '../lib/ui.ts'
import { WalletMark } from './bits.tsx'

/** Banks by logo. One that isn't here can be typed, and gets its first letter instead. */
export const BankPick = ({ pick }: { pick: (b: { name: string; bank?: string }) => void }) => {
  const { settings: { lang } } = useData()
  const [q, setQ] = useState('')
  const field = useRef<HTMLInputElement>(null)
  const typed = q.trim(), found = searchBanks(q)
  const own = () => { const b = bankNamed(typed); pick(b ? { name: '', bank: b.id } : { name: typed }) }
  return (
    <>
      <form onSubmit={(e) => { e.preventDefault(); if (typed) own() }}>
        <input ref={field} className="field" value={q} maxLength={24} placeholder={t(lang, 'bankSearch')} aria-label={t(lang, 'bankSearch')} autoCapitalize="words" autoComplete="off" enterKeyHint="done" onChange={(e) => setQ(e.target.value)} />
      </form>
      <div className="banks">
        {found.map((b) => (
          <button key={b.id} className="bank-b" onClick={() => { buzz(); pick({ name: '', bank: b.id }) }}>
            <span className="disc"><WalletMark w={{ kind: 'bank', bank: b.id }} /></span><span>{b.name[lang]}</span>
          </button>
        ))}
        {typed && !bankNamed(typed)
          ? <button className="bank-b" onClick={own}><span className="disc metal"><WalletMark w={{ kind: 'bank', name: typed }} size={20} /></span><span>{t(lang, 'bankUse', { x: typed })}</span></button>
          : !typed && <button className="bank-b" onClick={() => field.current!.focus()}><span className="disc"><Plus size={20} aria-hidden="true" /></span><span>{t(lang, 'otherBank')}</span></button>}
      </div>
    </>
  )
}
