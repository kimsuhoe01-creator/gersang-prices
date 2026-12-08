// 웹푸시 알림
//  - new_order : 가맹점이 주문/수정/취소하면 → 본사 관리자 휴대폰으로
//  - status    : 관리자가 상태를 바꾸면 → 해당 지점 계정으로
//  - test      : 내 기기로 테스트 알림
import webpush from 'npm:web-push@3.6.7'
import { cors, getCaller, json, serviceClient } from '../_shared/common.ts'

webpush.setVapidDetails(
  Deno.env.get('VAPID_SUBJECT') ?? 'mailto:admin@sauce-order.invalid',
  Deno.env.get('VAPID_PUBLIC_KEY')!,
  Deno.env.get('VAPID_PRIVATE_KEY')!,
)

const STATUS: Record<string, [string, string]> = {
  submitted: ['접수 대기', 'Chờ xác nhận'],
  confirmed: ['주문 확인', 'Đã xác nhận'],
  shipped: ['출고됨', 'Đã xuất hàng'],
  completed: ['배송 완료', 'Đã giao'],
  cancelled: ['취소됨', 'Đã hủy'],
}
const KIND: Record<string, string> = { created: '새 주문', edited: '주문 수정', cancelled: '주문 취소' }
const won = (n: number) => n.toLocaleString('en-US') + '₫'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const db = serviceClient()
  const caller = await getCaller(req, db)
  if (!caller) return json({ error: 'FORBIDDEN' }, 403)
  const body = await req.json().catch(() => ({}))

  let userIds: string[] = []
  let payload: Record<string, unknown>

  if (body.type === 'test') {
    userIds = [caller.id]
    payload = { title: '알림 테스트 | Thử thông báo', body: '알림이 정상적으로 설정되었습니다.', url: '/' }
  } else {
    const { data: order } = await db.from('orders')
      .select('id, order_no, status, total, branch_id, branches(name_ko), order_items(count)')
      .eq('id', body.order_id).maybeSingle()
    if (!order) return json({ error: 'ORDER_NOT_FOUND' }, 404)
    // deno-lint-ignore no-explicit-any
    const o = order as any
    const branchName = o.branches?.name_ko ?? ''
    if (body.type === 'new_order') {
      if (caller.role !== 'admin' && caller.branch_id !== o.branch_id) return json({ error: 'FORBIDDEN' }, 403)
      const { data: admins } = await db.from('profiles').select('id').eq('role', 'admin')
      userIds = (admins ?? []).map((a) => a.id).filter((id) => id !== caller.id)
      const kind = KIND[body.kind as string] ?? '새 주문'
      payload = {
        title: `${kind} · ${branchName}`,
        body: `${o.order_no} · ${won(o.total)} · ${o.order_items?.[0]?.count ?? 0}품목`,
        url: `/admin/orders/${o.id}`,
        tag: `order-${o.id}`,
      }
    } else if (body.type === 'status') {
      if (caller.role !== 'admin') return json({ error: 'FORBIDDEN' }, 403)
      const { data: users } = await db.from('profiles').select('id').eq('branch_id', o.branch_id)
      userIds = (users ?? []).map((u) => u.id)
      const [ko, vi] = STATUS[o.status] ?? [o.status, o.status]
      payload = {
        title: `주문 ${ko} | Đơn hàng ${vi}`,
        body: `${o.order_no} · ${won(o.total)}`,
        url: `/orders/${o.id}`,
        tag: `order-${o.id}`,
      }
    } else {
      return json({ error: 'UNKNOWN_TYPE' }, 400)
    }
  }

  if (userIds.length === 0) return json({ sent: 0 })
  const { data: subs } = await db.from('push_subscriptions').select('id, endpoint, p256dh, auth').in('user_id', userIds)
  let sent = 0
  await Promise.all((subs ?? []).map(async (s) => {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(payload),
        { TTL: 60 * 60 * 24, urgency: 'high' },
      )
      sent++
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode
      if (code === 404 || code === 410) await db.from('push_subscriptions').delete().eq('id', s.id)
      else console.error('push failed', code, (e as Error).message)
    }
  }))
  return json({ sent })
})
