import { useRef, useState, type ReactNode } from 'react'
import { Contact, Send, Trash2 } from 'lucide-react'
import type { BillKind, Data, Lang, Theme, Txn, WalletKind } from '../lib/types.ts'
import {
  deleteBill, deleteTxn, deleteWallet, getData, makeWallet, newId, replaceData, saveBill, saveTxn, saveWallet, setBalance, setSettings, useData, useNow, wipe,
} from '../lib/store.ts'
import { balances, dharBalances, effect, personKey, planOf } from '../lib/plan.ts'
import { THIN, amountText, money, parseAmount, typed } from '../lib/money.ts'
import { BILL, CATEGORY, WALLET, digits, fmtDate, t } from '../lib/i18n.ts'
import { buzz, closeSheet, openSheet, toast, type SheetView } from '../lib/ui.ts'
import { native } from '../lib/native.ts'
import { readBackup, sendBackup } from '../lib/backup.ts'
import { inAppBrowser, isInstalled, platform, promptInstall, useCanPrompt } from '../lib/install.ts'
import { CardChip, Initial, NoWallets, SureButton, Switch, TxnRow, WalletMark, billName, onDay, useMoney, walletName } from '../ui/bits.tsx'
import { Mark } from '../ui/Mark.tsx'
import { Seg } from '../ui/Seg.tsx'
import { Keypad } from '../ui/Keypad.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { BankPick } from '../ui/BankPick.tsx'
import { WalletPick } from '../ui/WalletPick.tsx'
import { InstallSteps } from './InstallSteps.tsx'
import { version } from '../../package.json'

type P<K extends SheetView['k']> = { view: Extract<SheetView, { k: K }>; closing: boolean }

export const Amount = ({ value, lang }: { value: string; lang: Lang }) => (
  <div className="amount"><span className="amt"><i>৳</i><strong className={value.length > 6 ? 'long' : ''}>{typed(value, lang)}</strong></span></div>
)

export const DayGrid = ({ value, set, lang, label }: { value: number; set: (d: number) => void; lang: Lang; label: string }) => (
  <div className="days" role="group" aria-label={label}>
    {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
      <button key={d} aria-pressed={d === value} onClick={() => { buzz(); set(d) }}>{digits(d, lang)}</button>
    ))}
  </div>
)

const Line = ({ l, v, strong }: { l: string; v: string; strong?: boolean }) => <div className={`line ${strong ? 'strong' : ''}`}><dt>{l}</dt><dd>{v}</dd></div>

/* How "left for today" was worked out */
export const Why = ({ closing }: P<'why'>) => {
  const data = useData()
  const { lang } = data.settings
  const m = useMoney()
  const p = planOf(data, useNow())
  const cash = p.basis === 'cash'
  return (
    <Sheet title={t(lang, 'why')} closing={closing}>
      <p className="lead">{t(lang, cash ? 'whyCash' : 'whyPlan')}</p>
      <dl className="lines">
        {cash ? (
          <>
            <Line l={t(lang, 'lHand')} v={m(p.inHand)} />
            {p.unpaidBills > 0 && <Line l={t(lang, 'lUnpaid')} v={`−${THIN}${m(p.unpaidBills)}`} />}
            {p.cashSpentToday > 0 && <Line l={t(lang, 'lSpentToday')} v={`+${THIN}${m(p.cashSpentToday)}`} />}
          </>
        ) : (
          <>
            <Line l={t(lang, p.extra ? 'lCame' : 'lMonthly')} v={m(p.income)} />
            {p.billsTotal > 0 && <Line l={t(lang, 'lBills')} v={`−${THIN}${m(p.billsTotal)}`} />}
            {p.saving > 0 && <Line l={t(lang, 'lSaving')} v={`−${THIN}${m(p.saving)}`} />}
            {p.flexSpent > 0 && <Line l={t(lang, 'lSpent')} v={`−${THIN}${m(p.flexSpent)}`} />}
          </>
        )}
        <Line l={t(lang, 'lDays')} v={`÷ ${digits(p.daysLeft, lang)}`} />
        <Line l={t(lang, 'lShare')} v={m(p.allowance)} strong />
        <Line l={t(lang, 'lSpentToday')} v={`−${THIN}${m(p.spentToday)}`} />
        <Line l={t(lang, 'lLeft')} v={m(p.left)} strong />
      </dl>
      {cash && data.settings.monthly > 0 && <p className="quiet">{t(lang, 'whyCashNote')}</p>}
      {!cash && p.partial && <p className="quiet">{t(lang, 'whyPartial')}</p>}
      <div className="btns">
        <button className="pill" onClick={() => openSheet({ k: 'monthly' })}>{t(lang, 'monthly')}</button>
        <button className="pill" onClick={() => openSheet({ k: 'bill' })}>{t(lang, 'addBill')}</button>
      </div>
    </Sheet>
  )
}

