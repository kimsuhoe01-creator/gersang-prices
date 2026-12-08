import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ShoppingCart, Trash2 } from 'lucide-react'
import { useCart } from '../lib/cart'
import { errorText, useLang } from '../lib/i18n'
import { money } from '../lib/format'
import { notify } from '../lib/push'
import { supabase } from '../lib/supabase'
import type { Order } from '../lib/types'
import { Button, Card, Empty, ErrorBox, Modal, ProductImage, QtyExplain, QtyStepper, inputCls } from '../components/ui'
import { useShop } from './ShopApp'

export function CartPage() {
  const cart = useCart()
  const shop = useShop()
  const { t, pick, other } = useLang()
  const nav = useNavigate()
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const entries = Object.entries(cart.items)
  const missing = entries.filter(([id]) => !shop.byId.has(id))
  const lines = entries.filter(([id]) => shop.byId.has(id)).map(([id, qty]) => ({ p: shop.byId.get(id)!, qty }))
  const total = cart.total(shop.byId)
  const editing = !!cart.editingOrderId

  async function submit() {
    setBusy(true); setErr('')
    const items = lines.map((l) => ({ product_id: l.p.id, qty: l.qty }))
    const res = editing
      ? await supabase.rpc('update_order', { p_order_id: cart.editingOrderId, p_items: items, p_note: cart.note })
      : await supabase.rpc('place_order', { p_items: items, p_note: cart.note })
    setBusy(false)
    if (res.error) { setErr(errorText(res.error, t)); setConfirm(false); return }
    const order = res.data as Order
    notify({ type: 'new_order', order_id: order.id, kind: editing ? 'edited' : 'created' })
    cart.clear()
    shop.reload()
    nav(`/orders/${order.id}?done=${editing ? 'edited' : 'created'}`, { replace: true })
  }

  if (entries.length === 0) {
    return (
      <Empty>
        <ShoppingCart className="mx-auto mb-3 size-10 text-stone-300" />
        <p className="mb-4">{t('장바구니가 비어 있습니다.', 'Giỏ hàng đang trống.')}</p>
        <Link to="/" className="font-semibold text-orange-600">{t('상품 보러 가기 →', 'Xem sản phẩm →')}</Link>
      </Empty>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-extrabold">
          {editing ? t(`주문 수정 #${cart.editingOrderNo}`, `Sửa đơn #${cart.editingOrderNo}`) : t('장바구니', 'Giỏ hàng')}
        </h1>
        <button className="text-sm text-stone-500 underline" onClick={() => { if (window.confirm(t('장바구니를 비울까요?', 'Xóa toàn bộ giỏ hàng?'))) cart.clear() }}>
          {editing ? t('수정 취소', 'Hủy sửa') : t('전체 삭제', 'Xóa hết')}
        </button>
      </div>

      {missing.length > 0 && (
        <ErrorBox>
          {t(`판매 중지된 상품 ${missing.length}개는 주문에서 제외됩니다.`, `${missing.length} sản phẩm ngừng bán sẽ bị loại khỏi đơn.`)}
          <button className="ml-2 underline" onClick={() => missing.forEach(([id]) => cart.setQty(id, 0))}>{t('정리', 'Xóa')}</button>
        </ErrorBox>
      )}

      <Card className="divide-y divide-stone-100">
        {lines.map(({ p, qty }) => (
          <div key={p.id} className="flex gap-3 p-3">
            <ProductImage url={p.image_url} name={p.name_ko} className="size-14 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="leading-tight font-bold">{pick(p)}</div>
                  <div className="truncate text-xs text-stone-400">{other(p)} · {money(p.price)}/{p.unit}</div>
                </div>
                <button onClick={() => cart.setQty(p.id, 0)} className="p-1 text-stone-300 hover:text-red-500" aria-label="remove"><Trash2 className="size-4" /></button>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <QtyStepper size="sm" value={qty} step={Number(p.qty_step)} onChange={(v) => cart.setQty(p.id, v)} />
                  <QtyExplain unit={p.unit} qty={qty} />
                </div>
                <b>{money(Math.round(p.price * qty))}</b>
              </div>
            </div>
          </div>
        ))}
      </Card>

      <Link to="/" className="block text-center text-sm font-semibold text-orange-600">+ {t('상품 더 담기', 'Thêm sản phẩm')}</Link>

      <Card className="p-4">
        <label className="mb-1 block text-xs font-semibold text-stone-600">{t('요청사항 (선택)', 'Ghi chú (không bắt buộc)')}</label>
        <textarea className={`${inputCls} min-h-20`} value={cart.note} onChange={(e) => cart.setNote(e.target.value)}
          placeholder={t('예: 내일 오전 도착 부탁드립니다', 'VD: Giao sáng mai giúp em')} />
      </Card>

      <ErrorBox>{err}</ErrorBox>

      <div className="sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] z-20 rounded-2xl bg-white p-4 shadow-lg ring-1 ring-stone-200 sm:bottom-4">
        <div className="mb-3 flex items-end justify-between">
          <span className="text-sm text-stone-500">{t(`총 ${lines.length}개 품목`, `Tổng ${lines.length} sản phẩm`)}</span>
          <span className="text-2xl font-extrabold text-orange-600">{money(total)}</span>
        </div>
        <Button className="w-full py-3.5 text-base" disabled={lines.length === 0} onClick={() => setConfirm(true)}>
          {editing ? t('수정 완료', 'Lưu thay đổi') : t('주문하기', 'Đặt hàng')}
        </Button>
      </div>

      <Modal open={confirm} onClose={() => setConfirm(false)} title={editing ? t('주문을 수정할까요?', 'Lưu thay đổi đơn hàng?') : t('주문할까요?', 'Xác nhận đặt hàng?')}
        footer={<>
          <Button variant="secondary" className="flex-1" onClick={() => setConfirm(false)}>{t('취소', 'Hủy')}</Button>
          <Button className="flex-1" loading={busy} onClick={submit}>{editing ? t('수정 완료', 'Lưu') : t('주문 확정', 'Đặt hàng')}</Button>
        </>}>
        <ul className="space-y-1 text-sm">
          {lines.map(({ p, qty }) => (
            <li key={p.id} className="flex justify-between gap-2">
              <span className="truncate">{pick(p)} <span className="text-stone-400">× {qty}</span></span>
              <span className="whitespace-nowrap">{money(Math.round(p.price * qty))}</span>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex justify-between border-t border-stone-200 pt-3 font-extrabold">
          <span>{t('합계', 'Tổng cộng')}</span><span className="text-orange-600">{money(total)}</span>
        </div>
      </Modal>
    </div>
  )
}
