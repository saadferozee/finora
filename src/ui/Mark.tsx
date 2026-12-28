import { useId } from 'react'
import { COIN, MARK, outline } from '../lib/shape.ts'

/** Finora's logo. Its colours are in index.html, which draws it before the app has loaded. */
export const Mark = ({ size }: { size: number }) => {
  const id = useId()
  return (
    <svg className="mark" viewBox={`0 0 ${MARK.W} ${MARK.H}`} width={size} height={size} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}p`} x2=".7" y2="1"><stop style={{ stopColor: 'var(--a)' }} /><stop offset="1" style={{ stopColor: 'var(--b)' }} /></linearGradient>
        <linearGradient id={`${id}c`} x2="1" y2="1"><stop style={{ stopColor: 'var(--c)' }} /><stop offset=".55" style={{ stopColor: 'var(--d)' }} /><stop offset="1" style={{ stopColor: 'var(--e)' }} /></linearGradient>
      </defs>
      <path fill={`url(#${id}p)`} d={outline(MARK)} />
      <circle fill={`url(#${id}c)`} cx={COIN.x} cy={COIN.y} r={COIN.r} />
    </svg>
  )
}
