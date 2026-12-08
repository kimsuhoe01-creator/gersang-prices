import { createClient } from '@supabase/supabase-js'

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string
export const supabase = createClient(SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY as string, {
  auth: { persistSession: true, autoRefreshToken: true },
})

/** 로그인 아이디 → 내부용 이메일 (실제로 메일이 가지 않는 예약 도메인) */
export const LOGIN_DOMAIN = 'sauce-order.invalid'
export const toEmail = (loginId: string) => `${loginId.trim().toLowerCase()}@${LOGIN_DOMAIN}`

export async function callFunction<T = unknown>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body })
  if (error) {
    // 함수가 돌려준 {error} 메시지 꺼내기
    const ctx = (error as { context?: Response }).context
    if (ctx && typeof ctx.json === 'function') {
      const j = await ctx.json().catch(() => null)
      if (j?.error) throw new Error(j.error)
    }
    throw error
  }
  return data as T
}
