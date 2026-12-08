import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import type { Category, Notice, Product, Settings } from './types'

/** 간단한 비동기 로더 */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps)
  useEffect(() => {
    let alive = true
    setLoading(true)
    run().then((d) => { if (alive) { setData(d); setError(null) } })
      .catch((e) => { if (alive) setError(e) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [run, tick])
  return { data, error, loading, reload: () => setTick((x) => x + 1), setData }
}

/** supabase 응답에서 에러면 throw */
export function must<T>(res: { data: T | null; error: unknown }): T {
  if (res.error) throw res.error
  return res.data as T
}

export async function fetchCatalog(includeInactive = false) {
  let pq = supabase.from('products').select('*').order('sort').order('name_ko')
  if (!includeInactive) pq = pq.eq('active', true)
  const [products, categories] = await Promise.all([
    pq.then((r) => must(r) as Product[]),
    supabase.from('categories').select('*').order('sort').then((r) => must(r) as Category[]),
  ])
  return { products, categories, byId: new Map(products.map((p) => [p.id, p])) }
}

export async function fetchSettings(): Promise<Settings> {
  const rows = must(await supabase.from('app_settings').select('key, value')) as { key: string; value: string }[]
  return Object.fromEntries(rows.map((r) => [r.key, r.value])) as Settings
}

export async function fetchActiveNotices() {
  return must(await supabase.from('notices').select('*').eq('active', true).order('created_at', { ascending: false })) as Notice[]
}

export const ORDER_SELECT = '*, order_items(*), branches(name_ko, name_vi)'
