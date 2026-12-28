/**
 * Draws the pictures an iPhone shows while Finora starts, one for each screen in src/lib/iphones.ts:
 *   npm run logo-screens
 * An iPhone uses one only if its size is exactly right. The logo is where the page's own is (index.html),
 * so the change from this picture to the app can't be seen. vite.config.ts writes the links to them.
 */
import { mkdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { IPHONES, logoScreen } from '../src/lib/iphones.ts'

const root = fileURLToPath(new URL('..', import.meta.url)), html = readFileSync(root + 'index.html', 'utf8')
const logo = html.match(/<svg[\s\S]+?<\/svg>/)[0], colours = html.match(/\.mark \{.+?\}/)[0]

rmSync(root + 'public/launch', { recursive: true, force: true })
mkdirSync(root + 'public/launch')
const browser = await chromium.launch({ channel: 'chrome' })
await Promise.all(IPHONES.map(async (phone) => {
  const { w, h, dpr, strip } = phone, path = `${root}public/${logoScreen(phone)}`
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  // The app begins under the clock, so its middle is a little lower than the screen's.
  await page.setContent(`<style>${colours} body { margin: 0; background: #f4f5fa; } svg { position: absolute; left: ${(w - 96) / 2}px; top: ${(h + strip - 96) / 2}px; }</style><div class="mark">${logo}</div>`)
  await page.screenshot({ path })
  console.log(`${logoScreen(phone)}  ${(statSync(path).size / 1024).toFixed(0)} KB`)
}))
await browser.close()
