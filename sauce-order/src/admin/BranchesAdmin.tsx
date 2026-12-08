import { useState } from 'react'
import { KeyRound, Plus, Trash2, UserPlus } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { useAsync } from '../lib/data'
import { errorText, useLang } from '../lib/i18n'
import { fmtDateTime } from '../lib/format'
import { callFunction, supabase } from '../lib/supabase'
import type { Branch, Role } from '../lib/types'
import { Button, Card, ErrorBox, Field, Modal, Spinner, inputCls } from '../components/ui'
import { useAdmin } from './AdminApp'

interface Account { id: string; login_id: string; display_name: string; role: Role; branch_id: string | null; last_sign_in_at: string | null }

export function BranchesAdmin() {
  const { t } = useLang()
  const { profile } = useAuth()
  const { branches, branchById, reload } = useAdmin()
  const [editBranch, setEditBranch] = useState<Partial<Branch> | null>(null)
  const [newAcc, setNewAcc] = useState(false)
  const [err, setErr] = useState('')
  const accounts = useAsync(async () => (await callFunction<{ users: Account[] }>('admin-users', { action: 'list' })).users, [])

  async function resetPw(a: Account) {
    const pw = window.prompt(t(`${a.login_id} 의 새 비밀번호 (6자 이상)`, `Mật khẩu mới cho ${a.login_id} (≥ 6 ký tự)`))
    if (!pw) return
    try { await callFunction('admin-users', { action: 'reset_password', user_id: a.id, password: pw }); window.alert(t('변경되었습니다.', 'Đã đổi.')) }
    catch (e) { setErr(errorText(e, t)) }
  }
  async function del(a: Account) {
    if (!window.confirm(t(`${a.login_id} 계정을 삭제할까요? (주문 내역은 유지됩니다)`, `Xóa tài khoản ${a.login_id}? (đơn hàng vẫn giữ)`))) return
    try { await callFunction('admin-users', { action: 'delete', user_id: a.id }); accounts.reload() }
    catch (e) { setErr(errorText(e, t)) }
  }

  return (
    <div className="space-y-5">
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-extrabold">{t('지점', 'Chi nhánh')}</h1>
          <Button variant="secondary" onClick={() => setEditBranch({ active: true, sort: branches.length + 1 })}><Plus className="size-4" />{t('지점 추가', 'Thêm CN')}</Button>
        </div>
        <Card className="divide-y divide-stone-100">
          {branches.map((b) => (
            <button key={b.id} onClick={() => setEditBranch(b)} className={`flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-stone-50 ${b.active ? '' : 'opacity-50'}`}>
              <div className="flex-1">
                <div className="font-bold">{b.name_ko} <span className="text-xs font-normal text-stone-400">{b.name_vi}</span></div>
                <div className="text-xs text-stone-500">{[b.owner_name, b.phone, b.address].filter(Boolean).join(' · ') || '-'}</div>
              </div>
              {!b.active && <span className="text-xs text-stone-500">{t('사용중지', 'Ngừng')}</span>}
            </button>
          ))}
        </Card>
      </section>

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-extrabold">{t('로그인 계정', 'Tài khoản')}</h2>
          <Button onClick={() => setNewAcc(true)}><UserPlus className="size-4" />{t('계정 발급', 'Tạo tài khoản')}</Button>
        </div>
        <ErrorBox>{err}</ErrorBox>
        {accounts.loading && !accounts.data ? <Spinner /> : accounts.error ? <ErrorBox>{errorText(accounts.error, t)}</ErrorBox> : (
          <Card className="divide-y divide-stone-100">
            {(accounts.data ?? []).map((a) => (
              <div key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-40 flex-1">
                  <div className="font-mono font-bold">{a.login_id}</div>
                  <div className="text-xs text-stone-500">
                    {a.role === 'admin' ? <span className="font-semibold text-orange-600">{t('관리자', 'Quản trị')}</span> : branchById.get(a.branch_id!)?.name_ko}
                    {a.display_name && a.display_name !== a.login_id && ` · ${a.display_name}`}
                  </div>
                  <div className="text-[11px] text-stone-400">{t('최근 로그인', 'Đăng nhập gần nhất')}: {a.last_sign_in_at ? fmtDateTime(a.last_sign_in_at) : '-'}</div>
                </div>
                <Button variant="ghost" className="px-2" onClick={() => resetPw(a)}><KeyRound className="size-4" />{t('비번 재설정', 'Đặt lại MK')}</Button>
                {a.id !== profile?.id && <Button variant="ghost" className="px-2 text-red-500" onClick={() => del(a)}><Trash2 className="size-4" /></Button>}
              </div>
            ))}
          </Card>
        )}
      </section>

      {editBranch && <BranchModal branch={editBranch} onClose={() => setEditBranch(null)} onSaved={() => { setEditBranch(null); reload() }} />}
      {newAcc && <AccountModal onClose={() => setNewAcc(false)} onSaved={() => { setNewAcc(false); accounts.reload() }} />}
    </div>
  )
}

