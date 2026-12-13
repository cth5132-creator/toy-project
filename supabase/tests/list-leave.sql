-- 공유 나가기와 내보내기 시험 (docs/specs/sharing-leave 인수 기준 1–10, 12).
-- 마이그레이션이 적용된 데이터베이스에서 실행한다. 가짜 사용자를 만들어 로그인한 사람처럼 행동하고,
-- 끝에서 항상 예외를 일으켜 모든 변경을 되돌린다. 통과하면 마지막 오류 메시지가 TESTS_PASSED다.
-- 실행: npx supabase db query --remote -f supabase/tests/list-leave.sql

begin;

insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('bbbbbbbb-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@t.test', '{"display_name":"에이"}', now(), now()),
  ('bbbbbbbb-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b@t.test', '{"display_name":"비"}', now(), now()),
  ('bbbbbbbb-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'c@t.test', '{"display_name":"씨"}', now(), now()),
  ('bbbbbbbb-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'd@t.test', '{"display_name":"디"}', now(), now());

create function pg_temp.act(p_who int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', ('bbbbbbbb-0000-0000-0000-00000000000' || p_who)::text, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

-- 준비: 에이가 오너, 비와 씨가 게스트. 에이의 목록에 소모품 2개(기록 있음), 차량 2대(기본 항목과 기록 있음)를 둔다.
do $$
declare s uuid; v uuid; i uuid;
begin
  perform pg_temp.act(1);
  insert into public.supplies (name, cycle_value, cycle_unit) values ('치약', 3, 'month') returning id into s;
  insert into public.supplies (name) values ('휴지');
  update public.supplies set status = 'order_needed' where name = '휴지';
  insert into public.replacement_records (supply_id, replaced_on) values (s, current_date - 10), (s, current_date - 3);
  insert into public.vehicles (name, mileage) values ('차1', 1000) returning id into v;
  insert into public.vehicles (name, mileage) values ('차2', 2000);
  select id into i from public.vehicle_items where vehicle_id = v and name = '엔진오일';
  insert into public.replacement_records (vehicle_item_id, replaced_on, replaced_km) values (i, current_date - 5, 900);
  perform public.request_share('b@t.test');
  perform public.request_share('c@t.test');
  execute 'reset role';
  perform pg_temp.act(2);
  perform public.accept_share_request((select id from public.share_requests where email = 'b@t.test'));
  execute 'reset role';
  perform pg_temp.act(3);
  perform public.accept_share_request((select id from public.share_requests where email = 'c@t.test'));
  execute 'reset role';
end $$;

-- 1. 게스트는 혼자 나가고 그 시점의 복사본을 가져간다 (인수 기준 1–4, 10).
do $$
declare n int; nm text; own text; a_before int;
begin
  perform pg_temp.act(1);
  select count(*) into a_before from public.supplies;
  execute 'reset role';

  perform pg_temp.act(2);
  perform public.leave_list();
  select role into own from public.list_members where user_id = 'bbbbbbbb-0000-0000-0000-000000000002';
  if own <> 'owner' then raise exception 'FAIL 1a: 나간 사람이 자기 목록의 오너가 아니다 (%)', own; end if;
  select count(*) into n from public.supplies; if n <> 2 then raise exception 'FAIL 1b: 복사된 소모품 수 %', n; end if;
  select count(*) into n from public.vehicles; if n <> 2 then raise exception 'FAIL 1c: 복사된 차량 수 %', n; end if;
  select count(*) into n from public.vehicle_items; if n <> 6 then raise exception 'FAIL 1d: 복사된 차량 항목 수 % (기본 항목이 겹쳐 생기면 안 된다)', n; end if;
  select count(*) into n from public.replacement_records; if n <> 3 then raise exception 'FAIL 1e: 복사된 교체 기록 수 %', n; end if;
  -- 이름, 상태, 변경자, 기록자, 주기, 주행거리가 그대로다.
  select last_changed_by_name into nm from public.supplies where name = '휴지';
  if nm <> '에이' then raise exception 'FAIL 1f: 마지막 변경자 % (복사하면서 나가는 사람 이름으로 바뀌면 안 된다)', nm; end if;
  if (select status from public.supplies where name = '휴지') <> 'order_needed' then raise exception 'FAIL 1g: 상태가 바뀌었다'; end if;
  select count(*) into n from public.supplies where name = '치약' and cycle_value = 3 and cycle_unit = 'month' and last_replaced_on = current_date - 3;
  if n <> 1 then raise exception 'FAIL 1h: 주기나 마지막 교체일이 다르다'; end if;
  select count(*) into n from public.replacement_records where recorded_by_name = '에이';
  if n <> 3 then raise exception 'FAIL 1i: 기록자 이름이 그대로가 아니다 (%)', n; end if;
  select count(*) into n from public.vehicle_items where name = '엔진오일' and last_replaced_km = 900;
  if n <> 1 then raise exception 'FAIL 1j: 마지막 교체 주행거리가 다르다'; end if;
  select count(*) into n from public.vehicles where name = '차1' and mileage = 1000 and mileage_updated_by_name = '에이';
  if n <> 1 then raise exception 'FAIL 1k: 주행거리 기록이 다르다'; end if;
  execute 'reset role';

  perform pg_temp.act(1);
  select count(*) into n from public.supplies; if n <> a_before then raise exception 'FAIL 1l: 남은 목록이 바뀌었다 (%)', n; end if;
  select count(*) into n from public.list_member_names();
  if n <> 2 then raise exception 'FAIL 1m: 남은 구성원 수 %', n; end if;
  execute 'reset role';
end $$;

-- 2. 나간 뒤 양쪽 변경은 서로 영향을 주지 않는다 (인수 기준 4).
do $$
declare n int;
begin
  perform pg_temp.act(2);
  insert into public.supplies (name) values ('비만 쓰는 물건');
  update public.supplies set name = '비가 고친 치약' where name = '치약';
  delete from public.supplies where name = '휴지';
  execute 'reset role';

  perform pg_temp.act(1);
  select count(*) into n from public.supplies where name in ('비만 쓰는 물건', '비가 고친 치약'); if n <> 0 then raise exception 'FAIL 2a: 나간 사람의 변경이 남은 목록에 보인다'; end if;
  select count(*) into n from public.supplies where name in ('치약', '휴지'); if n <> 2 then raise exception 'FAIL 2b: 남은 목록 항목이 사라졌다'; end if;
  update public.supplies set name = '에이가 고친 휴지' where name = '휴지';
  execute 'reset role';

  perform pg_temp.act(2);
  select count(*) into n from public.supplies where name = '에이가 고친 휴지'; if n <> 0 then raise exception 'FAIL 2c: 남은 사람의 변경이 나간 사람에게 보인다'; end if;
  -- 새 항목은 일반 규칙으로 들어간다(복사 중 예외 규칙이 남아 있지 않다).
  insert into public.supplies (name) values ('일반 추가');
  execute 'reset role';
end $$;

-- 3. 일반 규칙이 복사 뒤에도 그대로다: 추가한 항목의 변경자는 추가한 사람이다.
do $$
declare nm text;
begin
  perform pg_temp.act(2);
  select last_changed_by_name into nm from public.supplies where name = '일반 추가';
  if nm <> '비' then raise exception 'FAIL 3a: 복사 뒤 새 항목의 변경자 %', nm; end if;
  execute 'reset role';
end $$;

-- 4. 오너와 혼자 쓰는 사람은 나가기를 할 수 없다 (인수 기준 8).
do $$
begin
  perform pg_temp.act(1);
  begin perform public.leave_list(); raise exception 'FAIL 4a: 오너가 나갔다';
  exception when others then if sqlerrm not like '%not_guest%' then raise; end if; end;
  execute 'reset role';
  perform pg_temp.act(2);
  begin perform public.leave_list(); raise exception 'FAIL 4b: 혼자 쓰는 사람이 나갔다';
  exception when others then if sqlerrm not like '%not_guest%' then raise; end if; end;
  execute 'reset role';
end $$;

-- 5. 오너가 게스트를 내보내면 그 사람도 복사본을 가져가고 안내가 남는다 (인수 기준 5, 6).
do $$
declare n int; own text;
begin
  -- 게스트는 내보낼 수 없다.
  perform pg_temp.act(3);
  begin perform public.remove_member('bbbbbbbb-0000-0000-0000-000000000001'); raise exception 'FAIL 5a: 게스트가 내보냈다';
  exception when others then if sqlerrm not like '%not_owner%' then raise; end if; end;
  execute 'reset role';

  perform pg_temp.act(1);
  -- 자기 자신이나 목록에 없는 사람은 내보낼 수 없다.
  begin perform public.remove_member('bbbbbbbb-0000-0000-0000-000000000001'); raise exception 'FAIL 5b: 오너가 자신을 내보냈다';
  exception when others then if sqlerrm not like '%member_not_found%' then raise; end if; end;
  begin perform public.remove_member('bbbbbbbb-0000-0000-0000-000000000004'); raise exception 'FAIL 5c: 목록에 없는 사람을 내보냈다';
  exception when others then if sqlerrm not like '%member_not_found%' then raise; end if; end;
  perform public.remove_member('bbbbbbbb-0000-0000-0000-000000000003');
  select count(*) into n from public.list_member_names(); if n <> 1 then raise exception 'FAIL 5d: 오너 혼자 남지 않았다 (%)', n; end if;
  execute 'reset role';

  perform pg_temp.act(3);
  select role into own from public.list_members where user_id = 'bbbbbbbb-0000-0000-0000-000000000003';
  if own <> 'owner' then raise exception 'FAIL 5e: 내보내진 사람이 자기 목록의 오너가 아니다'; end if;
  select count(*) into n from public.supplies; if n <> 2 then raise exception 'FAIL 5f: 내보내진 사람의 복사본 항목 수 %', n; end if;
  select count(*) into n from public.vehicle_items; if n <> 6 then raise exception 'FAIL 5g: 복사본 차량 항목 수 %', n; end if;
  select count(*) into n from public.share_notices where removed_by_name = '에이';
  if n <> 1 then raise exception 'FAIL 5h: 내보내진 사람의 안내가 없다 (%)', n; end if;
  perform public.dismiss_removed_notice();
  select count(*) into n from public.share_notices; if n <> 0 then raise exception 'FAIL 5i: 안내를 닫아도 남는다'; end if;
  execute 'reset role';

  -- 다른 사람은 그 안내를 보지 못한다.
  perform pg_temp.act(1);
  select count(*) into n from public.share_notices; if n <> 0 then raise exception 'FAIL 5j: 남의 안내가 보인다'; end if;
  execute 'reset role';
end $$;

-- 6. 나온 사람은 다시 요청을 수락해 합류할 수 있다 (인수 기준 9).
do $$
declare n int;
begin
  perform pg_temp.act(1);
  perform public.request_share('c@t.test');
  execute 'reset role';
  perform pg_temp.act(3);
  perform public.accept_share_request((select id from public.share_requests where email = 'c@t.test'));
  select count(*) into n from public.supplies where name = '에이가 고친 휴지'; if n <> 1 then raise exception 'FAIL 6a: 다시 합류하지 못했다'; end if;
  execute 'reset role';
end $$;

-- 7. 차량 5대를 가진 목록을 복사해도 한도에 걸리지 않고, 복사본에서도 6대째는 막힌다 (인수 기준 10).
do $$
declare n int;
begin
  perform pg_temp.act(1);
  insert into public.vehicles (name, mileage) values ('차3', 1), ('차4', 1), ('차5', 1);
  select count(*) into n from public.vehicles; if n <> 5 then raise exception 'FAIL 7a: 준비한 차량 수 %', n; end if;
  execute 'reset role';
  perform pg_temp.act(3);
  perform public.leave_list();
  select count(*) into n from public.vehicles; if n <> 5 then raise exception 'FAIL 7b: 5대를 복사하지 못했다 (%)', n; end if;
  begin insert into public.vehicles (name, mileage) values ('차6', 1); raise exception 'FAIL 7c: 복사본에서 6대째가 추가됐다';
  exception when others then if sqlerrm not like '%vehicle_limit%' then raise; end if; end;
  execute 'reset role';
end $$;

-- 8. 복사 함수는 클라이언트가 직접 부를 수 없다.
do $$
begin
  perform pg_temp.act(4);
  begin perform public.copy_list_for('bbbbbbbb-0000-0000-0000-000000000001'); raise exception 'FAIL 8a: 복사 함수를 직접 불렀다';
  exception when insufficient_privilege then null; end;
  execute 'reset role';
end $$;

do $$ begin raise exception 'TESTS_PASSED'; end $$;
