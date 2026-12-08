import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Product } from './types'

/** 장바구니: product_id → 수량. 기기에 저장되어 앱을 닫아도 유지 */
interface CartState { items: Record<string, number>; note: string; editingOrderId: string | null; editingOrderNo: string | null }
interface CartCtx extends CartState {
  count: number
  setQty: (productId: string, qty: number) => void
  add: (productId: string, qty: number) => void
  setNote: (s: string) => void
  clear: () => void
  /** 기존 주문 내용을 장바구니에 담기 (재주문 또는 수정) */
  load: (items: Record<string, number>, opts?: { note?: string; editingOrderId?: string; editingOrderNo?: string; merge?: boolean }) => void
  total: (products: Map<string, Product>) => number
}
const empty: CartState = { items: {}, note: '', editingOrderId: null, editingOrderNo: null }
const Ctx = createContext<CartCtx>(null as unknown as CartCtx)

export function CartProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const key = `cart:${userId}`
  const [state, setState] = useState<CartState>(() => {
    try { return { ...empty, ...JSON.parse(localStorage.getItem(key) || '{}') } } catch { return empty }
  })
  useEffect(() => { localStorage.setItem(key, JSON.stringify(state)) }, [key, state])

  const value = useMemo<CartCtx>(() => ({
    ...state,
    count: Object.keys(state.items).length,
    setQty(id, qty) {
      setState((s) => {
        const items = { ...s.items }
        if (qty > 0) items[id] = Math.round(qty * 100) / 100
        else delete items[id]
        return { ...s, items }
      })
    },
    add(id, qty) {
      setState((s) => ({ ...s, items: { ...s.items, [id]: Math.round(((s.items[id] ?? 0) + qty) * 100) / 100 } }))
    },
    setNote: (note) => setState((s) => ({ ...s, note })),
    clear: () => setState(empty),
    load(items, opts) {
      setState((s) => {
        const base = opts?.merge ? { ...s.items } : {}
        // 재주문: 같은 상품은 주문 수량으로 맞춤 (두 번 눌러도 두 배가 되지 않음)
        for (const [id, q] of Object.entries(items)) base[id] = Math.round(q * 100) / 100
        return {
          items: base,
          note: opts?.note ?? (opts?.merge ? s.note : ''),
          editingOrderId: opts?.editingOrderId ?? null,
          editingOrderNo: opts?.editingOrderNo ?? null,
        }
      })
    },
    total(products) {
      return Object.entries(state.items).reduce((sum, [id, q]) => sum + Math.round((products.get(id)?.price ?? 0) * q), 0)
    },
  }), [state])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useCart = () => useContext(Ctx)
