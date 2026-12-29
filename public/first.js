/**
 * Runs before anything is drawn, so the logo screen has the right look from its first moment.
 * The app itself comes later. See src/lib/launch.ts.
 */
;(() => {
  const html = document.documentElement, app = window.FinoraApp
  // Until something else is chosen in Settings, it looks like the phone does.
  let theme = 'auto'
  try { theme = localStorage.getItem('theme') ?? theme } catch { /* storage is blocked */ }
  const dark = theme === 'dark' || (theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches)
  // On the home screen, iPhone and Chrome have just shown a light logo screen of their own. This one goes on from there.
  const light = !dark || (!app && (navigator.standalone || matchMedia('(display-mode: standalone)').matches))
  const colour = light ? '#f4f5fa' : '#14110e'
  html.dataset.theme = dark ? 'dark' : 'light'
  html.dataset.launch = light ? 'light' : 'dark'
  html.style.setProperty('--strip-now', colour)
  document.querySelector('meta[name=theme-color]').content = colour
  // Android centres its logo on the whole screen, and the page ends at the clock and the gesture bar.
  if (app?.middle) html.style.setProperty('--launch-y', `${app.middle()}px`)
})()
