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

`npm run test:browser` builds the app and uses it like a person would, in Chrome (which must be installed). It adds entries, pastes SMS, goes offline and restores a backup. It also scrolls every screen on six phone and two computer sizes to make sure nothing hides behind the nav. Run it after any visual change.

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

Send the file to a phone, open it, and allow installing from that source. It needs Android 8 or newer with an up-to-date Android System WebView. The whole app is inside the file, and it has no internet permission.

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

- **Opening and closing.** A sheet or page grows out of the button that was tapped and shrinks back into it. It is all in `src/lib/motion.ts`, and only moves transform, clip-path and opacity, so it stays light. New buttons that call `openSheet` or `go` get it for free. Phones set to "reduce motion" get a plain fade.
- **Computer view.** From 860px wide and 560px tall, screens use two columns, wallets become full cards and sheets sit in the centre. The rules are at the end of `app.css`.
- **Bismillah.** Shown on the welcome screen, at the first opening of each day, and in Settings. The square Kufic paths in `src/ui/Bismillah.tsx` were traced from a picture. Never edit them by hand.

## How "Left for today" works

The smaller of these two, divided by the days until the next payday:

- **Plan:** monthly money − bills − amount kept aside − already spent this cycle
- **In hand:** money in daily-use wallets − bills still unpaid

Using the smaller one means a late salary can't make the number too high. Tap the number in the app to see the working. The code is in `src/lib/plan.ts`.

## Reading SMS

Web apps can't read the inbox. The user copies an SMS and taps **Paste SMS**, or on Android shares it to Finora. `src/lib/sms.ts` fills in the amount, charge, wallet, category and TrxID, sets the wallet to the balance in the SMS, and refuses the same TrxID twice.

It covers bKash, Nagad, DBBL, EBL, City Bank, AMEX and AIBL layouts, based on the published samples in [bd-trx-parser](https://github.com/nadimtuhin/bd-trx-parser) (MIT). Rocket and Upay are best guesses, because no public samples were found. To add a layout, put the message in `tests/sms.test.ts` first, with names and numbers changed.

## Where things are

| Path | What |
|---|---|
| `src/lib/` | Money logic, storage, SMS, text in both languages |
| `src/lib/motion.ts` | How things open out of what was tapped |
| `src/ui/Frame.tsx` | The notched panel, and rows that widen as they pass the nav |
| `src/screens/` | Home, Month, Wallets, Dhar, Add, Settings, Welcome |
| `src/styles/app.css` | Colours and layout. Light and dark colours are at the top |
| `src/sw.js` | Offline support |
| `src/lib/native.ts` | What the page asks Android for, inside the APK |
| `android/` | The Android app around it, and its build script |

Entries are kept in the browser's IndexedDB on the phone. There is no server, and the built app's security policy blocks requests to any other site.

Fonts: Instrument Sans, Anek Bangla and Newsreader, all under the SIL Open Font License.