export const Monthly = ({ closing }: P<'monthly'>) => {
  const { settings: s } = useData()
  const [v, setV] = useState(amountText(s.monthly))
  const [day, setDay] = useState(s.payday)
  return (
    <Sheet title={t(s.lang, 'monthlyQ')} closing={closing}>
      <Amount value={v} lang={s.lang} />
      <p className="hint">{t(s.lang, 'whichDay')}</p>
      <DayGrid value={day} set={setDay} lang={s.lang} label={t(s.lang, 'whichDay')} />
      <Keypad lang={s.lang} value={v} onChange={setV} canDone doneLabel={t(s.lang, 'save')}
        onDone={() => { setSettings({ monthly: parseAmount(v), payday: day }); closeSheet(); toast({ text: t(s.lang, 'updated') }) }} />
    </Sheet>
  )
}

export const Saving = ({ closing }: P<'saving'>) => {
  const { settings: s } = useData()
  const [v, setV] = useState(amountText(s.saving))
  return (
    <Sheet title={t(s.lang, 'savingQ')} closing={closing}>
      <Amount value={v} lang={s.lang} />
      <Keypad lang={s.lang} value={v} onChange={setV} canDone doneLabel={t(s.lang, 'save')}
        onDone={() => { setSettings({ saving: parseAmount(v) }); closeSheet(); toast({ text: t(s.lang, 'updated') }) }} />
    </Sheet>
  )
}

const BILLS = Object.keys(BILL) as Exclude<BillKind, 'custom'>[]
export const BillSheet = ({ view, closing }: P<'bill'>) => {
  const { bills, settings: { lang } } = useData()
  const old = bills.find((b) => b.id === view.id)
  const [kind, setKind] = useState<BillKind>(old?.kind ?? 'rent')
  const [name, setName] = useState(old?.name ?? '')
  const [v, setV] = useState(old ? amountText(old.amount) : '')
  const [day, setDay] = useState(old?.day ?? 5)
  const ok = parseAmount(v) > 0 && (kind !== 'custom' || !!name.trim())
  const save = () => {
    const b = { id: old?.id ?? newId(), kind, name: name.trim(), amount: parseAmount(v), day, since: old ? old.since : Date.now() }
    saveBill(b)
    closeSheet()
    toast({ text: old ? t(lang, 'updated') : t(lang, 'billSaved', { x: billName(b, lang) }), undo: () => (old ? saveBill(old) : deleteBill(b.id)) })
  }
  return (
    <Sheet title={t(lang, old ? 'editBill' : 'newBill')} closing={closing}>
      <div className="chips">
        {[...BILLS, 'custom' as const].map((k) => <button key={k} className="chip" aria-pressed={kind === k} onClick={() => setKind(k)}>{k === 'custom' ? CATEGORY.other[lang] : BILL[k][lang]}</button>)}
      </div>
      {kind === 'custom' && <input className="field" autoFocus value={name} maxLength={30} placeholder={t(lang, 'billName')} aria-label={t(lang, 'billName')} onChange={(e) => setName(e.target.value)} />}
      <Amount value={v} lang={lang} />
      <p className="hint">{t(lang, 'everyMonth')}</p>
      <DayGrid value={day} set={setDay} lang={lang} label={t(lang, 'everyMonth')} />
      <Keypad lang={lang} value={v} onChange={setV} canDone={ok} onDone={save} doneLabel={t(lang, 'save')} />
      {old && <button className="pill" onClick={() => openSheet({ k: 'add', billId: old.id })}>{t(lang, 'pay')}</button>}
      {old && <button className="pill ghost bad" onClick={() => { deleteBill(old.id); closeSheet(); toast({ text: t(lang, 'deleted'), undo: () => saveBill(old) }) }}><Trash2 size={16} aria-hidden="true" />{t(lang, 'delBill')}</button>}
    </Sheet>
  )
}

