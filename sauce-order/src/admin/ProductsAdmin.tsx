import { useState } from 'react'
import { ImagePlus, Plus, Search } from 'lucide-react'
import { must, useAsync } from '../lib/data'
import { errorText, useLang } from '../lib/i18n'
import { fmtDateTime, money } from '../lib/format'
import { supabase } from '../lib/supabase'
import type { Product } from '../lib/types'
import { Button, Card, ErrorBox, Field, Modal, ProductImage, inputCls } from '../components/ui'
import { useAdmin } from './AdminApp'

export function ProductsAdmin() {
  const { t } = useLang()
  const { products, categories, reload } = useAdmin()
  const [edit, setEdit] = useState<Partial<Product> | null>(null)
  const [q, setQ] = useState('')
  const [showInactive, setShowInactive] = useState(true)

  const filtered = products.filter((p) => (showInactive || p.active) &&
    (!q || `${p.name_ko} ${p.name_vi}`.toLowerCase().includes(q.toLowerCase())))

  async function toggleActive(p: Product) {
    await supabase.from('products').update({ active: !p.active }).eq('id', p.id)
    reload()
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-extrabold">{t('상품 관리', 'Quản lý sản phẩm')}</h1>
        <Button onClick={() => setEdit({ active: true, qty_step: 1, category_id: categories[0]?.id, sort: (products.at(-1)?.sort ?? 0) + 10 })}><Plus className="size-4" />{t('상품 추가', 'Thêm SP')}</Button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-60 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-stone-400" />
          <input className={`${inputCls} pl-9`} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('검색', 'Tìm')} />
        </div>
        <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />{t('판매중지 상품 표시', 'Hiện SP ngừng bán')}</label>
      </div>

      {categories.map((c) => {
        const list = filtered.filter((p) => p.category_id === c.id)
        if (!list.length) return null
        return (
          <section key={c.id}>
            <h2 className="mb-1.5 text-sm font-bold text-stone-500">{c.name_ko} · {c.name_vi}</h2>
            <Card className="divide-y divide-stone-100">
              {list.map((p) => (
                <div key={p.id} className={`flex items-center gap-3 px-3 py-2.5 ${p.active ? '' : 'opacity-50'}`}>
                  <button onClick={() => setEdit(p)}><ProductImage url={p.image_url} name={p.name_ko} className="size-12 rounded-lg" /></button>
                  <button className="min-w-0 flex-1 text-left" onClick={() => setEdit(p)}>
                    <div className="truncate font-semibold">{p.name_ko}</div>
                    <div className="truncate text-xs text-stone-400">{p.name_vi}</div>
                  </button>
                  <div className="text-right text-sm">
                    <b>{money(p.price)}</b>
                    <div className="text-xs text-stone-400">/{p.unit}</div>
                  </div>
                  <button onClick={() => toggleActive(p)}
                    className={`w-16 rounded-full px-2 py-1 text-xs font-bold ${p.active ? 'bg-emerald-100 text-emerald-700' : 'bg-stone-200 text-stone-500'}`}>
                    {p.active ? t('판매중', 'Đang bán') : t('중지', 'Ngừng')}
                  </button>
                </div>
              ))}
            </Card>
          </section>
        )
      })}

      {edit && <ProductModal product={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload() }} />}
    </div>
  )
}

/** 이미지를 가로 800px JPEG 로 줄여서 업로드 (무료 저장공간 절약 + 빠른 로딩) */
async function resizeImage(file: File, max = 800): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('resize failed'))), 'image/jpeg', 0.82))
}

