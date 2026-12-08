import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'

export const LOGIN_DOMAIN = 'sauce-order.invalid'

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
}

export function serviceClient(): SupabaseClient {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

export type Caller = { id: string; role: 'admin' | 'branch'; branch_id: string | null }

/** 요청자의 JWT 를 검증하고 프로필을 돌려준다. */
export async function getCaller(req: Request, db: SupabaseClient): Promise<Caller | null> {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!token) return null
  const { data, error } = await db.auth.getUser(token)
  if (error || !data.user) return null
  const { data: p } = await db.from('profiles').select('id, role, branch_id').eq('id', data.user.id).maybeSingle()
  return (p as Caller) ?? null
}
