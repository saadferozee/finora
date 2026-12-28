/**
 * The page's shape: its size and corner, and the pocket in it for the nav. `r` is the curve round
 * the nav's top. It shares the nav's own centre, so the space between them stays even. `q` is how
 * round the page's edge is where the pocket begins and ends, if that isn't the same as its corners.
 */
export interface Shape { W: number; H: number; R: number; w: number; h: number; r: number; q?: number }

/** Finora's logo is that same page, small, with a coin in the pocket where the nav's + button is. */
export const MARK = { W: 288, H: 288, R: 64, w: 140, h: 156, r: 64, q: 48 } satisfies Shape
export const COIN = { x: 228, y: 228, r: 60 }

/** Reads it from the page. Undoes any scaling, as this can run while the page is opening or behind a sheet. */
export const shapeOf = (panel: HTMLElement, nav: HTMLElement): Shape => {
  const p = panel.getBoundingClientRect(), n = nav.getBoundingClientRect(), k = panel.offsetWidth / (p.width || 1)
  // The same space on every side of the nav: what it keeps from the edge of the screen.
  const m = Math.max(8, nav.offsetParent!.clientWidth - nav.offsetLeft - nav.offsetWidth)
  return {
    W: panel.clientWidth, H: panel.clientHeight, R: parseFloat(getComputedStyle(panel).borderTopLeftRadius) || 0,
    w: Math.round((p.right - n.left) * k + m), h: Math.round((p.bottom - n.top) * k + m), r: nav.offsetWidth / 2 + m,
  }
}

/**
 * Where the page turns in above the nav. The turn is as round as the page's own corners, and the
 * curve after it goes round the nav's top. Two circles that touch once, so one runs into the other
 * without a flat piece or a kink. `y` is the height of the first one's centre, `x` and `t` point
 * from there to where they touch.
 */
export const bend = ({ H, R, w, h, r, q = R }: Shape) => {
  const dx = Math.max(0, q - w + r), dy = Math.sqrt((q + r) ** 2 - dx ** 2)
  return { y: H - h + r - dy, x: dx / (q + r), t: dy / (q + r) }
}

const arc = (q: number, turn: 0 | 1) => `A${q} ${q} 0 0 ${turn} `
/** The outline's way round the pocket, from the right edge to the bottom one. `i` moves the line inwards. */
export const pocket = (s: Shape, i = 0) => {
  const { W, H, R, w, h, r, q = R } = s, { y, x, t } = bend(s)
  return `${arc(q - i, 1)}${W - q + (q - i) * x} ${y + (q - i) * t}${q < w - r ? `H${W - w + r}` : ''}${arc(r + i, 0)}${W - w - i} ${H - h + r}V${H - q}${arc(q - i, 1)}${W - w - q} ${H - i}`
}
/** The outline of the whole page. */
export const outline = (s: Shape, i = 0) => {
  const { W, H, R } = s, c = arc(R - i, 1)
  return `M${R} ${i}H${W - R}${c}${W - i} ${R}V${bend(s).y}${pocket(s, i)}H${R}${c}${i} ${H - R}V${R}${c}${R} ${i}Z`
}
