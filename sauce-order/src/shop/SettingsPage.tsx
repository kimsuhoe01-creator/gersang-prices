import { useLang } from '../lib/i18n'
import { AccountSettings } from '../components/AccountSettings'

export function SettingsPage() {
  const { t } = useLang()
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-extrabold">{t('설정', 'Cài đặt')}</h1>
      <AccountSettings />
    </div>
  )
}
