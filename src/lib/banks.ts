import type { Lang, Wallet } from './types.ts'

export interface Bank { id: string; name: Record<Lang, string>; also?: string[] }

const bank = (id: string, en: string, bn: string, ...also: string[]): Bank => ({ id, name: { en, bn }, also })

/** Most used first. Every id has a picture in src/logos. */
export const BANKS: Bank[] = [
  bank('islami', 'Islami Bank', 'ইসলামী ব্যাংক', 'IBBL', 'Islami Bank Bangladesh'),
  bank('dbbl', 'Dutch-Bangla Bank', 'ডাচ্-বাংলা ব্যাংক', 'DBBL'),
  bank('brac', 'BRAC Bank', 'ব্র্যাক ব্যাংক'),
  bank('city', 'City Bank', 'সিটি ব্যাংক', 'The City Bank'),
  bank('ebl', 'Eastern Bank', 'ইস্টার্ন ব্যাংক', 'EBL'),
  bank('sonali', 'Sonali Bank', 'সোনালী ব্যাংক'),
  bank('janata', 'Janata Bank', 'জনতা ব্যাংক'),
  bank('agrani', 'Agrani Bank', 'অগ্রণী ব্যাংক'),
  bank('pubali', 'Pubali Bank', 'পূবালী ব্যাংক'),
  bank('prime', 'Prime Bank', 'প্রাইম ব্যাংক'),
  bank('mtb', 'Mutual Trust Bank', 'মিউচুয়াল ট্রাস্ট ব্যাংক', 'MTB', 'MTBL'),
  bank('ucb', 'UCB', 'ইউসিবি', 'United Commercial Bank', 'UCBL'),
  bank('asia', 'Bank Asia', 'ব্যাংক এশিয়া'),
  bank('rupali', 'Rupali Bank', 'রূপালী ব্যাংক'),
  bank('scb', 'Standard Chartered', 'স্ট্যান্ডার্ড চার্টার্ড', 'SCB'),
  bank('southeast', 'Southeast Bank', 'সাউথইস্ট ব্যাংক'),
  bank('alarafah', 'Al-Arafah Islami Bank', 'আল-আরাফাহ্ ইসলামী ব্যাংক', 'AIBL', 'Al-Arafah'),
  bank('ab', 'AB Bank', 'এবি ব্যাংক'),
  bank('trust', 'Trust Bank', 'ট্রাস্ট ব্যাংক', 'TBL'),
  bank('jamuna', 'Jamuna Bank', 'যমুনা ব্যাংক'),
  bank('one', 'ONE Bank', 'ওয়ান ব্যাংক'),
  bank('ific', 'IFIC Bank', 'আইএফআইসি ব্যাংক'),
  bank('national', 'National Bank', 'ন্যাশনাল ব্যাংক', 'NBL'),
  bank('mercantile', 'Mercantile Bank', 'মার্কেন্টাইল ব্যাংক', 'MBL'),
  bank('premier', 'Premier Bank', 'প্রিমিয়ার ব্যাংক', 'The Premier Bank'),
  bank('shahjalal', 'Shahjalal Islami Bank', 'শাহজালাল ইসলামী ব্যাংক', 'SJIBL', 'Shahjalal'),
  bank('uttara', 'Uttara Bank', 'উত্তরা ব্যাংক'),
  bank('nrbc', 'NRBC Bank', 'এনআরবিসি ব্যাংক'),
  bank('nrb', 'NRB Bank', 'এনআরবি ব্যাংক'),
  bank('community', 'Community Bank', 'কমিউনিটি ব্যাংক'),
  bank('hsbc', 'HSBC', 'এইচএসবিসি'),
]

const words = (b: Bank) => [b.id, b.name.en, b.name.bn, ...(b.also ?? [])]
/** "BRAC Bank PLC." and "brac" are the same bank. */
const plain = (s: string) =>
  s.toLowerCase().replace(/\b(bank|plc|ltd|limited)\b|ব্যাংক|পিএলসি|লিমিটেড/g, '').replace(/[^\p{L}\p{M}\p{N}]/gu, '')

export const bankNamed = (name: string): Bank | undefined => {
  const n = plain(name)
  return n ? BANKS.find((b) => words(b).some((w) => plain(w) === n)) : undefined
}

/** The bank a wallet belongs to: the one picked, or the one its name says. */
export const bankOf = (w: Pick<Wallet, 'kind'> & { name?: string; bank?: string }): Bank | undefined =>
  w.kind !== 'bank' ? undefined : (BANKS.find((b) => b.id === w.bank) ?? bankNamed(w.name ?? ''))

export const searchBanks = (q: string): Bank[] => {
  const s = q.trim().toLowerCase()
  return s ? BANKS.filter((b) => words(b).some((w) => w.toLowerCase().includes(s))) : BANKS
}
