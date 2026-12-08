import { createContext, useContext, useState, type ReactNode } from 'react'

export type Lang = 'ko' | 'vi'
interface LangCtx {
  lang: Lang
  setLang: (l: Lang) => void
  /** t('한국어', 'Tiếng Việt') */
  t: (ko: string, vi: string) => string
  /** 객체의 name_ko / name_vi 중 현재 언어 */
  pick: <T extends object>(o: T | null | undefined, field?: string) => string
  /** 반대 언어 (보조 표기용) */
  other: <T extends object>(o: T | null | undefined, field?: string) => string
}

const Ctx = createContext<LangCtx>(null as unknown as LangCtx)

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => (localStorage.getItem('lang') as Lang) || 'ko')
  const setLang = (l: Lang) => {
    localStorage.setItem('lang', l)
    document.documentElement.lang = l
    setLangState(l)
  }
  const get = (o: object | null | undefined, field: string, l: Lang) =>
    String((o as Record<string, unknown> | null | undefined)?.[`${field}_${l}`] ?? '')
  const value: LangCtx = {
    lang,
    setLang,
    t: (ko, vi) => (lang === 'ko' ? ko : vi),
    pick: (o, field = 'name') => get(o, field, lang) || get(o, field, lang === 'ko' ? 'vi' : 'ko'),
    other: (o, field = 'name') => get(o, field, lang === 'ko' ? 'vi' : 'ko'),
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useLang = () => useContext(Ctx)

export const STATUS_LABEL: Record<string, [string, string]> = {
  submitted: ['접수 대기', 'Chờ xác nhận'],
  confirmed: ['주문 확인', 'Đã xác nhận'],
  shipped: ['출고됨', 'Đã xuất hàng'],
  completed: ['배송 완료', 'Đã giao'],
  cancelled: ['취소됨', 'Đã hủy'],
}

/** 서버 오류 코드 → 사용자 메시지 */
export function errorText(e: unknown, t: LangCtx['t']): string {
  const msg = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e)
  const [code, arg] = msg.split(':')
  const map: Record<string, [string, string]> = {
    EMPTY_ORDER: ['장바구니가 비어 있습니다.', 'Giỏ hàng đang trống.'],
    PRODUCT_INACTIVE: [`판매 중지된 상품이 있습니다: ${arg}`, `Có sản phẩm ngừng bán: ${arg}`],
    PRODUCT_NOT_FOUND: ['없는 상품이 포함되어 있습니다. 새로고침 해주세요.', 'Có sản phẩm không tồn tại. Vui lòng tải lại.'],
    QTY_STEP: [`수량 단위가 맞지 않습니다: ${arg}`, `Số lượng không đúng bước: ${arg}`],
    INVALID_QTY: ['수량을 확인해주세요.', 'Vui lòng kiểm tra số lượng.'],
    ORDER_LOCKED: ['본사에서 이미 확인한 주문이라 수정·취소할 수 없습니다. 본사에 연락해주세요.', 'Đơn đã được xác nhận, không thể sửa/hủy. Vui lòng liên hệ trụ sở.'],
    ORDER_PAID: ['결제 완료된 주문은 취소할 수 없습니다.', 'Đơn đã thanh toán không thể hủy.'],
    FORBIDDEN: ['권한이 없습니다.', 'Không có quyền.'],
    NO_BRANCH: ['지점이 연결되지 않은 계정입니다.', 'Tài khoản chưa gắn chi nhánh.'],
    BRANCH_INACTIVE: ['사용 중지된 지점입니다.', 'Chi nhánh đã ngừng hoạt động.'],
    'Invalid login credentials': ['아이디 또는 비밀번호가 틀렸습니다.', 'Sai tên đăng nhập hoặc mật khẩu.'],
    INVALID_LOGIN_ID: ['아이디는 영문 소문자·숫자 3~32자로 입력하세요.', 'Tên đăng nhập: 3–32 ký tự chữ thường/số.'],
    LOGIN_ID_TAKEN: ['이미 사용 중인 아이디입니다.', 'Tên đăng nhập đã tồn tại.'],
    PASSWORD_TOO_SHORT: ['비밀번호는 6자 이상이어야 합니다.', 'Mật khẩu tối thiểu 6 ký tự.'],
    BRANCH_REQUIRED: ['지점을 선택하세요.', 'Vui lòng chọn chi nhánh.'],
    'Failed to fetch': ['인터넷 연결을 확인해주세요.', 'Vui lòng kiểm tra kết nối mạng.'],
  }
  const hit = map[code] ?? map[msg]
  return hit ? t(hit[0], hit[1]) : msg
}
