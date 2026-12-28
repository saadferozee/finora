import { useSyncExternalStore } from 'react'
import type { ExpenseCategory, Txn } from './types.ts'
import { leavePage, takeOrigin, type Origin } from './motion.ts'

export type Tab = 'home' | 'month' | 'wallets' | 'dhar'
export type SheetView =
  | { k: 'add'; category?: ExpenseCategory; edit?: Txn; billId?: string; mode?: 'expense' | 'income' | 'transfer'; sms?: string }
  | { k: 'settings' }
  | { k: 'why' }
  | { k: 'monthly' }
  | { k: 'saving' }
  | { k: 'bill'; id?: string }
  | { k: 'wallet'; id: string }
  | { k: 'newWallet' }
  | { k: 'dhar'; dir: 'out' | 'in'; person?: string }
  | { k: 'person'; key: string }
  | { k: 'install' }

export interface ToastMsg { text: string; undo?: () => void; tone?: 'ok' | 'bad' }

/** An open sheet, and the thing it opened from. */
export interface OpenSheet { id: number; view: SheetView; from?: Origin }

interface Ui { tab: Tab; sheet: OpenSheet | null; toast: (ToastMsg & { id: number }) | null }
let ui: Ui = { tab: 'home', sheet: null, toast: null }
const listeners = new Set<() => void>()
const set = (patch: Partial<Ui>) => { ui = { ...ui, ...patch }; listeners.forEach((l) => l()) }

export const useUi = () =>
  useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => ui)

export const go = (tab: Tab) => {
  if (tab === ui.tab) return document.querySelector('.scroller')?.scrollTo({ top: 0, behavior: 'smooth' })
  leavePage()
  set({ tab })
}

export const WIDE = '(min-width: 860px) and (min-height: 560px)'
/** True on a computer-sized window, which gets its own layout. */
export const useWide = () =>
  useSyncExternalStore((l) => { const q = matchMedia(WIDE); q.addEventListener('change', l); return () => q.removeEventListener('change', l) }, () => matchMedia(WIDE).matches)

/* Sheets live in browser history, so Android's back gesture closes them. */
let sheets = 0
export const openSheet = (view: SheetView) => {
  const sheet = { id: ++sheets, view, from: takeOrigin(ui.sheet?.from) }
  if (ui.sheet) history.replaceState({ sheet: true }, '')
  else history.pushState({ sheet: true }, '')
  set({ sheet, toast: null })
}
/** Steps back we asked for ourselves, whose events are still to come. */
let stepping = 0
export const closeSheet = () => {
  if (!ui.sheet) return
  // Closed at once, so a second tap can't step back again and leave the app.
  set({ sheet: null })
  if (history.state?.sheet) { stepping++; history.back() }
}
export const listenBack = () => {
  // A reload can leave a sheet entry behind with no sheet open. One opened at launch keeps its own.
  if (history.state?.sheet && !ui.sheet) history.replaceState(null, '')
  const pop = () => {
    if (stepping) {
      stepping--
      // Another sheet opened in the meantime: give it its own place in history.
      if (ui.sheet && !history.state?.sheet) history.pushState({ sheet: true }, '')
    } else if (ui.sheet) set({ sheet: null })
  }
  addEventListener('popstate', pop)
  return () => removeEventListener('popstate', pop)
}

let n = 0, timer = 0
export const toast = (m: ToastMsg) => {
  clearTimeout(timer)
  set({ toast: { ...m, id: ++n } })
  timer = window.setTimeout(() => set({ toast: null }), m.undo ? 5000 : 3200)
}
export const clearToast = () => { clearTimeout(timer); set({ toast: null }) }

/** A tiny tap you can feel. Android only; iPhones don't offer it to web apps. */
export const buzz = (ms = 8) => { try { navigator.vibrate?.(ms) } catch { /* not allowed, fine */ } }
