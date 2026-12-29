/**
 * Makes the README's still pictures out of real screens of the built app, with made-up entries:
 *   npm run build && npm run pictures            all of them, in under a minute
 *   npm run pictures -- hero                     only those with "hero" in their name
 * The wide ones are for computers and the tall ones for phones. The README picks by itself.
 */
import { H, NAV, W, app, finish, mark, paged, save, statusBar } from './studio.mjs'

/* ---- Real screens, each opened once however many pictures use it ---- */
const nav = async (p, name) => { await p.click(NAV[name]); await p.waitForTimeout(1300) }
const flow = async (p) => { await p.click('.dots button:nth-child(3)'); await p.waitForTimeout(2000) }
const paste = async (p) => { await nav(p, 'add'); await p.click('text=Paste SMS'); await p.waitForTimeout(900) }
const once = (make) => { const made = {}; return (name) => (made[name] ??= make(name)) }

const SCREENS = { home: [{}], dark: [{ theme: 'dark' }, flow] }
const screen = once(async (name) => {
  const [settings, go] = SCREENS[name], p = await app(settings)
  await go?.(p)
  const back = await p.evaluate(() => getComputedStyle(document.body).backgroundColor), png = (await p.screenshot()).toString('base64')
  await p.context().close()
  return { png, back, ink: settings.theme === 'dark' ? '#fff' : '#1a1a1c' }
})
/** Parts of the app, cut out with nothing behind them. */
const CUTS = {
  today: ['.hero', {}], flow: ['.hero-glass', { theme: 'dark' }, flow], bangla: ['.hero', { lang: 'bn' }], add: ['.sheet', {}, paste],
  wallets: ['.w-row', {}, (p) => nav(p, 'wallets'), { tall: 1500 }], dhar: ['.cards .row', {}, (p) => nav(p, 'dhar'), { tall: 1500 }],
  day: ['.shell', {}, null, { desk: true }], night: ['.shell', { theme: 'dark' }, null, { desk: true }],
}
const AIR = 12
const cuts = once(async (name) => {
  const [what, settings, go, how] = CUTS[name], p = await app(settings, how), whole = what === '.shell'
  await go?.(p)
  // Everything is hidden but the part itself.
  if (!whole) await p.addStyleTag({ content: '* { transition: none !important } html, body, .shell { background: none !important } .stage, .scrim { visibility: hidden } .cut { visibility: visible }' })
  const out = []
  for (const el of await p.locator(what).all()) {
    await el.evaluate((x) => { document.querySelector('.cut')?.classList.remove('cut'); x.classList.add('cut') })
    const b = await el.boundingBox(), air = whole ? 0 : AIR
    const clip = { x: b.x - air, y: b.y - air, width: b.width + 2 * air, height: b.height + 2 * air }
    out.push({ w: b.width, png: (await p.screenshot({ clip, omitBackground: !whole })).toString('base64') })
  }
  await p.context().close()
  return out
})
/** Puts a cut-out part on a picture, `size` wide. */
const part = async (name, i, size, style) => {
  const c = (await cuts(name))[i], k = size / c.w, air = name === 'day' || name === 'night' ? 0 : AIR * k
  return `<img class="abs" style="width:${size + 2 * air}px;margin:${-air}px;${style}" src="data:image/png;base64,${c.png}">`
}
/** A phone with a real screen in it. `turn` tilts it, and its side is a stack of thin slices. */
const phone = async (name, size, turn, style) => {
  const { png, back, ink } = await screen(name), slab = Array.from({ length: 13 }, (_, i) => `<i class="slab" style="transform:translateZ(${-1.5 * i}px)"></i>`).join('')
  return `<div class="phone" style="zoom:${size / W};${style};filter:drop-shadow(0 66px 66px rgb(30 32 45/.35))"><div class="body" style="transform:${turn}">${slab}<div class="face" style="background:${back};color:${ink}">${statusBar}<img src="data:image/png;base64,${png}"><i class="home"></i></div></div></div>`
}
const note = (style) => `<div class="note" style="${style}"></div>`
const ICON = {
  bike: '<circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/>',
  cha: '<path d="M10 2v2M14 2v2M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1M6 2v2"/>',
  food: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
}
const spend = (icon, name, amount, style) => `<div class="spend" style="${style}"><i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${ICON[icon]}</svg></i><b>${name}</b><span>৳${amount}</span></div>`

