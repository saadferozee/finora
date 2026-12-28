/** Present only inside the Android app (android/), where some web features are missing. */
interface Native {
  clipboard(): string
  share(text: string): void
  save(name: string, text: string): void
  theme(color: string, dark: boolean): void
  /** For the logo screen: the look chosen in Settings, and where the middle of the screen is (public/first.js). */
  look(theme: string): void
  middle(): number
}
const host = window as { FinoraApp?: Native; finoraSaved?: (how: 'saved' | 'cancelled' | 'failed') => void }
export const native = host.FinoraApp

/** Android's own "save as" screen. True once the file is really written. */
export const saveFile = (name: string, text: string) =>
  new Promise<boolean>((resolve, reject) => {
    host.finoraSaved = (how) => (how === 'failed' ? reject(new Error('Could not write the backup')) : resolve(how === 'saved'))
    native!.save(name, text)
  })
