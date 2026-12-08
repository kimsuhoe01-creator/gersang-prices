# 가맹점 소스 주문 웹앱

가맹점이 휴대폰·PC에서 소스/자재를 주문하고, 본사가 주문·미수금·생산량을 관리하는 웹앱(PWA).

- **가맹점**: 사진 있는 상품 목록, 자주 주문/즐겨찾기/검색, 지난 주문 다시 담기, 장바구니, 계산서, 주문 수정·취소(본사 확인 전), 주문 내역, 미수금
- **본사(관리자)**: 대시보드, 주문 관리(상태 변경·일괄 처리·CSV), 대리 주문 입력, 미수금·결제 완료 처리, 생산·출고 집계, 상품(사진·가격·판매중지, 가격 이력), 지점·계정 발급, 공지, 계산서 정보
- **알림**: 웹푸시 — 새 주문 → 관리자 휴대폰 / 상태 변경 → 해당 지점

## 구성

| 부분 | 기술 |
|---|---|
| 화면 | React + Vite + Tailwind, PWA(홈 화면 설치, 푸시) |
| DB·로그인·사진 | Supabase (Postgres + RLS, Auth, Storage) |
| 서버 함수 | Supabase Edge Functions: `admin-users`(계정 관리), `notify`(웹푸시) |
| 호스팅 | Cloudflare Pages (무료, 상업 이용 가능) |

로그인 아이디는 내부적으로 `아이디@sauce-order.invalid` 이메일로 저장된다(메일 발송 없음).

## 폴더

- `supabase/migrations/0001_init.sql` — 테이블, 권한(RLS), 주문 RPC
- `supabase/functions/` — Edge Functions
- `scripts/build_seed.py` — 상품·지점 기본 데이터와 구글폼 과거 주문 이관 SQL 생성
- `private/` — **git 제외**. 단가·주문 이력 SQL (공개 저장소에 올리지 않음)

## 배포 순서

1. Supabase 프로젝트 생성 (Region: Southeast Asia (Singapore))
2. Authentication → Sign In / Providers → **Allow new users to sign up 끄기** (본사 발급 계정만 사용)
3. SQL 실행: `0001_init.sql` → `private/0002_seed.sql` → `private/0003_import_google_form.sql`
4. Edge Functions 배포: `supabase functions deploy admin-users notify`
   - 비밀값: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`
5. 첫 관리자 계정: Auth 에서 `admin@sauce-order.invalid` 사용자 생성 후
   `insert into profiles (id, login_id, display_name, role) values ('<user id>', 'admin', '본사', 'admin');`
6. Cloudflare Pages: 저장소 연결, Root directory `sauce-order`, Build `npm run build`, Output `dist`,
   환경변수 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_VAPID_PUBLIC_KEY`
7. GitHub Secrets `SAUCE_SUPABASE_URL`, `SAUCE_SUPABASE_ANON_KEY` → 무료 플랜 자동정지 방지(3일마다 호출)

## 로컬 개발

`.env.example` 을 `.env.local` 로 복사해 값 입력 후 `npm install && npm run dev`.