export const WalletSheet = ({ view, closing }: P<'wallet'>) => {
  const data = useData()
  const { lang } = data.settings
  const w = data.wallets.find((x) => x.id === view.id)
  const m = useMoney()
  const [edit, setEdit] = useState(false)
  const [v, setV] = useState('')
  const [neg, setNeg] = useState(false)
  if (!w) return <Sheet title={t(lang, 'gone')} closing={closing}>{null}</Sheet>
  const bal = balances(data).get(w.id)!
  // Only a bank can really be below zero. Elsewhere it means entries are missing, so start from an empty box.
  const owes = w.kind === 'bank' && bal < 0
  const recent = data.txns.filter((x) => effect(x, w.id) !== 0).slice(0, 6)
  const save = () => { setBalance(w.id, parseAmount(v) * (neg ? -1 : 1)); closeSheet(); toast({ text: t(lang, 'balSaved', { x: walletName(w, lang) }) }) }
  return (
    <Sheet title={walletName(w, lang)} closing={closing}>
      {edit ? (
        <>
          <p className="hint">{t(lang, 'setBal')}</p>
          <Amount value={v} lang={lang} />
          {w.kind === 'bank' && <div className="chips center"><button className="chip" aria-pressed={neg} onClick={() => setNeg(!neg)}>−</button></div>}
          <Keypad lang={lang} value={v} onChange={setV} canDone onDone={save} doneLabel={t(lang, 'save')} />
        </>
      ) : (
        <>
          <button className={`w-big pearl k-${w.kind}`} onClick={() => { setV(amountText(owes ? -bal : Math.max(0, bal))); setNeg(owes); setEdit(true) }}>
            <em>{walletName(w, lang)}</em><WalletMark w={w} size={22} />
            <strong>{m(bal)}</strong><small>{t(lang, 'setBal')}</small><CardChip kind={w.kind} />
          </button>
          <div className="set-row"><span><b>{t(lang, 'countIn')}</b><small>{t(lang, 'countInSub')}</small></span><Switch on={w.spendable} label={t(lang, 'countIn')} set={(spendable) => saveWallet({ ...w, spendable })} /></div>
          {(w.kind === 'bank' || w.kind === 'savings') && (
            <label className="set-row"><span><b>{t(lang, 'name')}</b></span><input className="field inline" maxLength={24} value={w.name} placeholder={walletName({ ...w, name: '' }, lang)} onChange={(e) => saveWallet({ ...w, name: e.target.value })} /></label>
          )}
          {recent.length > 0 && <><h3>{t(lang, 'recent')}</h3>{recent.map((x) => <TxnRow key={x.id} x={x} walletId={w.id} />)}</>}
          <SureButton className="pill ghost bad" sure={t(lang, 'delSure')} onSure={() => { deleteWallet(w.id); closeSheet(); toast({ text: t(lang, 'deleted'), undo: () => saveWallet(w) }) }}><Trash2 size={16} aria-hidden="true" />{t(lang, 'delWallet')}</SureButton>
        </>
      )}
    </Sheet>
  )
}

