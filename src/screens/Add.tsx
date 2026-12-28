import { useEffect, useState } from 'react'
import { CalendarDays, ClipboardPaste, PenLine, Trash2 } from 'lucide-react'
import type { Category, ExpenseCategory, IncomeCategory, Txn, Wallet } from '../lib/types.ts'
import { deleteTxn, deleteWallet, getData, makeWallet, newId, saveTxn, saveWallet, setBalance, useData } from '../lib/store.ts'
import { balances, effect } from '../lib/plan.ts'
import { THIN, amountText, money, parseAmount, toBnDigits, typed } from '../lib/money.ts'
import { CATEGORY, WALLET, t, type Key } from '../lib/i18n.ts'
import { native } from '../lib/native.ts'
import { parseSms, type SmsResult } from '../lib/sms.ts'
import { dayKey } from '../lib/dates.ts'
import { buzz, closeSheet, openSheet, toast, type SheetView } from '../lib/ui.ts'
import { CatIcon, EXPENSES, INCOMES, WalletMark, billName, dayName, txnTitle, walletName } from '../ui/bits.tsx'
import { Seg } from '../ui/Seg.tsx'
import { Keypad } from '../ui/Keypad.tsx'
import { Sheet } from '../ui/Sheet.tsx'

type Mode = 'expense' | 'income' | 'transfer'
type View = Extract<SheetView, { k: 'add' }>

/** The wallet an SMS belongs to. A first SMS drafts one, kept only if the entry is saved. */
const walletForSms = (r: SmsResult): { wallet: Wallet; draft: boolean } => {
  const { wallets, settings } = getData()
  const same = wallets.filter((w) => w.kind === r.provider)
  const found = same.find((w) => w.id === settings.lastWalletId) ?? same[0]
  return found ? { wallet: found, draft: false } : { wallet: makeWallet(r.provider, 0), draft: true }
}

