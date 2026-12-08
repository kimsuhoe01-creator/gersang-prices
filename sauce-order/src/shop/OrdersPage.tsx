import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { ORDER_SELECT, must, useAsync } from '../lib/data'
import { useLang } from '../lib/i18n'
import { fmtDateTime, money } from '../lib/format'
import { supabase } from '../lib/supabase'
import type { Order } from '../lib/types'
import { Button, Card, Empty, PaidBadge, Spinner, StatusBadge } from '../components/ui'

const PAGE = 30

export function OrdersPage() {
  const { t, lang } = useLang()
  const [limit, setLimit] = useState(PAGE)
  const { data, loading } = useAsync(async () =>
    must(await supabase.from('orders').select(ORDER_SELECT).order('created_at', { ascending: false }).limit(limit)) as Order[], [limit])

  if (!data && loading) return <Spinner />
  const orders = data ?? []
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-extrabold">{t('주문 내역', 'Lịch sử đơn hàng')}</h1>
      {orders.length === 0 ? <Empty>{t('주문 내역이 없습니다.', 'Chưa có đơn hàng.')}</Empty> : (
        <Card className="divide-y divide-stone-100">
          {orders.map((o) => {
            const items = o.order_items ?? []
            const first = items[0]
            const summary = first ? `${lang === 'ko' ? first.name_ko : first.name_vi}${items.length > 1 ? t(` 외 ${items.length - 1}건`, ` +${items.length - 1}`) : ''}` : ''
            return (
              <Link key={o.id} to={`/orders/${o.id}`} className="flex items-center gap-3 p-4 hover:bg-stone-50">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-xs text-stone-400">#{o.order_no}</span>
                    <StatusBadge status={o.status} />
                    <PaidBadge paid={!!o.paid_at} cancelled={o.status === 'cancelled'} />
                  </div>
                  <div className="mt-1 truncate font-semibold">{summary}</div>
                  <div className="text-xs text-stone-400">{fmtDateTime(o.created_at)}</div>
                </div>
                <div className="text-right font-bold whitespace-nowrap">{money(o.total)}</div>
                <ChevronRight className="size-4 text-stone-300" />
              </Link>
            )
          })}
        </Card>
      )}
      {orders.length >= limit && (
        <Button variant="secondary" className="w-full" loading={loading} onClick={() => setLimit(limit + PAGE)}>{t('더 보기', 'Xem thêm')}</Button>
      )}
    </div>
  )
}