const KINDS = Object.keys(WALLET) as WalletKind[]
export const NewWallet = ({ closing }: P<'newWallet'>) => {
  const { settings: { lang } } = useData()
  const [kind, setKind] = useState<WalletKind | null>(null)
  // Banks are asked for only after "Bank" is tapped.
  const [bank, setBank] = useState<{ name: string; bank?: string } | null>(null)
  const [v, setV] = useState('')
  const save = () => {
    const w = makeWallet(kind!, parseAmount(v), bank?.name, bank?.bank)
    saveWallet(w)
    closeSheet()
    toast({ text: t(lang, 'billSaved', { x: walletName(w, lang) }), undo: () => deleteWallet(w.id) })
  }
  if (!kind) {
    return (
      <Sheet title={t(lang, 'addWallet')} closing={closing}>
        {KINDS.map((k) => (
          <button key={k} className={`w-row pearl k-${k}`} onClick={() => setKind(k)}>
            <span className="disc metal"><WalletMark w={{ kind: k }} size={20} /></span><span className="row-t"><b>{WALLET[k][lang]}</b></span><CardChip kind={k} />
          </button>
        ))}
      </Sheet>
    )
  }
  if (kind === 'bank' && !bank) return <Sheet title={t(lang, 'bankName')} closing={closing}><div className="part" key="bank"><BankPick pick={setBank} /></div></Sheet>
  const made = { kind, name: '', ...bank }
  return (
    <Sheet title={walletName(made, lang)} closing={closing}>
      <div className="part" key="much">
      <div className={`w-new pearl k-${kind}`}><WalletMark w={made} size={26} /></div>
      <p className="hint">{t(lang, 'setBal')}</p>
      <Amount value={v} lang={lang} />
      <Keypad lang={lang} value={v} onChange={setV} canDone onDone={save} doneLabel={t(lang, 'save')} />
      </div>
    </Sheet>
  )
}

interface ContactsApi { select(p: string[]): Promise<{ name?: string[] }[]> }
export const DharAdd = ({ view, closing }: P<'dhar'>) => {
  const { txns, wallets, settings: { lang, lastWalletId } } = useData()
  const [v, setV] = useState('')
  const [who, setWho] = useState(view.person ?? '')
  const [typing, setTyping] = useState(false)
  const [walletId, setWalletId] = useState((wallets.find((w) => w.id === lastWalletId) ?? wallets[0])?.id ?? '')
  const people = dharBalances(txns)
  const value = parseAmount(v)
  const contacts = (navigator as { contacts?: ContactsApi }).contacts
  // A name from Contacts may not be one of the chips, and has to be seen too.
  const naming = typing || !people.length || (!!who && !people.some((p) => p.person === who))
  const title = t(lang, view.dir === 'out' ? 'gave' : 'took')
  if (!wallets.length) return <Sheet title={title} closing={closing}><NoWallets /></Sheet>

  const save = (person = who.trim()) => {
    if (!value || !person || !walletId) return
    const known = people.find((p) => personKey(p.person) === personKey(person))
    const x: Txn = { id: newId(), type: 'dhar', dir: view.dir, person: known?.person ?? person, amount: value, walletId, at: Date.now() }
    saveTxn(x)
    buzz(14)
    closeSheet()
    toast({ text: t(lang, 'saved', { x: `${x.person} ${money(value, lang)}` }), undo: () => deleteTxn(x.id) })
  }
  const pick = (p: string) => { if (value) save(p); else setWho(p) }
  const fromContacts = async () => {
    try { const [c] = await contacts!.select(['name']); if (c?.name?.[0]) pick(c.name[0].slice(0, 30)) } catch { /* cancelled */ }
  }
  return (
    <Sheet title={title} closing={closing}>
      <Amount value={v} lang={lang} />
      <WalletPick label={t(lang, view.dir === 'out' ? 'from' : 'gotIn')} wallets={wallets} value={walletId} set={setWalletId} />
      <p className="hint">{t(lang, view.dir === 'out' ? 'whoGave' : 'whoTook')}</p>
      <div className="chips">
        {people.slice(0, 8).map((p) => <button key={personKey(p.person)} className="chip person" aria-pressed={who === p.person} onClick={() => pick(p.person)}><Initial name={p.person} />{p.person}</button>)}
        {contacts && <button className="chip" onClick={fromContacts}><Contact size={15} aria-hidden="true" />{t(lang, 'contacts')}</button>}
        {people.length > 0 && !typing && <button className="chip" onClick={() => { setWho(''); setTyping(true) }}>+ {t(lang, 'newPerson')}</button>}
      </div>
      {naming && (
        <form className="new-person" onSubmit={(e) => { e.preventDefault(); if (value) save(); else (document.activeElement as HTMLElement | null)?.blur() }}>
          <input className="field" autoFocus={typing} value={who} maxLength={30} placeholder={t(lang, 'newPerson')} aria-label={t(lang, 'newPerson')} autoCapitalize="words" enterKeyHint="done" onChange={(e) => setWho(e.target.value)} />
        </form>
      )}
      <Keypad lang={lang} value={v} onChange={setV} canDone={value > 0 && !!who.trim() && !!walletId} onDone={() => save()} doneLabel={t(lang, 'save')} />
    </Sheet>
  )
}