export const Add = ({ view, closing }: { view: View; closing: boolean }) => {
  const { wallets: saved, bills, settings } = useData()
  const [drafts, setDrafts] = useState<Wallet[]>([])
  const wallets = [...saved, ...drafts]
  const { lang } = settings
  const e = view.edit
  const bill = bills.find((b) => b.id === view.billId)
  const spendFrom = wallets.find((w) => w.id === settings.lastWalletId) ?? wallets.find((w) => w.spendable) ?? wallets[0]

  const [mode, setMode] = useState<Mode>(e && e.type !== 'dhar' ? e.type : view.mode ?? 'expense')
  const [amount, setAmount] = useState(e ? amountText(e.amount) : bill ? amountText(bill.amount) : '')
  const [fee, setFee] = useState(e?.fee ? amountText(e.fee) : '')
  const [onFee, setOnFee] = useState(false)
  const [walletId, setWalletId] = useState(e?.walletId ?? spendFrom?.id ?? '')
  const [toId, setToId] = useState(e?.type === 'transfer' ? e.toWalletId : wallets.find((w) => w.id !== spendFrom?.id)?.id ?? '')
  const [cat, setCat] = useState<Category | undefined>(e?.type === 'expense' || e?.type === 'income' ? e.category : bill ? 'bills' : view.category)
  const [note, setNote] = useState(e?.note ?? '')
  const [noteOpen, setNoteOpen] = useState(!!e?.note)
  const [at, setAt] = useState<number | undefined>(e?.at)
  const [sms, setSms] = useState<{ trx?: string; walletId: string; balance?: number } | null>(null)
  const [paste, setPaste] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null)

  const value = parseAmount(amount), charge = parseAmount(fee)
  const moving = mode === 'transfer'
  const list: Category[] = mode === 'income' ? INCOMES : EXPENSES
  const catOk = cat && (list as string[]).includes(cat) ? cat : undefined

  const save = (chosen = catOk) => {
    if (!value) return
    const { txns } = getData()
    const billId = e?.type === 'expense' ? e.billId : bill?.id
    const base = {
      id: e?.id ?? newId(), amount: value, walletId, at: at ?? Date.now(),
      ...(charge ? { fee: charge } : {}), ...(note.trim() ? { note: note.trim() } : {}),
      ...(sms?.trx ? { trx: sms.trx } : e?.trx ? { trx: e.trx } : {}),
    }
    const txn: Txn = mode === 'transfer' ? { ...base, type: 'transfer', toWalletId: toId }
      : mode === 'income' ? { ...base, type: 'income', category: (chosen ?? 'otherIn') as IncomeCategory }
      : { ...base, type: 'expense', category: (chosen ?? 'other') as ExpenseCategory, ...(chosen === 'bills' && billId ? { billId } : {}) }
    const before = getData().wallets
    const made = drafts.filter((w) => w.id === walletId || (moving && w.id === toId))
    made.forEach(saveWallet)
    saveTxn(txn)
    buzz(14)

    // The SMS states the real balance. Trust it, but only if nothing newer is logged.
    let text = t(lang, 'saved', { x: mode === 'transfer' ? money(value, lang) : `${txnTitle(txn, wallets, bills, lang)} ${money(value, lang)}` })
    let resync = false
    if (sms?.balance !== undefined && !txns.some((x) => x.at > txn.at && effect(x, sms.walletId) !== 0)) {
      resync = balances(getData()).get(sms.walletId) !== sms.balance
      if (resync) {
        setBalance(sms.walletId, sms.balance)
        text = t(lang, 'savedSync', { x: money(value, lang), w: walletName(wallets.find((w) => w.id === sms.walletId), lang), b: money(sms.balance, lang) })
      }
    }
    closeSheet()
    if (e) return toast({ text: t(lang, 'updated'), undo: () => saveTxn(e) })
    toast({ text, undo: () => {
      deleteTxn(txn.id)
      made.forEach((w) => deleteWallet(w.id))
      if (resync) before.forEach((w) => { if (w.id === sms!.walletId) saveWallet(w) })
    } })
  }

  const pickCat = (c: Category) => {
    buzz()
    if (value && !e) return save(c)
    setCat(c)
  }

  const read = (text: string): boolean => {
    const r = parseSms(text)
    if (!r) return false
    if (r.trx && getData().txns.some((x) => x.trx === r.trx)) { setPaste(null); setMsg({ text: t(lang, 'smsDup'), bad: true }); return true }
    const { wallet: w, draft } = walletForSms(r)
    const fresh = draft ? [w] : []
    setMode(r.type)
    setAmount(amountText(r.amount))
    setFee(r.fee ? amountText(r.fee) : '')
    setCat(r.category)
    setAt(r.at)
    setNote(r.party && !/^[\d*]+$/.test(r.party) ? r.party : '')
    setNoteOpen(!!r.party && !/^[\d*]+$/.test(r.party))
    if (r.type === 'transfer') {
      let cash = getData().wallets.find((x) => x.kind === 'cash')
      if (!cash) { cash = makeWallet('cash', 0); fresh.push(cash) }
      setWalletId(r.dir === 'out' ? w.id : cash.id)
      setToId(r.dir === 'out' ? cash.id : w.id)
    } else setWalletId(w.id)
    setDrafts(fresh)
    setSms({ trx: r.trx, walletId: w.id, balance: r.balance })
    setMsg({ text: t(lang, 'smsOk', { x: WALLET[r.provider][lang] }) })
    setPaste(null)
    return true
  }
  const fromClipboard = async () => {
    setMsg(null)
    let text = ''
    try { text = native ? native.clipboard() : await navigator.clipboard.readText() } catch { /* blocked: show the box instead */ }
    if (!text || !read(text)) {
      setPaste('')
      if (text) setMsg({ text: t(lang, 'smsBad'), bad: true })
    }
  }
  useEffect(() => { if (view.sms && !read(view.sms)) { setPaste(view.sms); setMsg({ text: t(lang, 'smsBad'), bad: true }) } }, [])

  const tabs: [Mode, Key][] = [['expense', 'spent'], ['income', 'got'], ['transfer', 'move']]
  const head = <Seg value={mode} items={tabs.map(([k, label]) => [k, t(lang, label)])} set={(k) => { setMode(k); setOnFee(false) }} />

  if (paste !== null) {
    return (
      <Sheet title={t(lang, 'smsTitle')} closing={closing}>
        <textarea className="field area" autoFocus rows={6} value={paste} placeholder={t(lang, 'smsPlace')} aria-label={t(lang, 'smsPlace')} onChange={(x) => setPaste(x.target.value)} />
        {msg && <p className={`say ${msg.bad ? 'bad' : ''}`} role="status">{msg.text}</p>}
        <p className="quiet">{t(lang, 'smsPrivate')}</p>
        <div className="btns">
          <button className="pill dark" disabled={!paste.trim()} onClick={() => { if (!read(paste)) setMsg({ text: t(lang, 'smsBad'), bad: true }) }}>{t(lang, 'smsRead')}</button>
          <button className="pill" onClick={() => { setPaste(null); setMsg(null) }}>{t(lang, 'cancel')}</button>
        </div>
      </Sheet>
    )
  }

  const now = Date.now()
  const canSave = value > 0 && !!walletId && (!moving || (!!toId && toId !== walletId))
  const hint = mode === 'income' ? (value ? 'tapFrom' : 'tapFirstIn') : value ? 'tapToSave' : 'tapFirst'

  return (
    <Sheet title={t(lang, e ? 'edit' : 'add')} head={head} closing={closing}>
      <div className="amount">
        <button className={`amt ${onFee ? 'off' : ''}`} onClick={() => setOnFee(false)} aria-label={`${t(lang, 'amount')}: ${typed(amount, lang)}`}>
          <i>৳</i><strong className={amount.length > 6 ? 'long' : ''}>{typed(amount, lang)}</strong>
        </button>
      </div>
      <div className="chips center">
        {!e && <button className="chip" onClick={fromClipboard}><ClipboardPaste size={15} aria-hidden="true" />{t(lang, 'pasteSms')}</button>}
        <label className="chip date"><CalendarDays size={15} aria-hidden="true" />{dayName(at ?? now, now, lang)}
          <input type="date" aria-label={t(lang, 'date')} max={dayKey(now)} value={dayKey(at ?? now)} onChange={(x) => {
            const [y, mo, d] = x.target.value.split('-').map(Number)
            if (!y) return
            const c = new Date(at ?? now)
            setAt(Math.min(new Date(y, mo - 1, d, c.getHours(), c.getMinutes()).getTime(), Date.now()))
          }} />
        </label>
        <button className="chip" aria-pressed={noteOpen} onClick={() => setNoteOpen(!noteOpen)}><PenLine size={15} aria-hidden="true" />{t(lang, 'note')}</button>
        {(moving || charge > 0) && (
          <button className="chip" aria-pressed={onFee} onClick={() => setOnFee(!onFee)}>{t(lang, 'charge')} ৳{THIN}{lang === 'bn' ? toBnDigits(fee || '0') : fee || '0'}</button>
        )}
        {e && <button className="chip bad" onClick={() => { deleteTxn(e.id); closeSheet(); toast({ text: t(lang, 'deleted'), undo: () => saveTxn(e) }) }}><Trash2 size={15} aria-hidden="true" />{t(lang, 'del')}</button>}
      </div>
      {noteOpen && <input className="field" value={note} maxLength={60} placeholder={t(lang, 'noteHint')} aria-label={t(lang, 'note')} onChange={(x) => setNote(x.target.value)} enterKeyHint="done" onKeyDown={(k) => { if (k.key === 'Enter') k.currentTarget.blur() }} />}
      {msg && <p className={`say ${msg.bad ? 'bad' : ''}`} role="status">{msg.text}</p>}

      <WalletPick label={t(lang, moving ? 'from' : mode === 'income' ? 'gotIn' : 'paidWith')} wallets={wallets} value={walletId} set={(id) => { if (id === toId) setToId(walletId); setWalletId(id) }} />
      {moving
        ? wallets.length < 2
          ? <div className="empty"><p>{t(lang, 'needTwo')}</p><button className="pill" onClick={() => openSheet({ k: 'newWallet' })}>{t(lang, 'addWallet')}</button></div>
          : <WalletPick label={t(lang, 'to')} wallets={wallets} value={toId} set={(id) => { if (id === walletId) setWalletId(toId); setToId(id) }} />
        : (
          <>
            {!e && !msg && <p className="hint">{t(lang, bill ? 'billWallet' : hint, { x: bill ? billName(bill, lang) : '' })}</p>}
            <div className={`cats ${value && !e ? 'ready' : ''}`}>
              {list.map((c) => (
                <button key={c} className="cat-b" aria-pressed={catOk === c} onClick={() => pickCat(c)}>
                  <span className="disc"><CatIcon c={c} size={20} /></span><span>{CATEGORY[c][lang]}</span>
                </button>
              ))}
            </div>
          </>
        )}
      <Keypad lang={lang} value={onFee ? fee : amount} onChange={onFee ? setFee : setAmount} canDone={canSave} onDone={() => save()} doneLabel={t(lang, 'save')} />
    </Sheet>
  )
}

export const WalletPick = ({ label, wallets, value, set }: { label: string; wallets: Wallet[]; value: string; set: (id: string) => void }) => {
  const { settings: { lang } } = useData()
  return (
    <div className="w-pick" role="group" aria-label={label}>
      <small>{label}</small>
      <div className="w-scroll">
        {wallets.map((w) => (
          <button key={w.id} className={`w-chip pearl k-${w.kind}`} aria-pressed={value === w.id} onClick={() => { buzz(); set(w.id) }}>
            <WalletMark kind={w.kind} size={15} />{walletName(w, lang)}
          </button>
        ))}
      </div>
    </div>
  )
}
