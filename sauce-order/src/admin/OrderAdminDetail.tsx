import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Check, Pencil, Printer, Undo2, XCircle } from 'lucide-react'
import { ORDER_SELECT, must, useAsync } from '../lib/data'
import { STATUS_LABEL, errorText, useLang } from '../lib/i18n'
import { fmtDateTime, money } from '../lib/format'
import { notify } from '../lib/push'
import { supabase } from '../lib/supabase'
import type { Order, OrderStatus } from '../lib/types'
import { Invoice } from '../components/Invoice'
import { Button, Card, ErrorBox, Spinner, inputCls } from '../components/ui'
import { useAdmin } from './AdminApp'
import { OrderEditor } from './OrderEditor'

const FLOW: OrderStatus[] = ['submitted', 'confirmed', 'shipped', 'completed']
const ACTION: Record<string, string> = { created: '주문 등록', edited: '품목 수정', cancelled: '취소', status: '상태 변경', paid: '결제 완료', unpaid: '결제 취소' }

export function OrderAdminDetail() {
  const { id } = useParams()
  const { t } = useLang()
  const { settings, version } = useAdmin()
  const [editing, setEditing] = useState(false)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState('')
  const { data, reload } = useAsync(async () => {
    const [order, logs] = await Promise.all([
      supabase.from('orders').select(ORDER_SELECT).eq('id', id!).single().then((r) => must(r) as Order),
      supabase.from('order_logs').select('*').eq('order_id', id!).order('created_at').then((r) => must(r) as { id: number; action: string; detail: Record<string, unknown> | null; created_at: string }[]),
    ])
    return { order, logs }
  }, [id, version])
  const [memo, setMemo] = useState('')
  useEffect(() => { setMemo(data?.order.admin_note ?? '') }, [data?.order.admin_note])

  if (!data) return <Spinner />
  const { order, logs } = data

  async function run(key: string, fn: () => PromiseLike<{ error: unknown }>, after?: () => void) {
    setBusy(key); setErr('')
    const { error } = await fn()
    setBusy('')
    if (error) return setErr(errorText(error, t))
    after?.()
    reload()
  }
  const setStatus = (s: OrderStatus) => run(s, () => supabase.rpc('set_order_status', { p_order_ids: [order.id], p_status: s }), () => notify({ type: 'status', order_id: order.id }))
  const setPaid = (paid: boolean) => {
    if (!window.confirm(paid ? t(`${money(order.total)} 결제 완료로 처리할까요?`, `Xác nhận đã thanh toán ${money(order.total)}?`) : t('결제 완료를 취소할까요?', 'Hủy xác nhận thanh toán?'))) return
    run('paid', () => supabase.rpc('mark_paid', { p_order_ids: [order.id], p_paid: paid }))
  }

  return (
    <div className="space-y-3">
      <div className="no-print flex items-center gap-2">
        <Link to="/admin/orders" className="-ml-2 rounded-full p-2 hover:bg-stone-200"><ArrowLeft className="size-5" /></Link>
        <h1 className="flex-1 text-xl font-extrabold">{t('주문 상세', 'Chi tiết đơn')}</h1>
        <Button variant="secondary" onClick={() => window.print()}><Printer className="size-4" />{t('인쇄', 'In')}</Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-3">
          {editing
            ? <OrderEditor order={order} onDone={() => { setEditing(false); reload() }} />
            : <Invoice order={order} settings={settings} />}
        </div>

        <div className="no-print space-y-3">
          <ErrorBox>{err}</ErrorBox>
          {order.status !== 'cancelled' && (
            <Card className="p-4">
              <div className="mb-2 text-xs font-bold text-stone-500">{t('진행 상태', 'Trạng thái')}</div>
              <div className="grid grid-cols-2 gap-1.5">
                {FLOW.map((s) => (
                  <Button key={s} variant={order.status === s ? 'primary' : 'secondary'} className="px-2 py-2 text-xs" loading={busy === s}
                    onClick={() => order.status !== s && setStatus(s)}>
                    {order.status === s && <Check className="size-3.5" />}{t(STATUS_LABEL[s][0], STATUS_LABEL[s][1])}
                  </Button>
                ))}
              </div>
            </Card>
          )}

          <Card className="p-4">
            <div className="mb-2 text-xs font-bold text-stone-500">{t('결제', 'Thanh toán')}</div>
            {order.paid_at ? (
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-emerald-700">✓ {fmtDateTime(order.paid_at)}</span>
                <Button variant="ghost" className="px-2 py-1 text-xs" loading={busy === 'paid'} onClick={() => setPaid(false)}><Undo2 className="size-3.5" />{t('취소', 'Hoàn tác')}</Button>
              </div>
            ) : order.status !== 'cancelled' ? (
              <Button variant="success" className="w-full" loading={busy === 'paid'} onClick={() => setPaid(true)}>{t(`결제 완료 처리 (${money(order.total)})`, `Xác nhận đã TT (${money(order.total)})`)}</Button>
            ) : <span className="text-sm text-stone-400">-</span>}
          </Card>

          <Card className="space-y-2 p-4">
            <div className="text-xs font-bold text-stone-500">{t('관리자 메모 (가맹점에 보이지 않음)', 'Ghi chú nội bộ (chi nhánh không thấy)')}</div>
            <textarea className={`${inputCls} min-h-16`} value={memo} onChange={(e) => setMemo(e.target.value)} />
            {memo !== (order.admin_note ?? '') && (
              <Button variant="secondary" className="w-full" loading={busy === 'memo'} onClick={() => run('memo', () => supabase.from('orders').update({ admin_note: memo || null }).eq('id', order.id))}>{t('메모 저장', 'Lưu ghi chú')}</Button>
            )}
          </Card>

          {order.status !== 'cancelled' && !editing && (
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => setEditing(true)}><Pencil className="size-4" />{t('품목 수정', 'Sửa SP')}</Button>
              <Button variant="danger" loading={busy === 'cancel'} disabled={!!order.paid_at}
                onClick={() => window.confirm(t('주문을 취소할까요?', 'Hủy đơn này?')) && run('cancel', () => supabase.rpc('cancel_order', { p_order_id: order.id }), () => notify({ type: 'status', order_id: order.id }))}>
                <XCircle className="size-4" />{t('주문 취소', 'Hủy đơn')}
              </Button>
            </div>
          )}

          <Card className="p-4">
            <div className="mb-2 text-xs font-bold text-stone-500">{t('이력', 'Lịch sử')}</div>
            <ul className="space-y-1 text-xs text-stone-600">
              {logs.map((l) => (
                <li key={l.id} className="flex justify-between gap-2">
                  <span>{ACTION[l.action] ?? l.action}{l.action === 'status' && l.detail?.status ? ` → ${STATUS_LABEL[l.detail.status as string]?.[0]}` : ''}{l.action === 'edited' && l.detail ? ` (${money(Number(l.detail.old_total))} → ${money(Number(l.detail.total))})` : ''}</span>
                  <span className="text-stone-400 whitespace-nowrap">{fmtDateTime(l.created_at)}</span>
                </li>
              ))}
              {order.source === 'google_form' && <li className="text-stone-400">{t('구글폼에서 이관된 주문 (현재 단가 기준 금액)', 'Đơn chuyển từ Google Form')}</li>}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  )
}
