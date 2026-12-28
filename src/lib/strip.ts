import { native } from './native.ts'

/**
 * The strip behind the clock is painted by the phone in one flat colour, and a web app can't draw
 * there. It is kept the same as the frame round the page (--shell in app.css), so the two read as one
 * surface, and it dims together with the page when a pop-up opens.
 */
const COLOUR = { light: ['#f4f5fa', '#a2a3aa'], dark: ['#14110e', '#0a0907'] } as const

let last = ''
export const paintStrip = (dark: boolean, dimmed: boolean) => {
  // The logo screen has a look of its own (public/first.js), and calls this when it opens.
  if (document.documentElement.classList.contains('held')) return
  const c = COLOUR[dark ? 'dark' : 'light'][dimmed ? 1 : 0]
  if (c === last) return
  last = c
  document.documentElement.style.setProperty('--strip-now', c)
  document.querySelector('meta[name=theme-color]')!.setAttribute('content', c)
  native?.theme(c, dark)
}
