/* =====================================================================
   Supabase 초기 설정 SQL (연결 설정 창의 [초기 설정 SQL 복사] — SQL Editor에서 한 번 실행, 다시 실행해도 자료는 그대로)
   - 표: pay_staff(직원·역할·접근 사업) · pay_apps(신청서) · pay_cvs(강사 이력) · pay_store(작업 자료) · pay_meta(암호 문구 확인용)
   - 권한(RBAC)은 서버가 지킴: 직원 목록에 있고(active) 초기 비밀번호를 바꾼 사람만 자료를 읽음, 쓰기는 관리자·담당자만,
     행의 사업 구분(biz)이 그 직원의 접근 사업에 있어야 함(관리자는 전체, biz = '' 는 공용, '@…'(사업 설정표 '@cfg')는 모두 읽고 관리자만 씀)
   - 가입은 누구나 할 수 있지만(프로그램 안에서 계정을 만들려면 필요) 직원 목록에 없는 계정은 아무것도 못 함
   - 직원 목록은 함수로만 바꿈(관리자만): pay_staff_add · pay_staff_set · pay_staff_reset. 첫 관리자는 목록이 비었을 때 pay_claim_admin
   - 시험: tests/t_dbsql.py (PGlite로 이 SQL을 실제로 실행해 역할별 읽기·쓰기를 확인)
   ===================================================================== */
