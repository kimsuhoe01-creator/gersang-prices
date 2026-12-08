import { createContext, useContext, useEffect, useState } from 'react'
import { NavLink, Route, Routes, useNavigate } from 'react-router-dom'
import { BarChart3, Bell, Boxes, ClipboardList, Factory, LayoutDashboard, Settings as SettingsIcon, Store, Wallet, X } from 'lucide-react'
import { fetchCatalog, fetchSettings, must, useAsync } from '../lib/data'
import { useLang } from '../lib/i18n'
import { supabase } from '../lib/supabase'
import type { Branch, Category, Product, Settings } from '../lib/types'
import { LangToggle, Spinner } from '../components/ui'
import { Dashboard } from './Dashboard'
import { OrdersAdmin } from './OrdersAdmin'
import { OrderAdminDetail } from './OrderAdminDetail'
import { OrderEditor } from './OrderEditor'
import { Receivables } from './Receivables'
import { ProductsAdmin } from './ProductsAdmin'
import { BranchesAdmin } from './BranchesAdmin'
import { Production } from './Production'
import { SettingsAdmin } from './SettingsAdmin'

interface AdminData {
  branches: Branch[]
  branchById: Map<string, Branch>
  products: Product[]
  productById: Map<string, Product>
  categories: Category[]
  settings: Settings
  /** 주문 테이블이 바뀔 때마다 증가 → 목록 화면이 다시 불러옴 */
  version: number
  reload: () => void
}
const Ctx = createContext<AdminData>(null as unknown as AdminData)
export const useAdmin = () => useContext(Ctx)

export default function AdminApp() {
  const { data, reload } = useAsync(async () => {
    const [branches, cat, settings] = await Promise.all([
      supabase.from('branches').select('*').order('sort').order('name_ko').then((r) => must(r) as Branch[]),
      fetchCatalog(true),
      fetchSettings(),
    ])
    return { branches, ...cat, settings }
  }, [])
  const [version, setVersion] = useState(0)
  const [toast, setToast] = useState<{ id: string; text: string } | null>(null)

  // 실시간: 주문이 들어오거나 바뀌면 화면 갱신 + 새 주문 토스트
  useEffect(() => {
    const ch = supabase.channel('orders-admin')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, (payload) => {
        setVersion((v) => v + 1)
        if (payload.eventType === 'INSERT') {
          const o = payload.new as { id: string; order_no: string }
          setToast({ id: o.id, text: `#${o.order_no}` })
        }
      })
      .subscribe()
    const onFocus = () => setVersion((v) => v + 1)
    window.addEventListener('focus', onFocus)
    return () => { supabase.removeChannel(ch); window.removeEventListener('focus', onFocus) }
  }, [])

  if (!data) return <Spinner className="min-h-dvh items-center" />
  const value: AdminData = {
    branches: data.branches,
    branchById: new Map(data.branches.map((b) => [b.id, b])),
    products: data.products,
    productById: data.byId,
    categories: data.categories,
    settings: data.settings,
    version,
    reload,
  }
  return (
    <Ctx.Provider value={value}>
      <AdminLayout toast={toast} onToastClose={() => setToast(null)} />
    </Ctx.Provider>
  )
}

function AdminLayout({ toast, onToastClose }: { toast: { id: string; text: string } | null; onToastClose: () => void }) {
  const { t } = useLang()
  const navTo = useNavigate()
  const nav = [
    { to: '/admin', icon: LayoutDashboard, label: t('대시보드', 'Tổng quan'), end: true, mobile: true },
    { to: '/admin/orders', icon: ClipboardList, label: t('주문 관리', 'Đơn hàng'), mobile: true },
    { to: '/admin/receivables', icon: Wallet, label: t('미수금·결제', 'Công nợ'), mobile: true },
    { to: '/admin/production', icon: Factory, label: t('생산·출고 집계', 'Tổng hợp SX'), mobile: false },
    { to: '/admin/products', icon: Boxes, label: t('상품 관리', 'Sản phẩm'), mobile: true },
    { to: '/admin/branches', icon: Store, label: t('지점·계정', 'Chi nhánh'), mobile: false },
    { to: '/admin/settings', icon: SettingsIcon, label: t('설정', 'Cài đặt'), mobile: true },
  ]
  return (
    <div className="min-h-dvh pb-[calc(4.5rem+env(safe-area-inset-bottom))] lg:pb-0 lg:pl-60">
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-stone-200 bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
        <div className="flex items-center gap-2 text-base font-extrabold"><BarChart3 className="size-5 text-orange-600" />{t('본사 관리자', 'Quản trị')}</div>
        <div className="flex items-center gap-2">
          <NavLink to="/admin/production" className="rounded-full p-1.5 text-stone-500"><Factory className="size-5" /></NavLink>
          <NavLink to="/admin/branches" className="rounded-full p-1.5 text-stone-500"><Store className="size-5" /></NavLink>
          <LangToggle />
        </div>
      </header>

      <nav className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-stone-200 bg-white p-4 lg:flex">
        <div className="mb-6 px-2">
          <div className="text-xs font-semibold text-orange-600">{t('소스 주문', 'Đặt hàng sốt')}</div>
          <div className="text-lg font-extrabold">{t('본사 관리자', 'Quản trị trụ sở')}</div>
        </div>
        {nav.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end}
            className={({ isActive }) => `mb-1 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold ${isActive ? 'bg-orange-50 text-orange-700' : 'text-stone-600 hover:bg-stone-50'}`}>
            <n.icon className="size-5" />{n.label}
          </NavLink>
        ))}
        <div className="mt-auto px-2"><LangToggle /></div>
      </nav>

      <main className="mx-auto max-w-6xl px-4 py-4 lg:px-8 lg:py-6">
        <Routes>
          <Route index element={<Dashboard />} />
          <Route path="orders" element={<OrdersAdmin />} />
          <Route path="orders/new" element={<OrderEditor />} />
          <Route path="orders/:id" element={<OrderAdminDetail />} />
          <Route path="receivables" element={<Receivables />} />
          <Route path="production" element={<Production />} />
          <Route path="products" element={<ProductsAdmin />} />
          <Route path="branches" element={<BranchesAdmin />} />
          <Route path="settings" element={<SettingsAdmin />} />
        </Routes>
      </main>

      {toast && (
        <div className="fixed top-3 left-1/2 z-50 flex w-[min(92vw,24rem)] -translate-x-1/2 items-center gap-3 rounded-2xl bg-stone-900 px-4 py-3 text-white shadow-xl">
          <Bell className="size-5 text-orange-400" />
          <button className="flex-1 text-left text-sm" onClick={() => { navTo(`/admin/orders/${toast.id}`); onToastClose() }}>
            <b>{t('새 주문이 들어왔습니다', 'Có đơn hàng mới')}</b> {toast.text}
          </button>
          <button onClick={onToastClose}><X className="size-4" /></button>
        </div>
      )}

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-stone-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {nav.filter((n) => n.mobile).map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end}
            className={({ isActive }) => `flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${isActive ? 'text-orange-600' : 'text-stone-500'}`}>
            <n.icon className="size-6" />{n.label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
