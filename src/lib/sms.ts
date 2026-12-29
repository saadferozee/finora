import type { ExpenseCategory, IncomeCategory, Poisha, WalletKind } from './types.ts'
import { toEnDigits } from './money.ts'
import { addDays } from './dates.ts'

/**
 * Reads the SMS that bKash, Nagad, Rocket, Upay and Bangladeshi banks send
 * after a transaction, so nobody has to type it. Runs only on the phone.
 */
export interface SmsResult {
  type: 'expense' | 'income' | 'transfer'
  /** Which wallet the SMS is about. */
  provider: WalletKind
  /** For transfers: money comes out of the provider, or goes into it. */
  dir?: 'out' | 'in'
  amount: Poisha
  fee?: Poisha
  balance?: Poisha
  trx?: string
  at?: number
  /** The latest it can be from. Some SMS only give the day. */
  until?: number
  party?: string
  category?: ExpenseCategory | IncomeCategory
}

const NUM = '([\\d,]+(?:\\.\\d{1,2})?)'
const CUR = '(?:Tk\\.?|BDT|৳)\\s*'

const amt = (s: string | undefined): Poisha | undefined => {
  if (!s) return undefined
  const n = Number(s.replace(/,/g, ''))
  return Number.isFinite(n) ? Math.round(n * 100) : undefined
}
const find = (text: string, re: string) => amt(text.match(new RegExp(re, 'i'))?.[1])

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/** dd/mm/yyyy hh:mm, 12-Oct-26 10:22:11, 12-OCT-2026. Never the future. */
const when = (text: string, now: number): { at: number; until: number } | undefined => {
  const m = text.match(/\b(\d{1,2})[/-](\d{1,2}|[A-Za-z]{3})[/-](\d{4}|\d{2})\b(?:[,\s]+(\d{1,2}):(\d{2})(?::\d{2})?\s*([AP]M)?)?/i)
  if (!m) return undefined
  const month = /\d/.test(m[2]) ? +m[2] - 1 : MONTHS.indexOf(m[2].toLowerCase())
  if (month < 0 || month > 11) return undefined
  const year = m[3].length === 2 ? 2000 + +m[3] : +m[3]
  let h = m[4] ? +m[4] : 12
  if (m[6]) h = (h % 12) + (/pm/i.test(m[6]) ? 12 : 0)
  const d = new Date(year, month, +m[1], h, m[5] ? +m[5] : 0)
  if (d.getMonth() !== month || d.getTime() > now + 86_400_000) return undefined
  const at = Math.min(d.getTime(), now)
  return { at, until: m[4] ? at : Math.min(addDays(at, 1), now) }
}
/** Stands in for the ID in an SMS that has none, so that it can't be added twice either. */
const mark = (text: string) => {
  let h = 0
  for (const c of text.replace(/\s+/g, '')) h = (Math.imul(h, 31) + c.codePointAt(0)!) | 0
  return 'SMS' + (h >>> 0).toString(36).toUpperCase()
}

const MERCHANTS: [RegExp, ExpenseCategory][] = [
  [/pathao food|foodpanda|foodi|kfc|pizza|burger|kacchi|sultan|restaurant|resto|biryani|kitchen|dine|grill|chillox|takeout/i, 'food'],
  [/cafe|coffee|bakery|sweets|\btea\b|north end|ice cream/i, 'snacks'],
  [/pathao|uber|metro|dmtcl|obhai|shohoz|bus|railway|biman|airlines|fuel|filling|cng|parking/i, 'ride'],
  [/shopno|shwapno|agora|meena|unimart|super\s?(store|shop|market)|chaldal|family mart|grocer|bazar|daily shopping/i, 'bazar'],
  [/mygp|grameenphone|robi|airtel|banglalink|teletalk|skitto|recharge/i, 'recharge'],
  [/daraz|aarong|yellow|bata|apex|fashion|rang|sailor|le reve|easy|gadget|star tech|ryans|pickaboo/i, 'shopping'],
  [/cineplex|netflix|spotify|chorki|hoichoi|youtube|steam|bongo/i, 'hangout'],
  [/desco|dpdc|nesco|breb|palli|wasa|titas|internet|\blink3\b|amber it|biller|electric/i, 'bills'],
  [/pharma|lazz|hospital|clinic|diagnostic|medic|popular|labaid|arogga/i, 'health'],
  [/school|college|university|\bbooks?\b|rokomari|10 minute|course|coaching/i, 'study'],
]
const guess = (party: string | undefined): ExpenseCategory | undefined =>
  party ? MERCHANTS.find(([re]) => re.test(party))?.[1] : undefined

