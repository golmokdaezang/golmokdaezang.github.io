-- 선택 설치: 기존 books/posts/profile/인증 테이블은 수정하지 않습니다.
-- 기존 Supabase SQL Editor에서 소유자가 직접 검토 후 실행할 때만 새 설정 전용 테이블 생성.
-- 공개 데이터: 아이콘 배치, 공개 메모, 공개 직원증, 검색 이스터에그.
-- private 데이터: 관리자 전용 메모. 공개 검색과 완전히 분리.
begin;
create table if not exists public.marine_workstation_settings_v1 (
  scope text primary key check (scope in ('public','private')),
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object')
);
alter table public.marine_workstation_settings_v1 enable row level security;
-- 이 신규 테이블에 대해서만 접근 권한을 명시적으로 부여.
revoke all on public.marine_workstation_settings_v1 from anon, authenticated;
grant select on public.marine_workstation_settings_v1 to anon;
grant select, insert, update on public.marine_workstation_settings_v1 to authenticated;
-- 정책을 재설치할 수 있도록 이 전용 테이블의 지정된 정책만 교체.
drop policy if exists marine_ws_public_read on public.marine_workstation_settings_v1;
drop policy if exists marine_ws_admin_read on public.marine_workstation_settings_v1;
drop policy if exists marine_ws_admin_insert on public.marine_workstation_settings_v1;
drop policy if exists marine_ws_admin_update on public.marine_workstation_settings_v1;
create policy marine_ws_public_read on public.marine_workstation_settings_v1 for select to anon, authenticated using (scope = 'public');
create policy marine_ws_admin_read on public.marine_workstation_settings_v1 for select to authenticated using (auth.uid() = '6e6288e5-3612-4d2f-8d8b-fb08007d86a9'::uuid);
create policy marine_ws_admin_insert on public.marine_workstation_settings_v1 for insert to authenticated with check (auth.uid() = '6e6288e5-3612-4d2f-8d8b-fb08007d86a9'::uuid);
create policy marine_ws_admin_update on public.marine_workstation_settings_v1 for update to authenticated using (auth.uid() = '6e6288e5-3612-4d2f-8d8b-fb08007d86a9'::uuid) with check (auth.uid() = '6e6288e5-3612-4d2f-8d8b-fb08007d86a9'::uuid);
commit;
