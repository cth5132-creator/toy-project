-- 교체 주기: 주기(숫자 + 단위)와 마지막 교체일. 주기는 선택이다.
-- 마지막 교체일은 주기가 없는 항목도 교체 완료 때 기록한다.
alter table public.supplies
  add column cycle_value integer check (cycle_value between 1 and 999),
  add column cycle_unit text check (cycle_unit in ('day', 'week', 'month')),
  add column last_replaced_on date;

-- 주기와 단위는 함께 있거나 함께 없고, 주기가 있으면 마지막 교체일도 있어야 한다.
alter table public.supplies
  add constraint supplies_cycle_complete check (
    (cycle_value is null) = (cycle_unit is null)
    and (cycle_value is null or last_replaced_on is not null)
  );

grant insert (cycle_value, cycle_unit, last_replaced_on) on public.supplies to authenticated;
grant update (cycle_value, cycle_unit, last_replaced_on) on public.supplies to authenticated;
