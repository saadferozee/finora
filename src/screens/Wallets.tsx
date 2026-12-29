import type { CSSProperties } from 'react'
import { ArrowLeftRight, ArrowUpRight, Plus } from 'lucide-react'
import { useData } from '../lib/store.ts'
import { balances } from '../lib/plan.ts'
import { t } from '../lib/i18n.ts'
import { openSheet, useWide } from '../lib/ui.ts'
import { CardChip, WalletMark, useMoney, walletName, whole } from '../ui/bits.tsx'
import { Flow } from '../ui/Frame.tsx'
import { Split } from '../ui/Split.tsx'

export const Wallets = () => {
  const data = useData()
  const { wallets, settings: { lang } } = data
  const m = useMoney()
  const bal = balances(data)
  let daily = 0, aside = 0
  for (const w of wallets) w.spendable ? (daily += bal.get(w.id)!) : (aside += bal.get(w.id)!)
  const all = m(whole(daily + aside)), wide = useWide()

  return (
    <>
      <Flow className="head">
        <div className="all"><h1 style={{ '--n': all.length } as CSSProperties}>{all}</h1><p>{t(lang, 'allMoney')}</p></div>
        {wallets.length > 1 && (
          <button className="pill" aria-label={t(lang, 'moveMoney')} onClick={() => openSheet({ k: 'add', mode: 'transfer' })}>
            <ArrowLeftRight size={16} aria-hidden="true" />{t(lang, wide ? 'moveMoney' : 'move')}
          </button>
        )}
        <button className="round" aria-label={t(lang, 'addWallet')} onClick={() => openSheet({ k: 'newWallet' })}><Plus size={20} /></button>
      </Flow>
      <Flow><Split a={daily} b={aside} aLabel={t(lang, 'daily')} bLabel={t(lang, 'aside')} gold="b" /></Flow>
      {wallets.length === 0 && <Flow><div className="empty"><b>{t(lang, 'noWallets')}</b><p>{t(lang, 'noWalletsSub')}</p></div></Flow>}
      <div className="cards">{wallets.map((w) => (
        <Flow key={w.id}>
          <button className={`w-row pearl k-${w.kind}`} onClick={() => openSheet({ k: 'wallet', id: w.id })}>
            <span className="disc metal"><WalletMark w={w} size={20} /></span>
            <span className="row-t"><small>{walletName(w, lang)}</small><b>{m(bal.get(w.id)!)}</b></span>
            <span className="disc white"><ArrowUpRight size={18} strokeWidth={1.8} aria-hidden="true" /></span>
            <CardChip kind={w.kind} />
          </button>
        </Flow>
      ))}</div>
    </>
  )
}
