-- =========================================================
-- 가맹점 소스 주문 시스템 : 기본 스키마
-- =========================================================

-- ---------- 지점 ----------
create table public.branches (
  id          uuid primary key default gen_random_uuid(),
  name_ko     text not null,
  name_vi     text not null default '',
  owner_name  text,
  phone       text,
  address     text,
  active      boolean not null default true,
  sort        int not null default 0,
  created_at  timestamptz not null default now()
);

-- ---------- 사용자 프로필 (auth.users 1:1) ----------
create table public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  login_id      text not null unique,
  display_name  text not null default '',
  role          text not null default 'branch' check (role in ('admin', 'branch')),
  branch_id     uuid references public.branches(id),
  created_at    timestamptz not null default now(),
  constraint branch_user_needs_branch check (role = 'admin' or branch_id is not null)
);

-- ---------- 카테고리 / 상품 ----------
create table public.categories (
  id       serial primary key,
  code     text not null unique,
  name_ko  text not null,
  name_vi  text not null,
  sort     int not null default 0
);

create table public.products (
  id              uuid primary key default gen_random_uuid(),
  category_id     int references public.categories(id),
  name_ko         text not null,
  name_vi         text not null,
  unit            text not null,                       -- 예: 10kg, 1ea, 5000ea
  price           bigint not null check (price >= 0),  -- VND, 단위당
  qty_step        numeric(6,2) not null default 1 check (qty_step > 0),
  quick_qty       int[],                               -- 빠른 수량 버튼 (예: {50,100,200})
  description_ko  text,
  description_vi  text,
  image_url       text,
  active          boolean not null default true,
  sort            int not null default 0,
  legacy_key      text unique,                         -- 구글폼 이관용 키
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table public.price_history (
  id          bigserial primary key,
  product_id  uuid not null references public.products(id) on delete cascade,
  old_price   bigint,
  new_price   bigint not null,
  changed_at  timestamptz not null default now(),
  changed_by  uuid
);

-- ---------- 주문 ----------
create table public.orders (
  id           uuid primary key default gen_random_uuid(),
  order_no     text not null unique,
  branch_id    uuid not null references public.branches(id),
  created_by   uuid references auth.users(id) on delete set null,
  status       text not null default 'submitted'
               check (status in ('submitted', 'confirmed', 'shipped', 'completed', 'cancelled')),
  note         text,
  admin_note   text,
  total        bigint not null default 0,
  paid_at      timestamptz,
  paid_by      uuid,
  source       text not null default 'app' check (source in ('app', 'google_form', 'admin')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index orders_branch_created on public.orders (branch_id, created_at desc);
create index orders_unpaid on public.orders (branch_id) where paid_at is null and status <> 'cancelled';

create table public.order_items (
  id          bigserial primary key,
  order_id    uuid not null references public.orders(id) on delete cascade,
  product_id  uuid references public.products(id) on delete set null,
  name_ko     text not null,
  name_vi     text not null,
  unit        text not null,
  unit_price  bigint not null,
  qty         numeric(10,2) not null check (qty > 0),
  line_total  bigint not null
);
create index order_items_order on public.order_items (order_id);
create index order_items_product on public.order_items (product_id);

create table public.order_logs (
  id         bigserial primary key,
  order_id   uuid not null references public.orders(id) on delete cascade,
  action     text not null,
  detail     jsonb,
  actor      uuid,
  created_at timestamptz not null default now()
);
create index order_logs_order on public.order_logs (order_id);

-- ---------- 즐겨찾기 (지점 단위 공유) ----------
create table public.favorites (
  branch_id   uuid not null references public.branches(id) on delete cascade,
  product_id  uuid not null references public.products(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (branch_id, product_id)
);

-- ---------- 웹푸시 구독 ----------
create table public.push_subscriptions (
  id          bigserial primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  user_agent  text,
  created_at  timestamptz not null default now()
);

-- ---------- 공지 ----------
create table public.notices (
  id          bigserial primary key,
  body_ko     text not null,
  body_vi     text not null default '',
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

-- ---------- 설정 (본사명, 입금계좌 등) ----------
create table public.app_settings (
  key    text primary key,
  value  text not null default ''
);
insert into public.app_settings (key, value) values
  ('company_name', '본사'),
  ('company_info', ''),
  ('bank_info', '');

-- =========================================================
-- 헬퍼 함수
-- =========================================================
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- 프로필이 있는 (본사가 발급한) 계정인지
create or replace function public.has_profile() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid());
$$;

create or replace function public.my_branch() returns uuid
language sql stable security definer set search_path = public as $$
  select branch_id from public.profiles where id = auth.uid();
$$;

-- 가격 변경 이력 + updated_at
create or replace function public.tg_products_price() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if new.price is distinct from old.price then
    insert into public.price_history (product_id, old_price, new_price, changed_by)
    values (new.id, old.price, new.price, auth.uid());
  end if;
  return new;
end $$;
create trigger products_price_before before update on public.products
  for each row execute function public.tg_products_price();
create or replace function public.tg_products_price_after() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.price_history (product_id, old_price, new_price, changed_by)
  values (new.id, null, new.price, auth.uid());
  return new;
end $$;
create trigger products_price_after_insert after insert on public.products
  for each row execute function public.tg_products_price_after();

-- =========================================================
-- RLS
-- =========================================================
alter table public.branches           enable row level security;
alter table public.profiles           enable row level security;
alter table public.categories         enable row level security;
alter table public.products           enable row level security;
alter table public.price_history      enable row level security;
alter table public.orders             enable row level security;
alter table public.order_items        enable row level security;
alter table public.order_logs         enable row level security;
alter table public.favorites          enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.notices            enable row level security;
alter table public.app_settings       enable row level security;

-- 지점
create policy branches_read on public.branches for select to authenticated
  using (public.is_admin() or id = public.my_branch());
create policy branches_admin on public.branches for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 프로필
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy profiles_admin on public.profiles for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 카테고리/상품: 로그인 사용자 읽기, 관리자 쓰기
create policy categories_read on public.categories for select to authenticated using (public.has_profile());
create policy categories_admin on public.categories for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy products_read on public.products for select to authenticated
  using ((active and public.has_profile()) or public.is_admin());
create policy products_admin on public.products for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy price_history_admin on public.price_history for select to authenticated
  using (public.is_admin());

-- 주문: 읽기만 직접, 쓰기는 RPC 로만 (관리자는 메모 수정 허용)
create policy orders_read on public.orders for select to authenticated
  using (public.is_admin() or branch_id = public.my_branch());
create policy orders_admin_update on public.orders for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy order_items_read on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id
                 and (public.is_admin() or o.branch_id = public.my_branch())));
create policy order_logs_read on public.order_logs for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id
                 and (public.is_admin() or o.branch_id = public.my_branch())));

