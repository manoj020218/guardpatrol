import { CloudUpload, Languages, LogOut, Smartphone } from 'lucide-react'
import { Button, G, cx } from '@jgp/ui'
import { useApp } from '../lib/app'
import { Page, Top } from './parts'
import { QuickStartMenu } from './QuickStart'

const VERSION = __APP_VERSION__

export function MenuScreen() {
  const { t, setView, lang, setLang, pending, uploadNow, online, logout, boot, deviceModel } = useApp()
  return (
    <Page>
      <Top onBack={() => setView('home')} title={t('menu')} />
      <div className="flex-1 space-y-3 px-4 pb-6">
        <div className={cx('p-4', G.card)}>
          <div className={cx('mb-2 flex items-center gap-2 text-xs font-bold', G.muted)}><Languages size={14} /> {t('language')}</div>
          <div className="grid grid-cols-2 gap-2">
            <Button full kind={lang === 'hi' ? 'primary' : 'ghost'} onClick={() => setLang('hi')}>हिंदी</Button>
            <Button full kind={lang === 'en' ? 'primary' : 'ghost'} onClick={() => setLang('en')}>English</Button>
          </div>
        </div>
        <QuickStartMenu />
        <div className={cx('flex items-center gap-3 p-4', G.card)}>
          <CloudUpload className="text-info" size={22} />
          <div className="flex-1 text-sm"><b className={G.text}>{pending} {t('toUpload')}</b><div className={cx('text-xs', G.muted)}>{t('noDupNote')}</div></div>
          {pending > 0 && online ? <Button kind="ghost" onClick={() => void uploadNow()} size="sm">{t('uploadNow')}</Button> : null}
        </div>
        <div className={cx('flex items-center gap-3 p-4 text-xs', G.card, G.muted)}>
          <Smartphone size={18} />
          <div className="flex-1">{boot?.agency.name}<br />{deviceModel} · {t('appVersion')} {VERSION}</div>
        </div>
        <Button full icon={LogOut} kind="ghost" onClick={() => void logout()} size="lg">{t('logout')}</Button>
      </div>
    </Page>
  )
}
