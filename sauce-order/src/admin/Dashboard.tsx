import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { must, useAsync } from '../lib/data'
import { useLang } from '../lib/i18n'
import { fmtDateTime, money, todayVN, vnDayStart } from '../lib/format'
import { supabase } from '../lib/supabase'
import type { Order } from '../lib/types'
import { Button, Card, Empty, PaidBadge, Spinner, StatusBadge } from '../components/ui'
import { useAdmin } from './AdminApp'

export function Dashboard() {
  const { t } = useLang()
  const { version, branchById } = useAdmin()
  const { data } = useAsync(async () => {
    const monthStart = vnDayStart(todayVN().slice(0, 8) + '01')
    const [pending, month, unpaid, recent] = await Promise.all([
      supabase.from('orders').select('*, order_items(name_ko, qty)').eq('status', 'submitted').order('created_at').then((r) => must(r) as Order[]),
      supabase.from('orders').select('total').neq('status', 'cancelled').gte('created_at', monthStart).then((r) => must(r) as { total: number }[]),
      supabase.from('orders').select('total').is('paid_at', null).neq('status', 'cancelled').then((r) => must(r) as { total: number }[]),
      supabase.from('orders').select('*').order('created_at', { ascending: false }).limit(10).then((r) => must(r) as Order[]),
    ])
    return { pending, month, unpaid, recent }
  }, [version])
  if (!data) return <Spinner />
  const sum = (a: { total: number }[]) => a.reduce((s, o) => s + Number(o.total), 0)
  const bn = (id: string) => branchById.get(id)?.name_ko ?? '-'

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-extrabold">{t('대시보드', 'Tổng quan')}</h1>
        <Link to="/admin/orders/new"><Button variant="secondary"><Plus className="size-4" />{t('대리 주문 입력', 'Tạo đơn thay')}</Button></Link>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi to="/admin/orders?status=submitted" label={t('확인 대기 주문', 'Đơn chờ xác nhận')} value={`${data.pending.length}${t('건', ' đơn')}`} accent={data.pending.length > 0} />
        <Kpi label={t('이번 달 주문액', 'Doanh số tháng này')} value={money(sum(data.month))} sub={`${data.month.length}${t('건', ' đơn')}`} />
        <Kpi to="/admin/receivables" label={t('전체 미수금', 'Tổng công nợ')} value={money(sum(data.unpaid))} sub={`${data.unpaid.length}${t('건', ' đơn')}`} />
        <Kpi to="/admin/production" label={t('생산·출고 집계', 'Tổng hợp SX')} value="→" />
      </div>

      <section>
        <h2 className="mb-2 text-sm font-bold text-stone-500">{t('확인 대기 (가맹점이 아직 수정 가능)', 'Chờ xác nhận (chi nhánh còn sửa được)')}</h2>
        {data.pending.length === 0 ? <Card><Empty>{t('대기 중인 주문이 없습니다', 'Không có đơn chờ')}</Empty></Card> : (
          <Card className="divide-y divide-stone-100">
            {data.pending.map((o) => (
              <Link key={o.id} to={`/admin/orders/${o.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-orange-50/50">
                <div className="min-w-0 flex-1">
                  <div className="font-bold">{bn(o.branch_id)} <span className="font-mono text-xs font-normal text-stone-400">#{o.order_no}</span></div>
                  <div className="truncate text-xs text-stone-500">{(o.order_items ?? []).map((i) => `${i.name_ko}×${Number(i.qty)}`).join(', ')}</div>
                  <div className="text-xs text-stone-400">{fmtDateTime(o.created_at)}</div>
                </div>
                <b className="whitespace-nowrap">{money(o.total)}</b>
              </Link>
            ))}
          </Card>
        )}
      </section>

      <section>
        <h2 className="mb-2 text-sm font-bold text-stone-500">{t('최근 주문', 'Đơn gần đây')}</h2>
        <Card className="divide-y divide-stone-100">
          {data.recent.map((o) => (
            <Link key={o.id} to={`/admin/orders/${o.id}`} className="flex flex-wrap items-center gap-2 px-4 py-2.5 text-sm hover:bg-stone-50">
              <span className="w-32 text-xs text-stone-400">{fmtDateTime(o.created_at)}</span>
              <span className="flex-1 font-semibold">{bn(o.branch_id)}</span>
              <StatusBadge status={o.status} /><PaidBadge paid={!!o.paid_at} cancelled={o.status === 'cancelled'} />
              <b className="w-28 text-right">{money(o.total)}</b>
            </Link>
          ))}
        </Card>
      </section>
    </div>
  )
}

function Kpi({ label, value, sub, to, accent }: { label: string; value: string; sub?: string; to?: string; accent?: boolean }) {
  const body = (
    <div className={`h-full rounded-2xl border p-4 ${accent ? 'border-orange-600 bg-orange-600 text-white' : 'border-stone-200 bg-white'}`}>
      <div className={`text-xs font-semibold ${accent ? 'text-orange-100' : 'text-stone-500'}`}>{label}</div>
      <div className="mt-1 text-xl font-extrabold lg:text-2xl">{value}</div>
      {sub && <div className={`text-xs ${accent ? 'text-orange-100' : 'text-stone-400'}`}>{sub}</div>}
    </div>
  )
  return to ? <Link to={to}>{body}</Link> : body
}
