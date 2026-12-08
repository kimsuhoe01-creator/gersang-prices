// 계정 관리 (관리자 전용): 목록 / 생성 / 비밀번호 재설정 / 삭제
import { LOGIN_DOMAIN, cors, getCaller, json, serviceClient } from '../_shared/common.ts'

const LOGIN_ID = /^[a-z0-9][a-z0-9_.-]{2,31}$/

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const db = serviceClient()
  const caller = await getCaller(req, db)
  if (!caller || caller.role !== 'admin') return json({ error: 'FORBIDDEN' }, 403)

  let body: Record<string, unknown>
  try { body = await req.json() } catch { return json({ error: 'BAD_REQUEST' }, 400) }

  switch (body.action) {
    case 'list': {
      const { data: profiles, error } = await db.from('profiles')
        .select('id, login_id, display_name, role, branch_id, created_at').order('created_at')
      if (error) return json({ error: error.message }, 500)
      const { data: users } = await db.auth.admin.listUsers({ perPage: 1000 })
      const last = new Map((users?.users ?? []).map((u) => [u.id, u.last_sign_in_at]))
      return json({ users: profiles!.map((p) => ({ ...p, last_sign_in_at: last.get(p.id) ?? null })) })
    }
    case 'create': {
      const login_id = String(body.login_id ?? '').trim().toLowerCase()
      const password = String(body.password ?? '')
      const role = body.role === 'admin' ? 'admin' : 'branch'
      const branch_id = (body.branch_id as string) || null
      const display_name = String(body.display_name ?? '').trim()
      if (!LOGIN_ID.test(login_id)) return json({ error: 'INVALID_LOGIN_ID' }, 400)
      if (password.length < 6) return json({ error: 'PASSWORD_TOO_SHORT' }, 400)
      if (role === 'branch' && !branch_id) return json({ error: 'BRANCH_REQUIRED' }, 400)
      const { data: created, error } = await db.auth.admin.createUser({
        email: `${login_id}@${LOGIN_DOMAIN}`, password, email_confirm: true,
      })
      if (error) return json({ error: error.message.includes('already') ? 'LOGIN_ID_TAKEN' : error.message }, 400)
      const { error: pErr } = await db.from('profiles').insert({
        id: created.user.id, login_id, display_name: display_name || login_id, role, branch_id,
      })
      if (pErr) {
        await db.auth.admin.deleteUser(created.user.id)
        return json({ error: pErr.message }, 400)
      }
      return json({ ok: true, id: created.user.id })
    }
    case 'reset_password': {
      const password = String(body.password ?? '')
      if (password.length < 6) return json({ error: 'PASSWORD_TOO_SHORT' }, 400)
      const { error } = await db.auth.admin.updateUserById(String(body.user_id), { password })
      if (error) return json({ error: error.message }, 400)
      return json({ ok: true })
    }
    case 'delete': {
      if (body.user_id === caller.id) return json({ error: 'CANNOT_DELETE_SELF' }, 400)
      const { error } = await db.auth.admin.deleteUser(String(body.user_id))
      if (error) return json({ error: error.message }, 400)
      return json({ ok: true })
    }
    default:
      return json({ error: 'UNKNOWN_ACTION' }, 400)
  }
})
