-- 목록 공유 접근 규칙 시험 (docs/specs/sharing-lists 인수 기준 1–14, 18, 19).
-- 이 파일은 마이그레이션이 적용된 데이터베이스에서 실행한다. 가짜 사용자를 만들어 로그인한 사람처럼 행동하고,
-- 끝에서 항상 예외를 일으켜 모든 변경을 되돌린다. 통과하면 마지막 오류 메시지가 TESTS_PASSED로 시작한다.
-- 실행: npx supabase db query --remote -f supabase/tests/list-sharing.sql

begin;

-- 가짜 사용자 만들기. 가입 트리거가 프로필과 자기 목록을 만든다.
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('aaaaaaaa-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@t.test', '{"display_name":"에이"}', now(), now()),
  ('aaaaaaaa-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b@t.test', '{"display_name":"비"}', now(), now()),
  ('aaaaaaaa-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'c@t.test', '{"display_name":"씨"}', now(), now()),
  ('aaaaaaaa-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'd@t.test', '{"display_name":"디"}', now(), now()),
  ('aaaaaaaa-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'e@t.test', '{"display_name":"이"}', now(), now());

-- 시험 도구: 사용자로 행동하기. 시험 도구는 일반 사용자 권한으로 호출하지 않는다.
create function pg_temp.act(p_who int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', ('aaaaaaaa-0000-0000-0000-00000000000' || p_who)::text, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

-- 0. 마이그레이션 이전 행과 계정: 모든 가입자가 목록에 속하고, 모든 행이 목록을 가진다.
do $$
begin
  if exists (select 1 from public.profiles p where not exists (select 1 from public.list_members m where m.user_id = p.id)) then
    raise exception 'FAIL 0a: 목록 없는 가입자가 있다';
  end if;
  if exists (select 1 from public.supplies where list_id is null) or exists (select 1 from public.vehicles where list_id is null) then
    raise exception 'FAIL 0b: 목록 없는 행이 있다';
  end if;
end $$;

-- 1. 새 가입자는 빈 목록으로 시작하고 자기가 오너다 (인수 기준 1).
do $$
declare n int; r text;
begin
  perform pg_temp.act(1);
  select count(*) into n from public.supplies;
  if n <> 0 then raise exception 'FAIL 1a: 새 사용자가 항목 % 개를 본다', n; end if;
  select count(*) into n from public.vehicles;
  if n <> 0 then raise exception 'FAIL 1b: 새 사용자가 차량 % 대를 본다', n; end if;
  select role into r from public.list_members where user_id = 'aaaaaaaa-0000-0000-0000-000000000001';
  if r is distinct from 'owner' then raise exception 'FAIL 1c: 새 사용자가 오너가 아니다'; end if;
  execute 'reset role';
end $$;

-- 2. 공유 관계가 없는 사용자는 서로의 데이터를 읽고 고치지 못한다 (인수 기준 2).
do $$
declare n int; v uuid; s uuid; i uuid;
begin
  perform pg_temp.act(1);
  insert into public.supplies (name) values ('에이 치약') returning id into s;
  insert into public.vehicles (name, mileage) values ('에이 차', 100) returning id into v;
  select id into i from public.vehicle_items where vehicle_id = v and name = '엔진오일';
  insert into public.replacement_records (supply_id, replaced_on) values (s, current_date - 1);
  insert into public.replacement_records (vehicle_item_id, replaced_on, replaced_km) values (i, current_date - 1, 90);
  execute 'reset role';

  perform pg_temp.act(2);
  select count(*) into n from public.supplies; if n <> 0 then raise exception 'FAIL 2a: 남의 항목이 보인다'; end if;
  select count(*) into n from public.vehicles; if n <> 0 then raise exception 'FAIL 2b: 남의 차량이 보인다'; end if;
  select count(*) into n from public.vehicle_items; if n <> 0 then raise exception 'FAIL 2c: 남의 차량 항목이 보인다'; end if;
  select count(*) into n from public.replacement_records; if n <> 0 then raise exception 'FAIL 2d: 남의 교체 기록이 보인다'; end if;
  update public.supplies set name = '해킹' where id = s;
  get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL 2e: 남의 항목을 고쳤다'; end if;
  delete from public.supplies where id = s;
  get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL 2f: 남의 항목을 지웠다'; end if;
  update public.vehicle_items set status = 'ordered' where id = i;
  get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL 2g: 남의 차량 항목을 고쳤다'; end if;
  begin
    insert into public.replacement_records (supply_id, replaced_on) values (s, current_date - 2);
    raise exception 'FAIL 2h: 남의 항목에 교체 기록을 넣었다';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.vehicle_items (vehicle_id, name) values (v, '남의 차에 추가');
    raise exception 'FAIL 2i: 남의 차량에 항목을 넣었다';
  exception when insufficient_privilege then null;
  end;
  perform public.replace_supply(s);
  execute 'reset role';

  select count(*) into n from public.replacement_records where supply_id = s;
  if n <> 1 then raise exception 'FAIL 2j: 남이 교체 완료를 호출해 기록이 생겼다 (%)', n; end if;
end $$;

-- 3. 요청 보내기 규칙 (인수 기준 3, 5, 6).
do $$
declare n int; m text;
begin
  perform pg_temp.act(1);
  perform public.request_share('  B@T.test ');   -- 대소문자와 공백을 구분하지 않는다.
  select count(*) into n from public.share_requests where requested_by = 'aaaaaaaa-0000-0000-0000-000000000001' and email = 'b@t.test';
  if n <> 1 then raise exception 'FAIL 3a: 요청이 정규화된 이메일로 저장되지 않았다'; end if;

  begin perform public.request_share('b@t.test'); raise exception 'FAIL 3b: 같은 이메일에 중복 요청이 된다';
  exception when others then if sqlerrm not like '%duplicate_request%' then raise; end if; end;
  begin perform public.request_share('A@t.test'); raise exception 'FAIL 3c: 자기 이메일로 요청이 된다';
  exception when others then if sqlerrm not like '%self_email%' then raise; end if; end;
  begin perform public.request_share('이메일아님'); raise exception 'FAIL 3d: 잘못된 이메일 요청이 된다';
  exception when others then if sqlerrm not like '%invalid_email%' then raise; end if; end;

  -- 가입하지 않은 이메일에도 같은 방식으로 성공한다(가입 여부가 드러나지 않는다).
  perform public.request_share('nobody@t.test');
  select count(*) into n from public.share_requests where requested_by = 'aaaaaaaa-0000-0000-0000-000000000001';
  if n <> 2 then raise exception 'FAIL 3e: 요청 수 %', n; end if;

  -- 보낸 요청은 보낸 사람이 취소할 수 있다.
  perform public.cancel_share_request((select id from public.share_requests where email = 'nobody@t.test'));
  select count(*) into n from public.share_requests where email = 'nobody@t.test';
  if n <> 0 then raise exception 'FAIL 3f: 취소가 되지 않았다'; end if;
  execute 'reset role';
end $$;

-- 4. 요청은 받는 이메일의 계정에만 보인다 (인수 기준 7).
do $$
declare n int;
begin
  perform pg_temp.act(3);
  select count(*) into n from public.share_requests; if n <> 0 then raise exception 'FAIL 4a: 남의 요청이 보인다'; end if;
  perform public.cancel_share_request((select id from public.share_requests limit 1)); -- 보이지 않으니 아무 일도 없다
  perform public.decline_share_request('00000000-0000-0000-0000-000000000000');
  execute 'reset role';
  perform pg_temp.act(2);
  select count(*) into n from public.share_requests; if n <> 1 then raise exception 'FAIL 4b: 받은 요청이 안 보인다 (%)', n; end if;
  -- 받는 사람은 보낸 사람 이름과 이메일을 본다.
  select count(*) into n from public.share_requests where requested_by_name = '에이' and requested_by_email = 'a@t.test';
  if n <> 1 then raise exception 'FAIL 4c: 요청자 정보가 없다'; end if;
  -- 받는 사람은 남의 요청을 취소하지 못한다(자기가 보낸 것이 아님).
  perform public.cancel_share_request((select id from public.share_requests));
  select count(*) into n from public.share_requests; if n <> 1 then raise exception 'FAIL 4d: 받는 사람이 취소했다'; end if;
  execute 'reset role';
end $$;

-- 5. 수락: 게스트 목록은 사라지고 오너 목록이 보인다 (인수 기준 8–10, 13, 14, 16).
do $$
declare n int; nm text; s_b uuid; names text;
begin
  perform pg_temp.act(2);
  insert into public.supplies (name) values ('비 휴지') returning id into s_b;
  insert into public.vehicles (name, mileage) values ('비 차', 5);
  execute 'reset role';

  perform pg_temp.act(2);
  perform public.accept_share_request((select id from public.share_requests));
  select count(*) into n from public.share_requests; if n <> 0 then raise exception 'FAIL 5a: 수락한 요청이 남았다'; end if;
  select count(*) into n from public.supplies where name = '비 휴지'; if n <> 0 then raise exception 'FAIL 5b: 게스트의 옛 항목이 남았다'; end if;
  select count(*) into n from public.vehicles where name = '비 차'; if n <> 0 then raise exception 'FAIL 5c: 게스트의 옛 차량이 남았다'; end if;
  select count(*) into n from public.supplies where name = '에이 치약'; if n <> 1 then raise exception 'FAIL 5d: 오너의 항목이 안 보인다'; end if;
  select count(*) into n from public.vehicles where name = '에이 차'; if n <> 1 then raise exception 'FAIL 5e: 오너의 차량이 안 보인다'; end if;
  select count(*) into n from public.replacement_records; if n <> 2 then raise exception 'FAIL 5f: 오너의 교체 기록이 안 보인다 (%)', n; end if;

  -- 게스트도 추가, 수정, 상태 변경을 할 수 있고 변경자는 게스트 이름이다.
  insert into public.supplies (name) values ('공유 칫솔');
  update public.supplies set status = 'order_needed' where name = '에이 치약';
  select last_changed_by_name into nm from public.supplies where name = '에이 치약';
  if nm <> '비' then raise exception 'FAIL 5g: 변경자 이름 %', nm; end if;
  select string_agg(display_name || ':' || role || ':' || is_me, ',' order by role) into names from public.list_member_names();
  if names <> '비:guest:true,에이:owner:false' then raise exception 'FAIL 5h: 구성원 목록 %', names; end if;
  execute 'reset role';

  perform pg_temp.act(1);
  select count(*) into n from public.supplies where name = '공유 칫솔'; if n <> 1 then raise exception 'FAIL 5i: 오너가 게스트의 추가를 못 본다'; end if;
  select count(*) into n from public.supplies; if n <> 2 then raise exception 'FAIL 5j: 오너의 항목 수 %', n; end if;
  select count(*) into n from public.vehicles; if n <> 1 then raise exception 'FAIL 5k: 오너의 차량 수 %', n; end if;
  execute 'reset role';
end $$;

-- 6. 게스트는 요청을 보낼 수 없고, 공유 중인 사람은 수락할 수 없다 (인수 기준 11, 13).
do $$
declare n int;
begin
  perform pg_temp.act(2);
  begin perform public.request_share('d@t.test'); raise exception 'FAIL 6a: 게스트가 요청을 보냈다';
  exception when others then if sqlerrm not like '%not_owner%' then raise; end if; end;
  execute 'reset role';

  -- 오너 에이는 이미 게스트(비)가 있으므로 이에게서 온 요청을 수락할 수 없다.
  perform pg_temp.act(5);
  perform public.request_share('a@t.test');
  execute 'reset role';
  perform pg_temp.act(1);
  begin perform public.accept_share_request((select id from public.share_requests where email = 'a@t.test'));
    raise exception 'FAIL 6b: 게스트가 있는 오너가 수락했다';
  exception when others then if sqlerrm not like '%already_shared%' then raise; end if; end;
  -- 거절은 할 수 있다.
  perform public.decline_share_request((select id from public.share_requests where email = 'a@t.test'));
  select count(*) into n from public.share_requests where email = 'a@t.test'; if n <> 0 then raise exception 'FAIL 6c: 거절이 안 된다'; end if;
  execute 'reset role';

  -- 게스트 비도 다른 요청을 수락할 수 없다.
  perform pg_temp.act(5);
  perform public.request_share('b@t.test');
  execute 'reset role';
  perform pg_temp.act(2);
  begin perform public.accept_share_request((select id from public.share_requests where email = 'b@t.test'));
    raise exception 'FAIL 6d: 게스트가 수락했다';
  exception when others then if sqlerrm not like '%already_shared%' then raise; end if; end;
  execute 'reset role';
end $$;

-- 7. 혼자 쓰던 사람이 수락하면 그 사람이 보낸 대기 요청도 사라진다 (인수 기준 12).
do $$
declare n int;
begin
  perform pg_temp.act(3);
  perform public.request_share('d@t.test');
  execute 'reset role';
  perform pg_temp.act(4);
  select count(*) into n from public.share_requests where email = 'd@t.test'; if n <> 1 then raise exception 'FAIL 7a: 요청이 안 왔다'; end if;
  perform public.request_share('nobody2@t.test');
  perform public.accept_share_request((select id from public.share_requests where email = 'd@t.test'));
  select count(*) into n from public.share_requests where requested_by = 'aaaaaaaa-0000-0000-0000-000000000004';
  if n <> 0 then raise exception 'FAIL 7b: 수락한 사람이 보낸 요청이 남았다 (%)', n; end if;
  execute 'reset role';
end $$;

-- 8. 차량은 한 목록에 5대까지, 공유 목록에서는 구성원 합쳐 5대다 (인수 기준 19).
do $$
declare n int;
begin
  perform pg_temp.act(1);          -- 오너 에이: 이미 1대
  insert into public.vehicles (name, mileage) values ('차2', 1), ('차3', 1);
  execute 'reset role';
  perform pg_temp.act(2);          -- 게스트 비가 추가: 4번째, 5번째
  insert into public.vehicles (name, mileage) values ('차4', 1);
  insert into public.vehicles (name, mileage) values ('차5', 1);
  begin insert into public.vehicles (name, mileage) values ('차6', 1); raise exception 'FAIL 8a: 6대째가 추가됐다';
  exception when others then if sqlerrm not like '%vehicle_limit%' then raise; end if; end;
  select count(*) into n from public.vehicles; if n <> 5 then raise exception 'FAIL 8b: 차량 수 %', n; end if;
  execute 'reset role';
  -- 혼자 쓰는 다른 사람은 자기 목록에서 따로 5대까지 가능하다.
  perform pg_temp.act(3);
  insert into public.vehicles (name, mileage) values ('씨1', 1), ('씨2', 1), ('씨3', 1), ('씨4', 1), ('씨5', 1);
  execute 'reset role';
end $$;

-- 9. 클라이언트는 목록 소속을 직접 바꾸지 못한다.
do $$
declare n int;
begin
  perform pg_temp.act(3);
  begin insert into public.list_members (user_id, list_id, role) values ('aaaaaaaa-0000-0000-0000-000000000003', (select id from public.lists limit 1), 'guest');
    raise exception 'FAIL 9a: 직접 구성원을 만들었다';
  exception when insufficient_privilege then null; end;
  begin update public.supplies set list_id = (select list_id from public.list_members where user_id = 'aaaaaaaa-0000-0000-0000-000000000001') where false;
    raise exception 'FAIL 9b: list_id를 직접 고칠 수 있다';
  exception when insufficient_privilege then null; end;
  begin insert into public.share_requests (list_id, requested_by, requested_by_name, requested_by_email, email)
    values ((select list_id from public.list_members where user_id = 'aaaaaaaa-0000-0000-0000-000000000003'), 'aaaaaaaa-0000-0000-0000-000000000003', 'x', 'x@t.test', 'z@t.test');
    raise exception 'FAIL 9c: 요청을 직접 만들었다';
  exception when insufficient_privilege then null; end;
  execute 'reset role';
end $$;

do $$ begin raise exception 'TESTS_PASSED'; end $$;
