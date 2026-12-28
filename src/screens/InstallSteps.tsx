import { EllipsisVertical, Plus, Share, SquarePlus } from 'lucide-react'
import type { ReactNode } from 'react'
import { useData } from '../lib/store.ts'
import { t } from '../lib/i18n.ts'
import { inAppBrowser, platform, promptInstall, useCanPrompt } from '../lib/install.ts'

const Step = ({ icon, title, sub }: { icon: ReactNode; title: string; sub?: string }) => (
  <li className="row still"><span className="disc">{icon}</span><span className="row-t"><b>{title}</b>{sub && <small>{sub}</small>}</span></li>
)

export const InstallSteps = () => {
  const { settings: { lang } } = useData()
  const canPrompt = useCanPrompt()
  const p = platform()
  if (p === 'desktop') return <p className="lead">{t(lang, 'desk')}</p>
  if (inAppBrowser()) return <><p className="lead">{t(lang, 'inapp')}</p><p className="quiet">{t(lang, 'inappSub', { b: p === 'ios' ? 'Safari' : 'Chrome' })}</p></>
  if (p === 'ios') {
    return (
      <ol className="steps">
        <Step icon={<Share size={19} strokeWidth={1.8} />} title={t(lang, 'ios1')} sub={t(lang, 'ios1b')} />
        <Step icon={<SquarePlus size={19} strokeWidth={1.8} />} title={t(lang, 'ios2')} />
        <Step icon={<Plus size={19} strokeWidth={1.8} />} title={t(lang, 'ios3')} />
      </ol>
    )
  }
  if (canPrompt) return <button className="pill dark wide" onClick={() => void promptInstall()}>{t(lang, 'install')}</button>
  return (
    <ol className="steps">
      <Step icon={<EllipsisVertical size={19} strokeWidth={1.8} />} title={t(lang, 'and1')} />
      <Step icon={<SquarePlus size={19} strokeWidth={1.8} />} title={t(lang, 'and2')} />
      <Step icon={<Plus size={19} strokeWidth={1.8} />} title={t(lang, 'and3')} />
    </ol>
  )
}
