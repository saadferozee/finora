import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { IPHONES, logoScreen } from './src/lib/iphones.ts'

/** Nothing may load from, or send to, anywhere but the app's own address. */
const CSP = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'"

/** The pictures iPhones show while the app starts (npm run logo-screens). Only the picture made for that exact screen is used. */
const logoScreens = IPHONES.map((p) => ({
  tag: 'link', injectTo: 'head' as const,
  attrs: { rel: 'apple-touch-startup-image', media: `(device-width: ${p.w}px) and (device-height: ${p.h}px) and (-webkit-device-pixel-ratio: ${p.dpr}) and (orientation: portrait)`, href: './' + logoScreen(p) },
}))

/** Writes sw.js after the build, listing every built file, so the app opens offline. */
const offline = (): Plugin => {
  let out = 'dist'
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : [p] })
  return {
    name: 'finora-offline',
    apply: 'build',
    configResolved(c) { out = c.build.outDir },
    transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }, ...logoScreens],
    closeBundle() {
      // iPhones keep their logo picture themselves, from when Finora is added to the home screen.
      const files = walk(out).filter((f) => !f.endsWith('sw.js') && !f.includes('launch')).sort()
      const hash = createHash('sha256')
      for (const f of files) hash.update(f).update(readFileSync(f))
      const list = files.map((f) => './' + relative(out, f).replaceAll('\\', '/')).filter((f) => f !== './index.html')
      const sw = readFileSync('src/sw.js', 'utf8')
        .replace('__VERSION__', hash.digest('hex').slice(0, 12))
        .replace('__FILES__', JSON.stringify(['./', ...list]))
      writeFileSync(join(out, 'sw.js'), sw)
    },
  }
}

export default defineConfig({
  // Relative paths, so it works at a domain root or in a sub-folder.
  base: './',
  plugins: [react(), offline()],
  build: { target: ['chrome107', 'safari16.4'], assetsInlineLimit: 0 },
})
