export type Role = 'admin' | 'branch'
export type OrderStatus = 'submitted' | 'confirmed' | 'shipped' | 'completed' | 'cancelled'

export interface Profile { id: string; login_id: string; display_name: string; role: Role; branch_id: string | null }
export interface Branch {
  id: string; name_ko: string; name_vi: string; owner_name: string | null; phone: string | null
  address: string | null; active: boolean; sort: number
}
export interface Category { id: number; code: string; name_ko: string; name_vi: string; sort: number }
export interface Product {
  id: string; category_id: number | null; name_ko: string; name_vi: string; unit: string; price: number
  qty_step: number; quick_qty: number[] | null; description_ko: string | null; description_vi: string | null
  image_url: string | null; active: boolean; sort: number
}
export interface OrderItem {
  id: number; order_id: string; product_id: string | null; name_ko: string; name_vi: string
  unit: string; unit_price: number; qty: number; line_total: number
}
export interface Order {
  id: string; order_no: string; branch_id: string; created_by: string | null; status: OrderStatus
  note: string | null; admin_note: string | null; total: number; paid_at: string | null
  source: 'app' | 'google_form' | 'admin'; created_at: string; updated_at: string
  order_items?: OrderItem[]; branches?: Pick<Branch, 'name_ko' | 'name_vi'> | null
}
export interface FrequentItem { product_id: string; order_count: number; total_qty: number; last_qty: number; last_ordered: string }
export interface Notice { id: number; body_ko: string; body_vi: string; active: boolean; created_at: string }
export type Settings = Record<'company_name' | 'company_info' | 'bank_info', string>