/* ---- The feature tiles. Each is drawn into a wide row and into a tall column. ---- */
const SAYS = (tall) => `
  .tile { position: absolute; overflow: hidden; border-radius: ${tall ? 60 : 56}px; background: linear-gradient(150deg, #f1f2f6, #d9dae1) } .tile h2 { font-size: ${tall ? 96 : 78}px } .tile p { font-size: ${tall ? 38 : 31}px; line-height: 1.24; margin-top: ${tall ? 22 : 18}px }
  .tile.big p { ${tall ? '' : 'position: absolute; top: 462px; white-space: nowrap; margin: 0'} } .tile.big h2 { font-size: ${tall ? 118 : 112}px } .tile .say { position: absolute; left: ${tall ? 56 : 50}px; top: ${tall ? 56 : 50}px } .ink { background: linear-gradient(150deg, #4a4a4f, #28282b) } .cocoa { background: radial-gradient(90% 80% at 85% 20%, #4a3a2e, transparent 70%), linear-gradient(150deg, #2d2721, #1a1613) } .pearl { background: linear-gradient(140deg, #f8f2e2, #dccfac) }
  :is(.ink, .cocoa) h2 { color: #fbf6ea } :is(.ink, .cocoa) p { color: #cfc8bb } .pearl p { color: #5a5038 } .drop { filter: drop-shadow(0 26px 34px rgb(30 32 45 / .2)) }
  .sms { position: absolute; padding: 26px 30px 28px; border-radius: 34px 34px 34px 10px; background: #fff; color: #2a2b30; font-size: ${tall ? 31 : 25}px; line-height: 1.34; letter-spacing: -.02em; box-shadow: 0 24px 50px rgb(0 0 0 / .3) } .sms b { display: block; font-size: .86em; color: #77787f; font-weight: 600; margin-bottom: 5px }
  .ask { position: absolute; padding: 24px 30px; border-radius: 36px 36px 10px 36px; background: linear-gradient(150deg, #56575f, #35363c); color: #fff; font-size: ${tall ? 36 : 28}px; line-height: 1.3; letter-spacing: -.02em; box-shadow: 0 20px 40px rgb(30 32 45 / .25) }`
