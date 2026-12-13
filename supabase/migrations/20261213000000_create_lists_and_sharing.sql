-- 사용자별 목록과 공유 (docs/specs/sharing-lists, docs/decisions/list-sharing.md).
-- 목록(lists)은 사용자마다 하나씩 생기고, 공유는 요청과 수락으로만 시작된다. 사람은 한 시점에 한 목록에만 속한다.
-- 집 소모품과 차량은 list_id로 목록에 붙고, 접근 규칙은 "내 목록 안에서만"으로 바뀐다.
-- 항목, 교체 기록은 부모(차량, 소모품, 차량 항목)가 내 목록에 있을 때만 보인다.

create table public.lists (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);

create table public.list_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  list_id uuid not null references public.lists (id) on delete cascade,
  role text not null check (role in ('owner', 'guest')),
  joined_at timestamptz not null default now()
);

create index list_members_list_id_idx on public.list_members (list_id);
-- 한 목록의 오너는 한 사람이다.
create unique index list_members_one_owner_idx on public.list_members (list_id) where role = 'owner';

-- 지금 로그인한 사람의 목록과 이메일. 접근 규칙에서 쓰므로 definer 권한으로 읽는다.
create function public.current_list_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.list_id from public.list_members m where m.user_id = (select auth.uid());
$$;

create function public.current_user_email()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select lower(p.email) from public.profiles p where p.id = (select auth.uid());
$$;

revoke execute on function public.current_list_id() from public, anon;
grant execute on function public.current_list_id() to authenticated;
revoke execute on function public.current_user_email() from public, anon;
grant execute on function public.current_user_email() to authenticated;

-- 새로 가입하면 자기 목록이 하나 생기고 그 목록의 오너가 된다.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_list uuid;
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'display_name', '')
  );
  insert into public.lists default values returning id into v_list;
  insert into public.list_members (user_id, list_id, role) values (new.id, v_list, 'owner');
  return new;
end;
$$;

-- 지금 있는 집 소모품과 차량은 모두 하나의 목록에 넣고, 이미 가입한 계정을 그 목록에 모은다.
-- 먼저 가입한 계정이 오너, 나머지는 게스트다(공유 중인 상태로 옮긴다).
alter table public.supplies add column list_id uuid references public.lists (id) on delete cascade;
alter table public.vehicles add column list_id uuid references public.lists (id) on delete cascade;

do $$
declare
  v_first uuid;
  v_list uuid;
begin
  select id into v_first from public.profiles order by created_at, id limit 1;
  if v_first is not null then
    insert into public.lists default values returning id into v_list;
    insert into public.list_members (user_id, list_id, role)
    select p.id, v_list, case when p.id = v_first then 'owner' else 'guest' end
    from public.profiles p;
    update public.supplies set list_id = v_list;
    update public.vehicles set list_id = v_list;
  end if;
  if exists (select 1 from public.supplies where list_id is null)
     or exists (select 1 from public.vehicles where list_id is null) then
    raise exception 'existing rows could not be assigned to a list';
  end if;
end;
$$;

alter table public.supplies alter column list_id set not null;
alter table public.vehicles alter column list_id set not null;
create index supplies_list_id_idx on public.supplies (list_id);
create index vehicles_list_id_idx on public.vehicles (list_id);

-- 새 행의 목록은 클라이언트가 보내지 않고 로그인한 사람의 목록으로 정해진다.
create function public.set_supply_list()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.list_id := public.current_list_id();
  if new.list_id is null then
    raise exception 'no_list';
  end if;
  return new;
end;
$$;

revoke execute on function public.set_supply_list() from public, anon, authenticated;

create trigger supplies_set_list
  before insert on public.supplies
  for each row execute function public.set_supply_list();

-- 차량은 한 목록에 최대 5대다. 서버 동작에서도 막지만 여럿이 동시에 추가해도 넘지 않게 여기서도 막는다.
create or replace function public.limit_vehicles()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_list uuid := public.current_list_id();
begin
  if v_list is null then
    raise exception 'no_list';
  end if;
  perform pg_advisory_xact_lock(hashtext('public.vehicles.limit'), hashtext(v_list::text));
  if (select count(*) from public.vehicles where list_id = v_list) >= 5 then
    raise exception 'vehicle_limit';
  end if;
  new.list_id := v_list;
  return new;
end;
$$;

revoke execute on function public.limit_vehicles() from public, anon, authenticated;

-- 접근 규칙: 내 목록 안에서만.
drop policy "supplies_select_signed_in" on public.supplies;
drop policy "supplies_insert_signed_in" on public.supplies;
drop policy "supplies_update_signed_in" on public.supplies;
drop policy "supplies_delete_signed_in" on public.supplies;

