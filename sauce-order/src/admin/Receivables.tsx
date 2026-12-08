import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, Download } from 'lucide-react'
import { must, useAsync } from '../lib/data'
import { errorText, useLang } from '../lib/i18n'
import { downloadCsv, fmtDate, fmtDateTime, money, todayVN } from '../lib/format'
import { supabase } from '../lib/supabase'
import type { Order } from '../lib/types'
import { Button, Card, Empty, ErrorBox, Modal, Spinner, StatusBadge } from '../components/ui'
import { useAdmin } from './AdminApp'

/** 미수금 관리: 지점별 미결제 합계 → 주문 선택 → 결제 완료 처리 */
export function Receivables() {
  const { t } = useLang()
  const { branchById, version } = useAdmin()
  const [branchId, setBranchId] = useState<string | null>(null)
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const { data, reload } = useAsync(async () => {
    const [unpaid, paid] = await Promise.all([
      supabase.from('orders').select('id, order_no, branch_id, status, total, created_at').is('paid_at', null).neq('status', 'cancelled').order('created_at').then((r) => must(r) as Order[]),
      supabase.from('orders').select('id, order_no, branch_id, total, created_at, paid_at').not('paid_at', 'is', null).neq('source', 'google_form').order('paid_at', { ascending: false }).limit(50).then((r) => must(r) as Order[]),
    ])
    return { unpaid, paid }
  }, [version])

  const summary = useMemo(() => {
    const m = new Map<string, { count: number; sum: number; oldest: string }>()
    for (const o of data?.unpaid ?? []) {
      const s = m.get(o.branch_id) ?? { count: 0, sum: 0, oldest: o.created_at }
      s.count++; s.sum += Number(o.total)
      m.set(o.branch_id, s)
    }
    return [...m.entries()].map(([id, s]) => ({ id, ...s })).sort((a, b) => b.sum - a.sum)
  }, [data])

  if (!data) return <Spinner />
  const grand = summary.reduce((s, x) => s + x.sum, 0)
  const list = branchId ? data.unpaid.filter((o) => o.branch_id === branchId) : []
  const selSum = list.filter((o) => sel.has(o.id)).reduce((s, o) => s + Number(o.total), 0)
  const allSel = list.length > 0 && list.every((o) => sel.has(o.id))

  async function markPaid(ids: string[], paid: boolean) {
    setBusy(true); setErr('')
    const { error } = await supabase.rpc('mark_paid', { p_order_ids: ids, p_paid: paid })
    setBusy(false); setConfirm(false)
    if (error) return setErr(errorText(error, t))
    setSel(new Set()); reload()
  }

  function exportCsv() {
    const rows: (string | number)[][] = [['지점', '주문일', '주문번호', '금액']]
    for (const o of data!.unpaid) rows.push([branchById.get(o.branch_id)?.name_ko ?? '', fmtDate(o.created_at), o.order_no, o.total])
    downloadCsv(`미수금_${todayVN()}.csv`, rows)
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-extrabold">{t('미수금 · 결제 관리', 'Công nợ · Thanh toán')}</h1>
        <Button variant="secondary" onClick={exportCsv} disabled={!data.unpaid.length}><Download className="size-4" />CSV</Button>
      </div>
      <ErrorBox>{err}</ErrorBox>

      <Card className="overflow-hidden">
        <div className="flex items-end justify-between bg-stone-900 px-5 py-4 text-white">
          <div>
            <div className="text-xs text-stone-400">{t('전체 미수금', 'Tổng công nợ')}</div>
            <div className="text-2xl font-extrabold">{money(grand)}</div>
          </div>
          <div className="text-xs text-stone-400">{t(`${data.unpaid.length}건`, `${data.unpaid.length} đơn`)}</div>
        </div>
        {summary.length === 0 ? <Empty>{t('미수금이 없습니다 👍', 'Không có công nợ 👍')}</Empty> : (
          <div className="divide-y divide-stone-100">
            {summary.map((s) => (
              <button key={s.id} onClick={() => { setBranchId(s.id); setSel(new Set()) }}
                className={`flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-stone-50 ${branchId === s.id ? 'bg-orange-50' : ''}`}>
                <div className="flex-1">
                  <div className="font-bold">{branchById.get(s.id)?.name_ko}</div>
                  <div className="text-xs text-stone-400">{t(`${s.count}건 · 가장 오래된 ${fmtDate(s.oldest)}`, `${s.count} đơn · cũ nhất ${fmtDate(s.oldest)}`)}</div>
                </div>
                <b className="text-red-600">{money(s.sum)}</b>
                <ChevronRight className="size-4 text-stone-300" />
              </button>
            ))}
          </div>
        )}
      </Card>

      {branchId && (
        <section>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-bold">{branchById.get(branchId)?.name_ko} {t('미결제 내역', '- chưa thanh toán')}</h2>
            <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={allSel} onChange={() => setSel(allSel ? new Set() : new Set(list.map((o) => o.id)))} />{t('전체 선택', 'Chọn tất cả')}</label>
          </div>
          <Card className="divide-y divide-stone-100">
            {list.map((o) => (
              <label key={o.id} className={`flex cursor-pointer items-center gap-3 px-4 py-3 ${sel.has(o.id) ? 'bg-emerald-50' : ''}`}>
                <input type="checkbox" className="size-5" checked={sel.has(o.id)} onChange={() => setSel((x) => { const n = new Set(x); if (n.has(o.id)) n.delete(o.id); else n.add(o.id); return n })} />
                <div className="flex-1">
                  <div className="font-semibold">{fmtDate(o.created_at)}</div>
                  <div className="flex items-center gap-1.5 text-xs text-stone-400">
                    <Link to={`/admin/orders/${o.id}`} className="underline" onClick={(e) => e.stopPropagation()}>#{o.order_no}</Link>
                    <StatusBadge status={o.status} />
                  </div>
                </div>
                <b>{money(o.total)}</b>
              </label>
            ))}
          </Card>
          <div className="sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] mt-3 flex items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-lg ring-1 ring-stone-200 lg:bottom-4">
            <div>
              <div className="text-xs text-stone-500">{t(`선택 ${sel.size}건`, `Đã chọn ${sel.size}`)}</div>
              <div className="text-xl font-extrabold text-emerald-700">{money(selSum)}</div>
            </div>
            <Button variant="success" disabled={!sel.size} onClick={() => setConfirm(true)}>{t('결제 완료 처리', 'Xác nhận đã thanh toán')}</Button>
          </div>
        </section>
      )}

      {data.paid.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-bold text-stone-500">{t('최근 결제 완료 처리', 'Đã xác nhận gần đây')}</h2>
          <Card className="divide-y divide-stone-100">
            {data.paid.map((o) => (
              <div key={o.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <div className="flex-1">
                  <b>{branchById.get(o.branch_id)?.name_ko}</b> <span className="text-xs text-stone-400">{fmtDate(o.created_at)} #{o.order_no}</span>
                  <div className="text-xs text-emerald-600">{t('처리', 'Xác nhận')} {fmtDateTime(o.paid_at!)}</div>
                </div>
                <span>{money(o.total)}</span>
                <button className="text-xs text-stone-400 underline" onClick={() => window.confirm(t('결제 완료를 취소하고 미수금으로 되돌릴까요?', 'Hoàn tác về công nợ?')) && markPaid([o.id], false)}>{t('되돌리기', 'Hoàn tác')}</button>
              </div>
            ))}
          </Card>
        </section>
      )}

      <Modal open={confirm} onClose={() => setConfirm(false)} title={t('결제 완료 처리', 'Xác nhận thanh toán')}
        footer={<>
          <Button variant="secondary" className="flex-1" onClick={() => setConfirm(false)}>{t('취소', 'Hủy')}</Button>
          <Button variant="success" className="flex-1" loading={busy} onClick={() => markPaid([...sel], true)}>{t('확인', 'Xác nhận')}</Button>
        </>}>
        <p className="text-sm">
          <b>{branchId && branchById.get(branchId)?.name_ko}</b> {t(`주문 ${sel.size}건, 합계`, `${sel.size} đơn, tổng`)} <b className="text-emerald-700">{money(selSum)}</b>{t('을(를) 결제 완료로 처리합니다. 미수금 목록에서 빠집니다.', ' sẽ được xác nhận đã thanh toán và xóa khỏi công nợ.')}
        </p>
      </Modal>
    </div>
  )
}
