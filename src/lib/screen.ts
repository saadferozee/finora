import { platform } from './install.ts'
import { IPHONES } from './iphones.ts'

/** How round the corners of the phone's own screen are, in CSS pixels. No browser tells, so iPhones are known by their screen size. */
export const cornerOf = (width: number, height: number, ios: boolean): number => {
  const w = Math.min(width, height), h = Math.max(width, height)
  // Phones with a Home button have square corners. Anything newer and unknown is taken as average.
  if (h / w < 2) return 0
  return ios ? (IPHONES.find((x) => x.w === w && x.h === h)?.corner ?? 55) : 36
}

/** The page, the nav and the pop-ups take their curves from this. See --screen-r in app.css. */
export const fitScreen = () => {
  const { style } = document.documentElement
  style.setProperty('--screen-r', `${cornerOf(screen.width, screen.height, platform() === 'ios')}px`)
  // The clock has a strip of its own above the app, in the frame's colour. More space under it would only look uneven.
  if (platform() !== 'desktop' && screen.height - innerHeight >= 20) style.setProperty('--gap-t', '0px')
}
