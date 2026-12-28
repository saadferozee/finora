/**
 * Packs dist/ into a signed APK with Google's own tools, no Gradle needed.
 *   node android/build.mjs            release: Finora-<version>.apk in the project folder
 *   node android/build.mjs --debug    test build that desktop Chrome can inspect
 */
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, '..')
const tools = process.env.FINORA_ANDROID_TOOLS ?? join(here, '.tools')
const exe = process.platform === 'win32' ? '.exe' : ''
const jdk = join(tools, 'jdk/bin'), bt = join(tools, 'build-tools'), platform = join(tools, 'platform/android.jar')
for (const p of [join(jdk, 'java' + exe), join(bt, 'aapt2' + exe), platform]) if (!existsSync(p)) throw new Error(`Missing ${p}. See "Android APK" in docs/DEVELOPMENT.md.`)
if (!existsSync(join(root, 'dist/index.html'))) throw new Error('Run "npm run build" first.')

const debug = process.argv.includes('--debug')
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const [a, b, c] = version.split('.').map(Number)
const code = a * 10000 + b * 100 + c // Android only installs an update when this goes up.

const run = (cmd, args) => execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'inherit'] })
const java = (jar, main, args) => run(join(jdk, 'java' + exe), ['-cp', join(bt, 'lib', jar), main, ...args])
const work = join(here, 'build')
rmSync(work, { recursive: true, force: true })
mkdirSync(join(work, 'classes'), { recursive: true })

// The web app. sw.js is left out, as everything is already on the phone, and so are the logo screens for iPhones.
cpSync(join(root, 'dist'), join(work, 'assets/www'), { recursive: true, filter: (f) => !/[\\/](sw\.js|launch)$/.test(f) })

run(join(bt, 'aapt2' + exe), ['compile', '--dir', join(here, 'res'), '-o', join(work, 'res.zip')])
run(join(bt, 'aapt2' + exe), ['link', '-o', join(work, 'raw.apk'), '-I', platform, '--manifest', join(here, 'AndroidManifest.xml'),
  '--java', join(work, 'gen'), '--min-sdk-version', '26', '--target-sdk-version', '36',
  '--version-code', String(code), '--version-name', version, ...(debug ? ['--debug-mode'] : []), join(work, 'res.zip')])

const find = (dir, end) => readdirSync(dir, { recursive: true }).filter((f) => f.endsWith(end)).map((f) => join(dir, f))
run(join(jdk, 'javac' + exe), ['--release', '11', '-Xlint:-options', '-classpath', platform, '-d', join(work, 'classes'), ...find(join(here, 'src'), '.java'), ...find(join(work, 'gen'), '.java')])
java('d8.jar', 'com.android.tools.r8.D8', ['--release', '--min-api', '26', '--lib', platform, '--output', work, ...find(join(work, 'classes'), '.class')])
run(join(jdk, 'jar' + exe), ['uf', join(work, 'raw.apk'), '-C', work, 'classes.dex', '-C', work, 'assets']) // aapt2 would write Windows backslashes into asset names
run(join(bt, 'zipalign' + exe), ['-f', '4', join(work, 'raw.apk'), join(work, 'aligned.apk')])

// The signing key proves updates come from the same maker. Lose it and nobody can update.
const keys = join(here, 'signing'), store = join(keys, 'finora.jks'), pass = join(keys, 'password.txt')
if (!existsSync(store)) {
  mkdirSync(keys, { recursive: true })
  writeFileSync(pass, randomBytes(24).toString('base64url'))
  run(join(jdk, 'keytool' + exe), ['-genkeypair', '-keystore', store, '-alias', 'finora', '-keyalg', 'RSA', '-keysize', '3072', '-validity', '14600', '-dname', 'CN=Finora', '-storepass:file', pass])
  console.log('Made a new signing key in android/signing. Back that folder up.')
}
const out = join(root, debug ? 'android/build/Finora-debug.apk' : `Finora-${version}.apk`)
java('apksigner.jar', 'com.android.apksigner.ApkSignerTool', ['sign', '--ks', store, '--ks-pass', `file:${pass}`, '--v4-signing-enabled', 'false', '--out', out, join(work, 'aligned.apk')])
java('apksigner.jar', 'com.android.apksigner.ApkSignerTool', ['verify', out])
console.log(`${out}  (${(readFileSync(out).length / 1024).toFixed(0)} KB, version ${version}, code ${code})`)
