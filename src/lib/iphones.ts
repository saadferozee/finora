/**
 * Every iPhone screen there is, because browsers don't tell how round a screen is, and iPhones only
 * show a logo screen that is made in their exact size. A new iPhone needs one line here, then
 * `npm run logo-screens`. Older phones that share a size differ by a few pixels at most.
 */
export interface Iphone { w: number; h: number; /** Pixels per point. */ dpr: 2 | 3; /** The screen's corner. */ corner: number; /** The strip behind the clock. */ strip: number }
const phone = (w: number, h: number, dpr: 2 | 3, corner: number, strip: number): Iphone => ({ w, h, dpr, corner, strip })
export const IPHONES = [
  phone(375, 667, 2, 0, 20), // SE, 8
  phone(414, 736, 3, 0, 20), // 8 Plus
  phone(375, 812, 3, 44, 50), // 12 mini, 13 mini, X, 11 Pro
  phone(414, 896, 2, 41.5, 48), // XR, 11
  phone(414, 896, 3, 41.5, 44), // XS Max, 11 Pro Max
  phone(390, 844, 3, 47.33, 47), // 12, 13, 14, 16e, 17e
  phone(428, 926, 3, 53.33, 47), // 12 and 13 Pro Max, 14 Plus
  phone(393, 852, 3, 55, 59), // 14 Pro, 15, 15 Pro, 16
  phone(430, 932, 3, 55, 59), // 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus
  phone(402, 874, 3, 62, 62), // 16 Pro, 17, 17 Pro, 18 Pro
  phone(440, 956, 3, 62, 62), // 16, 17 and 18 Pro Max
  phone(420, 912, 3, 62, 68), // Air
]
export const logoScreen = ({ w, h, dpr }: Iphone) => `launch/${w}x${h}-${dpr}.png`