const provider = (t: string): WalletKind => {
  // "Your A/C 123***456 is debited for Nagad" is about the bank's own account. A phone number is not one of those.
  if (/\bA\/?C\b(?: ?No)?[\s.:#]*(?!01\d{9})[\d*X]{3}/i.test(t) && /\b(debited|credited)\b/i.test(t)) return 'bank'
  if (/nagad|TxnID:|Uddokta/i.test(t) && !/bkash/i.test(t)) return 'nagad'
  if (/\bupay\b/i.test(t)) return 'upay'
  if (/\brocket\b/i.test(t)) return 'rocket'
  if (/A\/?C\b|card|debited|credited|withdrawal|deposit\s*$|Cash WD|\bEBL\b|\bMDB\b/i.test(t) && !/bKash account|iBanking|Fee Tk .*Balance Tk .*TrxID/is.test(t) && !/TrxID/i.test(t)) return 'bank'
  return 'bkash'
}

const clean = (s: string | undefined) =>
  s?.replace(/\s+/g, ' ').replace(/[-\s]*RM\d+$/i, '').replace(/[.,\s]+$/, '').trim().slice(0, 60) || undefined

export const parseSms = (raw: string, now = Date.now()): SmsResult | null => {
  const text = toEnDigits(raw).replace(/\u00a0/g, ' ').replace(/\r/g, '').trim()
  if (text.length < 12 || text.length > 1200) return null
  // Codes, failed payments and adverts must never turn into entries.
  if (/\bOTP\b|verification code|one[- ]time|do not share|\bPIN\b.*\bcode\b/i.test(text)) return null
  if (/has failed|unsuccessful|was declined|has been reversed|min(imum)? due|T&C|terms apply/i.test(text)) return null

  const who = provider(text)
  const fee = find(text, `(?:Fee|\\bCharge)\\s*:?\\s*${CUR}${NUM}`)
  const balance = find(text, `(?:Balance|C\\/B|\\bBal)\\b\\s*(?:is)?\\s*:?\\s*${CUR}${NUM}`) ?? find(text, `${CUR}${NUM}\\s+Balance`)
  // "Ref" is often the sender's own words, which can repeat, so it only counts when there is no real ID.
  const id = (text.match(/(?:Trx|Txn) ?ID\s*:?\s*([A-Z0-9]{8,})\b/i) ?? text.match(/\bRef\s*:?\s*((?=[A-Z]*\d)[A-Z0-9]{8,})\b/i))?.[1]?.toUpperCase()
  const time = when(text, now)
  // Without an ID, a balance or the exact time it could just as well be a second payment of the same amount.
  const trx = id ?? (balance !== undefined || (time && time.until === time.at) ? mark(text) : undefined)
  const base = { provider: who, ...(fee ? { fee } : {}), balance, trx, ...time }

  // The amount is the first figure that isn't the fee or the balance.
  const body = text
    .replace(new RegExp(`(?:Fee|\\bCharge|Balance|C\\/B|\\bBal)\\b\\s*(?:is)?\\s*:?\\s*${CUR}${NUM}`, 'gi'), ' ')
    .replace(new RegExp(`${CUR}${NUM}\\s+Balance`, 'gi'), ' ')
  const amount = find(body, `${CUR}${NUM}`)
  if (!amount) return null

  const income = (category: IncomeCategory, party?: string): SmsResult => {
    const { fee: _drop, ...rest } = base
    return { ...rest, type: 'income', amount, category, party: clean(party) }
  }
  const expense = (party?: string, category = guess(party)): SmsResult => ({ ...base, type: 'expense', amount, category, party: clean(party) })

  if (/cash ?out/i.test(text)) return { ...base, type: 'transfer', dir: 'out', amount }
  if (/ATM Cash|Cash WD|ATM withdrawal|cash withdraw/i.test(text)) return { ...base, type: 'transfer', dir: 'out', amount }
  if (/cash ?in\b/i.test(text)) return { ...base, type: 'transfer', dir: 'in', amount }

  if (/cashback/i.test(text)) return income('cashback')
  if (/remittance/i.test(text)) return income('remittance', text.match(/Sender:\s*([^\n]+)/i)?.[1])
  if (/salary/i.test(text) && /deposit|credited|received/i.test(text)) return income('salary')

  // "Received Recharge request" is money going out, so check it before "received".
  if (/recharge/i.test(text)) return expense(undefined, 'recharge')
  if (/bill (successfully )?paid|bill payment|biller/i.test(text)) return expense(text.match(/Biller:\s*([^\n(]+)/i)?.[1], 'bills')

  if (/purchase|\bPOS\b|for using .*card/i.test(text)) {
    const at = text.match(/(?:from|at)\s+([A-Z][^\n]*?)(?=\s*(?:\.\s*Card|Card|CARD NO| on \d|\.\s|\n|$))/)?.[1]
    return expense(at)
  }

  if (/received|money received|credited|\bdeposit\b/i.test(text) && !/payment (received|of)/i.test(text)) {
    return income('otherIn', text.match(/(?:from|Sender:)\s*([^\n.]+)/i)?.[1])
  }
  if (/send money|transfer/i.test(text) && !/debited/i.test(text)) {
    return expense(text.match(/(?:Send Money[^]*?\bto|Receiver:)\s*([^\s.]+)/i)?.[1])
  }
  if (/payment|paid to/i.test(text)) {
    const to = text.match(/(?:Merchant:|paid to|\bto)\s+([^\n]+?)(?=\s+(?:is\s+)?successful|\.\s|\.$|\n|$)/i)?.[1]
    return expense(to)
  }
  if (/debited|withdrawal/i.test(text)) {
    return expense(text.match(/(?:Transfer to|for)\s+([^\n.]+?)(?=\s+on \d|\.|\n|$)/i)?.[1])
  }
  return null
}