function ProductModal({ product, onClose, onSaved }: { product: Partial<Product>; onClose: () => void; onSaved: () => void }) {
  const { t } = useLang()
  const { categories } = useAdmin()
  const [f, setF] = useState<Partial<Product>>(product)
  const [quick, setQuick] = useState((product.quick_qty ?? []).join(', '))
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [err, setErr] = useState('')
  const set = <K extends keyof Product>(k: K, v: Product[K]) => setF((x) => ({ ...x, [k]: v }))
  const { data: history } = useAsync(async () => product.id
    ? must(await supabase.from('price_history').select('*').eq('product_id', product.id).order('changed_at', { ascending: false }).limit(10)) as { id: number; old_price: number | null; new_price: number; changed_at: string }[]
    : [], [product.id])

  async function upload(file: File) {
    setUploading(true); setErr('')
    try {
      const blob = await resizeImage(file)
      const path = `${product.id ?? 'new'}-${Date.now()}.jpg`
      const { error } = await supabase.storage.from('product-images').upload(path, blob, { contentType: 'image/jpeg', upsert: true })
      if (error) throw error
      set('image_url', supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl)
    } catch (e) { setErr(errorText(e, t)) }
    setUploading(false)
  }

  async function save() {
    if (!f.name_ko || !f.name_vi || !f.unit || f.price == null) return setErr(t('이름(한/베), 단위, 가격은 필수입니다.', 'Bắt buộc: tên (KR/VN), đơn vị, giá.'))
    if (product.id && product.price !== f.price && !window.confirm(t(`가격을 ${money(product.price)} → ${money(f.price)} 로 변경합니다. 이후 주문부터 적용됩니다.`, `Đổi giá ${money(product.price)} → ${money(f.price)}. Áp dụng cho đơn mới.`))) return
    setBusy(true); setErr('')
    const quick_qty = quick.split(/[,\s]+/).map(Number).filter((n) => n > 0)
    const row = {
      category_id: f.category_id, name_ko: f.name_ko.trim(), name_vi: f.name_vi.trim(), unit: f.unit.trim(), price: Math.round(Number(f.price)),
      qty_step: Number(f.qty_step) || 1, quick_qty: quick_qty.length ? quick_qty : null,
      description_ko: f.description_ko || null, description_vi: f.description_vi || null,
      image_url: f.image_url || null, active: f.active ?? true, sort: Number(f.sort) || 0,
    }
    const { error } = product.id ? await supabase.from('products').update(row).eq('id', product.id) : await supabase.from('products').insert(row)
    setBusy(false)
    if (error) return setErr(errorText(error, t))
    onSaved()
  }

  return (
    <Modal open onClose={onClose} wide title={product.id ? t('상품 수정', 'Sửa sản phẩm') : t('상품 추가', 'Thêm sản phẩm')}
      footer={<>
        <Button variant="secondary" className="flex-1" onClick={onClose}>{t('취소', 'Hủy')}</Button>
        <Button className="flex-1" loading={busy} onClick={save}>{t('저장', 'Lưu')}</Button>
      </>}>
      <div className="grid gap-3 sm:grid-cols-[9rem_1fr]">
        <div>
          <label className="block cursor-pointer">
            <ProductImage url={f.image_url ?? null} name="" className="aspect-square w-full rounded-2xl" />
            <span className="mt-1.5 flex items-center justify-center gap-1 text-xs font-semibold text-orange-600">
              <ImagePlus className="size-4" />{uploading ? t('업로드 중…', 'Đang tải…') : t('사진 등록', 'Tải ảnh')}
            </span>
            <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          </label>
          {f.image_url && <button className="mt-1 w-full text-xs text-stone-400 underline" onClick={() => set('image_url', null)}>{t('사진 삭제', 'Xóa ảnh')}</button>}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('상품명 (한국어)', 'Tên (KR)')}><input className={inputCls} value={f.name_ko ?? ''} onChange={(e) => set('name_ko', e.target.value)} /></Field>
          <Field label={t('상품명 (베트남어)', 'Tên (VN)')}><input className={inputCls} value={f.name_vi ?? ''} onChange={(e) => set('name_vi', e.target.value)} /></Field>
          <Field label={t('단위', 'Đơn vị')} hint="10kg, 5kg, 1ea, 5000ea…"><input className={inputCls} value={f.unit ?? ''} onChange={(e) => set('unit', e.target.value)} /></Field>
          <Field label={t('단가 (₫)', 'Đơn giá (₫)')}><input className={inputCls} inputMode="numeric" value={f.price ?? ''} onChange={(e) => set('price', Number(e.target.value.replace(/\D/g, '')))} /></Field>
          <Field label={t('카테고리', 'Danh mục')}>
            <select className={inputCls} value={f.category_id ?? ''} onChange={(e) => set('category_id', Number(e.target.value))}>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name_ko}</option>)}
            </select>
          </Field>
          <Field label={t('수량 단위', 'Bước số lượng')} hint={t('0.5 = 반통 주문 허용', '0.5 = cho phép nửa thùng')}>
            <select className={inputCls} value={String(f.qty_step ?? 1)} onChange={(e) => set('qty_step', Number(e.target.value))}>
              <option value="1">1</option><option value="0.5">0.5</option>
            </select>
          </Field>
          <Field label={t('빠른 수량 버튼', 'Nút SL nhanh')} hint={t('예: 50, 100, 200 (포장재용)', 'VD: 50, 100, 200')}><input className={inputCls} value={quick} onChange={(e) => setQuick(e.target.value)} /></Field>
          <Field label={t('정렬 순서', 'Thứ tự')}><input className={inputCls} inputMode="numeric" value={f.sort ?? 0} onChange={(e) => set('sort', Number(e.target.value) || 0)} /></Field>
          <Field label={t('설명 (한국어)', 'Mô tả (KR)')}><input className={inputCls} value={f.description_ko ?? ''} onChange={(e) => set('description_ko', e.target.value)} /></Field>
          <Field label={t('설명 (베트남어)', 'Mô tả (VN)')}><input className={inputCls} value={f.description_vi ?? ''} onChange={(e) => set('description_vi', e.target.value)} /></Field>
          <label className="col-span-2 flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="size-4" checked={f.active ?? true} onChange={(e) => set('active', e.target.checked)} />{t('판매중 (가맹점에 표시)', 'Đang bán (hiện cho chi nhánh)')}</label>
        </div>
      </div>
      {!!history?.length && (
        <div className="mt-4 rounded-xl bg-stone-50 p-3 text-xs">
          <div className="mb-1 font-bold text-stone-500">{t('가격 변경 이력', 'Lịch sử giá')}</div>
          {history.map((h) => (
            <div key={h.id} className="flex justify-between"><span>{h.old_price == null ? t('최초 등록', 'Tạo mới') : `${money(h.old_price)} → `}<b>{money(h.new_price)}</b></span><span className="text-stone-400">{fmtDateTime(h.changed_at)}</span></div>
          ))}
        </div>
      )}
      <div className="mt-3"><ErrorBox>{err}</ErrorBox></div>
    </Modal>
  )
}
