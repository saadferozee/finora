import type { Lang, Poisha } from './types.ts'

const nf = {
  en: [new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }), new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })],
  bn: [new Intl.NumberFormat('bn-BD', { maximumFractionDigits: 0 }), new Intl.NumberFormat('bn-BD', { minimumFractionDigits: 2, maximumFractionDigits: 2 })],
} as const

/** The ৳ crossbar runs into whatever is next to it, so it gets a space. This one is thin in our font and never ends a line. */
export const THIN = '\u00a0'

/** ৳ 1,02,345 with lakh grouping, poisha only when there are any. */
export const money = (p: Poisha, lang: Lang) => {
  const abs = Math.abs(p)
  const s = nf[lang][abs % 100 === 0 ? 0 : 1].format(abs / 100)
  return `${p < 0 ? `−${THIN}` : ''}৳${THIN}${s}`
}

export const num = (n: number, lang: Lang) => nf[lang][0].format(n)

/** Short axis label: 500, 1.5k, 2L. */
export const compact = (p: Poisha, lang: Lang) => {
  const t = p / 100
  const f = (n: number) => new Intl.NumberFormat(lang === 'bn' ? 'bn-BD' : 'en-IN', { maximumFractionDigits: 1 }).format(n)
  if (t >= 100_000) return f(t / 100_000) + (lang === 'bn' ? ' লাখ' : 'L')
  if (t >= 1_000) return f(t / 1_000) + (lang === 'bn' ? ' হা' : 'k')
  return f(t)
}

const BN = '০১২৩৪৫৬৭৮৯'
export const toBnDigits = (s: string) => s.replace(/\d/g, (d) => BN[+d])
export const toEnDigits = (s: string) => s.replace(/[০-৯]/g, (d) => String(BN.indexOf(d)))

/** Keypad text ("120.5") to poisha. */
export const parseAmount = (s: string): Poisha => {
  const n = Number(toEnDigits(s).replace(/,/g, ''))
  return Number.isFinite(n) ? Math.round(n * 100) : 0
}

/** Keypad text shown with grouping while typing. */
export const typed = (s: string, lang: Lang) => {
  if (!s) return num(0, lang)
  const [i, f] = s.split('.')
  const head = num(Number(i || 0), lang)
  return f === undefined ? head : `${head}.${lang === 'bn' ? toBnDigits(f) : f}`
}

export const amountText = (p: Poisha) => (p ? (p % 100 === 0 ? String(p / 100) : (p / 100).toFixed(2)) : '')