function BranchModal({ branch, onClose, onSaved }: { branch: Partial<Branch>; onClose: () => void; onSaved: () => void }) {
  const { t } = useLang()
  const [f, setF] = useState(branch)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (k: keyof Branch, v: unknown) => setF((x) => ({ ...x, [k]: v }))
  async function save() {
    if (!f.name_ko) return setErr(t('지점명은 필수입니다.', 'Cần nhập tên chi nhánh.'))
    setBusy(true)
    const row = { name_ko: f.name_ko, name_vi: f.name_vi ?? '', owner_name: f.owner_name || null, phone: f.phone || null, address: f.address || null, active: f.active ?? true, sort: Number(f.sort) || 0 }
    const { error } = branch.id ? await supabase.from('branches').update(row).eq('id', branch.id) : await supabase.from('branches').insert(row)
    setBusy(false)
    if (error) return setErr(errorText(error, t))
    onSaved()
  }
  return (
    <Modal open onClose={onClose} title={branch.id ? t('지점 수정', 'Sửa chi nhánh') : t('지점 추가', 'Thêm chi nhánh')}
      footer={<><Button variant="secondary" className="flex-1" onClick={onClose}>{t('취소', 'Hủy')}</Button><Button className="flex-1" loading={busy} onClick={save}>{t('저장', 'Lưu')}</Button></>}>
      <div className="space-y-3">
        <Field label={t('지점명 (한국어)', 'Tên (KR)')}><input className={inputCls} value={f.name_ko ?? ''} onChange={(e) => set('name_ko', e.target.value)} /></Field>
        <Field label={t('지점명 (베트남어)', 'Tên (VN)')}><input className={inputCls} value={f.name_vi ?? ''} onChange={(e) => set('name_vi', e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('점주', 'Chủ CN')}><input className={inputCls} value={f.owner_name ?? ''} onChange={(e) => set('owner_name', e.target.value)} /></Field>
          <Field label={t('연락처', 'SĐT')}><input className={inputCls} value={f.phone ?? ''} onChange={(e) => set('phone', e.target.value)} /></Field>
        </div>
        <Field label={t('배송 주소', 'Địa chỉ giao hàng')}><input className={inputCls} value={f.address ?? ''} onChange={(e) => set('address', e.target.value)} /></Field>
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={f.active ?? true} onChange={(e) => set('active', e.target.checked)} />{t('사용중 (해제하면 주문 불가)', 'Đang hoạt động')}</label>
        <ErrorBox>{err}</ErrorBox>
      </div>
    </Modal>
  )
}

function AccountModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { t } = useLang()
  const { branches } = useAdmin()
  const [f, setF] = useState({ login_id: '', password: '', display_name: '', role: 'branch' as Role, branch_id: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  async function save() {
    setBusy(true); setErr('')
    try { await callFunction('admin-users', { action: 'create', ...f }); onSaved() }
    catch (e) { setErr(errorText(e, t)) }
    setBusy(false)
  }
  return (
    <Modal open onClose={onClose} title={t('계정 발급', 'Tạo tài khoản')}
      footer={<><Button variant="secondary" className="flex-1" onClick={onClose}>{t('취소', 'Hủy')}</Button><Button className="flex-1" loading={busy} onClick={save}>{t('발급', 'Tạo')}</Button></>}>
      <div className="space-y-3">
        <Field label={t('권한', 'Quyền')}>
          <select className={inputCls} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>
            <option value="branch">{t('가맹점', 'Chi nhánh')}</option>
            <option value="admin">{t('관리자 (본사·주문 처리 직원)', 'Quản trị (trụ sở / NV xử lý đơn)')}</option>
          </select>
        </Field>
        {f.role === 'branch' && (
          <Field label={t('지점', 'Chi nhánh')}>
            <select className={inputCls} value={f.branch_id} onChange={(e) => setF({ ...f, branch_id: e.target.value })}>
              <option value="">{t('선택', 'Chọn')}</option>
              {branches.filter((b) => b.active).map((b) => <option key={b.id} value={b.id}>{b.name_ko}</option>)}
            </select>
          </Field>
        )}
        <Field label={t('아이디', 'Tên đăng nhập')} hint={t('영문 소문자·숫자 (예: haiphong)', 'Chữ thường/số (VD: haiphong)')}>
          <input className={inputCls} autoCapitalize="none" value={f.login_id} onChange={(e) => setF({ ...f, login_id: e.target.value.toLowerCase() })} />
        </Field>
        <Field label={t('초기 비밀번호', 'Mật khẩu ban đầu')} hint={t('6자 이상. 점주에게 전달 후 변경하도록 안내하세요.', '≥ 6 ký tự.')}>
          <input className={inputCls} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        </Field>
        <Field label={t('표시 이름 (선택)', 'Tên hiển thị')}><input className={inputCls} value={f.display_name} onChange={(e) => setF({ ...f, display_name: e.target.value })} /></Field>
        <ErrorBox>{err}</ErrorBox>
      </div>
    </Modal>
  )
}