const DB_SQL = `-- 호서대학교 강사료·자문료 통합 처리 시스템: Supabase 초기 설정 (SQL Editor에서 한 번 실행)
create table if not exists public.pay_staff (
  uid uuid primary key, name text not null unique,
  role text not null default 'editor' check (role in ('admin', 'editor', 'viewer')),
  biz text[] not null default '{}', active boolean not null default true,
  must_change boolean not null default true, init_pw text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), updated_by text
);
create table if not exists public.pay_apps (
  id text primary key, biz text not null, ym text not null, kind text not null,
  name text, birth text, role text, program text, place text, amt bigint,
  data jsonb not null, secret text,
  updated_at timestamptz not null default now(), updated_by text
);
create table if not exists public.pay_cvs (
  id text primary key, name text, data jsonb not null, secret text,
  updated_at timestamptz not null default now(), updated_by text
);
create table if not exists public.pay_meta ( k text primary key, v text not null );
-- 작업 자료(수기 입력 · 불러온 기안 · 처리 현황 · 양식): 행마다 암호문 하나(12MB까지), biz = 사업 구분('' 는 공용)
create table if not exists public.pay_store (
  id text primary key, rev text not null, biz text not null default '',
  secret text not null check (length(secret) < 12000000),
  updated_at timestamptz not null default now(), updated_by text
);
alter table public.pay_store add column if not exists biz text not null default '';

-- 권한 확인 함수 (표의 규칙에서 씀)
create or replace function public.pay_me() returns public.pay_staff
  language sql stable security definer set search_path = '' as
  $$ select s from public.pay_staff s where s.uid = auth.uid() $$;
create or replace function public.pay_ok() returns boolean
  language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from public.pay_staff s where s.uid = auth.uid() and s.active and not s.must_change) $$;
create or replace function public.pay_admin() returns boolean
  language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from public.pay_staff s where s.uid = auth.uid() and s.active and not s.must_change and s.role = 'admin') $$;
create or replace function public.pay_read(b text) returns boolean
  language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from public.pay_staff s where s.uid = auth.uid() and s.active and not s.must_change
       and (s.role = 'admin' or coalesce(b, '') = '' or b like '@%' or b = any (s.biz))) $$;
create or replace function public.pay_write(b text) returns boolean
  language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from public.pay_staff s where s.uid = auth.uid() and s.active and not s.must_change
       and (s.role = 'admin' or (s.role = 'editor' and b not like '@%' and (coalesce(b, '') = '' or b = any (s.biz))))) $$;

-- 직원 목록이 비었는가(첫 관리자 등록 안내용 — 로그인 전에도 물어볼 수 있음)
create or replace function public.pay_setup_open() returns boolean
  language sql stable security definer set search_path = '' as
  $$ select not exists (select 1 from public.pay_staff) $$;
-- 첫 관리자: 직원 목록이 비었을 때만
create or replace function public.pay_claim_admin(p_name text) returns public.pay_staff
  language plpgsql security definer set search_path = '' as $$
declare r public.pay_staff;
begin
  if auth.uid() is null then raise exception 'PAY_LOGIN'; end if;
  lock table public.pay_staff in exclusive mode;
  if exists (select 1 from public.pay_staff) then raise exception 'PAY_NOT_EMPTY'; end if;
  insert into public.pay_staff (uid, name, role, must_change, updated_by)
    values (auth.uid(), btrim(p_name), 'admin', false, btrim(p_name)) returning * into r;
  return r;
end $$;
-- 직원 추가(관리자): 프로그램이 만든 계정(p_uid)을 목록에 올림. 초기 비밀번호 상태로 시작
create or replace function public.pay_staff_add(p_uid uuid, p_name text, p_role text, p_biz text[], p_init text) returns public.pay_staff
  language plpgsql security definer set search_path = '' as $$
declare r public.pay_staff;
begin
  if not public.pay_admin() then raise exception 'PAY_ADMIN_ONLY'; end if;
  if not exists (select 1 from auth.users u where u.id = p_uid) then raise exception 'PAY_NO_USER'; end if;
  update auth.users set email_confirmed_at = coalesce(email_confirmed_at, now()) where id = p_uid;
  insert into public.pay_staff (uid, name, role, biz, must_change, init_pw, updated_by)
    values (p_uid, btrim(p_name), p_role, coalesce(p_biz, '{}'), true, p_init, (public.pay_me()).name) returning * into r;
  return r;
end $$;
-- 역할 · 접근 사업 · 사용 중지 바꾸기(관리자). 마지막 관리자는 내리거나 중지할 수 없음
create or replace function public.pay_staff_set(p_uid uuid, p_role text, p_biz text[], p_active boolean) returns public.pay_staff
  language plpgsql security definer set search_path = '' as $$
declare r public.pay_staff;
begin
  if not public.pay_admin() then raise exception 'PAY_ADMIN_ONLY'; end if;
  lock table public.pay_staff in exclusive mode;
  if (p_role <> 'admin' or not p_active)
     and not exists (select 1 from public.pay_staff s where s.uid <> p_uid and s.role = 'admin' and s.active) then
    raise exception 'PAY_LAST_ADMIN';
  end if;
  update public.pay_staff set role = p_role, biz = coalesce(p_biz, '{}'), active = p_active,
    updated_at = now(), updated_by = (public.pay_me()).name where uid = p_uid returning * into r;
  if r.uid is null then raise exception 'PAY_NO_USER'; end if;
  if not p_active then delete from auth.sessions where user_id = p_uid; end if;
  return r;
end $$;
-- 비밀번호 초기화(관리자): 초기 비밀번호로 되돌리고 로그인된 PC를 모두 끊음
create or replace function public.pay_staff_reset(p_uid uuid, p_init text) returns public.pay_staff
  language plpgsql security definer set search_path = '' as $$
declare r public.pay_staff;
begin
  if not public.pay_admin() then raise exception 'PAY_ADMIN_ONLY'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_init, extensions.gen_salt('bf')), updated_at = now() where id = p_uid;
  delete from auth.sessions where user_id = p_uid;
  update public.pay_staff set must_change = true, init_pw = p_init, updated_at = now(), updated_by = (public.pay_me()).name
    where uid = p_uid returning * into r;
  if r.uid is null then raise exception 'PAY_NO_USER'; end if;
  return r;
end $$;
-- 새 비밀번호를 정한 뒤 부름: 아직 초기 비밀번호 그대로면 풀어 주지 않음
create or replace function public.pay_pw_done() returns public.pay_staff
  language plpgsql security definer set search_path = '' as $$
declare r public.pay_staff; h text;
begin
  select * into r from public.pay_staff where uid = auth.uid();
  if r.uid is null then raise exception 'PAY_NO_USER'; end if;
  select u.encrypted_password into h from auth.users u where u.id = r.uid;
  if r.init_pw is not null and h = extensions.crypt(r.init_pw, h) then raise exception 'PAY_SAME_PW'; end if;
  update public.pay_staff set must_change = false, init_pw = null, updated_at = now() where uid = r.uid returning * into r;
  return r;
end $$;

-- 표의 규칙(RLS): 모든 표에 켜고, 직원 확인 함수를 거친 요청만 통과
alter table public.pay_staff enable row level security;
alter table public.pay_apps enable row level security;
alter table public.pay_cvs enable row level security;
alter table public.pay_meta enable row level security;
alter table public.pay_store enable row level security;
do $$ declare t text; p record; begin
  foreach t in array array['pay_staff', 'pay_apps', 'pay_cvs', 'pay_meta', 'pay_store'] loop
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', p.policyname, t);
    end loop;
  end loop;
end $$;
create policy "staff read" on public.pay_staff for select to authenticated using (uid = auth.uid() or public.pay_admin());
create policy "apps read" on public.pay_apps for select to authenticated using (public.pay_read(biz));
create policy "apps add" on public.pay_apps for insert to authenticated with check (public.pay_write(biz));
create policy "apps edit" on public.pay_apps for update to authenticated using (public.pay_write(biz)) with check (public.pay_write(biz));
create policy "apps del" on public.pay_apps for delete to authenticated using (public.pay_write(biz));
create policy "store read" on public.pay_store for select to authenticated using (public.pay_read(biz));
create policy "store add" on public.pay_store for insert to authenticated with check (public.pay_write(biz));
create policy "store edit" on public.pay_store for update to authenticated using (public.pay_write(biz)) with check (public.pay_write(biz));
create policy "store del" on public.pay_store for delete to authenticated using (public.pay_write(biz));
create policy "cvs read" on public.pay_cvs for select to authenticated using (public.pay_read(''));
create policy "cvs add" on public.pay_cvs for insert to authenticated with check (public.pay_write(''));
create policy "cvs edit" on public.pay_cvs for update to authenticated using (public.pay_write('')) with check (public.pay_write(''));
create policy "cvs del" on public.pay_cvs for delete to authenticated using (public.pay_write(''));
create policy "meta read" on public.pay_meta for select to authenticated using (public.pay_read(''));
create policy "meta add" on public.pay_meta for insert to authenticated with check (public.pay_write(''));

revoke all on public.pay_staff, public.pay_apps, public.pay_cvs, public.pay_meta, public.pay_store from anon, authenticated;
grant select on public.pay_staff to authenticated;
grant select, insert, update, delete on public.pay_apps, public.pay_cvs, public.pay_store to authenticated;
grant select, insert on public.pay_meta to authenticated;
revoke all on function public.pay_me(), public.pay_ok(), public.pay_admin(), public.pay_read(text), public.pay_write(text),
  public.pay_setup_open(), public.pay_claim_admin(text), public.pay_staff_add(uuid, text, text, text[], text),
  public.pay_staff_set(uuid, text, text[], boolean), public.pay_staff_reset(uuid, text), public.pay_pw_done() from public, anon;
grant execute on function public.pay_me(), public.pay_ok(), public.pay_admin(), public.pay_read(text), public.pay_write(text),
  public.pay_claim_admin(text), public.pay_staff_add(uuid, text, text, text[], text),
  public.pay_staff_set(uuid, text, text[], boolean), public.pay_staff_reset(uuid, text), public.pay_pw_done() to authenticated;
grant execute on function public.pay_setup_open() to anon, authenticated;
-- 내용은 모두 암호문(secret)이라 서버에서 이름·금액으로 모아 보는 표는 두지 않음 (예전 pay_monthly 보기는 지움)
drop view if exists public.pay_monthly;
`;
