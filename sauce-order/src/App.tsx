import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './lib/auth'
import { useLang } from './lib/i18n'
import { Button, Spinner } from './components/ui'
import { Login } from './Login'
import { ShopApp } from './shop/ShopApp'

const AdminApp = lazy(() => import('./admin/AdminApp'))

export function App() {
  const { loading, session, profile, signOut } = useAuth()
  const { t } = useLang()
  if (loading) return <Spinner className="min-h-dvh items-center" />
  if (!session) return <Login />
  if (!profile) {
    return (
      <div className="grid min-h-dvh place-items-center p-6 text-center">
        <div>
          <p className="mb-4 text-stone-600">{t('본사에서 발급한 계정이 아닙니다.', 'Tài khoản chưa được trụ sở cấp quyền.')}</p>
          <Button onClick={signOut}>{t('로그아웃', 'Đăng xuất')}</Button>
        </div>
      </div>
    )
  }
  if (profile.role === 'admin') {
    return (
      <Suspense fallback={<Spinner className="min-h-dvh items-center" />}>
        <Routes>
          <Route path="/admin/*" element={<AdminApp />} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Routes>
      </Suspense>
    )
  }
  return (
    <Routes>
      <Route path="/admin/*" element={<Navigate to="/" replace />} />
      <Route path="/*" element={<ShopApp />} />
    </Routes>
  )
}
