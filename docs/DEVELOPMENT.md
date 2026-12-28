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

`npm run test:browser` builds the app and uses it like a person would, in Chrome (which must be installed). It adds entries, pastes SMS, goes offline and restores a backup. It also scrolls every screen on six phone and two computer sizes to make sure nothing hides behind the nav. Run it after any visual change. To run one check only, build, start `npm run preview -- --port 4179` and use `ONLY="part of its name" node tests/browser/flows.cjs`.

To run it on Safari's engine, download that once, then add `webkit`:

```bash
npx playwright-core install webkit
npm run test:browser -- webkit
```

"note" lines list shortened text and are not failures. The checks are in `tests/browser/`.

## The website

Live at <https://saadferozee.github.io/finora/>, on GitHub Pages. Every push to `main` that changes the app runs the unit tests, builds, and publishes (`.github/workflows/website.yml`). If a test fails, the old version stays up. Changes to docs or `android/` alone don't publish. Run `npm run test:browser` yourself before pushing, because the workflow doesn't.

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

So don't use CSS or JavaScript newer than Chrome 108, such as `color-mix` or `toSorted`. The checks can't catch this, because they run in today's Chrome. A simulated Android 14 phone comes with version 113, and it found two such mistakes.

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
- **The outline.** The page is one shape with a line round it, set into a light frame, with a pocket cut out for the nav. It is the owner's own sketch, so keep it. `outline` in `src/lib/shape.ts` draws it, and the logo with it. `--gap` is the one space used round the page, round the nav and between the two, so they always match. Keep the line (`--outline`) a soft tone of the page: a bright white one was hard on the eyes.
- **Curves.** One shape inside another shares its centre, so its radius is the outer one less the space between them. It all starts from the phone's own corners (`--screen-r`): page (`--panel-r`), card (`--card-r`), pop-up (`--pop-r`), key (`--key-r`). The turn above the nav has the page's own radius, and `bend` in `shape.ts` joins it to the curve round the nav as two circles that touch once. Low cards stop at 28px (`--tile-r`), and anything one line high is a full pill whose icon has the same space on the left as above. Use these variables, not new numbers. A browser check measures them.
- **Fitting the phone.** No browser says how round the screen is, so `src/lib/screen.ts` knows each iPhone (`--screen-r`). The page's corners share their centres with the phone's, and rounder phones get a slightly wider gap so the nav clears the corner. The list is in `src/lib/iphones.ts`. After adding a phone there, run `npm run logo-screens` so that it gets a logo screen too.
- **The strip behind the clock.** iPhones don't reliably let a web app draw there, only pick one flat colour. `src/lib/strip.ts` keeps it the same as the frame. If you change `--shell`, change it there, in `public/first.js`, `index.html`, the manifest and `android/res/values*` too, or a line shows, and run `npm run logo-screens`. A unit test compares them. Because the strip already gives space above the page, no gap is added under it (`--gap-t`). Don't switch to the `black-translucent` setting: Apple has dropped it, it puts a dark shade over the page, and it only takes effect when the icon is added again.
- **Computer view.** From 860px wide and 560px tall, screens use two columns and wallets become full cards. The rules are at the end of `app.css`.
- **Bismillah.** Only at the top of the README (`docs/images/bismillah.svg`), not in the app. Its square Kufic paths were traced from a picture. Never edit them by hand, and never crop, stretch or recolour it.

## Starting up

The logo is the app itself, small: the page with its pocket, and a coin where the **+** button is. So on opening, the logo grows into the page and the coin lands on the button.

1. **Before the app has loaded** the phone shows a still logo.
   - **iPhone:** a picture that has to match the screen to the pixel, one per size, in `public/launch/`. `vite.config.ts` adds the links to the page, and `npm run logo-screens` draws the pictures. iPhones save this picture when the icon is added. An icon added before 1.1.0 may start with an empty screen until it is removed and added again, and **that deletes the entries, so Back up first and Restore after.**
   - **Android app:** `res/drawable/launch*.xml` before Android 12, and the system's own logo screen from Android 12 on (`windowSplashScreen…` in `res/values*`). The page asks where that logo stood (`FinoraApp.middle()`), so its own is in the same place.
