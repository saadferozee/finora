import { useSyncExternalStore } from 'react'
import { native } from './native.ts'

interface InstallEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }
let deferred: InstallEvent | null = null
const listeners = new Set<() => void>()
const tell = () => listeners.forEach((l) => l())

/** Must run before the first render: Chrome fires this event early, once. */
export const watchInstall = () => {
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as InstallEvent; tell() })
  addEventListener('appinstalled', () => { deferred = null; tell() })
}
export const useCanPrompt = () =>
  useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => deferred !== null)

export const promptInstall = async () => {
  if (!deferred) return false
  const e = deferred
  deferred = null
  await e.prompt()
  const { outcome } = await e.userChoice
  tell()
  return outcome === 'accepted'
}

export const isInstalled = () =>
  !!native || matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

/** "Not now" on the install card. If storage is blocked it can't be remembered, so the card stays away. */
export const installLater = () => { try { return localStorage.getItem('installLater') === '1' } catch { return true } }
export const askInstallLater = () => { try { localStorage.setItem('installLater', '1') } catch { /* storage is blocked */ } }

export type Platform = 'ios' | 'android' | 'desktop'
export const platform = (): Platform => {
  const ua = navigator.userAgent
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios'
  return /Android/.test(ua) ? 'android' : 'desktop'
}
/** Messenger, Facebook and Instagram open links in their own browser, which can't install apps. */
export const inAppBrowser = () => /FBAN|FBAV|FB_IAB|Instagram|Messenger|Line\/|TikTok|musical_ly/i.test(navigator.userAgent)
