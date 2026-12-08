import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Pencil, Printer, RotateCcw, XCircle } from 'lucide-react'
import { useCart } from '../lib/cart'
import { ORDER_SELECT, must, useAsync } from '../lib/data'
import { errorText, useLang } from '../lib/i18n'
import { notify } from '../lib/push'
import { supabase } from '../lib/supabase'
import type { Order } from '../lib/types'
import { Invoice } from '../components/Invoice'
import { Button, ErrorBox, Spinner } from '../components/ui'
import { useShop } from './ShopApp'

export function OrderDetailPage() {
  const { id } = useParams()
  const [sp] = useSearchParams()
  const nav = useNavigate()
  const { t } = useLang()
  const cart = useCart()
  const shop = useShop()
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const { data: order, loading, reload } = useAsync(async () =>
    must(await supabase.from('orders').select(ORDER_SELECT).eq('id', id!).single()) as Order, [id])

  if (loading && !order) return <Spinner />
  if (!order) return <ErrorBox>{t('주문을 찾을 수 없습니다.', 'Không tìm thấy đơn hàng.')}</ErrorBox>

  const items = order.order_items ?? []
  const editable = order.status === 'submitted' && order.source !== 'google_form'
  const done = sp.get('done')

  function toCart(editing: boolean) {
    const map: Record<string, number> = {}
    let skipped = 0
    for (const it of items) {
      if (it.product_id && shop.byId.has(it.product_id)) map[it.product_id] = Number(it.qty)
      else skipped++
    }
    if (editing) {
      if (cart.count && !cart.editingOrderId && !window.confirm(t('장바구니에 담긴 상품은 비워집니다. 계속할까요?', 'Giỏ hàng hiện tại sẽ bị xóa. Tiếp tục?'))) return
      cart.load(map, { note: order!.note ?? '', editingOrderId: order!.id, editingOrderNo: order!.order_no })
    } else {
      cart.load(map, { merge: true })
    }
    if (skipped) window.alert(t(`판매 중지된 상품 ${skipped}개는 제외했습니다.`, `Đã bỏ ${skipped} sản phẩm ngừng bán.`))
    nav('/cart')
  }

  async function cancel() {
    if (!window.confirm(t('이 주문을 취소할까요?', 'Hủy đơn hàng này?'))) return
    setBusy(true); setErr('')
    const { error } = await supabase.rpc('cancel_order', { p_order_id: order!.id })
    setBusy(false)
    if (error) return setErr(errorText(error, t))
    notify({ type: 'new_order', order_id: order!.id, kind: 'cancelled' })
    reload()
  }

  return (
    <div className="space-y-3">
      <div className="no-print flex items-center gap-2">
        <Link to="/orders" className="-ml-2 rounded-full p-2 hover:bg-stone-200"><ArrowLeft className="size-5" /></Link>
        <h1 className="text-xl font-extrabold">{t('주문 상세', 'Chi tiết đơn')}</h1>
      </div>

      {done && (
        <div className="no-print flex items-center gap-3 rounded-2xl bg-emerald-50 px-4 py-4 text-emerald-800">
          <CheckCircle2 className="size-7 shrink-0" />
          <div>
            <div className="font-bold">{done === 'edited' ? t('주문이 수정되었습니다', 'Đã cập nhật đơn hàng') : t('주문이 접수되었습니다', 'Đã gửi đơn hàng')}</div>
            <div className="text-sm">{t('본사에서 확인하기 전까지 수정·취소할 수 있습니다.', 'Có thể sửa/hủy trước khi trụ sở xác nhận.')}</div>
          </div>
        </div>
      )}

      <Invoice order={order} settings={shop.settings} />
      <ErrorBox>{err}</ErrorBox>

      <div className="no-print grid grid-cols-2 gap-2 sm:flex">
        {editable && <Button variant="secondary" onClick={() => toCart(true)}><Pencil className="size-4" />{t('주문 수정', 'Sửa đơn')}</Button>}
        {editable && <Button variant="danger" loading={busy} onClick={cancel}><XCircle className="size-4" />{t('주문 취소', 'Hủy đơn')}</Button>}
        <Button variant="secondary" onClick={() => toCart(false)}><RotateCcw className="size-4" />{t('같은 상품 다시 주문', 'Đặt lại đơn này')}</Button>
        <Button variant="secondary" onClick={() => window.print()}><Printer className="size-4" />{t('인쇄 / PDF', 'In / PDF')}</Button>
      </div>
      {!editable && order.status !== 'cancelled' && order.source !== 'google_form' && (
        <p className="no-print text-center text-xs text-stone-400">{t('본사 확인 후에는 수정·취소가 필요하면 본사에 연락해주세요.', 'Sau khi trụ sở xác nhận, nếu cần sửa/hủy vui lòng liên hệ trụ sở.')}</p>
      )}
    </div>
  )
}