create policy "supplies_select_own_list" on public.supplies
  for select to authenticated using (list_id = (select public.current_list_id()));
create policy "supplies_insert_own_list" on public.supplies
  for insert to authenticated with check (list_id = (select public.current_list_id()));
create policy "supplies_update_own_list" on public.supplies
  for update to authenticated
  using (list_id = (select public.current_list_id()))
  with check (list_id = (select public.current_list_id()));
create policy "supplies_delete_own_list" on public.supplies
  for delete to authenticated using (list_id = (select public.current_list_id()));

drop policy "vehicles_select_signed_in" on public.vehicles;
drop policy "vehicles_insert_signed_in" on public.vehicles;
drop policy "vehicles_update_signed_in" on public.vehicles;
drop policy "vehicles_delete_signed_in" on public.vehicles;

create policy "vehicles_select_own_list" on public.vehicles
  for select to authenticated using (list_id = (select public.current_list_id()));
create policy "vehicles_insert_own_list" on public.vehicles
  for insert to authenticated with check (list_id = (select public.current_list_id()));
create policy "vehicles_update_own_list" on public.vehicles
  for update to authenticated
  using (list_id = (select public.current_list_id()))
  with check (list_id = (select public.current_list_id()));
create policy "vehicles_delete_own_list" on public.vehicles
  for delete to authenticated using (list_id = (select public.current_list_id()));

-- 차량 항목은 부모 차량이 내 목록에 있을 때만 보인다(차량의 접근 규칙이 그대로 적용된다).
drop policy "vehicle_items_select_signed_in" on public.vehicle_items;
drop policy "vehicle_items_insert_signed_in" on public.vehicle_items;
drop policy "vehicle_items_update_signed_in" on public.vehicle_items;
drop policy "vehicle_items_delete_signed_in" on public.vehicle_items;

create policy "vehicle_items_select_own_list" on public.vehicle_items
  for select to authenticated
  using (exists (select 1 from public.vehicles v where v.id = vehicle_id));
create policy "vehicle_items_insert_own_list" on public.vehicle_items
  for insert to authenticated
  with check (exists (select 1 from public.vehicles v where v.id = vehicle_id));
create policy "vehicle_items_update_own_list" on public.vehicle_items
  for update to authenticated
  using (exists (select 1 from public.vehicles v where v.id = vehicle_id))
  with check (exists (select 1 from public.vehicles v where v.id = vehicle_id));
create policy "vehicle_items_delete_own_list" on public.vehicle_items
  for delete to authenticated
  using (exists (select 1 from public.vehicles v where v.id = vehicle_id));

-- 교체 기록은 속한 소모품이나 차량 항목이 내 목록에 있을 때만 보인다.
drop policy "replacement_records_select_signed_in" on public.replacement_records;
drop policy "replacement_records_insert_signed_in" on public.replacement_records;
drop policy "replacement_records_delete_signed_in" on public.replacement_records;

create policy "replacement_records_select_own_list" on public.replacement_records
  for select to authenticated
  using (
    (supply_id is not null and exists (select 1 from public.supplies s where s.id = supply_id))
    or (vehicle_item_id is not null
        and exists (select 1 from public.vehicle_items i where i.id = vehicle_item_id))
  );
create policy "replacement_records_insert_own_list" on public.replacement_records
  for insert to authenticated
  with check (
    (supply_id is not null and exists (select 1 from public.supplies s where s.id = supply_id))
    or (vehicle_item_id is not null
        and exists (select 1 from public.vehicle_items i where i.id = vehicle_item_id))
  );
create policy "replacement_records_delete_own_list" on public.replacement_records
  for delete to authenticated
  using (
    (supply_id is not null and exists (select 1 from public.supplies s where s.id = supply_id))
    or (vehicle_item_id is not null
        and exists (select 1 from public.vehicle_items i where i.id = vehicle_item_id))
  );

-- lists, list_members: 내 목록과 같은 목록의 구성원 행만 읽는다. 쓰기는 아래 함수로만 한다.
alter table public.lists enable row level security;
alter table public.list_members enable row level security;

revoke all on public.lists from anon, authenticated;
revoke all on public.list_members from anon, authenticated;
grant select on public.lists to authenticated;
grant select on public.list_members to authenticated;

create policy "lists_select_own" on public.lists
  for select to authenticated using (id = (select public.current_list_id()));
create policy "list_members_select_own_list" on public.list_members
  for select to authenticated using (list_id = (select public.current_list_id()));

-- 공유 요청. 요청은 상대의 이메일(소문자)에 걸린다.
create table public.share_requests (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.lists (id) on delete cascade,
  requested_by uuid not null references auth.users (id) on delete cascade,
  requested_by_name text not null,
  requested_by_email text not null,
  email text not null check (email = lower(btrim(email)) and char_length(email) between 3 and 254),
  created_at timestamptz not null default now()
);

