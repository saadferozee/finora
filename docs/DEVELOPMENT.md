# Finora: developer notes

How to run, test, build and ship Finora. For what the app is and who it is for, see the [README](../README.md). Commands run from the project folder, and paths are relative to it.

## Run it

Needs Node 22.18 or newer.

```bash
npm install
npm run dev       # work on it
npm test          # SMS reader and money maths
npm run build     # makes the finished app in dist/
npm run preview   # opens the finished app locally
```

### Browser checks

`npm run test:browser` builds the app and uses it like a person would, in Chrome (which must be installed). It adds entries, pastes SMS, goes offline and restores a backup. It also scrolls every screen on seven phone and two computer sizes, to make sure that nothing hides behind the nav and that the words on Home's four buttons fit. Run it after any visual change. To run one check only, build, start `npm run preview -- --port 4179` and use `ONLY="part of its name" node tests/browser/flows.cjs`. Put `FINORA_DATE=2027-01-31` in front to run them on another day. The first and last days of a month find the most mistakes.

To run it on Safari's engine, download that once, then add `webkit`:

```bash
npx playwright-core install webkit
npm run test:browser -- webkit
```

"note" lines list shortened text and are not failures. The checks are in `tests/browser/`.

## The website

Live at <https://saadferozee.github.io/finora/>, on GitHub Pages. Every push to `main` that changes the app runs the unit tests, builds, and publishes (`.github/workflows/website.yml`). If a test fails, the old version stays up. Changes to docs or `android/` alone don't publish. Run `npm run test:browser` yourself before pushing, because the workflow doesn't.

For about ten minutes after that, GitHub may still hand out the old page next to the new files. Stored together they would leave the app on its logo for good, so `src/sw.js` refuses such a mix. The phone keeps the version it has and tries again at a later start.

`dist/` is plain files with relative paths, so any other static host works too.

All `saadferozee.github.io` sites count as one address to the browser, so other projects there could read or clear Finora's stored entries. Don't publish code you don't trust there. A separate domain would remove this.

Keep the same address once people use it. Entries are stored per address, so moving to a new one starts empty (use Back up and Restore to carry them over).

**Installing**

- **iPhone, Safari:** Share, then Add to Home Screen, then Add. Install *before* entering anything: iOS gives the installed app its own storage, separate from Safari. The app says this at first launch.
- **Android, Chrome:** tap Install in the app, or ⋮ then Install app.

## Android APK

```bash
npm run apk       # makes Finora-<version>.apk in this folder
```

Send the file to a phone, open it, and allow installing from that source. It needs Android 8 or newer with Android System WebView 108 or later (`OLDEST_WEBVIEW` in `MainActivity.java`; on older ones the app asks for an update and closes). The whole app is inside the file, and it has no internet permission.

So don't use CSS or JavaScript newer than Chrome 108, such as `color-mix` or `toSorted`. Checks in today's Chrome can't catch this, so before a release run them in version 108 too. Unpack [this Chromium](https://cdn.playwright.dev/builds/chromium/1033/chromium-win64.zip) (for Windows, 115 MB) outside the project and put `FINORA_CHROME=path/to/chrome.exe` in front of `npm run test:browser`. Use it for nothing else: it no longer gets security updates. It tests the pages only, not the Android part in `android/`, which needs a phone.

- **Back up `android/signing/`.** It holds the signing key and its password. Without them you can't update the app on phones that already have it. Never share it or put it in git.
- **Updating:** raise `version` in `package.json`, run `npm run apk`, and install over the old one. Entries stay.
- **Entries are separate from the website.** Use Back up and Restore to move them. Uninstalling the app deletes them.
- **Never change** the package name `bd.finora.app` or the address in `MainActivity.java`. Entries are stored under them.
- `node android/build.mjs --debug` makes a test build that desktop Chrome can inspect at `chrome://inspect`.

**Build tools** live in `android/.tools/` (not in git). To set them up again, unpack these so the named file exists:

| Folder | Download | Must contain |
|---|---|---|
| `jdk` | [Temurin JDK 21](https://adoptium.net/temurin/releases/?version=21), zip | `bin/java.exe` |
| `build-tools` | [Build tools 36.1](https://dl.google.com/android/repository/build-tools_r36.1_windows.zip) | `aapt2.exe` |
| `platform` | [Android 16 platform](https://dl.google.com/android/repository/platform-36_r02.zip) | `android.jar` |

The last two are under the [Android SDK licence](https://developer.android.com/studio/terms).

## iPhone

An HTML file saved on an iPhone does not work: opening it from Files shows a preview that doesn't run the app. Use Safari's Add to Home Screen from an `https://` address (see "The website"). After that first visit the app is stored on the phone and works offline.

## Motion and layout

- **Opening and closing.** A pop-up or page grows out of the button that was tapped and shrinks back into it. It is all in `src/lib/motion.ts`, and only moves transform, clip-path and opacity, so it stays light. New buttons that call `openSheet` or `go` get it for free. Phones set to "reduce motion" get a plain fade. The movement is Apple's standard spring (half a second, no bounce) fitted to one curve: `EASE` there and `--ease` in `app.css`, which must stay the same. `OPEN_MS` and `CLOSE_MS` set the time. The owner found 700ms with a gentler start slightly too slow, and the first version too fast to feel, so stay near 600ms. A closing card lets go of the page at once, so slow motion never makes anyone wait.
- **Pop-ups.** `src/ui/Sheet.tsx` is a card in the middle with at least 14px on every side (`--air`). Tapping outside, dragging its top down, Esc and Back all close it. The Add card has to fit an iPhone 13 mini without scrolling, also with a note open or after pasting an SMS, so check that size when adding to it. A browser check does. Nothing in a pop-up reaches into its padding (`--pop-pad`). Wallet logos shrink to fit one row, and past that the row slides and fades at the side with more.
- **The outline.** The page is one shape with a line round it, set into a light frame, with a pocket cut out for the nav. It is the owner's own sketch, so keep it. `edge` in `src/lib/shape.ts` works it out, and the logo with it. `--gap` is the one space used round the page, round the nav, between the two and inside the nav, so they always match. Keep the line (`--outline`) a soft tone of the page: a bright white one was hard on the eyes.
- **The nav.** The owner chose it from six samples: the big **+** on top, a slim bar under it, and the dark coin of the open page, which the bar opens up for. The coin stands out to the left by a little (8px on most phones, so that it is right under the +) and makes a small bump in the page's outline. The owner tried 21px and found it too much. `src/lib/dock.ts` has the shape of all of it, and everything follows from two sizes: how wide the bar is (`--nav-b`) and `--gap`. When another page opens, `Frame` moves the coin, the bar's two ends and the outline together, frame by frame. The coin holds a light copy of every icon, exactly over the real one, so an icon changes colour just where the coin covers it. On the page the **+** comes first, then the four pages, also for screen readers.
- **Curves.** One shape inside another shares its centre, so its radius is the outer one less the space between them. It all starts from the phone's own corners (`--screen-r`): page (`--panel-r`), card (`--card-r`), pop-up (`--pop-r`), key (`--key-r`). The turn above the nav has the page's own radius, and the curves round the + and the coin share their centres. `edge` joins them as circles that touch once, with a straight line between them only where there is room, so there is never a kink. Unit tests check that for many phones and for every place of the coin. Low cards stop at 28px (`--tile-r`), and anything one line high is a full pill whose icon has the same space on the left as above. Use these variables, not new numbers. A browser check measures them.
- **Rows and the nav.** Every block marked `data-flow` is as wide as the page's shape allows where it is. As it scrolls past, its corners roll along the page's edge (`beside` in `shape.ts`), so it follows the outline, bump and all, and never touches it. The owner likes that movement, but not the hole it left when the scrolling stopped halfway. So after a finger or a wheel lets go, the list glides on (`src/lib/rest.ts`) until a block ends right above the nav: at most 52px, rather on than back, and not at all if nothing is missing there. The end of a list gets a little space under it for the same reason. Scrolling from code never starts a glide, nor does it with "reduce motion". An iPhone moves its lists by whole pixels when a page does it, so there the phone's own smooth scrolling does the glide. Only blocks with visible corners count, titles don't. Block heights must not depend on their width.
- **Fitting the phone.** No browser says how round the screen is, so `src/lib/screen.ts` knows each iPhone (`--screen-r`). The page's corners share their centres with the phone's, and rounder phones get a slightly wider gap so the nav clears the corner. The list is in `src/lib/iphones.ts`. After adding a phone there, run `npm run logo-screens` so that it gets a logo screen too.
- **The strip behind the clock.** iPhones don't reliably let a web app draw there, only pick one flat colour. `src/lib/strip.ts` keeps it the same as the frame. If you change `--shell`, change it there, in `public/first.js`, `index.html`, the manifest and `android/res/values*` too, or a line shows, and run `npm run logo-screens`. A unit test compares them. Because the strip already gives space above the page, no gap is added under it (`--gap-t`). Don't switch to the `black-translucent` setting: Apple has dropped it, it puts a dark shade over the page, and it only takes effect when the icon is added again.
- **Computer view.** From 860px wide and 560px tall, screens use two columns and wallets become full cards. The rules are at the end of `app.css`.
- **Bismillah.** Only at the top of the README (`docs/images/bismillah.svg`), not in the app. Its square Kufic paths were traced from a picture, where they stood in three rows. The owner wanted it wide, so the rows now stand side by side, from right to left as Arabic is read, with the paths unchanged. Never edit them by hand, and never crop, stretch or recolour it.

## Starting up

The logo is the app itself, small: the page with its pocket, and a coin where the **+** button is. So on opening, the logo grows into the page and the coin lands on the button.

1. **Before the app has loaded** the phone shows a still logo.
   - **iPhone:** a picture that has to match the screen to the pixel, one per size, in `public/launch/`. `vite.config.ts` adds the links to the page, and `npm run logo-screens` draws the pictures. There are only light ones, because an iPhone goes on showing the one that fitted on the day the icon was added, also after the phone has turned dark ([WebKit bug 259328](https://bugs.webkit.org/show_bug.cgi?id=259328)). On a dark phone the app opens dark out of the light logo. iPhones save this picture when the icon is added. An icon added before 1.1.0 may start with an empty screen until it is removed and added again, and **that deletes the entries, so Back up first and Restore after.**
   - **Android app:** `res/drawable/launch*.xml` before Android 12, and the system's own logo screen from Android 12 on (`windowSplashScreen…` in `res/values*`). The page asks where that logo stood (`FinoraApp.middle()`), so its own is in the same place.
2. **The page's own logo** (`#launch` in `index.html`) takes over with no jump. `public/first.js` runs before anything is drawn and picks light or dark: like the phone (Auto), until another look is chosen in Settings. It is a file of its own because the security policy allows no script inside the page.
3. **The opening** is `src/lib/launch.ts`. It is set up standing still and starts once frames come on time, because a slow phone would skip the beginning. The real page is under it the whole time and can already be tapped. While the class `held` is on `<html>`, the page's own entrances wait. While `landing` is, the real nav is invisible, because the opening shows a copy of it. The first time, the logo goes to its place on the Welcome page instead. A shortcut, a shared SMS or "reduce motion" gets a quick fade.

In the Android app, `FinoraApp.look()` passes the chosen look on, so that the next start has the right colours. Until then the style `Auto` is used: `App` by day, and `Dark` on a phone that is set to dark (`res/values-night`). `Dark` must keep its dark parent, as that is how the page learns that the phone is dark.

## How "Left for today" works

The smaller of these two, divided by the days until the next payday:

- **Plan:** monthly money − bills − amount kept aside − already spent this cycle
- **In hand:** money in daily-use wallets − bills still unpaid

Using the smaller one means a late salary can't make the number too high. Tap the number in the app to see the working. The code is in `src/lib/plan.ts`.

- **Money that comes early.** Salary, pocket money and tuition from the week before payday count for the days after payday, because that is what they are for.
- **Bills.** The plan sets a bill's usual amount aside. What was paid on top of that counts as spent.

## The sliding card on Home

`src/ui/Slides.tsx` holds the slides. **Left for today** is always the first one seen, and after the last one it begins again, both ways. Nothing in there scrolls: `rail` moves the row with a transform and puts each slide at the place nearest to it. It used to be a row that the browser scrolls. An iPhone then showed Last 7 days first, most likely because Safari put the row back to its beginning when the page was laid out again. Fingers, a mouse, a touchpad, the arrow keys and the dots all end in `glide`, which is the app's spring with the speed the finger had. `src/lib/sideways.ts` tells a finger that goes sideways from one that scrolls the page, and a drag never counts as a tap. The glass (`data-card`) is what opens and closes, not the slide inside it.

On phones the title, the wallets and this card stay in place (`.pin`) and the rest of Home scrolls under them. `Frame` sets `--pin`, the height that ends 12px above the nav's pocket, so the card always fills the space down to it. Everything below the card is therefore always beside the nav. The slides are sized from the card's height (`cqh`), so give new ones no fixed heights. A phone with too little room (`LEAST` in `Frame.tsx`, for example 320×568) has no pinned part, and all of Home scrolls. On computers the left column stays while a long list scrolls.

The two extra slides are in `src/screens/HomeSlides.tsx`, and their sums are in `plan.ts`:

- **Last 7 days** (`lastWeek`): everyday spending, bills left out, with the week before as a dotted line. That one is counted only up to the same hour, so the comparison is fair.
- **Money flow** (`moneyFlow`): the calendar month. From before + came in = bills + daily spending + lent + kept aside + left now. Both sides always add up: if someone corrects a balance downwards, the difference shows as "Not logged". Bills and daily spending add up to "Spent" on the Month page, and "Left now" is "For daily use" on the Wallets page. Each kind of income has a block of its own on the left, in its own tone, and so does "From before". There are never more than three: the smallest are added together as "Other". The blocks have a least height so their names fit, but on the right and where the streams meet, thickness is the true share, so don't give small parts a bigger one.

## The charts on the Month page

`src/screens/MonthCharts.tsx` has both, and the parts they share are in `src/ui/Chart.tsx`. There are two colours, always the same: dark is spent, gold is got. The gold is only drawn above the dark wave, so the two never mix, and what you see of it is what's left of the money that came in.

- **Days** (`DayChart`, `monthSoFar` in `plan.ts`): the month added up day by day, so its last point is the "Spent" and "Got" above it. The dotted line is a month earlier up to the same hour. It only shows if Finora was in use for all of that month. Slide along the chart to see any day; it goes back by itself.
- **6 months** (`MonthChart`): one point a month. The month we are in is faint, because it isn't over. Tapping a month opens it in Days.

There is one scale, never two. The lines (`src/lib/curve.ts`) go through every point and never past one, so a chart shows no amount that wasn't there. Income goes up in steps, because it comes all at once. The card ends right above the nav, like the one on Home, if the phone has the room (`--pin`, set by `Frame`). A card that reaches past the nav is narrow until the page is scrolled.

## The bars

They are metal, in the same two colours as the charts: gold is money that comes in or stays, dark is money to use or to give back. The look is in one place (`.rod` in `app.css`): light from above, a darker foot, and the bands of light that the cards have.

- **Wallets and Dhar** (`src/ui/Split.tsx`): two amounts, each at its own end of one bar. The two parts grow until they meet, and glide when money moves. A very small part stays a round bead, so it can still be seen.
- **Left for today** (`src/ui/Gauge.tsx`): the same rod, but bent. CSS can't light a curve, so the light is two gradients in the drawing.
- **Money flow** (`src/screens/HomeSlides.tsx`): each block is a plate of that metal, laid over the drawn stream and fading into it.
- **Where it went**, on the Month page: thin lines that get stronger to their end. Ten metal bars under each other would be too much.

## Reading SMS

Web apps can't read the inbox. The user copies an SMS and taps **Paste SMS**, or on Android shares it to Finora. `src/lib/sms.ts` fills in the amount, charge, wallet, category and TrxID, sets the wallet to the balance in the SMS, and refuses the same TrxID twice.

- **Any order works** (`balanceBySms` in `plan.ts`). The balance in an SMS counts only if nothing newer is logged for that wallet. An SMS from before the wallet's balance was last known (`known`) is in that balance already, so it adds an entry and leaves the balance alone.
- **No TrxID.** An SMS that states a balance or the exact time gets a mark made from its words instead, so it can't be added twice either.
- **Banks.** A bank's SMS often names bKash or Nagad. If it says that a masked account was debited or credited, it belongs to the bank.

It covers bKash, Nagad, DBBL, EBL, City Bank, AMEX and AIBL layouts, based on the published samples in [bd-trx-parser](https://github.com/nadimtuhin/bd-trx-parser) (MIT). Rocket and Upay are best guesses, because no public samples were found. To add a layout, put the message in `tests/sms.test.ts` first, with names and numbers changed.

## Cash is paper

Every other wallet is a plastic card. Cash is a small stack of taka notes: `CardChip` in `src/ui/bits.tsx` returns `Notes` for it, and the look is in the "Cash" part of `app.css`. The drawing is two files in `src/art/`, `waves.svg` (fills any shape) and `shapla.svg` (the round picture). `--at`, `--art` and `--thread` place the flower and the thread for each size. In dark mode the same drawing is turned over with a filter, so there is no second set of files.

It is our own drawing, not a copy of a real note. Keep it that way: no Bangladesh Bank name, seal, signature, serial number, portrait or watermark. In February 2026 [Bangladesh Bank warned](https://www.tbsnews.net/economy/bb-warns-against-sample-notes-misleading-social-media-content-1363096) against showing lookalike notes in promotions. It also has no number on it, because "৳500" beside a balance would read as an amount.

## Logos

One small SVG per company in `src/logos/`, about 120 KB for all 36. Only the ones on screen are drawn, and the banks appear only after someone taps **Bank**. To add a bank, put `id.svg` there (square, symbol only, no lettering beside it) and a line in `src/lib/banks.ts`. A bank that isn't listed shows its first letter. Wallets named after a known bank, such as "DBBL", find their logo by name.

bKash, Nagad and Upay come from published vector files, Rocket's paper plane was redrawn from a picture the owner of this project supplied, and the banks come from [bangladesh-bank-logos](https://github.com/iamashruu/bangladesh-bank-logos), cropped to the symbol. That collection has no licence of its own. **All of them are trademarks of their owners**, used here only so people can recognise their own wallet or bank. Check this before any paid launch.

## Pictures for the README

```bash
npm run build
npm run pictures            # the still ones. Add a word to draw only some: npm run pictures -- hero
npm run demo                # the moving one, in under a minute
```

They are made from real screens of the built app, filled with the made-up entries of the browser checks, so make them again after a visual change. Each has a wide version for computers and a tall one for phones, and the README picks by the width of the window. For the demo, the app's clock and all its animations are moved on by hand, one frame at a time, so it is smooth however slow the computer is. The words in the pictures are claims too: check them against [MARKETING.md](MARKETING.md).

## Where things are

| Path | What |
|---|---|
| `src/lib/` | Money logic, storage, SMS, text in both languages |
| `src/lib/motion.ts` | How things open out of what was tapped |
| `src/lib/launch.ts`, `public/first.js`, `public/launch/` | The logo opening into the app, and the still logo before it |
| `src/lib/shape.ts` | The outline of the page and of the logo, and how wide a row can be beside the nav |
| `src/lib/dock.ts`, `src/ui/Nav.tsx` | The nav: its shape, and what is on it |
| `src/art/` | The taka note drawing used for Cash |
| `src/lib/banks.ts`, `src/logos/` | Banks and all logos |
| `src/lib/iphones.ts`, `src/lib/screen.ts`, `src/lib/strip.ts` | Fitting the phone's corners and the strip behind its clock |
| `src/ui/Frame.tsx` | The notched panel, and rows that widen as they pass the nav |
| `src/ui/Slides.tsx`, `src/screens/HomeSlides.tsx` | The sliding card on Home |
| `src/ui/Chart.tsx`, `src/screens/MonthCharts.tsx`, `src/lib/curve.ts` | The charts |
| `src/screens/` | Home, Month, Wallets, Dhar, Add, Settings, Welcome |
| `src/styles/app.css` | Colours and layout. Light and dark colours are at the top |
| `src/sw.js` | Offline support |
| `src/lib/native.ts` | What the page asks Android for, inside the APK |
| `android/` | The Android app around it, and its build script |
| `tools/` | Draws the iPhone logo screens and the README's pictures |
| `docs/MARKETING.md` | Who the app is for, how it talks, and what may be said about it |

Entries are kept in the browser's IndexedDB on the phone. There is no server, and the built app's security policy blocks requests to any other site. Every change is in memory first and on disk right after (`src/lib/store.ts`). If the app is open in two windows, each tells the other what it saved, or one would save old balances over new ones. iPhones can drop the database while the app is in the background, so `src/lib/db.ts` opens it again and tries once more.

Fonts: Instrument Sans, Anek Bangla and Newsreader, all under the SIL Open Font License.
