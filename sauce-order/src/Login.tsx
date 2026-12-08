import { useState, type FormEvent } from 'react'
import { useAuth } from './lib/auth'
import { errorText, useLang } from './lib/i18n'
import { Button, ErrorBox, Field, LangToggle, inputCls } from './components/ui'

export function Login() {
  const { signIn } = useAuth()
  const { t } = useLang()
  const [id, setId] = useState(() => localStorage.getItem('last_login_id') ?? '')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setErr('')
    try {
      await signIn(id, pw)
      localStorage.setItem('last_login_id', id.trim().toLowerCase())
    } catch (ex) {
      setErr(errorText(ex, t))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-gradient-to-b from-orange-50 to-stone-100 p-6">
      <div className="absolute top-4 right-4"><LangToggle /></div>
      <form onSubmit={submit} className="w-full max-w-sm rounded-3xl bg-white p-7 shadow-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 grid size-14 place-items-center rounded-2xl bg-orange-600 text-2xl">🍗</div>
          <h1 className="text-xl font-extrabold">{t('가맹점 소스 주문', 'Đặt hàng sốt')}</h1>
          <p className="mt-1 text-sm text-stone-500">{t('본사에서 받은 아이디로 로그인하세요', 'Đăng nhập bằng tài khoản trụ sở cấp')}</p>
        </div>
        <div className="space-y-3">
          <Field label={t('아이디', 'Tên đăng nhập')}>
            <input className={inputCls} value={id} onChange={(e) => setId(e.target.value)} autoCapitalize="none" autoCorrect="off" autoComplete="username" required />
          </Field>
          <Field label={t('비밀번호', 'Mật khẩu')}>
            <input className={inputCls} type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" required />
          </Field>
          <ErrorBox>{err}</ErrorBox>
          <Button type="submit" loading={busy} className="w-full py-3">{t('로그인', 'Đăng nhập')}</Button>
        </div>
      </form>
    </div>
  )
}
