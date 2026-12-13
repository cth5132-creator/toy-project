-- 공유에서 나가기와 내보내기 (docs/specs/sharing-leave, docs/decisions/list-sharing.md).
-- 게스트가 혼자 나가거나 오너가 게스트를 내보내면, 그 사람은 그 시점의 목록 복사본을 자기 목록으로 가져가고
-- 남은 사람들은 원래 목록을 계속 같이 쓴다. 복사본의 이름, 상태, 변경자, 기록자, 날짜는 그대로 옮긴다.

-- 복사하는 동안에는 새 행에 "지금 로그인한 사람" 기준으로 값을 채우는 트리거들이 물러나야 한다.
-- 복사 함수가 transaction 안에서만 app.copying을 켜고, 끝에서 끈다. 클라이언트는 이 값을 켤 수 없다.
create or replace function public.set_supply_list()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if current_setting('app.copying', true) = 'on' then
    return new;
  end if;
  new.list_id := public.current_list_id();
  if new.list_id is null then
    raise exception 'no_list';
  end if;
  return new;
end;
$$;

create or replace function public.limit_vehicles()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_list uuid := public.current_list_id();
begin
  if current_setting('app.copying', true) = 'on' then
    return new;
  end if;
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

create or replace function public.set_supply_last_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if current_setting('app.copying', true) = 'on' then
    return new;
  end if;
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

create or replace function public.set_vehicle_mileage_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if current_setting('app.copying', true) = 'on' then
    return new;
  end if;
  if tg_op = 'INSERT' or new.mileage is distinct from old.mileage then
    new.mileage_updated_by_name := coalesce(
      nullif(
        (select p.display_name from public.profiles p where p.id = (select auth.uid())),
        ''
      ),
      '이름 없음'
    );
    new.mileage_updated_at := now();
  end if;
  return new;
end;
$$;

create or replace function public.set_vehicle_item_last_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if current_setting('app.copying', true) = 'on' then
    return new;
  end if;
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

create or replace function public.create_default_vehicle_items()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_setting('app.copying', true) = 'on' then
    return new;
  end if;
  insert into public.vehicle_items (vehicle_id, name, cycle_km, cycle_value, cycle_unit)
  values
    (new.id, '엔진오일', 10000, 12, 'month'),
    (new.id, '타이어', 40000, null, null),
    (new.id, '와이퍼', null, 12, 'month');
  return new;
end;
$$;

create or replace function public.stamp_replacement_record()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if current_setting('app.copying', true) = 'on' then
    return new;
  end if;
  if new.replaced_on > (now() at time zone 'Asia/Seoul')::date then
    raise exception 'replaced_on_in_future';
  end if;
  new.recorded_by_name := coalesce(
    nullif(
      (select p.display_name from public.profiles p where p.id = (select auth.uid())),
      ''
    ),
    '이름 없음'
  );
  return new;
end;
$$;

-- 내보내진 사람에게 다음에 앱을 열 때 한 번 보여 줄 안내. 본인만 읽고 닫을 수 있다.
create table public.share_notices (
  user_id uuid primary key references auth.users (id) on delete cascade,
  removed_by_name text not null,
  created_at timestamptz not null default now()
);

alter table public.share_notices enable row level security;
revoke all on public.share_notices from anon, authenticated;
grant select on public.share_notices to authenticated;
create policy "share_notices_select_own" on public.share_notices
  for select to authenticated using (user_id = (select auth.uid()));

