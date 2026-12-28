import { useState } from 'react'
import { Check } from 'lucide-react'
import type { Lang, Poisha, WalletKind } from '../lib/types.ts'
import { makeWallet, saveWallet, setSettings, useData } from '../lib/store.ts'
import { WALLET, digits, t } from '../lib/i18n.ts'
import { money, parseAmount } from '../lib/money.ts'
import { buzz } from '../lib/ui.ts'
import { isInstalled, platform } from '../lib/install.ts'
import { WalletMark, walletName } from '../ui/bits.tsx'
import { BankPick } from '../ui/BankPick.tsx'
import { Keypad } from '../ui/Keypad.tsx'
import { Mark } from '../ui/Mark.tsx'
import { FanCards } from './Home.tsx'
import { InstallSteps } from './InstallSteps.tsx'
import { Amount, DayGrid } from './Sheets.tsx'

const KINDS = Object.keys(WALLET) as WalletKind[]
type Step = 'hello' | 'install' | 'where' | 'bank' | 'much' | 'monthly'

export const Welcome = () => {
  const { settings: { lang } } = useData()
  const [step, setStep] = useState<Step>('hello')
  const [kinds, setKinds] = useState<WalletKind[]>(['cash', 'bkash'])
  const [bank, setBank] = useState<{ name: string; bank?: string }>({ name: '' })
  const [bal, setBal] = useState<Partial<Record<WalletKind, string>>>({})
  const [on, setOn] = useState(0)
  const [monthly, setMonthly] = useState('')
  const [day, setDay] = useState(1)

  const pickLang = (l: Lang) => {
    buzz()
    setSettings({ lang: l })
    // iPhone gives the installed app separate storage, so installing comes first there.
    setStep(platform() === 'ios' && !isInstalled() ? 'install' : 'where')
  }
  const finish = (m: Poisha) => {
    for (const k of KINDS) if (kinds.includes(k)) saveWallet(makeWallet(k, parseAmount(bal[k] ?? ''), ...(k === 'bank' ? [bank.name, bank.bank] as const : [])))
    setSettings({ monthly: m, payday: m ? day : 1, onboarded: true, startedAt: Date.now() })
    void navigator.storage?.persist?.()
  }

  if (step === 'hello') {
    return (
      <div className="welcome hello">
        <div className="brand"><Mark size={64} /><b>Finora</b></div>
        <div className="demo" aria-hidden="true">
          <FanCards lang={lang} items={(['cash', 'bkash', 'rocket', 'nagad', 'bank'] as const).map((kind) => ({ kind, name: '' }))} />
        </div>
        <div>
          <h1>{t(lang, 'welcome')}</h1>
          <p className="lead">{t(lang, 'welcomeSub')}</p>
        </div>
        <div className="langs">
          <button className="pill dark big" lang="en" onClick={() => pickLang('en')}>English</button>
          <button className="pill dark big" lang="bn" onClick={() => pickLang('bn')}>বাংলা</button>
        </div>
      </div>
    )
  }
  if (step === 'install') {
    return (
      <div className="welcome" key="install">
        <div><h1 className="h">{t(lang, 'insTitle')}</h1><p className="lead">{t(lang, 'insWhy')}</p></div>
        <InstallSteps />
        <button className="pill ghost" onClick={() => setStep('where')}>{t(lang, 'tryHere')}</button>
      </div>
    )
  }
  const n = step === 'where' || step === 'bank' ? 1 : step === 'much' ? 2 : 3
  const top = (title: string, sub: string) => (
    <div>
      <p className="step-n">{t(lang, 'stepOf', { a: digits(n, lang), b: digits(3, lang) })}</p>
      <h1 className="h">{title}</h1><p className="lead">{sub}</p>
    </div>
  )
  if (step === 'where') {
    return (
      <div className="welcome" key="where">
        {top(t(lang, 'whereMoney'), t(lang, 'whereMoneySub'))}
        <div className="kinds">
          {KINDS.map((k) => {
            const sel = kinds.includes(k)
            return (
              <button key={k} className={`kind pearl k-${k}`} aria-pressed={sel} onClick={() => { buzz(); setKinds(sel ? kinds.filter((x) => x !== k) : KINDS.filter((x) => x === k || kinds.includes(x))) }}>
                <WalletMark w={{ kind: k }} size={20} /><b>{WALLET[k][lang]}</b><i>{sel && <Check size={15} strokeWidth={2.6} aria-hidden="true" />}</i>
              </button>
            )
          })}
        </div>
        <button className="pill dark big" disabled={!kinds.length} onClick={() => { setOn(0); setStep(kinds.includes('bank') ? 'bank' : 'much') }}>{t(lang, 'continue')}</button>
      </div>
    )
  }
  if (step === 'bank') {
    return (
      <div className="welcome" key="bank">
        <div><p className="step-n">{t(lang, 'stepOf', { a: digits(n, lang), b: digits(3, lang) })}</p><h1 className="h">{t(lang, 'bankName')}</h1></div>
        <BankPick pick={(b) => { setBank(b); setStep('much') }} />
        <button className="pill ghost" onClick={() => { setBank({ name: '' }); setStep('much') }}>{t(lang, 'skip')}</button>
      </div>
    )
  }
  if (step === 'much') {
    const cur = kinds[on]
    const next = () => { if (on < kinds.length - 1) setOn(on + 1); else setStep('monthly') }
    return (
      <div className="welcome" key="much">
        {top(t(lang, 'howMuch'), t(lang, 'howMuchSub'))}
        <div className="bal-list">
          {kinds.map((k, i) => (
            <button key={k} className={`bal pearl k-${k}`} aria-pressed={i === on} onClick={() => setOn(i)}>
              <WalletMark w={k === 'bank' ? { kind: k, ...bank } : { kind: k }} size={17} /><b>{walletName(k === 'bank' ? { kind: k, ...bank } : { kind: k, name: '' }, lang)}</b><span>{money(parseAmount(bal[k] ?? ''), lang)}</span>
            </button>
          ))}
        </div>
        <Keypad lang={lang} value={bal[cur] ?? ''} onChange={(v) => setBal({ ...bal, [cur]: v })} canDone onDone={next} doneLabel={t(lang, 'continue')} />
      </div>
    )
  }
  return (
    <div className="welcome" key="monthly">
      {top(t(lang, 'monthlyTitle'), t(lang, 'monthlySub2'))}
      <Amount value={monthly} lang={lang} />
      <div><p className="hint">{t(lang, 'whichDay')}</p><DayGrid value={day} set={setDay} lang={lang} label={t(lang, 'whichDay')} /></div>
      <Keypad lang={lang} value={monthly} onChange={setMonthly} canDone={parseAmount(monthly) > 0} onDone={() => finish(parseAmount(monthly))} doneLabel={t(lang, 'start')} />
      <button className="pill ghost" onClick={() => finish(0)}>{t(lang, 'skip')}</button>
    </div>
  )
}
