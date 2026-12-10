-- 집 소모품 목록. 로그인한 부부 두 사람이 하나의 목록을 같이 보고 고친다.
-- 가구 구분이 없는 것은 shared-list-auth 결정 때문이다. 신규 가입을 닫아 두는 것이 전제다.
create table public.supplies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 100),
  status text not null default 'sufficient'
    check (status in ('sufficient', 'order_needed', 'ordered')),
  last_changed_by_name text not null default '',
  last_changed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.supplies enable row level security;

revoke all on public.supplies from anon, authenticated;
grant select, delete on public.supplies to authenticated;
grant insert (name, status) on public.supplies to authenticated;
grant update (name, status) on public.supplies to authenticated;

create policy "supplies_select_signed_in"
  on public.supplies for select
  to authenticated
  using (true);

create policy "supplies_insert_signed_in"
  on public.supplies for insert
  to authenticated
  with check (true);

create policy "supplies_update_signed_in"
  on public.supplies for update
  to authenticated
  using (true)
  with check (true);

create policy "supplies_delete_signed_in"
  on public.supplies for delete
  to authenticated
  using (true);

-- 마지막 변경(누가, 언제)은 클라이언트가 보내지 않고 데이터베이스가 정한다.
-- profiles는 소유자만 읽을 수 있으므로 definer 권한으로 표시 이름을 읽어 항목에 복사해 둔다.
-- 이름 수정은 마지막 변경을 바꾸지 않고, 추가와 상태 변경만 바꾼다.
create function public.set_supply_last_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    new.last_changed_by_name := coalesce(
      nullif(
        (select p.display_name from public.profiles p where p.id = (select auth.uid())),
        ''
      ),
      '이름 없음'
    );
    new.last_changed_at := now();
  end if;
  return new;
end;
$$;

revoke execute on function public.set_supply_last_change() from public, anon, authenticated;

create trigger supplies_set_last_change
  before insert or update on public.supplies
  for each row execute function public.set_supply_last_change();
