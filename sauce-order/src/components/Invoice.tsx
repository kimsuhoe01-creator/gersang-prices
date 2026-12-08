import { useLang } from '../lib/i18n'
import { fmtDateTime, money, qtyStr, unitTotal } from '../lib/format'
import type { Order, Settings } from '../lib/types'
import { PaidBadge, StatusBadge } from './ui'

/** 계산서 (화면 + 인쇄 겸용). 품목명은 한/베 병기 */
export function Invoice({ order, settings }: { order: Order; settings: Settings | null }) {
  const { t } = useLang()
  const items = order.order_items ?? []
  return (
    <div className="invoice rounded-2xl border border-stone-200 bg-white p-5 text-sm print:border-0 print:p-0">
      <div className="flex items-start justify-between gap-3 border-b-2 border-stone-800 pb-3">
        <div>
          <div className="text-lg font-extrabold tracking-tight">{t('계산서', 'HÓA ĐƠN')} <span className="text-sm font-semibold text-stone-400">{t('Hóa đơn', 'Invoice')}</span></div>
          <div className="mt-0.5 text-stone-500">{settings?.company_name}</div>
          {settings?.company_info && <div className="whitespace-pre-line text-xs text-stone-400">{settings.company_info}</div>}
        </div>
        <div className="text-right">
          <div className="font-mono text-base font-bold">#{order.order_no}</div>
          <div className="text-xs text-stone-500">{fmtDateTime(order.created_at)}</div>
          <div className="mt-1 flex justify-end gap-1 print:hidden"><StatusBadge status={order.status} /><PaidBadge paid={!!order.paid_at} cancelled={order.status === 'cancelled'} /></div>
        </div>
      </div>

      <div className="mt-3 flex justify-between text-sm">
        <div>
          <span className="text-stone-500">{t('지점', 'Chi nhánh')}: </span>
          <b>{order.branches?.name_ko}</b> <span className="text-stone-400">{order.branches?.name_vi}</span>
        </div>
      </div>

      <table className="mt-3 w-full border-collapse text-[13px]">
        <thead>
          <tr className="border-b border-stone-300 text-left text-xs text-stone-500">
            <th className="py-1.5 pr-2 font-semibold">{t('품목', 'Sản phẩm')}</th>
            <th className="py-1.5 px-1 text-right font-semibold">{t('단가', 'Đơn giá')}</th>
            <th className="py-1.5 px-1 text-right font-semibold">{t('수량', 'SL')}</th>
            <th className="py-1.5 pl-1 text-right font-semibold">{t('금액', 'Thành tiền')}</th>
          </tr>
        </thead>
        <tbody>
          {items.map((it) => {
            const tot = unitTotal(it.unit, it.qty)
            return (
              <tr key={it.id} className="border-b border-stone-100 align-top">
                <td className="py-2 pr-2">
                  <div className="font-semibold">{it.name_ko}</div>
                  <div className="text-xs text-stone-400">{it.name_vi}</div>
                </td>
                <td className="py-2 px-1 text-right whitespace-nowrap">
                  {money(it.unit_price)}
                  <div className="text-xs text-stone-400">/{it.unit}</div>
                </td>
                <td className="py-2 px-1 text-right whitespace-nowrap">
                  <b>{qtyStr(it.qty)}</b>
                  {tot && <div className="text-xs text-stone-400">{tot}</div>}
                </td>
                <td className="py-2 pl-1 text-right font-semibold whitespace-nowrap">{money(it.line_total)}</td>
              </tr>
            )
          })}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={3} className="pt-3 text-right font-bold">{t('합계', 'Tổng cộng')}</td>
            <td className="pt-3 text-right text-lg font-extrabold text-orange-600 whitespace-nowrap">{money(order.total)}</td>
          </tr>
        </tfoot>
      </table>

      {order.note && (
        <div className="mt-3 rounded-xl bg-stone-50 px-3 py-2 text-xs">
          <b>{t('요청사항', 'Ghi chú')}:</b> {order.note}
        </div>
      )}
      {settings?.bank_info && order.status !== 'cancelled' && (
        <div className="mt-3 rounded-xl border border-dashed border-stone-300 px-3 py-2 text-xs">
          <div className="font-semibold text-stone-600">{t('입금 계좌', 'Tài khoản chuyển khoản')}</div>
          <div className="whitespace-pre-line text-stone-700">{settings.bank_info}</div>
        </div>
      )}
      {order.paid_at && (
        <div className="mt-3 text-right text-xs font-semibold text-emerald-700">
          {t('결제 확인', 'Đã xác nhận thanh toán')}: {fmtDateTime(order.paid_at)}
        </div>
      )}
    </div>
  )
}