create unique index share_requests_list_email_idx on public.share_requests (list_id, email);
create index share_requests_email_idx on public.share_requests (email);

alter table public.share_requests enable row level security;

revoke all on public.share_requests from anon, authenticated;
grant select on public.share_requests to authenticated;

-- 보낸 사람은 자기가 보낸 요청을, 받는 사람은 자기 이메일 앞으로 온 요청을 읽는다.
create policy "share_requests_select_sender_or_recipient" on public.share_requests
  for select to authenticated
  using (requested_by = (select auth.uid()) or email = (select public.current_user_email()));

-- 공유 요청 보내기: 혼자 쓰는 사람과 오너만 보낼 수 있다.
-- 상대가 가입자인지는 확인하지도 알려 주지도 않는다.
create function public.request_share(p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_list uuid;
  v_role text;
  v_name text;
  v_my_email text;
begin
  if v_email !~ '^[^@\s]+@[^@\s]+$' or char_length(v_email) > 254 then
    raise exception 'invalid_email';
  end if;

  select m.list_id, m.role into v_list, v_role from public.list_members m where m.user_id = v_uid;
  if v_list is null or v_role <> 'owner' then
    raise exception 'not_owner';
  end if;

  select lower(p.email), coalesce(nullif(p.display_name, ''), '이름 없음')
    into v_my_email, v_name
  from public.profiles p where p.id = v_uid;

  if v_email = v_my_email then
    raise exception 'self_email';
  end if;

  if exists (
    select 1 from public.list_members m
    join public.profiles p on p.id = m.user_id
    where m.list_id = v_list and lower(p.email) = v_email
  ) then
    raise exception 'already_member';
  end if;

  insert into public.share_requests (list_id, requested_by, requested_by_name, requested_by_email, email)
  values (v_list, v_uid, v_name, v_my_email, v_email)
  on conflict (list_id, email) do nothing;
  if not found then
    raise exception 'duplicate_request';
  end if;
end;
$$;

-- 보낸 요청 취소, 받은 요청 거절.
create function public.cancel_share_request(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.share_requests where id = p_id and requested_by = (select auth.uid());
$$;

create function public.decline_share_request(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.share_requests where id = p_id and email = public.current_user_email();
$$;

-- 수락: 내 목록(집 소모품, 차량, 교체 기록, 내가 보낸 요청)은 사라지고 오너의 목록에 게스트로 들어간다.
-- 이미 다른 사람과 공유 중이면(게스트이거나 게스트가 있는 오너) 수락할 수 없다.
create function public.accept_share_request(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text := public.current_user_email();
  v_req public.share_requests;
  v_list uuid;
  v_role text;
begin
  select * into v_req from public.share_requests where id = p_id and email = v_email for update;
  if not found then
    raise exception 'request_not_found';
  end if;

  select m.list_id, m.role into v_list, v_role from public.list_members m where m.user_id = v_uid;
  if v_list is null then
    raise exception 'no_list';
  end if;
  if v_role = 'guest'
     or v_list = v_req.list_id
     or (select count(*) from public.list_members m where m.list_id = v_list) > 1 then
    raise exception 'already_shared';
  end if;

  -- 내 목록을 지우면 항목, 차량(항목, 교체 기록 포함), 내가 보낸 요청, 내 구성원 행이 함께 사라진다.
  delete from public.lists where id = v_list;
  insert into public.list_members (user_id, list_id, role) values (v_uid, v_req.list_id, 'guest');
  delete from public.share_requests where id = p_id;
end;
$$;

-- 같은 목록 구성원의 표시 이름과 역할. 프로필은 본인만 읽을 수 있어 definer 권한으로 읽는다.
create function public.list_member_names()
returns table (display_name text, role text, is_me boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(nullif(p.display_name, ''), '이름 없음'), m.role, m.user_id = (select auth.uid())
  from public.list_members m
  join public.profiles p on p.id = m.user_id
  where m.list_id = public.current_list_id()
  order by (m.role = 'owner') desc, m.joined_at, m.user_id;
$$;

revoke execute on function public.request_share(text) from public, anon;
grant execute on function public.request_share(text) to authenticated;
revoke execute on function public.cancel_share_request(uuid) from public, anon;
grant execute on function public.cancel_share_request(uuid) to authenticated;
revoke execute on function public.decline_share_request(uuid) from public, anon;
grant execute on function public.decline_share_request(uuid) to authenticated;
revoke execute on function public.accept_share_request(uuid) from public, anon;
grant execute on function public.accept_share_request(uuid) to authenticated;
revoke execute on function public.list_member_names() from public, anon;
grant execute on function public.list_member_names() to authenticated;
