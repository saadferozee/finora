import { useState } from 'react'
import { dayKey } from '../lib/dates.ts'
import { Bismillah } from './Bismillah.tsx'

const KEY = 'openedOn'

/** The first opening of each day begins with Bismillah. It never blocks a tap. */
export const Opening = () => {
  const [show, setShow] = useState(() => {
    const today = dayKey(Date.now())
    if (localStorage.getItem(KEY) === today) return false
    localStorage.setItem(KEY, today)
    return true
  })
  if (!show) return null
  return (
    <div className="opening" onAnimationEnd={(e) => { if (e.target === e.currentTarget) setShow(false) }}>
      <Bismillah framed />
    </div>
  )
}
