import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Trash2 } from 'lucide-react'
import { errorText, useLang } from '../lib/i18n'
import { money } from '../lib/format'
import { notify } from '../lib/push'
import { supabase } from '../lib/supabase'
import type { Order } from '../lib/types'
import { Button, Card, ErrorBox, Field, QtyExplain, QtyStepper, inputCls } from '../components/ui'
import { useAdmin } from './AdminApp'

/** 관리자 주문 편집기: 대리 주문 입력(order 없음) 또는 기존 주문 품목 수정 */
export function OrderEditor({ order, onDone }: { order?: Order; onDone?: () => void }) {
  const { t } = useLang()
  const nav = useNavigate()
  const { branches, products, productById, categories } = useAdmin()
  const [branchId, setBranchId] = useState(order?.branch_id ?? '')
  const [rows, setRows] = useState<{ product_id: string; qty: number }[]>(
    () => (order?.order_items ?? []).filter((i) => i.product_id).map((i) => ({ product_id: i.product_id!, qty: Number(i.qty) })))
  const [note, setNote] = useState(order?.note ?? '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const used = new Set(rows.map((r) => r.product_id))
  const total = useMemo(() => rows.reduce((s, r) => s + Math.round((productById.get(r.product_id)?.price ?? 0) * r.qty), 0), [rows, productById])
  const lost = (order?.order_items ?? []).filter((i) => !i.product_id)

  async function save() {
    setBusy(true); setErr('')
    const items = rows.filter((r) => r.qty > 0)
    const res = order
      ? await supabase.rpc('update_order', { p_order_id: order.id, p_items: items, p_note: note })
      : await supabase.rpc('place_order', { p_items: items, p_note: note, p_branch_id: branchId })
    setBusy(false)
    if (res.error) return setErr(errorText(res.error, t))
    const saved = res.data as Order
    if (order) { notify({ type: 'status', order_id: saved.id }); onDone?.() }
    else nav(`/admin/orders/${saved.id}`, { replace: true })
  }

  return (
    <div className="space-y-3">
      {!order && <h1 className="text-xl font-extrabold">{t('대리 주문 입력', 'Tạo đơn thay chi nhánh')}</h1>}
      {!order && (
        <Card className="p-4">
          <Field label={t('지점', 'Chi nhánh')} hint={t('전화·메신저로 받은 주문을 대신 입력합니다.', 'Nhập đơn nhận qua điện thoại / tin nhắn.')}>
            <select className={inputCls} value={branchId} onChange={(e) => setBranchId(e.target.value)}>
              <option value="">{t('선택', 'Chọn')}</option>
              {branches.filter((b) => b.active).map((b) => <option key={b.id} value={b.id}>{b.name_ko}</option>)}
            </select>
          </Field>
        </Card>
      )}
      {lost.length > 0 && <ErrorBox>{t(`삭제된 상품 ${lost.length}개는 저장 시 빠집니다: `, `${lost.length} SP đã xóa sẽ bị bỏ: `)}{lost.map((l) => l.name_ko).join(', ')}</ErrorBox>}

      <Card className="divide-y divide-stone-100">
        {rows.map((r, i) => {
          const p = productById.get(r.product_id)!
          return (
            <div key={r.product_id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-40 flex-1">
                <div className="font-semibold">{p.name_ko} {!p.active && <span className="text-xs text-red-500">({t('판매중지', 'Ngừng bán')})</span>}</div>
                <div className="text-xs text-stone-400">{p.name_vi} · {money(p.price)}/{p.unit}</div>
              </div>
              <QtyStepper size="sm" value={r.qty} step={Number(p.qty_step)} onChange={(v) => setRows(rows.map((x, j) => j === i ? { ...x, qty: v } : x))} />
              <QtyExplain unit={p.unit} qty={r.qty} />
              <b className="w-28 text-right">{money(Math.round(p.price * r.qty))}</b>
              <button onClick={() => setRows(rows.filter((_, j) => j !== i))} className="text-stone-300 hover:text-red-500"><Trash2 className="size-4" /></button>
            </div>
          )
        })}
        <div className="px-4 py-3">
          <select className={inputCls} value="" onChange={(e) => {
            const p = productById.get(e.target.value)
            if (p) setRows([...rows, { product_id: p.id, qty: Number(p.qty_step) }])
          }}>
            <option value="">+ {t('상품 추가', 'Thêm sản phẩm')}</option>
            {categories.map((c) => (
              <optgroup key={c.id} label={c.name_ko}>
                {products.filter((p) => p.category_id === c.id && !used.has(p.id)).map((p) => (
                  <option key={p.id} value={p.id}>{p.name_ko} · {p.unit} · {money(p.price)}{p.active ? '' : ' (판매중지)'}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
      </Card>

      <Card className="p-4">
        <Field label={t('요청사항', 'Ghi chú')}><textarea className={`${inputCls} min-h-16`} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </Card>
      <ErrorBox>{err}</ErrorBox>
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-2xl font-extrabold text-orange-600">{money(total)}</div>
          {order && <div className="text-xs text-stone-400">{t('저장하면 현재 단가로 다시 계산됩니다', 'Khi lưu sẽ tính lại theo đơn giá hiện tại')}</div>}
        </div>
        <div className="flex gap-2">
          {onDone && <Button variant="secondary" onClick={onDone}>{t('취소', 'Hủy')}</Button>}
          <Button loading={busy} disabled={!rows.length || (!order && !branchId)} onClick={save}>{order ? t('수정 저장', 'Lưu') : t('주문 등록', 'Tạo đơn')}</Button>
        </div>
      </div>
    </div>
  )
}
