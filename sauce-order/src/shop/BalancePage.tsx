import { Link } from 'react-router-dom'
import { must, useAsync } from '../lib/data'
import { useLang } from '../lib/i18n'
import { fmtDate, money } from '../lib/format'
import { supabase } from '../lib/supabase'
import type { Order } from '../lib/types'
import { Card, Empty, Spinner, StatusBadge } from '../components/ui'
import { useShop } from './ShopApp'

/** 미수금: 결제 완료 처리되지 않은 주문 목록 + 최근 결제 내역 */
export function BalancePage() {
  const { t } = useLang()
  const { settings } = useShop()
  const { data, loading } = useAsync(async () => {
    const [unpaid, paid] = await Promise.all([
      supabase.from('orders').select('id, order_no, status, total, created_at').is('paid_at', null).neq('status', 'cancelled').order('created_at').then((r) => must(r) as Order[]),
      supabase.from('orders').select('id, order_no, status, total, created_at, paid_at').not('paid_at', 'is', null).neq('source', 'google_form').order('paid_at', { ascending: false }).limit(20).then((r) => must(r) as Order[]),
    ])
    return { unpaid, paid }
  }, [])
  if (loading || !data) return <Spinner />
  const sum = data.unpaid.reduce((s, o) => s + Number(o.total), 0)

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-extrabold">{t('미수금', 'Công nợ')}</h1>
      <Card className="bg-gradient-to-br from-stone-900 to-stone-700 p-5 text-white">
        <div className="text-sm text-stone-300">{t('현재 미수금 합계', 'Tổng công nợ hiện tại')}</div>
        <div className="mt-1 text-3xl font-extrabold">{money(sum)}</div>
        <div className="mt-1 text-xs text-stone-400">{t(`미결제 주문 ${data.unpaid.length}건`, `${data.unpaid.length} đơn chưa thanh toán`)}</div>
        {settings.bank_info && <div className="mt-3 border-t border-white/15 pt-3 text-xs whitespace-pre-line text-stone-200">{settings.bank_info}</div>}
      </Card>

      <section>
        <h2 className="mb-2 text-sm font-bold text-stone-500">{t('미결제 내역', 'Đơn chưa thanh toán')}</h2>
        {data.unpaid.length === 0 ? <Empty>{t('미수금이 없습니다 👍', 'Không có công nợ 👍')}</Empty> : (
          <Card className="divide-y divide-stone-100">
            {data.unpaid.map((o) => (
              <Link key={o.id} to={`/orders/${o.id}`} className="flex items-center justify-between gap-2 px-4 py-3 hover:bg-stone-50">
                <div>
                  <div className="font-semibold">{fmtDate(o.created_at)}</div>
                  <div className="flex items-center gap-1.5 text-xs text-stone-400">#{o.order_no} <StatusBadge status={o.status} /></div>
                </div>
                <b>{money(o.total)}</b>
              </Link>
            ))}
          </Card>
        )}
      </section>

      {data.paid.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-bold text-stone-500">{t('최근 결제 완료', 'Đã thanh toán gần đây')}</h2>
          <Card className="divide-y divide-stone-100">
            {data.paid.map((o) => (
              <Link key={o.id} to={`/orders/${o.id}`} className="flex items-center justify-between gap-2 px-4 py-3 text-sm hover:bg-stone-50">
                <div>
                  <div>{fmtDate(o.created_at)} <span className="text-xs text-stone-400">#{o.order_no}</span></div>
                  <div className="text-xs text-emerald-600">{t('결제 확인', 'Xác nhận TT')} {fmtDate(o.paid_at!)}</div>
                </div>
                <span className="text-stone-500">{money(o.total)}</span>
              </Link>
            ))}
          </Card>
        </section>
      )}
    </div>
  )
}