-- 즐겨찾기
create policy favorites_own on public.favorites for all to authenticated
  using (branch_id = public.my_branch()) with check (branch_id = public.my_branch());

-- 푸시 구독
create policy push_own on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 공지
create policy notices_read on public.notices for select to authenticated
  using ((active and public.has_profile()) or public.is_admin());
create policy notices_admin on public.notices for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 설정
create policy settings_read on public.app_settings for select to authenticated using (public.has_profile());
create policy settings_admin on public.app_settings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 익명 사용자는 아무것도 못 봄
revoke all on all tables in schema public from anon;

-- =========================================================
-- 주문 RPC
-- =========================================================

-- 내부: 품목 배열 검증 후 order_items 기록, 합계 반환
create or replace function public._write_items(p_order_id uuid, p_items jsonb)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  it jsonb;
  pr public.products%rowtype;
  q numeric;
  v_total bigint := 0;
  v_line bigint;
  v_seen uuid[] := '{}';
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'EMPTY_ORDER';
  end if;
  delete from public.order_items where order_id = p_order_id;
  for it in select * from jsonb_array_elements(p_items) loop
    select * into pr from public.products where id = (it->>'product_id')::uuid;
    if not found then raise exception 'PRODUCT_NOT_FOUND'; end if;
    if pr.id = any(v_seen) then raise exception 'DUPLICATE_PRODUCT'; end if;
    v_seen := v_seen || pr.id;
    -- 판매중지 상품은 관리자만 담을 수 있음
    if not pr.active and not public.is_admin() then raise exception 'PRODUCT_INACTIVE:%', pr.name_ko; end if;
    q := (it->>'qty')::numeric;
    if q is null or q <= 0 then raise exception 'INVALID_QTY'; end if;
    if q > 100000 then raise exception 'QTY_TOO_LARGE'; end if;
    if mod(q, pr.qty_step) <> 0 then raise exception 'QTY_STEP:%', pr.name_ko; end if;
    v_line := round(pr.price * q);
    insert into public.order_items (order_id, product_id, name_ko, name_vi, unit, unit_price, qty, line_total)
    values (p_order_id, pr.id, pr.name_ko, pr.name_vi, pr.unit, pr.price, q, v_line);
    v_total := v_total + v_line;
  end loop;
  return v_total;