2. **The page's own logo** (`#launch` in `index.html`) takes over with no jump. `public/first.js` runs before anything is drawn and picks light or dark. It is a file of its own because the security policy allows no script inside the page.
3. **The opening** is `src/lib/launch.ts`. It is set up standing still and starts once frames come on time, because a slow phone would skip the beginning. The real page is under it the whole time and can already be tapped. While the class `held` is on `<html>`, the page's own entrances wait. While `landing` is, the real nav is invisible, because the opening shows a copy of it. The first time, the logo goes to its place on the Welcome page instead. A shortcut, a shared SMS or "reduce motion" gets a quick fade.

In the Android app, `FinoraApp.look()` passes the chosen look on, so that the next start has the right colours. The style for dark phones must keep a dark parent, or "Auto" stops working.

## How "Left for today" works

The smaller of these two, divided by the days until the next payday:

- **Plan:** monthly money − bills − amount kept aside − already spent this cycle
- **In hand:** money in daily-use wallets − bills still unpaid

Using the smaller one means a late salary can't make the number too high. Tap the number in the app to see the working. The code is in `src/lib/plan.ts`.

## The sliding card on Home

`src/ui/Slides.tsx` holds the slides. Fingers use the browser's own scrolling with snap points. Dots, arrow keys and mouse dragging are our code, and a drag never counts as a tap. The glass (`data-card`) is what opens and closes, not the slide inside it, and `copyOf` in `motion.ts` keeps the right slide showing in the still copies used by animations.

On phones the title, the wallets and this card stay in place (`.pin`) and the rest of Home scrolls under them. `Frame` sets `--pin`, the height that ends 12px above the nav's pocket, so the card always fills the space down to it. Everything below the card is therefore always beside the nav and stays narrow. The slides are sized from the card's height (`cqh`), so give new ones no fixed heights. A phone with too little room (`LEAST` in `Frame.tsx`, for example 320×568) has no pinned part, and all of Home scrolls. On computers the left column stays while a long list scrolls.

The two extra slides are in `src/screens/HomeSlides.tsx`, and their sums are in `plan.ts`:

- **Last 7 days** (`lastWeek`): everyday spending, bills left out. The week before is counted only up to the same hour, so the comparison is fair.
- **Money flow** (`moneyFlow`): the calendar month. From before + came in = bills + daily spending + lent + kept aside + left now. Bills and daily spending add up to "Spent" on the Month page, and "Left now" is "For daily use" on the Wallets page. Each kind of income has a block of its own on the left, in its own tone, and so does "From before". There are never more than three: the smallest are added together as "Other". The blocks have a least height so their names fit, but on the right and where the streams meet, thickness is the true share, so don't give small parts a bigger one.

## Reading SMS

Web apps can't read the inbox. The user copies an SMS and taps **Paste SMS**, or on Android shares it to Finora. `src/lib/sms.ts` fills in the amount, charge, wallet, category and TrxID, sets the wallet to the balance in the SMS, and refuses the same TrxID twice.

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
| `src/lib/shape.ts` | The outline of the page and of the logo |
| `src/art/` | The taka note drawing used for Cash |
| `src/lib/banks.ts`, `src/logos/` | Banks and all logos |
| `src/lib/iphones.ts`, `src/lib/screen.ts`, `src/lib/strip.ts` | Fitting the phone's corners and the strip behind its clock |
| `src/ui/Frame.tsx` | The notched panel, and rows that widen as they pass the nav |
| `src/ui/Slides.tsx`, `src/screens/HomeSlides.tsx` | The sliding card on Home |
| `src/screens/` | Home, Month, Wallets, Dhar, Add, Settings, Welcome |
| `src/styles/app.css` | Colours and layout. Light and dark colours are at the top |
| `src/sw.js` | Offline support |
| `src/lib/native.ts` | What the page asks Android for, inside the APK |
| `android/` | The Android app around it, and its build script |
| `tools/` | Draws the iPhone logo screens and the README's pictures |
| `docs/MARKETING.md` | Who the app is for, how it talks, and what may be said about it |

Entries are kept in the browser's IndexedDB on the phone. There is no server, and the built app's security policy blocks requests to any other site.

Fonts: Instrument Sans, Anek Bangla and Newsreader, all under the SIL Open Font License.
