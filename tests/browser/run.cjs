/** Serves the built app, runs both browser checks side by side, then stops the server. */
const path = require('path')
const { spawn } = require('child_process')

const root = path.join(__dirname, '../..')
const run = (file) =>
  new Promise((done) => {
    let out = ''
    const began = Date.now()
    const child = spawn(process.execPath, [path.join(__dirname, file), ...process.argv.slice(2)])
    child.stdout.on('data', (d) => (out += d))
    child.stderr.on('data', (d) => (out += d))
    child.on('close', (code) => {
      console.log(`\n${file} (${Math.round((Date.now() - began) / 1000)}s)\n${out.trimEnd()}`)
      done(code === 0)
    })
  })

const main = async () => {
  const { preview } = await import('vite')
  const server = await preview({ root, logLevel: 'error', preview: { port: 4179, strictPort: true, host: 'localhost' } })
  const results = await Promise.all([run('flows.cjs'), run('layout.cjs')])
  await server.close()
  const ok = results.every(Boolean)
  console.log(ok ? '\nAll browser checks passed.' : '\nSome browser checks failed.')
  process.exit(ok ? 0 : 1)
}
main().catch((e) => {
  console.error(e.message)
  process.exit(1)
})