const say = (title, text, extra = '') => `<div class="say" style="${extra}"><h2>${title}</h2>${text ? `<p>${text}</p>` : ''}</div>`
const TILES = {
  number: async (t) => ['', say('One number.', `What you can spend today.<br>Bills and savings are already out.`) + await part('today', 0, t ? 720 : 566, t ? 'left:90px;top:330px' : 'left:112px;top:270px')],
  sms: async (t) => ['ink', say('Paste the SMS.', 'It fills itself in. You just check and save.') + await part('add', 0, t ? 560 : 448, t ? 'left:300px;top:436px' : 'left:304px;top:236px')
    + `<div class="sms" style="${t ? 'left:40px;top:250px;width:440px' : 'left:14px;top:318px;width:330px'};transform:rotate(-5deg)"><b>SMS from bKash</b>Payment Tk 300.00 to SHOPNO-RM12345 successful. Fee Tk 0.00. Balance Tk 1,998.50.</div>`],
  flow: async (t) => ['cocoa', say(t ? 'See where it went.' : 'See where<br>it went.', t ? 'Swipe the card for the week and the month.' : 'Swipe the card<br>for the week<br>and the month.') + await part('flow', 0, t ? 792 : 588, t ? 'left:54px;top:300px' : 'left:438px;top:94px')],
  wallets: async (t) => ['', say('Every wallet.<br>One place.') + (await Promise.all([0, 1, 2, 3, 4].map((i) => part('wallets', i, t ? 760 : 452, `left:${t ? 70 : 34}px;top:${(t ? 306 : 236) + i * (t ? 146 : 90)}px;transform:rotate(${[-2.5, 2, -1.5, 2.5, -2][i]}deg);filter:drop-shadow(0 12px 16px rgb(30 32 45/.16))`)))).join('')],
  dhar: async (t) => ['', say('Dhar, minus<br>the drama.', t ? 'It writes the awkward text for you.' : 'It writes the<br>awkward text for you.') + `<div class="ask" style="${t ? 'right:50px;top:380px;width:660px' : 'right:30px;top:324px;width:420px'};transform:rotate(1.5deg)">Hey Rafi, small reminder about the ৳1,500 🙂 No rush, whenever you can!</div>`
    + await part('dhar', 1, t ? 720 : 440, t ? 'left:50px;top:610px;transform:rotate(-2deg)' : 'left:30px;top:532px;transform:rotate(-2deg)')],
  both: async (t) => ['pearl', say(t ? 'Day you.<br>Night you.' : 'Day you. Night you.', 'On your phone and on your computer.') + `<div class="abs drop" style="${t ? 'left:56px;top:390px;width:1010px;height:631px' : 'left:50px;top:208px;width:960px;height:600px'}">
    <div class="abs" style="inset:0;border-radius:30px;overflow:hidden"><div class="abs" style="inset:0">${await part('day', 0, t ? 1010 : 960, 'left:0;top:0')}</div><div class="abs" style="inset:0;clip-path:polygon(${t ? '47% 0, 100% 0, 100% 100%, 35% 100%' : '56% 0, 100% 0, 100% 100%, 44% 100%'})">${await part('night', 0, t ? 1010 : 960, 'left:0;top:0')}</div></div></div>`],
  free: async (t) => ['ink big', say(`No account.<br>No ads.<br><span style="background:linear-gradient(100deg,#fbf6e6,#cdbf98);-webkit-background-clip:text;color:transparent">No internet${t ? '<br>' : ' '}needed.</span>`, 'Your entries stay on your phone.' + (t ? '<br>' : ' ') + 'We never see them.')],
  bangla: async (t) => ['', say('পুরো বাংলায়।', '', 'letter-spacing:0;line-height:1.2') + await part('bangla', 0, t ? 700 : 410, t ? 'left:100px;top:226px' : 'left:55px;top:158px')],
}
const tiles = async (name, css, wide, tall) => {
  const board = async (t, w, h, list) => save(name + (t ? '-tall' : ''), w, h, (await Promise.all(list.map(async ([tile, x, y, tw, th]) => {
    const [look, inside] = await TILES[tile](t)
    return `<div class="tile ${look}" style="left:${x}px;top:${y}px;width:${tw}px;height:${th}px">${inside}</div>`
  }))).join(''), SAYS(t) + css + (t ? '' : '.tile:has(.ask) h2 { font-size: 66px }'))
  await Promise.all([board(false, 1600, wide[0], wide[1]), board(true, 900, tall[0], tall[1])])
}

/* ---- The pictures ---- */
const TURN = 'rotateX(12deg) rotateY(-22deg) rotateZ(9deg)'
const pill = (name, look, icon, text) => save(name, 10 + Math.round(text.length * 12.4) + 92, 72, `<div class="pill ${look}">${icon}<b>${text}</b></div>`,
  `.pill { display: flex; align-items: center; justify-content: center; gap: 12px; height: 72px; border-radius: 99px; font-size: 25px; letter-spacing: -.035em } .pill b { font-weight: 620 }
   .a { color: #fff; background: linear-gradient(150deg, #5a5a60, #2f2f33); box-shadow: inset 0 0 0 1.5px rgb(255 255 255 / .2) } .b { color: #1a1a1c; background: linear-gradient(140deg, #faf4e4, #dccfac); box-shadow: inset 0 0 0 1.5px rgb(140 122 70 / .35) }`, { scale: 2, quality: 0.92 })
