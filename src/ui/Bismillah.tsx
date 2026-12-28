/**
 * "Bismillah ir-Rahman ir-Rahim" in square Kufic, traced cell by cell from the
 * user's own picture. It is sacred text: do not edit the paths by hand.
 */
const LINES = [
  'M0 0H5V6H6V0H8V6H9V0H11V8H0V3H3V2H0ZM12 0H14V8H12ZM15 0H20V3H21V0H23V3H24V0H26V3H27V0H29V3H30V0H32V5H17V6H29V8H15ZM18 2H17V3H18ZM3 5H2V6H3ZM30 6H32V8H30Z',
  'M0 0H5V2H2V6H6V0H8V3H9V0H14V3H21V2H15V0H26V2H23V5H8V8H0ZM27 0H29V8H9V6H24V3H26V6H27ZM30 0H32V8H30ZM12 2H11V3H12ZM3 3H5V5H3Z',
  'M0 0H8V3H9V0H11V3H21V2H12V0H26V2H23V5H3V2H2V6H5V8H0ZM27 0H29V8H12V6H24V3H26V6H27ZM30 0H32V8H30ZM6 2H5V3H6ZM6 6H8V8H6ZM9 6H11V8H9Z',
]

/** `framed` adds the olive-to-amber border from the original. */
export const Bismillah = ({ framed = false, className = '' }: { framed?: boolean; className?: string }) => (
  <div className={`bismillah ${framed ? 'framed' : ''} ${className}`} role="img" lang="ar" aria-label="بِسْمِ اللهِ الرَّحْمٰنِ الرَّحِيْمِ">
    {LINES.map((d, i) => <svg key={i} viewBox="0 0 32 8" aria-hidden="true"><path fillRule="evenodd" fill="currentColor" d={d} /></svg>)}
  </div>
)
