import { ArrowDownLeft, ArrowUpRight, Check } from 'lucide-react'
import { useData } from '../lib/store.ts'
import { dharBalances, personKey } from '../lib/plan.ts'
import { t } from '../lib/i18n.ts'
import { openSheet } from '../lib/ui.ts'
import { Initial, useMoney } from '../ui/bits.tsx'
import { Flow } from '../ui/Frame.tsx'
import { Split } from '../ui/Split.tsx'

export const Dhar = () => {
  const { txns, settings: { lang } } = useData()
  const m = useMoney()
  const people = dharBalances(txns)
  const open = people.filter((p) => p.net !== 0), done = people.filter((p) => p.net === 0)
  const get = open.reduce((s, p) => s + Math.max(0, p.net), 0)
  const owe = open.reduce((s, p) => s + Math.max(0, -p.net), 0)
  return (
    <>
      <Flow className="head"><div><h1>{t(lang, 'dhar')}</h1><p>{open.length ? `${t(lang, get >= owe ? 'youGet' : 'youOwe')} ${m(Math.abs(get - owe))}` : t(lang, 'noDhar')}</p></div></Flow>
      <Flow><Split a={get} b={owe} aLabel={t(lang, 'youGet')} bLabel={t(lang, 'youOwe')} gold="a" /></Flow>
      <Flow className="btns">
        <button className="pill dark" onClick={() => openSheet({ k: 'dhar', dir: 'out' })}><ArrowUpRight size={16} aria-hidden="true" />{t(lang, 'gave')}</button>
        <button className="pill" onClick={() => openSheet({ k: 'dhar', dir: 'in' })}><ArrowDownLeft size={16} aria-hidden="true" />{t(lang, 'took')}</button>
      </Flow>
      {people.length === 0 && <Flow><div className="empty"><b>{t(lang, 'noDhar')}</b><p>{t(lang, 'noDharSub')}</p></div></Flow>}
      <div className="cards">{[...open, ...done].map((p) => (
        <Flow key={personKey(p.person)}>
          <button className="row" onClick={() => openSheet({ k: 'person', key: personKey(p.person) })}>
            <span className="disc">{p.net === 0 ? <Check size={18} aria-hidden="true" /> : <Initial name={p.person} />}</span>
            <span className="row-t"><b>{p.person}</b><small>{t(lang, p.net === 0 ? 'settled' : p.net > 0 ? 'owesYou' : 'youOweP')}</small></span>
            {p.net !== 0 && <span className="row-a">{m(Math.abs(p.net))}</span>}
          </button>
        </Flow>
      ))}</div>
    </>
  )
}
