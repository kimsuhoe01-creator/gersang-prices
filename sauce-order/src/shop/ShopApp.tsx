import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { NavLink, Route, Routes } from 'react-router-dom'
import { ClipboardList, Settings as SettingsIcon, ShoppingCart, Store, Wallet } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { CartProvider, useCart } from '../lib/cart'
import { fetchActiveNotices, fetchCatalog, fetchSettings, must, useAsync } from '../lib/data'
import { useLang } from '../lib/i18n'
import { supabase } from '../lib/supabase'
import type { Category, FrequentItem, Notice, Product, Settings } from '../lib/types'
import { LangToggle, Spinner } from '../components/ui'
import { Catalog } from './Catalog'
import { CartPage } from './CartPage'
import { OrdersPage } from './OrdersPage'
import { OrderDetailPage } from './OrderDetailPage'
import { BalancePage } from './BalancePage'
import { SettingsPage } from './SettingsPage'

interface ShopData {
  products: Product[]
  categories: Category[]
  byId: Map<string, Product>
  frequent: FrequentItem[]
  favorites: Set<string>
  notices: Notice[]
  settings: Settings
  toggleFavorite: (productId: string) => void
  reload: () => void
}
const Ctx = createContext<ShopData>(null as unknown as ShopData)
export const useShop = () => useContext(Ctx)

export function ShopApp() {
  const { session } = useAuth()
  return (
    <CartProvider userId={session!.user.id}>
      <ShopDataProvider />
    </CartProvider>
  )
}

function ShopDataProvider() {
  const { branch } = useAuth()
  const { data, loading, reload } = useAsync(async () => {
    const [cat, frequent, favs, notices, settings] = await Promise.all([
      fetchCatalog(),
      supabase.rpc('frequent_items', { p_days: 180 }).then((r) => must(r) as FrequentItem[]),
      supabase.from('favorites').select('product_id').then((r) => must(r) as { product_id: string }[]),
      fetchActiveNotices(),
      fetchSettings(),
    ])
    return { ...cat, frequent, favorites: new Set(favs.map((f) => f.product_id)), notices, settings }
  }, [])
  const [favorites, setFavorites] = useState<Set<string>>(new Set())
  useEffect(() => { if (data) setFavorites(data.favorites) }, [data])

  const value = useMemo<ShopData | null>(() => data && {
    ...data,
    favorites,
    reload,
    toggleFavorite(pid) {
      const on = !favorites.has(pid)
      const next = new Set(favorites)
      if (on) next.add(pid); else next.delete(pid)
      setFavorites(next)
      const q = on
        ? supabase.from('favorites').insert({ branch_id: branch!.id, product_id: pid })
        : supabase.from('favorites').delete().eq('product_id', pid).eq('branch_id', branch!.id)
      q.then(({ error }) => { if (error) setFavorites(favorites) })
    },
  }, [data, favorites, reload, branch])

  if (loading && !value) return <Spinner className="min-h-dvh items-center" />
  if (!value) return <div className="p-6 text-center text-red-600">Load failed. <button onClick={reload} className="underline">Retry</button></div>
  return (
    <Ctx.Provider value={value}>
      <ShopLayout />
    </Ctx.Provider>
  )
}

function ShopLayout() {
  const { branch } = useAuth()
  const { t, pick } = useLang()
  const cart = useCart()
  const nav = [
    { to: '/', icon: Store, label: t('주문하기', 'Đặt hàng'), end: true },
    { to: '/cart', icon: ShoppingCart, label: t('장바구니', 'Giỏ hàng'), badge: cart.count },
    { to: '/orders', icon: ClipboardList, label: t('주문내역', 'Đơn hàng') },
    { to: '/balance', icon: Wallet, label: t('미수금', 'Công nợ') },
    { to: '/settings', icon: SettingsIcon, label: t('설정', 'Cài đặt') },
  ]
  return (
    <div className="min-h-dvh pb-[calc(4.5rem+env(safe-area-inset-bottom))] sm:pb-0 sm:pl-56">
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-stone-200 bg-white/90 px-4 py-3 backdrop-blur sm:hidden">
        <div className="min-w-0">
          <div className="truncate text-base font-extrabold">{pick(branch)}</div>
        </div>
        <LangToggle />
      </header>

      {/* 데스크톱 사이드바 */}
      <nav className="fixed inset-y-0 left-0 z-30 hidden w-56 flex-col border-r border-stone-200 bg-white p-4 sm:flex">
        <div className="mb-6 px-2">
          <div className="text-xs font-semibold text-orange-600">{t('소스 주문', 'Đặt hàng sốt')}</div>
          <div className="text-lg font-extrabold">{pick(branch)}</div>
        </div>
        {nav.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end}
            className={({ isActive }) => `mb-1 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold ${isActive ? 'bg-orange-50 text-orange-700' : 'text-stone-600 hover:bg-stone-50'}`}>
            <n.icon className="size-5" />{n.label}
            {!!n.badge && <span className="ml-auto rounded-full bg-orange-600 px-2 text-xs text-white">{n.badge}</span>}
          </NavLink>
        ))}
        <div className="mt-auto px-2"><LangToggle /></div>
      </nav>

      <main className="mx-auto max-w-5xl px-4 py-4 sm:px-6 sm:py-6">
        <Routes>
          <Route index element={<Catalog />} />
          <Route path="cart" element={<CartPage />} />
          <Route path="orders" element={<OrdersPage />} />
          <Route path="orders/:id" element={<OrderDetailPage />} />
          <Route path="balance" element={<BalancePage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Routes>
      </main>

      {/* 모바일 하단 탭 */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-stone-200 bg-white pb-[env(safe-area-inset-bottom)] sm:hidden">
        {nav.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end}
            className={({ isActive }) => `relative flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${isActive ? 'text-orange-600' : 'text-stone-500'}`}>
            <n.icon className="size-6" />
            {n.label}
            {!!n.badge && <span className="absolute top-1 left-1/2 ml-2 min-w-5 rounded-full bg-orange-600 px-1 text-center text-[10px] leading-5 text-white">{n.badge}</span>}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
