import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, toEmail } from './supabase'
import type { Branch, Profile } from './types'

interface AuthCtx {
  loading: boolean
  session: Session | null
  profile: Profile | null
  branch: Branch | null
  signIn: (loginId: string, password: string) => Promise<void>
  signOut: () => Promise<void>
}
const Ctx = createContext<AuthCtx>(null as unknown as AuthCtx)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true)
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [branch, setBranch] = useState<Branch | null>(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  const uid = session?.user.id
  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!uid) {
        setProfile(null); setBranch(null)
        // getSession 응답 전에는 로딩 유지
        const { data } = await supabase.auth.getSession()
        if (!data.session && !cancelled) setLoading(false)
        return
      }
      setLoading(true)
      const { data: p } = await supabase.from('profiles').select('id, login_id, display_name, role, branch_id').eq('id', uid).maybeSingle()
      let b: Branch | null = null
      if (p?.branch_id) {
        const { data } = await supabase.from('branches').select('*').eq('id', p.branch_id).maybeSingle()
        b = data as Branch | null
      }
      if (cancelled) return
      setProfile(p as Profile | null)
      setBranch(b)
      setLoading(false)
    }
    load()
    return () => { cancelled = true }
  }, [uid])

  const value: AuthCtx = {
    loading, session, profile, branch,
    async signIn(loginId, password) {
      const { error } = await supabase.auth.signInWithPassword({ email: toEmail(loginId), password })
      if (error) throw error
    },
    async signOut() {
      await supabase.auth.signOut()
    },
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useAuth = () => useContext(Ctx)
