import { useEffect, useState } from 'react'
import { Bell, BellOff, KeyRound, LogOut, Smartphone } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { errorText, useLang } from '../lib/i18n'
import { disablePush, enablePush, getPushState, isIOS, isStandalone, notify, type PushState } from '../lib/push'
import { supabase } from '../lib/supabase'
import { Button, Card, ErrorBox, Field, Segmented, inputCls } from './ui'

/** 설정 화면 공통 블록: 언어 / 알림 / 앱 설치 안내 / 비밀번호 / 로그아웃 */
export function AccountSettings() {
  const { t, lang, setLang } = useLang()
  const { profile, signOut } = useAuth()
  return (
    <div className="space-y-3">
      <Card className="p-4">
        <div className="mb-2 text-sm font-bold">{t('언어', 'Ngôn ngữ')}</div>
        <Segmented value={lang} onChange={setLang} options={[{ value: 'ko', label: '한국어' }, { value: 'vi', label: 'Tiếng Việt' }]} />
      </Card>
      <PushCard />
      {!isStandalone() && <InstallGuide />}
      <PasswordCard />
      <Card className="flex items-center justify-between p-4">
        <div className="text-sm">
          <div className="text-stone-500">{t('로그인 계정', 'Tài khoản')}</div>
          <div className="font-bold">{profile?.login_id}</div>
        </div>
        <Button variant="secondary" onClick={signOut}><LogOut className="size-4" />{t('로그아웃', 'Đăng xuất')}</Button>
      </Card>
    </div>
  )
}

function PushCard() {
  const { t } = useLang()
  const { profile } = useAuth()
  const [state, setState] = useState<PushState | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => { getPushState().then(setState) }, [])
  const isAdmin = profile?.role === 'admin'

  async function on() {
    setBusy(true); setErr('')
    try {
      await enablePush(profile!.id)
      setState('on')
      notify({ type: 'test' })
    } catch (e) {
      setErr((e as Error).message === 'PERMISSION_DENIED'
        ? t('알림 권한이 거부되었습니다. 휴대폰 설정에서 알림을 허용해주세요.', 'Bạn đã từ chối thông báo. Hãy bật lại trong cài đặt điện thoại.')
        : errorText(e, t))
    }
    setBusy(false)
  }
  async function off() {
    setBusy(true); await disablePush(); setState('off'); setBusy(false)
  }

  return (
    <Card className="p-4">
      <div className="mb-1 flex items-center gap-2 text-sm font-bold"><Bell className="size-4" />{t('알림', 'Thông báo')}</div>
      <p className="mb-3 text-xs text-stone-500">
        {isAdmin
          ? t('가맹점이 주문·수정·취소하면 이 기기로 알림이 옵니다.', 'Nhận thông báo trên thiết bị này khi chi nhánh đặt/sửa/hủy đơn.')
          : t('본사가 주문을 확인·출고하면 이 기기로 알림이 옵니다.', 'Nhận thông báo khi trụ sở xác nhận/xuất hàng.')}
      </p>
      {state === 'on' && (
        <div className="flex items-center gap-2">
          <span className="flex-1 text-sm font-semibold text-emerald-700">✓ {t('알림 켜짐', 'Đã bật thông báo')}</span>
          <Button variant="secondary" onClick={() => notify({ type: 'test' })}>{t('테스트', 'Thử')}</Button>
          <Button variant="ghost" loading={busy} onClick={off}><BellOff className="size-4" /></Button>
        </div>
      )}
      {state === 'off' && <Button loading={busy} onClick={on} className="w-full"><Bell className="size-4" />{t('이 기기에서 알림 받기', 'Bật thông báo trên máy này')}</Button>}
      {state === 'denied' && <ErrorBox>{t('알림이 차단되어 있습니다. 휴대폰 설정 → 알림에서 이 앱을 허용해주세요.', 'Thông báo đang bị chặn. Vào Cài đặt → Thông báo để cho phép.')}</ErrorBox>}
      {state === 'needs-install' && <p className="text-sm text-amber-700">{t('아이폰은 먼저 아래 방법으로 홈 화면에 추가한 뒤, 홈 화면 아이콘으로 열어야 알림을 켤 수 있습니다.', 'iPhone: cần thêm vào màn hình chính rồi mở từ biểu tượng đó mới bật được thông báo.')}</p>}
      {state === 'unsupported' && <p className="text-sm text-stone-500">{t('이 브라우저는 알림을 지원하지 않습니다. Chrome 또는 Safari를 사용해주세요.', 'Trình duyệt này không hỗ trợ thông báo. Hãy dùng Chrome hoặc Safari.')}</p>}
      <ErrorBox>{err}</ErrorBox>
    </Card>
  )
}

function InstallGuide() {
  const { t } = useLang()
  return (
    <Card className="p-4">
      <div className="mb-2 flex items-center gap-2 text-sm font-bold"><Smartphone className="size-4" />{t('앱처럼 설치하기', 'Cài như ứng dụng')}</div>
      {isIOS() ? (
        <ol className="list-decimal space-y-1 pl-5 text-sm text-stone-600">
          <li>{t('Safari 하단의 공유 버튼(□↑)을 누르세요', 'Nhấn nút Chia sẻ (□↑) ở dưới Safari')}</li>
          <li>{t('"홈 화면에 추가"를 누르세요', 'Chọn "Thêm vào MH chính"')}</li>
          <li>{t('홈 화면의 아이콘으로 실행하세요', 'Mở ứng dụng từ biểu tượng trên màn hình chính')}</li>
        </ol>
      ) : (
        <ol className="list-decimal space-y-1 pl-5 text-sm text-stone-600">
          <li>{t('Chrome 오른쪽 위 ⋮ 메뉴를 누르세요', 'Nhấn menu ⋮ góc trên bên phải Chrome')}</li>
          <li>{t('"앱 설치" 또는 "홈 화면에 추가"를 누르세요', 'Chọn "Cài đặt ứng dụng" hoặc "Thêm vào màn hình chính"')}</li>
        </ol>
      )}
    </Card>
  )
}

function PasswordCard() {
  const { t } = useLang()
  const [open, setOpen] = useState(false)
  const [pw, setPw] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  async function save() {
    if (pw.length < 6) return setMsg(t('6자 이상 입력하세요.', 'Tối thiểu 6 ký tự.'))
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password: pw })
    setBusy(false)
    setMsg(error ? errorText(error, t) : t('변경되었습니다.', 'Đã đổi mật khẩu.'))
    if (!error) { setPw(''); setOpen(false) }
  }
  return (
    <Card className="p-4">
      <button className="flex w-full items-center gap-2 text-sm font-bold" onClick={() => setOpen(!open)}>
        <KeyRound className="size-4" />{t('비밀번호 변경', 'Đổi mật khẩu')}
      </button>
      {open && (
        <div className="mt-3 flex gap-2">
          <Field label=""><input className={inputCls} type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder={t('새 비밀번호', 'Mật khẩu mới')} autoComplete="new-password" /></Field>
          <Button loading={busy} onClick={save} className="self-start">{t('저장', 'Lưu')}</Button>
        </div>
      )}
      {msg && <p className="mt-2 text-xs text-stone-600">{msg}</p>}
    </Card>
  )
}
