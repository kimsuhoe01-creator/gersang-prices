import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Download, Plus } from 'lucide-react'
import { ORDER_SELECT, must, useAsync } from '../lib/data'
import { STATUS_LABEL, errorText, useLang } from '../lib/i18n'
import { addDays, downloadCsv, fmtDate, fmtDateTime, money, todayVN, vnDayStart } from '../lib/format'
import { notify } from '../lib/push'
import { supabase } from '../lib/supabase'
import type { Order, OrderStatus } from '../lib/types'
import { Button, Card, Empty, ErrorBox, PaidBadge, Spinner, StatusBadge, inputCls } from '../components/ui'
import { useAdmin } from './AdminApp'

const STATUSES: OrderStatus[] = ['submitted', 'confirmed', 'shipped', 'completed', 'cancelled']

export function OrdersAdmin() {
  const { t } = useLang()
  const { branches, branchById, version } = useAdmin()
  const [sp, setSp] = useSearchParams()
  const status = sp.get('status') ?? ''
  const branch = sp.get('branch') ?? ''
  const from = sp.get('from') ?? addDays(todayVN(), -30)
  const to = sp.get('to') ?? todayVN()
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); setSp(n, { replace: true }) }
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const { data, loading, reload } = useAsync(async () => {
    let q = supabase.from('orders').select(ORDER_SELECT)
      .gte('created_at', vnDayStart(from)).lt('created_at', vnDayStart(addDays(to, 1)))
      .order('created_at', { ascending: false }).limit(1000)
    if (status) q = q.eq('status', status)
    if (branch) q = q.eq('branch_id', branch)
    return must(await q) as Order[]
  }, [status, branch, from, to, version])

  const orders = data ?? []
  const allSel = orders.length > 0 && orders.every((o) => sel.has(o.id))
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })

  async function bulk(next: OrderStatus) {
    const ids = [...sel]
    if (!ids.length) return
    if (!window.confirm(t(`${ids.length}건을 "${STATUS_LABEL[next][0]}"(으)로 변경할까요?`, `Đổi ${ids.length} đơn sang "${STATUS_LABEL[next][1]}"?`))) return
    setBusy(true); setErr('')
    const { error } = await supabase.rpc('set_order_status', { p_order_ids: ids, p_status: next })
    setBusy(false)
    if (error) return setErr(errorText(error, t))
    ids.forEach((id) => notify({ type: 'status', order_id: id }))
    setSel(new Set()); reload()
  }

  function exportCsv() {
    const rows: (string | number)[][] = [['주문일시', '주문번호', '지점', '상태', '결제', '품목', '단위', '단가', '수량', '금액', '주문합계', '요청사항']]
    for (const o of orders) {
      for (const it of o.order_items ?? []) {
        rows.push([fmtDateTime(o.created_at), o.order_no, branchById.get(o.branch_id)?.name_ko ?? '', STATUS_LABEL[o.status][0],
          o.paid_at ? `결제완료 ${fmtDate(o.paid_at)}` : '미결제', it.name_ko, it.unit, it.unit_price, Number(it.qty), it.line_total, o.total, o.note ?? ''])
      }
    }
    downloadCsv(`주문내역_${from}_${to}.csv`, rows)
  }

  const total = orders.filter((o) => o.status !== 'cancelled').reduce((s, o) => s + Number(o.total), 0)

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-extrabold">{t('주문 관리', 'Quản lý đơn hàng')}</h1>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={exportCsv} disabled={!orders.length}><Download className="size-4" />{t('엑셀(CSV)', 'Excel (CSV)')}</Button>
          <Link to="/admin/orders/new"><Button><Plus className="size-4" />{t('대리 주문', 'Tạo đơn')}</Button></Link>
        </div>
      </div>

      <Card className="grid grid-cols-2 gap-2 p-3 lg:grid-cols-4">
        <select className={inputCls} value={status} onChange={(e) => set('status', e.target.value)}>
          <option value="">{t('전체 상태', 'Tất cả trạng thái')}</option>
          {STATUSES.map((s) => <option key={s} value={s}>{t(STATUS_LABEL[s][0], STATUS_LABEL[s][1])}</option>)}
        </select>
        <select className={inputCls} value={branch} onChange={(e) => set('branch', e.target.value)}>
          <option value="">{t('전체 지점', 'Tất cả chi nhánh')}</option>
          {branches.map((b) => <option key={b.id} value={b.id}>{b.name_ko}</option>)}
        </select>
        <input type="date" className={inputCls} value={from} onChange={(e) => set('from', e.target.value)} />
        <input type="date" className={inputCls} value={to} onChange={(e) => set('to', e.target.value)} />
      </Card>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-stone-500">{t(`${orders.length}건 · 합계(취소 제외)`, `${orders.length} đơn · Tổng (trừ hủy)`)} <b className="text-stone-900">{money(total)}</b></span>
        {sel.size > 0 && (
          <div className="ml-auto flex flex-wrap gap-1.5">
            <span className="self-center font-semibold">{t(`${sel.size}건 선택`, `Chọn ${sel.size}`)} →</span>
            {(['confirmed', 'shipped', 'completed'] as OrderStatus[]).map((s) => (
              <Button key={s} variant="secondary" className="px-3 py-1.5" loading={busy} onClick={() => bulk(s)}>{t(STATUS_LABEL[s][0], STATUS_LABEL[s][1])}</Button>
            ))}
          </div>
        )}
      </div>
      <ErrorBox>{err}</ErrorBox>

      {loading && !data ? <Spinner /> : orders.length === 0 ? <Card><Empty>{t('조건에 맞는 주문이 없습니다', 'Không có đơn phù hợp')}</Empty></Card> : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-left text-xs text-stone-500">
              <tr>
                <th className="w-10 px-3 py-2"><input type="checkbox" checked={allSel} onChange={() => setSel(allSel ? new Set() : new Set(orders.map((o) => o.id)))} /></th>
                <th className="px-2 py-2">{t('일시', 'Thời gian')}</th>
                <th className="px-2 py-2">{t('지점', 'Chi nhánh')}</th>
                <th className="hidden px-2 py-2 md:table-cell">{t('품목', 'Sản phẩm')}</th>
                <th className="px-2 py-2 text-right">{t('금액', 'Số tiền')}</th>
                <th className="px-2 py-2">{t('상태', 'Trạng thái')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {orders.map((o) => (
                <tr key={o.id} className={`hover:bg-stone-50 ${sel.has(o.id) ? 'bg-orange-50/60' : ''}`}>
                  <td className="px-3 py-2.5"><input type="checkbox" checked={sel.has(o.id)} onChange={() => toggle(o.id)} /></td>
                  <td className="px-2 py-2.5 whitespace-nowrap">
                    <Link to={`/admin/orders/${o.id}`} className="block">
                      <div className="text-xs text-stone-500">{fmtDateTime(o.created_at)}</div>
                      <div className="font-mono text-xs text-stone-400">#{o.order_no}</div>
                    </Link>
                  </td>
                  <td className="px-2 py-2.5 font-semibold whitespace-nowrap"><Link to={`/admin/orders/${o.id}`}>{branchById.get(o.branch_id)?.name_ko}</Link></td>
                  <td className="hidden max-w-xs truncate px-2 py-2.5 text-xs text-stone-500 md:table-cell">{(o.order_items ?? []).map((i) => `${i.name_ko}×${Number(i.qty)}`).join(', ')}</td>
                  <td className="px-2 py-2.5 text-right font-bold whitespace-nowrap">{money(o.total)}</td>
                  <td className="px-2 py-2.5"><div className="flex flex-wrap gap-1"><StatusBadge status={o.status} /><PaidBadge paid={!!o.paid_at} cancelled={o.status === 'cancelled'} /></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  )
}
