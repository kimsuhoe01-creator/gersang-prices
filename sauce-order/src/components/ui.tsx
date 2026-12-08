import { useEffect, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Loader2, Minus, Package, Plus, X } from 'lucide-react'
import { STATUS_LABEL, useLang } from '../lib/i18n'
import { qtyStr, unitTotal } from '../lib/format'
import type { OrderStatus } from '../lib/types'

type BtnVariant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'success'
const variants: Record<BtnVariant, string> = {
  primary: 'bg-orange-600 text-white hover:bg-orange-700 disabled:bg-orange-300',
  secondary: 'bg-white text-stone-800 border border-stone-300 hover:bg-stone-50 disabled:text-stone-400',
  danger: 'bg-white text-red-600 border border-red-300 hover:bg-red-50 disabled:opacity-50',
  ghost: 'text-stone-600 hover:bg-stone-100 disabled:opacity-50',
  success: 'bg-emerald-600 text-white hover:bg-emerald-700 disabled:bg-emerald-300',
}

export function Button({ variant = 'primary', loading, className = '', children, ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; loading?: boolean }) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold transition active:scale-[.98] disabled:cursor-not-allowed ${variants[variant]} ${className}`}
    >
      {loading && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  )
}

export function Spinner({ className = '' }: { className?: string }) {
  return (
    <div className={`flex justify-center py-12 text-stone-400 ${className}`}>
      <Loader2 className="size-7 animate-spin" />
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="py-14 text-center text-sm text-stone-400">{children}</div>
}

export function ErrorBox({ children }: { children: ReactNode }) {
  if (!children) return null
  return <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{children}</div>
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-stone-200 bg-white ${className}`}>{children}</div>
}

const statusColor: Record<OrderStatus, string> = {
  submitted: 'bg-amber-100 text-amber-800',
  confirmed: 'bg-sky-100 text-sky-800',
  shipped: 'bg-violet-100 text-violet-800',
  completed: 'bg-emerald-100 text-emerald-800',
  cancelled: 'bg-stone-200 text-stone-500 line-through',
}
export function StatusBadge({ status }: { status: OrderStatus }) {
  const { t } = useLang()
  const [ko, vi] = STATUS_LABEL[status]
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${statusColor[status]}`}>{t(ko, vi)}</span>
}

export function PaidBadge({ paid, cancelled }: { paid: boolean; cancelled?: boolean }) {
  const { t } = useLang()
  if (cancelled) return null
  return paid
    ? <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 whitespace-nowrap">{t('결제완료', 'Đã thanh toán')}</span>
    : <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-600 whitespace-nowrap">{t('미결제', 'Chưa thanh toán')}</span>
}

export function Modal({ open, onClose, title, children, footer, wide }:
  { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={onClose}>
      <div
        className={`flex max-h-[92vh] w-full flex-col rounded-t-3xl bg-white shadow-xl sm:rounded-3xl ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-stone-100 px-5 py-4">
          <h2 className="text-base font-bold">{title}</h2>
          <button onClick={onClose} className="rounded-full p-1 text-stone-400 hover:bg-stone-100"><X className="size-5" /></button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex gap-2 border-t border-stone-100 px-5 py-3 pb-[max(.75rem,env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </div>
  )
}

/** 수량 조절기: 단위(qty_step)만큼 증감, 직접 입력 가능 */
export function QtyStepper({ value, step = 1, onChange, size = 'md' }:
  { value: number; step?: number; onChange: (v: number) => void; size?: 'sm' | 'md' }) {
  const s = size === 'sm' ? 'size-8' : 'size-10'
  const round = (v: number) => Math.max(0, Math.round(v * 100) / 100)
  return (
    <div className="inline-flex items-center rounded-xl border border-stone-300 bg-white">
      <button type="button" className={`${s} grid place-items-center text-stone-600 active:bg-stone-100`} onClick={() => onChange(round(value - step))} aria-label="-">
        <Minus className="size-4" />
      </button>
      <input
        inputMode="decimal"
        className="w-12 border-x border-stone-200 bg-transparent py-1 text-center text-sm font-bold outline-none"
        value={qtyStr(value)}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const v = parseFloat(e.target.value.replace(',', '.'))
          onChange(Number.isFinite(v) ? round(v) : 0)
        }}
      />
      <button type="button" className={`${s} grid place-items-center text-orange-600 active:bg-orange-50`} onClick={() => onChange(round(value + step))} aria-label="+">
        <Plus className="size-4" />
      </button>
    </div>
  )
}

/** "2 × 10kg = 20kg" */
export function QtyExplain({ unit, qty }: { unit: string; qty: number }) {
  const total = unitTotal(unit, qty)
  return (
    <span className="text-xs text-stone-500">
      {qtyStr(qty)} × {unit}{total && <> = <b className="text-stone-700">{total}</b></>}
    </span>
  )
}

export function ProductImage({ url, name, className = '' }: { url: string | null; name: string; className?: string }) {
  if (url) return <img src={url} alt={name} loading="lazy" className={`object-cover ${className}`} />
  return (
    <div className={`grid place-items-center bg-gradient-to-br from-orange-50 to-amber-100 text-orange-300 ${className}`}>
      <Package className="size-1/2 max-h-10 max-w-10" />
    </div>
  )
}

export function Field({ label, children, hint }: { label: ReactNode; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-stone-600">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-stone-400">{hint}</span>}
    </label>
  )
}

export const inputCls = 'w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100'

export function Segmented<T extends string>({ value, onChange, options }:
  { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[] }) {
  return (
    <div className="inline-flex rounded-xl bg-stone-200/70 p-1 text-sm">
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)}
          className={`rounded-lg px-3 py-1.5 font-semibold transition ${value === o.value ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500'}`}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function LangToggle() {
  const { lang, setLang } = useLang()
  return (
    <button onClick={() => setLang(lang === 'ko' ? 'vi' : 'ko')}
      className="rounded-full border border-stone-300 bg-white px-2.5 py-1 text-xs font-bold text-stone-600">
      {lang === 'ko' ? '🇻🇳 VI' : '🇰🇷 KO'}
    </button>
  )
}