export const Person = ({ view, closing }: P<'person'>) => {
  const { txns, wallets, settings: { lang, lastWalletId } } = useData()
  const m = useMoney()
  const p = dharBalances(txns).find((x) => personKey(x.person) === view.key)
  if (!p) return <Sheet title={t(lang, 'dhar')} closing={closing}><p className="quiet">{t(lang, 'noDhar')}</p></Sheet>
  const list = txns.filter((x) => x.type === 'dhar' && personKey(x.person) === view.key)
  const abs = Math.abs(p.net)
  const settle = () => {
    const w = wallets.find((x) => x.id === lastWalletId) ?? wallets[0]
    if (!w) return openSheet({ k: 'newWallet' })
    const x: Txn = { id: newId(), type: 'dhar', dir: p.net > 0 ? 'in' : 'out', person: p.person, amount: abs, walletId: w.id, at: Date.now() }
    saveTxn(x); buzz(14); closeSheet()
    toast({ text: t(lang, 'settleDone', { x: p.person }), undo: () => deleteTxn(x.id) })
  }
  const nudge = async () => {
    const text = t(lang, 'nudgeText', { x: p.person, m: money(abs, lang) })
    try {
      if (native) native.share(text)
      else if (navigator.share) await navigator.share({ text })
      else { await navigator.clipboard.writeText(text); closeSheet(); toast({ text: t(lang, 'copied') }) }
    } catch { /* closed the share sheet */ }
  }
  return (
    <Sheet title={p.person} closing={closing}>
      <div className="person-sum"><small>{t(lang, p.net === 0 ? 'settled' : p.net > 0 ? 'owesYou' : 'youOweP')}</small><strong>{m(abs)}</strong></div>
      <div className="btns">
        {p.net !== 0 && <button className="pill dark" onClick={settle}>{t(lang, 'settle')}</button>}
        {p.net > 0 && <button className="pill" onClick={nudge}><Send size={15} aria-hidden="true" />{t(lang, 'nudge')}</button>}
      </div>
      <div className="btns">
        <button className="pill ghost" onClick={() => openSheet({ k: 'dhar', dir: 'out', person: p.person })}>{t(lang, 'gave')}</button>
        <button className="pill ghost" onClick={() => openSheet({ k: 'dhar', dir: 'in', person: p.person })}>{t(lang, 'took')}</button>
      </div>
      {list.map((x) => x.type === 'dhar' && (
        <div className="row still" key={x.id}>
          <span className="row-t pad"><b>{t(lang, x.dir === 'out' ? 'gave' : 'took')}</b><small>{fmtDate(x.at, lang, { day: 'numeric', month: 'short', year: 'numeric' })} · {walletName(wallets.find((w) => w.id === x.walletId), lang)}</small></span>
          <span className="row-a">{m(x.amount)}</span>
          <button className="round s" aria-label={t(lang, 'del')} onClick={() => { deleteTxn(x.id); closeSheet(); toast({ text: t(lang, 'deleted'), undo: () => saveTxn(x) }) }}><Trash2 size={16} aria-hidden="true" /></button>
        </div>
      ))}
    </Sheet>
  )
}

export const Install = ({ closing }: P<'install'>) => {
  const { settings: { lang } } = useData()
  return <Sheet title={t(lang, 'insTitle2')} closing={closing}><InstallSteps /></Sheet>
}