end $$;
revoke execute on function public._write_items(uuid, jsonb) from public, anon, authenticated;

-- 주문번호: YYMMDD-NNN (베트남 시간 기준)
create or replace function public._next_order_no() returns text
language plpgsql security definer set search_path = public as $$
declare
  v_prefix text := to_char(now() at time zone 'Asia/Ho_Chi_Minh', 'YYMMDD');
  v_n int;
begin
  perform pg_advisory_xact_lock(hashtext('order_no_' || v_prefix));
  select coalesce(max(split_part(order_no, '-', 2)::int), 0) + 1 into v_n
    from public.orders where order_no like v_prefix || '-%';
  return v_prefix || '-' || lpad(v_n::text, 3, '0');
end $$;
revoke execute on function public._next_order_no() from public, anon, authenticated;

-- 주문 등록 (가맹점 / 관리자 대리 주문)
create or replace function public.place_order(p_items jsonb, p_note text default null, p_branch_id uuid default null)
returns public.orders language plpgsql security definer set search_path = public as $$
declare
  v_branch uuid;
  v_order public.orders;
  v_total bigint;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if public.is_admin() then
    v_branch := coalesce(p_branch_id, public.my_branch());
  else
    v_branch := public.my_branch();
  end if;
  if v_branch is null then raise exception 'NO_BRANCH'; end if;
  if not exists (select 1 from public.branches where id = v_branch and active) then
    raise exception 'BRANCH_INACTIVE';
  end if;

  insert into public.orders (order_no, branch_id, created_by, note, source)
  values (public._next_order_no(), v_branch, auth.uid(), nullif(trim(p_note), ''),
          case when public.is_admin() then 'admin' else 'app' end)
  returning * into v_order;

  v_total := public._write_items(v_order.id, p_items);
  update public.orders set total = v_total where id = v_order.id returning * into v_order;
  insert into public.order_logs (order_id, action, actor, detail)
  values (v_order.id, 'created', auth.uid(), jsonb_build_object('total', v_total));
  return v_order;
end $$;

-- 주문 수정: 가맹점은 '접수(submitted)' 상태일 때만, 관리자는 취소 외 언제나
create or replace function public.update_order(p_order_id uuid, p_items jsonb, p_note text default null)
returns public.orders language plpgsql security definer set search_path = public as $$
declare
  v_order public.orders;
  v_old bigint;
  v_total bigint;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if not public.is_admin() then
    if v_order.branch_id is distinct from public.my_branch() then raise exception 'FORBIDDEN'; end if;
    if v_order.status <> 'submitted' then raise exception 'ORDER_LOCKED'; end if;
  end if;
  if v_order.status = 'cancelled' then raise exception 'ORDER_CANCELLED'; end if;
  v_old := v_order.total;
  v_total := public._write_items(p_order_id, p_items);
  update public.orders set total = v_total, note = nullif(trim(p_note), ''), updated_at = now()
    where id = p_order_id returning * into v_order;
  insert into public.order_logs (order_id, action, actor, detail)
  values (p_order_id, 'edited', auth.uid(), jsonb_build_object('old_total', v_old, 'total', v_total));
  return v_order;
end $$;

-- 주문 취소
create or replace function public.cancel_order(p_order_id uuid)
returns public.orders language plpgsql security definer set search_path = public as $$
declare v_order public.orders;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if not public.is_admin() then
    if v_order.branch_id is distinct from public.my_branch() then raise exception 'FORBIDDEN'; end if;
    if v_order.status <> 'submitted' then raise exception 'ORDER_LOCKED'; end if;
  end if;
  if v_order.paid_at is not null then raise exception 'ORDER_PAID'; end if;
  update public.orders set status = 'cancelled', updated_at = now() where id = p_order_id returning * into v_order;
  insert into public.order_logs (order_id, action, actor) values (p_order_id, 'cancelled', auth.uid());
  return v_order;
end $$;

-- 상태 변경 (관리자)
create or replace function public.set_order_status(p_order_ids uuid[], p_status text)
returns int language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_status not in ('submitted', 'confirmed', 'shipped', 'completed', 'cancelled') then
    raise exception 'INVALID_STATUS';
  end if;
  update public.orders set status = p_status, updated_at = now()
    where id = any(p_order_ids) and status <> p_status
      and not (p_status = 'cancelled' and paid_at is not null);
  get diagnostics v_n = row_count;
  insert into public.order_logs (order_id, action, actor, detail)
    select unnest(p_order_ids), 'status', auth.uid(), jsonb_build_object('status', p_status);
  return v_n;