const line = (d) => `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`
const PICTURES = {
  hero: async () => save('hero', 1600, 1000, paged(1600, 1000, `
    ${note('left:600px;top:64px;transform:perspective(900px) rotateX(38deg) rotateY(-28deg) rotateZ(-24deg) scale(.8);filter:blur(1.5px)')}
    ${await phone('dark', 330, 'rotateX(12deg) rotateY(-24deg) rotateZ(9deg)', 'left:1420px;top:-30px')}
    ${await phone('home', 400, TURN, 'left:850px;top:110px')}
    ${note('left:1190px;top:800px;transform:perspective(700px) rotateX(24deg) rotateY(-34deg) rotateZ(26deg) scale(.7);filter:blur(1px)')}
    <div class="abs brand" style="left:84px;top:78px">${mark(58)}Finora</div>
    <h1 class="abs" style="left:78px;top:262px;font-size:204px">Taka<br>gelo koi?</h1>
    <p class="abs" style="left:88px;top:672px;font-size:40px;line-height:1.22">One number tells you<br>what you can spend today.</p>
    ${spend('cha', 'Cha', '15', 'left:88px;top:842px;transform:rotate(-4deg)')}${spend('bike', 'Rickshaw', '40', 'left:290px;top:812px;transform:rotate(3deg)')}${spend('food', 'Fuchka', '60', 'left:566px;top:846px;transform:rotate(-3deg)')}`)),
  'hero-tall': async () => save('hero-tall', 900, 1240, paged(900, 1240, `
    ${note('left:560px;top:40px;transform:perspective(900px) rotateX(38deg) rotateY(-28deg) rotateZ(-24deg) scale(.8);filter:blur(1.5px)')}
    ${await phone('home', 500, 'rotateX(12deg) rotateY(-20deg) rotateZ(8deg)', 'left:254px;top:478px')}
    <div class="abs brand" style="left:60px;top:60px">${mark(60)}Finora</div>
    <h1 class="abs" style="left:54px;top:186px;font-size:204px">Taka<br>gelo koi?</h1>
    <p class="abs" style="left:62px;top:582px;font-size:41px;line-height:1.2">One number<br>tells you what<br>you can spend<br>today.</p>
    ${spend('cha', 'Cha', '15', 'left:44px;top:846px;transform:rotate(-5deg) scale(1.08)')}${spend('bike', 'Rickshaw', '40', 'left:36px;top:964px;transform:rotate(3deg) scale(1.08)')}${spend('food', 'Fuchka', '60', 'left:56px;top:1082px;transform:rotate(-3deg) scale(1.08)')}`)),
  open: () => pill('open', 'a', mark(30).replace('url(#ch)', '#fff'), 'Open Finora'),
  android: () => pill('android', 'b', line('M12 3v12M7 11l5 5 5-5M5 21h14'), 'Get the Android app'),
  'tiles-1': () => tiles('tiles-1', '', [880, [['number', 0, 0, 790, 880], ['sms', 810, 0, 790, 880]]], [2180, [['number', 0, 0, 900, 1080], ['sms', 0, 1100, 900, 1080]]]),
  'tiles-2': () => tiles('tiles-2', '', [660, [['flow', 0, 0, 1060, 660], ['wallets', 1080, 0, 520, 660]]], [1960, [['flow', 0, 0, 900, 970], ['wallets', 0, 990, 900, 970]]]),
  'tiles-3': () => tiles('tiles-3', '', [660, [['dhar', 0, 0, 520, 660], ['both', 540, 0, 1060, 660]]], [1720, [['dhar', 0, 0, 900, 780], ['both', 0, 800, 900, 920]]]),
  'tiles-4': () => tiles('tiles-4', '', [610, [['free', 0, 0, 1060, 610], ['bangla', 1080, 0, 520, 610]]], [1680, [['free', 0, 0, 900, 700], ['bangla', 0, 720, 900, 960]]]),
}

const wanted = process.argv.slice(2), list = Object.keys(PICTURES).filter((n) => !wanted.length || wanted.some((x) => n.includes(x)))
try { await Promise.all(list.map((n) => PICTURES[n]())); await finish() } catch (e) { console.error(e); await finish(1) }
