import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

/** Runs src/sw.js on a pretend phone, and tells whether it takes the new version or keeps the one it has. */
const taken = async (page: string) => {
  const files = ['./', './assets/index-NEW.css', './assets/index-NEW.js', './first.js']
  const on: Record<string, (e: { waitUntil: (p: Promise<unknown>) => void }) => void> = {}
  let skipped = false, work: Promise<unknown> = Promise.resolve()
  const cache = { addAll: async () => {}, match: async () => new Response(page) }
  runInNewContext(readFileSync('src/sw.js', 'utf8').replace('__VERSION__', 'x').replace('__FILES__', JSON.stringify(files)), {
    self: { addEventListener: (name: string, f: (typeof on)[string]) => { on[name] = f }, skipWaiting: () => { skipped = true } },
    caches: { open: async () => cache }, Request: Object,
  })
  on.install({ waitUntil: (p) => { work = p } })
  return work.then(() => skipped, () => false)
}

test('an update is only taken together with its own page', async () => {
  const page = (v: string) => `<script src="./first.js"></script><script type="module" src="./assets/index-${v}.js"></script><link rel="stylesheet" href="./assets/index-${v}.css">`
  assert.equal(await taken(page('NEW')), true)
  // GitHub can go on handing out the page of before for some minutes. With the new files it would never open again.
  assert.equal(await taken(page('OLD')), false)
  assert.equal(await taken('<h1>Something else</h1>'), false)
})