const Row = ({ l, sub, children }: { l: string; sub?: string; children: ReactNode }) => <div className="set-row"><span><b>{l}</b>{sub && <small>{sub}</small>}</span>{children}</div>

export const Settings = ({ closing }: P<'settings'>) => {
  const data = useData()
  const s = data.settings, { lang } = s
  const now = useNow()
  const m = useMoney()
  const canPrompt = useCanPrompt()
  const file = useRef<HTMLInputElement>(null)
  const [incoming, setIncoming] = useState<Data | null>(null)
  const [bad, setBad] = useState(false)
  const seg = <T extends string>(value: T, items: [T, string][], set: (v: T) => void, label: string) => (
    <Seg small value={value} items={items} set={set} label={label} />
  )
  return (
    <Sheet title={t(lang, 'settings')} closing={closing}>
      <Row l={t(lang, 'language')}>{seg<Lang>(lang, [['en', 'English'], ['bn', 'বাংলা']], (v) => setSettings({ lang: v }), t(lang, 'language'))}</Row>
      <Row l={t(lang, 'theme')}>{seg<Theme>(s.theme, [['light', t(lang, 'light')], ['dark', t(lang, 'dark')], ['auto', t(lang, 'auto')]], (v) => setSettings({ theme: v }), t(lang, 'theme'))}</Row>
      <Row l={t(lang, 'monthly')} sub={s.monthly ? t(lang, 'comes', { n: digits(s.payday, lang) }) : t(lang, 'monthlySub')}>
        <button className="pill s" onClick={() => openSheet({ k: 'monthly' })}>{s.monthly ? m(s.monthly) : t(lang, 'notSet')}</button>
      </Row>
      {!isInstalled() && platform() !== 'desktop' && (
        <Row l={t(lang, 'installApp')}><button className="pill s" onClick={() => { if (canPrompt && !inAppBrowser()) void promptInstall(); else openSheet({ k: 'install' }) }}>{t(lang, 'install')}</button></Row>
      )}
      <Row l={t(lang, 'backup')} sub={s.lastBackup ? t(lang, 'lastBackup', { d: onDay(s.lastBackup, now, lang) }) : t(lang, 'backupSub')}>
        <button className="pill s" onClick={async () => { try { if (await sendBackup(getData())) setSettings({ lastBackup: Date.now() }) } catch { closeSheet(); toast({ text: t(lang, 'saveFailed'), tone: 'bad' }) } }}>{t(lang, 'save')}</button>
      </Row>
      <Row l={t(lang, 'restore')} sub={t(lang, 'restoreSub')}>
        <button className="pill s" onClick={() => file.current!.click()}>{t(lang, 'restore')}</button>
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          // One that is only in the cloud may not open at all.
          const d = readBackup(await f.text().catch(() => ''), getData().settings)
          setIncoming(d); setBad(!d)
        }} />
      </Row>
      {bad && <p className="say bad" role="alert">{t(lang, 'restoreBad')}</p>}
      {incoming && (
        <div className="ask in">
          <p>{t(lang, 'restoreSure', { n: digits(incoming.txns.length, lang) })}</p>
          <div className="btns">
            <button className="pill dark" onClick={async () => {
              try { await replaceData(incoming); closeSheet(); toast({ text: t(lang, 'restored') }) } catch { toast({ text: t(lang, 'saveFailed'), tone: 'bad' }); closeSheet() }
            }}>{t(lang, 'restoreGo')}</button>
            <button className="pill" onClick={() => setIncoming(null)}>{t(lang, 'cancel')}</button>
          </div>
        </div>
      )}
      <SureButton className="pill ghost bad" sure={t(lang, 'wipeSure')} onSure={() => { closeSheet(); void wipe().catch(() => toast({ text: t(lang, 'saveFailed'), tone: 'bad' })) }}><Trash2 size={16} aria-hidden="true" />{t(lang, 'wipe')}</SureButton>
      <footer className="about"><Mark size={44} /><b>Finora {version}</b><p>{t(lang, 'privacy')}</p><p>{t(lang, 'owner')}</p></footer>
    </Sheet>
  )
}

