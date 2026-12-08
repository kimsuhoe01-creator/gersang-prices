import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Heart, History, Megaphone, Pencil, Search, ShoppingCart, Star, X } from 'lucide-react'
import { useCart } from '../lib/cart'
import { useLang } from '../lib/i18n'
import { fmtDate, money, qtyStr } from '../lib/format'
import { supabase } from '../lib/supabase'
import type { FrequentItem, OrderItem, Product } from '../lib/types'
import { Button, Empty, ProductImage, QtyExplain, QtyStepper, inputCls } from '../components/ui'
import { useShop } from './ShopApp'

type Tab = 'frequent' | 'favorites' | 'all' | `cat:${number}`

export function Catalog() {
  const shop = useShop()
  const cart = useCart()
  const { t, pick } = useLang()
  const [tab, setTab] = useState<Tab>(shop.frequent.length ? 'frequent' : 'all')
  const [q, setQ] = useState('')
  const [reorderMsg, setReorderMsg] = useState('')
  const [reordering, setReordering] = useState(false)

  const freqMap = useMemo(() => new Map(shop.frequent.map((f) => [f.product_id, f])), [shop.frequent])

  const list = useMemo(() => {
    const query = q.trim().toLowerCase()
    if (query) {
      return shop.products.filter((p) =>
        `${p.name_ko} ${p.name_vi} ${p.unit}`.toLowerCase().includes(query))
    }
    if (tab === 'frequent') return shop.frequent.map((f) => shop.byId.get(f.product_id)).filter((p): p is Product => !!p).slice(0, 12)
    if (tab === 'favorites') return shop.products.filter((p) => shop.favorites.has(p.id))
    if (tab === 'all') return shop.products
    const cid = Number(tab.slice(4))
    return shop.products.filter((p) => p.category_id === cid)
  }, [q, tab, shop])

  async function reorderLast() {
    setReordering(true); setReorderMsg('')
    const { data } = await supabase.from('orders').select('order_no, created_at, order_items(product_id, qty)')
      .neq('status', 'cancelled').order('created_at', { ascending: false }).limit(1).maybeSingle()
    setReordering(false)
    if (!data) return setReorderMsg(t('이전 주문이 없습니다.', 'Chưa có đơn trước.'))
    const items: Record<string, number> = {}
    let skipped = 0
    for (const it of (data.order_items ?? []) as Pick<OrderItem, 'product_id' | 'qty'>[]) {
      if (it.product_id && shop.byId.has(it.product_id)) items[it.product_id] = Number(it.qty)
      else skipped++
    }
    cart.load(items, { merge: true })
    setReorderMsg(t(
      `${fmtDate(data.created_at)} 주문(#${data.order_no})을 장바구니에 담았습니다.${skipped ? ` (판매중지 ${skipped}개 제외)` : ''}`,
      `Đã thêm đơn ${fmtDate(data.created_at)} (#${data.order_no}) vào giỏ.${skipped ? ` (bỏ ${skipped} SP ngừng bán)` : ''}`,
    ))
  }

  const tabs: { id: Tab; label: string; icon?: typeof Star }[] = [
    ...(shop.frequent.length ? [{ id: 'frequent' as Tab, label: t('자주 주문', 'Hay đặt'), icon: Star }] : []),
    { id: 'favorites', label: t('즐겨찾기', 'Yêu thích'), icon: Heart },
    { id: 'all', label: t('전체', 'Tất cả') },
    ...shop.categories.map((c) => ({ id: `cat:${c.id}` as Tab, label: pick(c) })),
  ]
  const cartTotal = cart.total(shop.byId)

  return (
    <div className="space-y-3">
      {shop.notices.map((n) => (
        <div key={n.id} className="flex gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <Megaphone className="mt-0.5 size-4 shrink-0" />
          <div className="whitespace-pre-line">{pick(n, 'body')}</div>
        </div>
      ))}

      {cart.editingOrderId && (
        <div className="flex items-center gap-2 rounded-2xl bg-sky-50 px-4 py-3 text-sm text-sky-900">
          <Pencil className="size-4 shrink-0" />
          <span className="flex-1">{t(`주문 #${cart.editingOrderNo} 수정 중입니다`, `Đang sửa đơn #${cart.editingOrderNo}`)}</span>
          <button className="font-semibold underline" onClick={cart.clear}>{t('수정 취소', 'Hủy sửa')}</button>
        </div>
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-stone-400" />
        <input className={`${inputCls} pl-9`} placeholder={t('상품 검색 (한국어 / Tiếng Việt)', 'Tìm sản phẩm (Tiếng Việt / 한국어)')} value={q} onChange={(e) => setQ(e.target.value)} />
        {q && <button className="absolute top-1/2 right-3 -translate-y-1/2 text-stone-400" onClick={() => setQ('')}><X className="size-4" /></button>}
      </div>

      {!q && (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
          {tabs.map((tb) => (
            <button key={tb.id} onClick={() => setTab(tb.id)}
              className={`flex shrink-0 items-center gap-1 rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${tab === tb.id ? 'bg-stone-900 text-white' : 'bg-white text-stone-600 ring-1 ring-stone-200'}`}>
              {tb.icon && <tb.icon className="size-3.5" />}{tb.label}
            </button>
          ))}
        </div>
      )}

      {!q && tab === 'frequent' && (
        <div className="rounded-2xl bg-white p-3 ring-1 ring-stone-200">
          <Button variant="secondary" className="w-full" onClick={reorderLast} loading={reordering}>
            <History className="size-4" />{t('지난 주문 그대로 다시 담기', 'Đặt lại y như đơn trước')}
          </Button>
          {reorderMsg && <p className="mt-2 text-center text-xs text-emerald-700">{reorderMsg}</p>}
        </div>
      )}

      {list.length === 0 ? (
        <Empty>{tab === 'favorites' && !q ? t('♥ 를 눌러 자주 쓰는 상품을 즐겨찾기에 추가하세요.', 'Nhấn ♥ để thêm sản phẩm yêu thích.') : t('상품이 없습니다.', 'Không có sản phẩm.')}</Empty>
      ) : (
        <div className="grid gap-2 lg:grid-cols-2">
          {list.map((p) => <ProductRow key={p.id} p={p} freq={freqMap.get(p.id)} />)}
        </div>
      )}

      {cart.count > 0 && (
        <Link to="/cart"
          className="sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] z-20 flex items-center justify-between rounded-2xl bg-orange-600 px-5 py-3.5 text-white shadow-lg shadow-orange-600/30 sm:bottom-4">
          <span className="flex items-center gap-2 font-semibold"><ShoppingCart className="size-5" />{t(`${cart.count}개 품목`, `${cart.count} sản phẩm`)}</span>
          <span className="font-extrabold">{money(cartTotal)} →</span>
        </Link>
      )}
    </div>
  )
}

function ProductRow({ p, freq }: { p: Product; freq?: FrequentItem }) {
  const { t, pick, other, lang } = useLang()
  const cart = useCart()
  const shop = useShop()
  const qty = cart.items[p.id] ?? 0
  const fav = shop.favorites.has(p.id)
  const step = Number(p.qty_step)
  const desc = pick(p, 'description')

  return (
    <div className={`flex gap-3 rounded-2xl bg-white p-3 ring-1 transition ${qty ? 'ring-2 ring-orange-400' : 'ring-stone-200'}`}>
      <ProductImage url={p.image_url} name={p.name_ko} className="size-20 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-1">
          <div className="min-w-0 flex-1">
            <div className="leading-tight font-bold">{pick(p)}</div>
            <div className="truncate text-xs text-stone-400">{other(p)}</div>
          </div>
          <button onClick={() => shop.toggleFavorite(p.id)} className="-m-1 p-1" aria-label="favorite">
            <Heart className={`size-5 ${fav ? 'fill-rose-500 text-rose-500' : 'text-stone-300'}`} />
          </button>
        </div>
        <div className="mt-1 text-sm">
          <b className="text-orange-600">{money(p.price)}</b>
          <span className="text-stone-500"> / {p.unit}</span>
        </div>
        {desc && <div className="text-xs text-stone-500">{desc}</div>}
        {freq && (
          <div className="mt-0.5 text-[11px] text-stone-400">
            {lang === 'ko'
              ? `최근 6개월 ${freq.order_count}회 · 지난번 ${qtyStr(freq.last_qty)}개`
              : `6 tháng: ${freq.order_count} lần · lần trước ${qtyStr(freq.last_qty)}`}
          </div>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {qty > 0 ? (
            <>
              <QtyStepper size="sm" value={qty} step={step} onChange={(v) => cart.setQty(p.id, v)} />
              <QtyExplain unit={p.unit} qty={qty} />
            </>
          ) : (
            <Button variant="secondary" className="px-3 py-1.5" onClick={() => cart.setQty(p.id, freq?.last_qty ? Number(freq.last_qty) : step)}>
              <ShoppingCart className="size-4" />{t('담기', 'Thêm')}{freq?.last_qty ? ` ${qtyStr(freq.last_qty)}` : ''}
            </Button>
          )}
          {p.quick_qty?.map((n) => (
            <button key={n} onClick={() => cart.add(p.id, n)}
              className="rounded-lg bg-stone-100 px-2 py-1 text-xs font-semibold text-stone-600 active:bg-stone-200">+{n}</button>
          ))}
        </div>
      </div>
    </div>
  )
}
