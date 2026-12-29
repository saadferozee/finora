import { useEffect, useState } from 'react'
import { CalendarDays, ClipboardPaste, PenLine, Trash2 } from 'lucide-react'
import type { Category, ExpenseCategory, IncomeCategory, Txn, Wallet, WalletKind } from '../lib/types.ts'
import { deleteTxn, deleteWallet, getData, makeWallet, newId, saveTxn, saveWallet, setBalance, useData } from '../lib/store.ts'
import { balanceBySms, balances } from '../lib/plan.ts'
import { THIN, amountText, money, parseAmount, toBnDigits, typed } from '../lib/money.ts'
import { CATEGORY, WALLET, t, type Key } from '../lib/i18n.ts'
import { native } from '../lib/native.ts'
import { parseSms, type SmsResult } from '../lib/sms.ts'
import { dayKey } from '../lib/dates.ts'
import { buzz, closeSheet, openSheet, toast, type SheetView } from '../lib/ui.ts'
import { CatIcon, EXPENSES, INCOMES, NoWallets, billName, dayName, txnTitle, useMoney, walletName } from '../ui/bits.tsx'
import { Seg } from '../ui/Seg.tsx'
import { WalletPick } from '../ui/WalletPick.tsx'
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
  const m = useMoney()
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
  const [sms, setSms] = useState<{ trx?: string; kind: WalletKind; into: boolean; balance?: number; until?: number } | null>(null)
  const [paste, setPaste] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null)

  const value = parseAmount(amount), charge = parseAmount(fee)
  const moving = mode === 'transfer'
  const list: Category[] = mode === 'income' ? INCOMES : EXPENSES
  const catOk = cat && (list as string[]).includes(cat) ? cat : undefined

  const save = (chosen = catOk) => {
    if (!value || !walletId) return
    const before = getData()
    const billId = e?.type === 'expense' ? e.billId : bill?.id
    const base = {
      id: e?.id ?? newId(), amount: value, walletId, at: at ?? Date.now(),
      ...(charge ? { fee: charge } : {}), ...(note.trim() ? { note: note.trim() } : {}),
      ...(sms?.trx ? { trx: sms.trx } : e?.trx ? { trx: e.trx } : {}),
    }
    const txn: Txn = mode === 'transfer' ? { ...base, type: 'transfer', toWalletId: toId }
      : mode === 'income' ? { ...base, type: 'income', category: (chosen ?? 'otherIn') as IncomeCategory }
      : { ...base, type: 'expense', category: (chosen ?? 'other') as ExpenseCategory, ...(chosen === 'bills' && billId ? { billId } : {}) }
    const made = drafts.filter((w) => w.id === walletId || (moving && w.id === toId))
    made.forEach(saveWallet)
    saveTxn(txn)
    buzz(14)

    // The SMS is about the wallet chosen now, which may not be the one first guessed.
    const about = sms && wallets.find((w) => w.id === (moving && sms.into ? toId : walletId) && w.kind === sms.kind)
    let text = t(lang, 'saved', { x: mode === 'transfer' ? money(value, lang) : `${txnTitle(txn, wallets, bills, lang)} ${money(value, lang)}` })
    const real = about && balanceBySms(before, about, txn.at, sms)
    if (real) {
      if (real.balance === sms.balance && balances(getData()).get(about.id) !== real.balance) text = t(lang, 'savedSync', { x: money(value, lang), w: walletName(about, lang), b: m(real.balance) })
      setBalance(about.id, real.balance, real.known)
    }
    closeSheet()
    if (e) return toast({ text: t(lang, 'updated'), undo: () => saveTxn(e) })
    toast({ text, undo: () => {
      deleteTxn(txn.id)
      made.forEach((w) => deleteWallet(w.id))
      before.wallets.forEach((w) => { if (w.id === about?.id) saveWallet(w) })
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
    setOnFee(false)
    setAmount(amountText(r.amount))
    setFee(r.fee ? amountText(r.fee) : '')
    // Opened to pay a bill, it still pays that bill.
    setCat(bill && r.type === 'expense' ? 'bills' : r.category)
    setAt(r.at)
    // The Note button shows it, so the card stays short enough to see Save.
    setNote(r.party && !/^[\d*]+$/.test(r.party) ? r.party : '')
    setNoteOpen(false)
    if (r.type === 'transfer') {
      let cash = getData().wallets.find((x) => x.kind === 'cash')
      if (!cash) { cash = makeWallet('cash', 0); fresh.push(cash) }
      setWalletId(r.dir === 'out' ? w.id : cash.id)
      setToId(r.dir === 'out' ? cash.id : w.id)
    } else setWalletId(w.id)
    setDrafts(fresh)
    setSms({ trx: r.trx, kind: r.provider, into: r.dir === 'in', balance: r.balance, until: r.until })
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
  // After a few entries nobody needs telling, and the card can be smaller.
  const newHere = getData().txns.length < 8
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
          {/* Left to itself while someone types a date in, and only whole dates count, not years like 0002. An SMS brings a new one. */}
          <input key={sms?.trx} type="date" aria-label={t(lang, 'date')} max={dayKey(now)} defaultValue={dayKey(at ?? now)} onChange={(x) => {
            const [, y, mo, d] = x.target.value.match(/^(2\d{3})-(\d\d)-(\d\d)$/) ?? []
            if (!y) return
            const c = new Date(at ?? now)
            setAt(Math.min(new Date(+y, +mo - 1, +d, c.getHours(), c.getMinutes()).getTime(), Date.now()))
          }} />
        </label>
        <button className="chip" aria-pressed={noteOpen} aria-label={note ? `${t(lang, 'note')}: ${note}` : undefined} onClick={() => setNoteOpen(!noteOpen)}><PenLine size={15} aria-hidden="true" /><span>{(!noteOpen && note.trim()) || t(lang, 'note')}</span></button>
        {(moving || charge > 0 || onFee) && (
          <button className="chip" aria-pressed={onFee} onClick={() => setOnFee(!onFee)}>{t(lang, 'charge')} ৳{THIN}{lang === 'bn' ? toBnDigits(fee || '0') : fee || '0'}</button>
        )}
        {e && <button className="chip bad" onClick={() => { deleteTxn(e.id); closeSheet(); toast({ text: t(lang, 'deleted'), undo: () => saveTxn(e) }) }}><Trash2 size={15} aria-hidden="true" />{t(lang, 'del')}</button>}
      </div>
      {noteOpen && <input className="field" value={note} maxLength={60} placeholder={t(lang, 'noteHint')} aria-label={t(lang, 'note')} onChange={(x) => setNote(x.target.value)} enterKeyHint="done" onKeyDown={(k) => { if (k.key === 'Enter') k.currentTarget.blur() }} />}
      {msg && <p className={`say ${msg.bad ? 'bad' : ''}`} role="status">{msg.text}</p>}

      {wallets.length > 0 && <WalletPick label={t(lang, moving ? 'from' : mode === 'income' ? 'gotIn' : 'paidWith')} wallets={wallets} value={walletId} set={(id) => { if (id === toId) setToId(walletId); setWalletId(id) }} />}
      {moving
        ? wallets.length < 2
          ? <div className="empty"><p>{t(lang, 'needTwo')}</p><button className="pill" onClick={() => openSheet({ k: 'newWallet' })}>{t(lang, 'addWallet')}</button></div>
          : <WalletPick label={t(lang, 'to')} wallets={wallets} value={toId} set={(id) => { if (id === walletId) setWalletId(toId); setToId(id) }} />
        : !walletId
          ? <NoWallets />
        : (
          <>
            {!e && !msg && (bill || newHere) && <p className="hint">{t(lang, bill ? 'billWallet' : hint, { x: bill ? billName(bill, lang) : '' })}</p>}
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
