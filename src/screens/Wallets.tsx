import { ArrowUpRight, Plus, Repeat } from 'lucide-react'
import { useData } from '../lib/store.ts'
import { balances } from '../lib/plan.ts'
import { t } from '../lib/i18n.ts'
import { openSheet } from '../lib/ui.ts'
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

  return (
    <>
      <Flow className="head">
        <div><h1>{m(whole(daily + aside))}</h1><p>{t(lang, 'allMoney')}</p></div>
        <button className="round" aria-label={t(lang, 'addWallet')} onClick={() => openSheet({ k: 'newWallet' })}><Plus size={20} /></button>
      </Flow>
      <Flow><Split a={daily} b={aside} aLabel={t(lang, 'daily')} bLabel={t(lang, 'aside')} /></Flow>
      {wallets.length === 0 && <Flow><div className="empty"><b>{t(lang, 'noWallets')}</b><p>{t(lang, 'noWalletsSub')}</p></div></Flow>}
      <div className="cards">{wallets.map((w) => (
        <Flow key={w.id}>
          <button className={`w-row pearl k-${w.kind}`} onClick={() => openSheet({ k: 'wallet', id: w.id })}>
            <span className="disc metal"><WalletMark kind={w.kind} size={20} /></span>
            <span className="row-t"><small>{walletName(w, lang)}</small><b>{m(bal.get(w.id)!)}</b></span>
            <span className="disc white"><ArrowUpRight size={18} strokeWidth={1.8} aria-hidden="true" /></span>
            <CardChip kind={w.kind} />
          </button>
        </Flow>
      ))}</div>
      {wallets.length > 0 && (
        <Flow className="btns">
          <button className="pill dark" onClick={() => openSheet({ k: 'add', mode: 'transfer' })}><Repeat size={16} aria-hidden="true" />{t(lang, 'moveMoney')}</button>
          <button className="pill" onClick={() => openSheet({ k: 'newWallet' })}><Plus size={16} aria-hidden="true" />{t(lang, 'addWallet')}</button>
        </Flow>
      )}
    </>
  )
}
