import { useState } from 'react'
import { Download } from 'lucide-react'
import { must, useAsync } from '../lib/data'
import { useLang } from '../lib/i18n'
import { addDays, downloadCsv, money, qtyStr, todayVN, unitTotal, vnDayStart } from '../lib/format'
import { supabase } from '../lib/supabase'
import { Button, Card, Empty, Segmented, Spinner, inputCls } from '../components/ui'
import { useAdmin } from './AdminApp'

interface Row { product_id: string; name_ko: string; name_vi: string; unit: string; total_qty: number; order_count: number; amount: number }
type Scope = 'pending' | 'all'

/** 생산·출고 집계: 기간 내 주문을 상품별로 합산 (소스 생산량 계획용) */
export function Production() {
  const { t } = useLang()
  const { version } = useAdmin()
  const [from, setFrom] = useState(addDays(todayVN(), -6))
  const [to, setTo] = useState(todayVN())
  const [scope, setScope] = useState<Scope>('pending')
  const { data, loading } = useAsync(async () => must(await supabase.rpc('production_summary', {
    p_from: vnDayStart(from), p_to: vnDayStart(addDays(to, 1)),
    p_statuses: scope === 'pending' ? ['submitted', 'confirmed'] : ['submitted', 'confirmed', 'shipped', 'completed'],
  })) as Row[], [from, to, scope, version])

  const rows = data ?? []
  const amount = rows.reduce((s, r) => s + Number(r.amount), 0)
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-extrabold">{t('생산·출고 집계', 'Tổng hợp sản xuất / xuất hàng')}</h1>
        <Button variant="secondary" disabled={!rows.length} onClick={() => downloadCsv(`생산집계_${from}_${to}.csv`, [['품목', 'Sản phẩm', '단위', '수량', '총량', '주문건수', '금액'], ...rows.map((r) => [r.name_ko, r.name_vi, r.unit, Number(r.total_qty), unitTotal(r.unit, Number(r.total_qty)) ?? '', r.order_count, r.amount])])}>
          <Download className="size-4" />CSV
        </Button>
      </div>
      <Card className="flex flex-wrap items-center gap-2 p-3">
        <input type="date" className={`${inputCls} w-auto`} value={from} onChange={(e) => setFrom(e.target.value)} />
        <span>~</span>
        <input type="date" className={`${inputCls} w-auto`} value={to} onChange={(e) => setTo(e.target.value)} />
        <Segmented value={scope} onChange={setScope} options={[
          { value: 'pending', label: t('출고 전 (접수·확인)', 'Chưa xuất') },
          { value: 'all', label: t('전체 (취소 제외)', 'Tất cả') },
        ]} />
      </Card>
      {loading && !data ? <Spinner /> : rows.length === 0 ? <Card><Empty>{t('해당 기간 주문이 없습니다', 'Không có đơn trong khoảng này')}</Empty></Card> : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-left text-xs text-stone-500">
              <tr><th className="px-4 py-2">{t('품목', 'Sản phẩm')}</th><th className="px-2 py-2 text-right">{t('수량', 'SL')}</th><th className="px-2 py-2 text-right">{t('총량', 'Tổng KL')}</th><th className="px-2 py-2 text-right">{t('주문', 'Đơn')}</th><th className="px-4 py-2 text-right">{t('금액', 'Tiền')}</th></tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {rows.map((r) => (
                <tr key={r.product_id ?? r.name_ko}>
                  <td className="px-4 py-2"><div className="font-semibold">{r.name_ko}</div><div className="text-xs text-stone-400">{r.name_vi} · {r.unit}</div></td>
                  <td className="px-2 py-2 text-right text-base font-extrabold">{qtyStr(Number(r.total_qty))}</td>
                  <td className="px-2 py-2 text-right text-stone-600">{unitTotal(r.unit, Number(r.total_qty)) ?? '-'}</td>
                  <td className="px-2 py-2 text-right text-stone-500">{r.order_count}</td>
                  <td className="px-4 py-2 text-right">{money(r.amount)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr className="border-t border-stone-200 font-bold"><td className="px-4 py-2" colSpan={4}>{t('합계', 'Tổng')}</td><td className="px-4 py-2 text-right">{money(amount)}</td></tr></tfoot>
          </table>
        </Card>
      )}
    </div>
  )
}