-- 한 사람의 목록 복사본을 만들어 그 사람의 새 목록으로 삼는다. 원래 목록은 그대로 둔다.
-- 클라이언트는 직접 부를 수 없고 아래 두 함수만 부른다.
create function public.copy_list_for(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_src uuid;
  v_new uuid;
begin
  select m.list_id into v_src from public.list_members m where m.user_id = p_user;
  if v_src is null then
    raise exception 'no_list';
  end if;

  perform set_config('app.copying', 'on', true);

  insert into public.lists default values returning id into v_new;

  create temp table zz_supply_map (old_id uuid primary key, new_id uuid not null) on commit drop;
  create temp table zz_vehicle_map (old_id uuid primary key, new_id uuid not null) on commit drop;
  create temp table zz_item_map (old_id uuid primary key, new_id uuid not null) on commit drop;

  insert into zz_supply_map select s.id, gen_random_uuid() from public.supplies s where s.list_id = v_src;
  insert into zz_vehicle_map select v.id, gen_random_uuid() from public.vehicles v where v.list_id = v_src;
  insert into zz_item_map
    select i.id, gen_random_uuid()
    from public.vehicle_items i join zz_vehicle_map vm on vm.old_id = i.vehicle_id;

  insert into public.supplies
    (id, list_id, name, status, last_changed_by_name, last_changed_at, created_at,
     cycle_value, cycle_unit, last_replaced_on)
  select m.new_id, v_new, s.name, s.status, s.last_changed_by_name, s.last_changed_at, s.created_at,
         s.cycle_value, s.cycle_unit, s.last_replaced_on
  from public.supplies s join zz_supply_map m on m.old_id = s.id;

  insert into public.vehicles
    (id, list_id, name, mileage, mileage_updated_by_name, mileage_updated_at, created_at)
  select m.new_id, v_new, v.name, v.mileage, v.mileage_updated_by_name, v.mileage_updated_at, v.created_at
  from public.vehicles v join zz_vehicle_map m on m.old_id = v.id;

  insert into public.vehicle_items
    (id, vehicle_id, name, status, last_changed_by_name, last_changed_at, cycle_km, cycle_value,
     cycle_unit, last_replaced_on, last_replaced_km, created_at)
  select im.new_id, vm.new_id, i.name, i.status, i.last_changed_by_name, i.last_changed_at, i.cycle_km,
         i.cycle_value, i.cycle_unit, i.last_replaced_on, i.last_replaced_km, i.created_at
  from public.vehicle_items i
  join zz_item_map im on im.old_id = i.id
  join zz_vehicle_map vm on vm.old_id = i.vehicle_id;

  insert into public.replacement_records
    (supply_id, vehicle_item_id, replaced_on, replaced_km, recorded_by_name, created_at)
  select sm.new_id, null, r.replaced_on, r.replaced_km, r.recorded_by_name, r.created_at
  from public.replacement_records r join zz_supply_map sm on sm.old_id = r.supply_id
  union all
  select null, im.new_id, r.replaced_on, r.replaced_km, r.recorded_by_name, r.created_at
  from public.replacement_records r join zz_item_map im on im.old_id = r.vehicle_item_id;

  perform set_config('app.copying', 'off', true);

  update public.list_members set list_id = v_new, role = 'owner', joined_at = now()
  where user_id = p_user;

  drop table zz_supply_map;
  drop table zz_vehicle_map;
  drop table zz_item_map;
end;
$$;

revoke execute on function public.copy_list_for(uuid) from public, anon, authenticated;

-- 게스트가 혼자 나간다. 오너와 혼자 쓰는 사람은 나갈 수 없다.
create function public.leave_list()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_role text;
begin
  select m.role into v_role from public.list_members m where m.user_id = v_uid;
  if v_role is distinct from 'guest' then
    raise exception 'not_guest';
  end if;
  perform public.copy_list_for(v_uid);
end;
$$;

-- 오너가 같은 목록의 게스트를 내보낸다. 내보내진 사람에게는 다음에 열 때 보일 안내가 남는다.
create function public.remove_member(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_list uuid;
  v_role text;
  v_name text;
begin
  select m.list_id, m.role into v_list, v_role from public.list_members m where m.user_id = v_uid;
  if v_role is distinct from 'owner' then
    raise exception 'not_owner';
  end if;
  if not exists (
    select 1 from public.list_members m
    where m.user_id = p_user_id and m.list_id = v_list and m.role = 'guest'
  ) then
    raise exception 'member_not_found';
  end if;

  select coalesce(nullif(p.display_name, ''), '이름 없음') into v_name
  from public.profiles p where p.id = v_uid;

  perform public.copy_list_for(p_user_id);

  insert into public.share_notices (user_id, removed_by_name) values (p_user_id, v_name)
  on conflict (user_id) do update set removed_by_name = excluded.removed_by_name, created_at = now();
end;
$$;

create function public.dismiss_removed_notice()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.share_notices where user_id = (select auth.uid());
$$;

-- 구성원 목록에 사용자 식별자를 더한다(오너가 내보낼 사람을 고르는 데 쓴다).
drop function public.list_member_names();
create function public.list_member_names()
returns table (user_id uuid, display_name text, role text, is_me boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, coalesce(nullif(p.display_name, ''), '이름 없음'), m.role, m.user_id = (select auth.uid())
  from public.list_members m
  join public.profiles p on p.id = m.user_id
  where m.list_id = public.current_list_id()
  order by (m.role = 'owner') desc, m.joined_at, m.user_id;
$$;

revoke execute on function public.leave_list() from public, anon;
grant execute on function public.leave_list() to authenticated;
revoke execute on function public.remove_member(uuid) from public, anon;
grant execute on function public.remove_member(uuid) to authenticated;
revoke execute on function public.dismiss_removed_notice() from public, anon;
grant execute on function public.dismiss_removed_notice() to authenticated;
revoke execute on function public.list_member_names() from public, anon;
grant execute on function public.list_member_names() to authenticated;
