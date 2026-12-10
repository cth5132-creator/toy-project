-- 교체 이력. 마지막 교체일·주행거리는 항목의 가장 최근 교체 기록에서 정해진다
-- (docs/decisions/replacement-history.md).
-- 항목의 last_replaced_on, last_replaced_km 열은 읽기 편하게 남겨 두되, 클라이언트는 고치지 못하고
-- 기록이 바뀔 때마다 아래 트리거가 가장 최근 기록으로 다시 채운다. 그래서 둘이 어긋날 수 없다.
create table public.replacement_records (
  id uuid primary key default gen_random_uuid(),
  supply_id uuid references public.supplies (id) on delete cascade,
  vehicle_item_id uuid references public.vehicle_items (id) on delete cascade,
  replaced_on date not null,
  replaced_km integer check (replaced_km between 0 and 9999999),
  recorded_by_name text not null default '',
  created_at timestamptz not null default clock_timestamp(),
  -- 기록은 집 소모품이나 차량 항목 중 정확히 한쪽에 속하고, 주행거리는 차량 항목만 가진다.
  constraint replacement_records_one_owner check (
    (supply_id is not null) <> (vehicle_item_id is not null)
  ),
  constraint replacement_records_km_vehicle_only check (
    replaced_km is null or vehicle_item_id is not null
  )
);

create index replacement_records_supply_id_idx on public.replacement_records (supply_id);
create index replacement_records_vehicle_item_id_idx
  on public.replacement_records (vehicle_item_id);

-- 이미 저장된 마지막 교체 정보를 첫 기록 한 건으로 옮긴다. 트리거를 만들기 전에 넣으므로
-- 기록한 사람은 '기존 기록'으로 남는다. 날짜 없이 주행거리만 있는 차량 항목은 기록으로 옮길 수 없어 멈춘다.
do $$
begin
  if exists (
    select 1 from public.vehicle_items
    where last_replaced_on is null and last_replaced_km is not null
  ) then
    raise exception 'vehicle_items has last_replaced_km without last_replaced_on';
  end if;
end;
$$;

insert into public.replacement_records (supply_id, replaced_on, recorded_by_name)
select id, last_replaced_on, '기존 기록'
from public.supplies
where last_replaced_on is not null;

insert into public.replacement_records (vehicle_item_id, replaced_on, replaced_km, recorded_by_name)
select id, last_replaced_on, last_replaced_km, '기존 기록'
from public.vehicle_items
where last_replaced_on is not null;

alter table public.replacement_records enable row level security;

revoke all on public.replacement_records from anon, authenticated;
grant select, delete on public.replacement_records to authenticated;
grant insert (supply_id, vehicle_item_id, replaced_on, replaced_km)
  on public.replacement_records to authenticated;

create policy "replacement_records_select_signed_in" on public.replacement_records
  for select to authenticated using (true);
create policy "replacement_records_insert_signed_in" on public.replacement_records
  for insert to authenticated with check (true);
create policy "replacement_records_delete_signed_in" on public.replacement_records
  for delete to authenticated using (true);

-- 기록한 사람은 클라이언트가 보내지 않고 데이터베이스가 정한다. 미래 날짜도 여기서 막는다.
create function public.stamp_replacement_record()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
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

revoke execute on function public.stamp_replacement_record() from public, anon, authenticated;

create trigger replacement_records_stamp
  before insert on public.replacement_records
  for each row execute function public.stamp_replacement_record();

-- 기록을 더하거나 지울 때마다 항목의 마지막 교체일·주행거리를 가장 최근 기록으로 다시 채운다.
-- 가장 최근은 날짜가 가장 늦은 기록이고, 날짜가 같으면 나중에 남긴 기록이다.
-- 마지막 변경(누가, 언제)은 상태가 바뀔 때만 정해지므로 이 갱신은 그것을 건드리지 않는다.
create function public.refresh_last_replacement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_supply_id uuid := coalesce(new.supply_id, old.supply_id);
  v_item_id uuid := coalesce(new.vehicle_item_id, old.vehicle_item_id);
begin
  if v_supply_id is not null then
    update public.supplies s
    set last_replaced_on = (
      select r.replaced_on from public.replacement_records r
      where r.supply_id = v_supply_id
      order by r.replaced_on desc, r.created_at desc
      limit 1
    )
    where s.id = v_supply_id;
  else
    update public.vehicle_items i
    set (last_replaced_on, last_replaced_km) = (
      select r.replaced_on, r.replaced_km from public.replacement_records r
      where r.vehicle_item_id = v_item_id
      order by r.replaced_on desc, r.created_at desc
      limit 1
    )
    where i.id = v_item_id;
  end if;
  return null;
end;
$$;

revoke execute on function public.refresh_last_replacement() from public, anon, authenticated;

create trigger replacement_records_refresh
  after insert or delete on public.replacement_records
  for each row execute function public.refresh_last_replacement();

-- 마지막 교체 열은 이제 기록에서만 정해지므로 클라이언트가 직접 쓰지 못하게 한다.
revoke insert (last_replaced_on) on public.supplies from authenticated;
revoke update (last_replaced_on) on public.supplies from authenticated;
revoke insert (last_replaced_on, last_replaced_km) on public.vehicle_items from authenticated;
revoke update (last_replaced_on, last_replaced_km) on public.vehicle_items from authenticated;

-- 집 소모품도 주기는 있는데 교체 기록은 없는 항목을 허용한다.
alter table public.supplies drop constraint supplies_cycle_complete;
alter table public.supplies
  add constraint supplies_cycle_complete check ((cycle_value is null) = (cycle_unit is null));

-- 집 소모품 교체 완료: 오늘(한국 시간) 기록을 한 건 더하고 상태를 충분함으로 되돌린다.
create function public.replace_supply(p_item_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.supplies where id = p_item_id) then
    return;
  end if;

  insert into public.replacement_records (supply_id, replaced_on)
  values (p_item_id, (now() at time zone 'Asia/Seoul')::date);

  update public.supplies set status = 'sufficient' where id = p_item_id;
end;
$$;

revoke execute on function public.replace_supply(uuid) from public, anon;
grant execute on function public.replace_supply(uuid) to authenticated;

-- 차량 항목 교체 완료: 오늘 기록을 한 건 더하고(주행거리가 있으면 함께), 상태를 충분함으로 되돌린다.
-- 주행거리가 차량의 현재 주행거리보다 크면 현재 주행거리도 올린다. 이전 정의를 대체한다.
create or replace function public.replace_vehicle_item(p_item_id uuid, p_km integer default null)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_vehicle_id uuid;
begin
  select vehicle_id into v_vehicle_id from public.vehicle_items where id = p_item_id;
  if v_vehicle_id is null then
    return;
  end if;

  insert into public.replacement_records (vehicle_item_id, replaced_on, replaced_km)
  values (p_item_id, (now() at time zone 'Asia/Seoul')::date, p_km);

  update public.vehicle_items set status = 'sufficient' where id = p_item_id;

  if p_km is not null then
    update public.vehicles
    set mileage = p_km
    where id = v_vehicle_id and mileage < p_km;
  end if;
end;
$$;
