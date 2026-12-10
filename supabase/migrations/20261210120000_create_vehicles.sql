-- 차량과 차량 소모품. 집 소모품과 같이 로그인한 부부 두 사람이 하나의 목록을 같이 보고 고친다.
-- 가구 구분이 없는 것은 shared-list-auth 결정 때문이다. 신규 가입을 닫아 두는 것이 전제다.
create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 50),
  mileage integer not null check (mileage between 0 and 9999999),
  mileage_updated_by_name text not null default '',
  mileage_updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.vehicle_items (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  status text not null default 'sufficient'
    check (status in ('sufficient', 'order_needed', 'ordered')),
  last_changed_by_name text not null default '',
  last_changed_at timestamptz not null default now(),
  -- 주행거리 주기와 날짜 교체 주기는 각각 선택이고, 마지막 교체 기록은 비워 둘 수 있다.
  cycle_km integer check (cycle_km between 1 and 999999),
  cycle_value integer check (cycle_value between 1 and 999),
  cycle_unit text check (cycle_unit in ('day', 'week', 'month')),
  last_replaced_on date,
  last_replaced_km integer check (last_replaced_km between 0 and 9999999),
  created_at timestamptz not null default now(),
  constraint vehicle_items_date_cycle_complete check (
    (cycle_value is null) = (cycle_unit is null)
  )
);

create index vehicle_items_vehicle_id_idx on public.vehicle_items (vehicle_id);

alter table public.vehicles enable row level security;
alter table public.vehicle_items enable row level security;

revoke all on public.vehicles from anon, authenticated;
revoke all on public.vehicle_items from anon, authenticated;

grant select, delete on public.vehicles to authenticated;
grant insert (name, mileage) on public.vehicles to authenticated;
grant update (name, mileage) on public.vehicles to authenticated;

grant select, delete on public.vehicle_items to authenticated;
grant insert (
  vehicle_id, name, status, cycle_km, cycle_value, cycle_unit,
  last_replaced_on, last_replaced_km
) on public.vehicle_items to authenticated;
grant update (
  name, status, cycle_km, cycle_value, cycle_unit,
  last_replaced_on, last_replaced_km
) on public.vehicle_items to authenticated;

create policy "vehicles_select_signed_in" on public.vehicles
  for select to authenticated using (true);
create policy "vehicles_insert_signed_in" on public.vehicles
  for insert to authenticated with check (true);
create policy "vehicles_update_signed_in" on public.vehicles
  for update to authenticated using (true) with check (true);
create policy "vehicles_delete_signed_in" on public.vehicles
  for delete to authenticated using (true);

create policy "vehicle_items_select_signed_in" on public.vehicle_items
  for select to authenticated using (true);
create policy "vehicle_items_insert_signed_in" on public.vehicle_items
  for insert to authenticated with check (true);
create policy "vehicle_items_update_signed_in" on public.vehicle_items
  for update to authenticated using (true) with check (true);
create policy "vehicle_items_delete_signed_in" on public.vehicle_items
  for delete to authenticated using (true);

-- 차량은 최대 2대다. 서버 동작에서도 막지만 두 사람이 동시에 추가해도 넘지 않게 여기서도 막는다.
create function public.limit_vehicles()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('public.vehicles.limit'));
  if (select count(*) from public.vehicles) >= 2 then
    raise exception 'vehicle_limit';
  end if;
  return new;
end;
$$;

create trigger vehicles_limit
  before insert on public.vehicles
  for each row execute function public.limit_vehicles();

-- 주행거리를 입력한 사람과 시각은 클라이언트가 보내지 않고 데이터베이스가 정한다.
-- 이름만 고칠 때는 바뀌지 않는다.
create function public.set_vehicle_mileage_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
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

revoke execute on function public.set_vehicle_mileage_update() from public, anon, authenticated;

create trigger vehicles_set_mileage_update
  before insert or update on public.vehicles
  for each row execute function public.set_vehicle_mileage_update();

-- 항목의 마지막 변경(누가, 언제)은 상태가 바뀔 때만 데이터베이스가 정한다.
-- 주기나 기록을 고치는 것만으로는 바뀌지 않는다.
create function public.set_vehicle_item_last_change()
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

revoke execute on function public.set_vehicle_item_last_change() from public, anon, authenticated;

create trigger vehicle_items_set_last_change
  before insert or update on public.vehicle_items
  for each row execute function public.set_vehicle_item_last_change();

-- 차량을 추가하면 기본 항목 세 개가 함께 만들어진다. 마지막 교체 기록은 비워 둔다
-- (vehicle-due-criteria: 기본 항목은 교체 기록 없음으로 시작한다).
create function public.create_default_vehicle_items()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  insert into public.vehicle_items (vehicle_id, name, cycle_km, cycle_value, cycle_unit)
  values
    (new.id, '엔진오일', 10000, 12, 'month'),
    (new.id, '타이어', 40000, null, null),
    (new.id, '와이퍼', null, 12, 'month');
  return new;
end;
$$;

create trigger vehicles_create_default_items
  after insert on public.vehicles
  for each row execute function public.create_default_vehicle_items();

-- 교체 완료: 상태를 충분함으로 되돌리고 마지막 교체일을 오늘(한국 시간)로 기록한다.
-- 주행거리를 받으면 마지막 교체 주행거리로 기록하고, 차량의 현재 주행거리보다 크면 현재 주행거리도 올린다.
-- 항목과 차량을 한 번에 바꿔야 해서 함수로 묶었다. 호출한 사람의 권한으로 실행된다.
create function public.replace_vehicle_item(p_item_id uuid, p_km integer default null)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_vehicle_id uuid;
begin
  update public.vehicle_items
  set status = 'sufficient',
      last_replaced_on = (now() at time zone 'Asia/Seoul')::date,
      last_replaced_km = coalesce(p_km, last_replaced_km)
  where id = p_item_id
  returning vehicle_id into v_vehicle_id;

  if v_vehicle_id is not null and p_km is not null then
    update public.vehicles
    set mileage = p_km
    where id = v_vehicle_id and mileage < p_km;
  end if;
end;
$$;

revoke execute on function public.replace_vehicle_item(uuid, integer) from public, anon;
grant execute on function public.replace_vehicle_item(uuid, integer) to authenticated;
