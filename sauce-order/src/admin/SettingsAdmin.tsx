import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { must, useAsync } from '../lib/data'
import { errorText, useLang } from '../lib/i18n'
import { supabase } from '../lib/supabase'
import type { Notice, Settings } from '../lib/types'
import { AccountSettings } from '../components/AccountSettings'
import { Button, Card, ErrorBox, Field, inputCls } from '../components/ui'
import { useAdmin } from './AdminApp'

export function SettingsAdmin() {
  const { t } = useLang()
  const { settings, reload } = useAdmin()
  const [f, setF] = useState<Settings>(settings)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const notices = useAsync(async () => must(await supabase.from('notices').select('*').order('created_at', { ascending: false })) as Notice[], [])
  const [nk, setNk] = useState('')
  const [nv, setNv] = useState('')

  async function saveSettings() {
    setBusy(true); setMsg('')
    const { error } = await supabase.from('app_settings').upsert(Object.entries(f).map(([key, value]) => ({ key, value })))
    setBusy(false)
    setMsg(error ? errorText(error, t) : t('저장되었습니다.', 'Đã lưu.'))
    if (!error) reload()
  }
  async function addNotice() {
    if (!nk.trim()) return
    await supabase.from('notices').insert({ body_ko: nk.trim(), body_vi: nv.trim() })
    setNk(''); setNv(''); notices.reload()
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-extrabold">{t('설정', 'Cài đặt')}</h1>

      <Card className="space-y-3 p-4">
        <div className="text-sm font-bold">{t('계산서 정보', 'Thông tin hóa đơn')}</div>
        <Field label={t('본사명', 'Tên công ty')}><input className={inputCls} value={f.company_name} onChange={(e) => setF({ ...f, company_name: e.target.value })} /></Field>
        <Field label={t('본사 정보 (주소·연락처·MST 등)', 'Thông tin công ty (địa chỉ, SĐT, MST…)')}><textarea className={`${inputCls} min-h-16`} value={f.company_info} onChange={(e) => setF({ ...f, company_info: e.target.value })} /></Field>
        <Field label={t('입금 계좌 (계산서·미수금 화면에 표시)', 'Tài khoản nhận tiền')}><textarea className={`${inputCls} min-h-16`} value={f.bank_info} onChange={(e) => setF({ ...f, bank_info: e.target.value })} placeholder="Vietcombank 0123456789 - CONG TY ..." /></Field>
        <div className="flex items-center gap-3"><Button loading={busy} onClick={saveSettings}>{t('저장', 'Lưu')}</Button>{msg && <span className="text-sm text-stone-500">{msg}</span>}</div>
      </Card>

      <Card className="space-y-3 p-4">
        <div className="text-sm font-bold">{t('가맹점 공지 (주문 화면 상단)', 'Thông báo cho chi nhánh')}</div>
        {(notices.data ?? []).map((n) => (
          <div key={n.id} className={`flex items-start gap-2 rounded-xl border border-stone-200 p-3 text-sm ${n.active ? '' : 'opacity-50'}`}>
            <div className="flex-1 whitespace-pre-line">{n.body_ko}<div className="text-xs text-stone-400">{n.body_vi}</div></div>
            <button className="text-xs font-semibold text-stone-500 underline" onClick={async () => { await supabase.from('notices').update({ active: !n.active }).eq('id', n.id); notices.reload() }}>{n.active ? t('숨기기', 'Ẩn') : t('표시', 'Hiện')}</button>
            <button className="text-stone-300 hover:text-red-500" onClick={async () => { if (window.confirm(t('삭제할까요?', 'Xóa?'))) { await supabase.from('notices').delete().eq('id', n.id); notices.reload() } }}><Trash2 className="size-4" /></button>
          </div>
        ))}
        <textarea className={`${inputCls} min-h-14`} value={nk} onChange={(e) => setNk(e.target.value)} placeholder={t('공지 (한국어)', 'Thông báo (KR)')} />
        <textarea className={`${inputCls} min-h-14`} value={nv} onChange={(e) => setNv(e.target.value)} placeholder={t('공지 (베트남어)', 'Thông báo (VN)')} />
        <Button variant="secondary" onClick={addNotice} disabled={!nk.trim()}><Plus className="size-4" />{t('공지 추가', 'Thêm thông báo')}</Button>
        {notices.error ? <ErrorBox>{errorText(notices.error, t)}</ErrorBox> : null}
      </Card>

      <AccountSettings />
    </div>
  )
}