end $$;

-- 결제 완료 / 취소 (관리자)
create or replace function public.mark_paid(p_order_ids uuid[], p_paid boolean default true)
returns int language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_paid then
    update public.orders set paid_at = now(), paid_by = auth.uid(), updated_at = now()
      where id = any(p_order_ids) and paid_at is null and status <> 'cancelled';
  else
    update public.orders set paid_at = null, paid_by = null, updated_at = now()
      where id = any(p_order_ids) and paid_at is not null;
  end if;
  get diagnostics v_n = row_count;
  insert into public.order_logs (order_id, action, actor, detail)
    select unnest(p_order_ids), case when p_paid then 'paid' else 'unpaid' end, auth.uid(), null;
  return v_n;
end $$;

-- 자주 주문한 품목 (최근 N일)
create or replace function public.frequent_items(p_days int default 180, p_branch_id uuid default null)
returns table (product_id uuid, order_count bigint, total_qty numeric, last_qty numeric, last_ordered timestamptz)
language sql stable security definer set search_path = public as $$
  with b as (
    select case when public.is_admin() then coalesce(p_branch_id, public.my_branch()) else public.my_branch() end as id
  ), x as (
    select oi.product_id, oi.qty, o.created_at,
           row_number() over (partition by oi.product_id order by o.created_at desc) as rn
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
    where o.branch_id = (select id from b)
      and o.status <> 'cancelled'
      and o.created_at > now() - make_interval(days => p_days)
      and oi.product_id is not null
  )
  select product_id, count(*), sum(qty), max(qty) filter (where rn = 1), max(created_at)
  from x group by product_id
  order by count(*) desc, max(created_at) desc;
$$;

-- 생산/출고 집계 (관리자): 기간 내 상품별 합계
create or replace function public.production_summary(p_from timestamptz, p_to timestamptz, p_statuses text[] default array['submitted','confirmed','shipped','completed'])
returns table (product_id uuid, name_ko text, name_vi text, unit text, total_qty numeric, order_count bigint, amount bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  return query
    select oi.product_id, max(oi.name_ko), max(oi.name_vi), max(oi.unit), sum(oi.qty), count(distinct o.id), sum(oi.line_total)::bigint
    from public.order_items oi join public.orders o on o.id = oi.order_id
    where o.created_at >= p_from and o.created_at < p_to and o.status = any(p_statuses)
    group by oi.product_id
    order by max(oi.name_ko);
end $$;

grant execute on function public.place_order(jsonb, text, uuid) to authenticated;
grant execute on function public.update_order(uuid, jsonb, text) to authenticated;
grant execute on function public.cancel_order(uuid) to authenticated;
grant execute on function public.set_order_status(uuid[], text) to authenticated;
grant execute on function public.mark_paid(uuid[], boolean) to authenticated;
grant execute on function public.frequent_items(int, uuid) to authenticated;
grant execute on function public.production_summary(timestamptz, timestamptz, text[]) to authenticated;
revoke execute on function public.place_order(jsonb, text, uuid) from anon;
revoke execute on function public.update_order(uuid, jsonb, text) from anon;
revoke execute on function public.cancel_order(uuid) from anon;
revoke execute on function public.set_order_status(uuid[], text) from anon;
revoke execute on function public.mark_paid(uuid[], boolean) from anon;
revoke execute on function public.frequent_items(int, uuid) from anon;
revoke execute on function public.production_summary(timestamptz, timestamptz, text[]) from anon;

-- =========================================================
-- Realtime (관리자 화면 새 주문 자동 갱신) — Supabase 전용
-- =========================================================
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    execute 'alter publication supabase_realtime add table public.orders';
  end if;
end $$;

-- =========================================================
-- 상품 사진 저장소 — Supabase 전용
-- =========================================================
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public) values ('product-images', 'product-images', true)
      on conflict (id) do nothing;
    execute $p$create policy product_images_read on storage.objects for select
      using (bucket_id = 'product-images')$p$;
    execute $p$create policy product_images_admin_insert on storage.objects for insert to authenticated
      with check (bucket_id = 'product-images' and public.is_admin())$p$;
    execute $p$create policy product_images_admin_update on storage.objects for update to authenticated
      using (bucket_id = 'product-images' and public.is_admin())$p$;
    execute $p$create policy product_images_admin_delete on storage.objects for delete to authenticated
      using (bucket_id = 'product-images' and public.is_admin())$p$;
  end if;
end $$;
