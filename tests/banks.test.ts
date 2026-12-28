import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync } from 'node:fs'
import { BANKS, bankNamed, bankOf, searchBanks } from '../src/lib/banks.ts'

test('every bank has its own logo, and every logo is used', () => {
  for (const b of BANKS) assert.ok(existsSync(`src/logos/${b.id}.svg`), b.id)
  const used = new Set([...BANKS.map((b) => b.id), 'bkash', 'nagad', 'rocket', 'upay', 'cash'])
  for (const f of readdirSync('src/logos')) assert.ok(used.has(f.replace('.svg', '')), f)
  assert.equal(new Set(BANKS.map((b) => b.id)).size, BANKS.length)
})
test('names saved by the first version still find their bank', () => {
  const old = { 'BRAC Bank': 'brac', DBBL: 'dbbl', 'City Bank': 'city', EBL: 'ebl', 'Islami Bank': 'islami', 'Prime Bank': 'prime', 'Sonali Bank': 'sonali', 'Pubali Bank': 'pubali', MTB: 'mtb', UCB: 'ucb' }
  for (const [name, id] of Object.entries(old)) assert.equal(bankOf({ kind: 'bank', name })?.id, id, name)
})
test('a bank is found however it is written, and never by a lookalike', () => {
  assert.equal(bankNamed('brac bank plc.')?.id, 'brac')
  assert.equal(bankNamed('Islami Bank Bangladesh PLC')?.id, 'islami')
  assert.equal(bankNamed('ইসলামী ব্যাংক')?.id, 'islami')
  assert.equal(bankNamed('Al-Arafah Islami Bank')?.id, 'alarafah')
  assert.equal(bankNamed('NRB Bank')?.id, 'nrb')
  assert.equal(bankNamed('NRBC Bank')?.id, 'nrbc')
  for (const name of ['', 'Bank', 'Salary', 'Modhumoti Bank', 'Citi']) assert.equal(bankNamed(name), undefined, name)
})
test('a picked bank stays when the wallet is renamed; other kinds never match', () => {
  assert.equal(bankOf({ kind: 'bank', name: 'Salary', bank: 'ebl' })?.id, 'ebl')
  assert.equal(bankOf({ kind: 'savings', name: 'BRAC Bank' }), undefined)
})
test('search', () => {
  assert.deepEqual(searchBanks('dutch').map((b) => b.id), ['dbbl'])
  assert.deepEqual(searchBanks('islami').map((b) => b.id), ['islami', 'alarafah', 'shahjalal'])
  assert.equal(searchBanks('  ').length, BANKS.length)
  assert.equal(searchBanks('zzz').length, 0)
})
