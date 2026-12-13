-- 오너 자리 넘기기 시험 (docs/specs/sharing-owner-transfer 인수 기준 3–9).
-- 마이그레이션이 적용된 데이터베이스에서 실행한다. 가짜 사용자를 만들어 로그인한 사람처럼 행동하고,
-- 끝에서 항상 예외를 일으켜 모든 변경을 되돌린다. 통과하면 마지막 오류 메시지가 TESTS_PASSED다.
-- 실행: npx supabase db query --remote -f supabase/tests/list-transfer.sql

begin;

insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('cccccccc-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@t.test', '{"display_name":"에이"}', now(), now()),
  ('cccccccc-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b@t.test', '{"display_name":"비"}', now(), now()),
  ('cccccccc-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'c@t.test', '{"display_name":"씨"}', now(), now()),
  ('cccccccc-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'd@t.test', '{"display_name":"디"}', now(), now());

create function pg_temp.act(p_who int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', ('cccccccc-0000-0000-0000-00000000000' || p_who)::text, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

-- 준비: 에이가 오너, 비와 씨가 게스트. 에이의 목록에 소모품 2개와 차량 1대를 두고,
-- 에이가 아직 수락되지 않은 요청을 디에게 보낸 상태로 둔다.
do $$
begin
  perform pg_temp.act(1);
  insert into public.supplies (name) values ('치약'), ('휴지');
  insert into public.vehicles (name, mileage) values ('차1', 1000);
  perform public.request_share('b@t.test');
  perform public.request_share('c@t.test');
  execute 'reset role';
  perform pg_temp.act(2);
  perform public.accept_share_request((select id from public.share_requests where email = 'b@t.test'));
  execute 'reset role';
  perform pg_temp.act(3);
  perform public.accept_share_request((select id from public.share_requests where email = 'c@t.test'));
  execute 'reset role';
  perform pg_temp.act(1);
  perform public.request_share('d@t.test');
  execute 'reset role';
end $$;

-- 1. 게스트와 자기 자신, 같은 공유가 아닌 사람에게는 넘길 수 없다 (인수 기준 9).
do $$
declare ok boolean; msg text;
begin
  perform pg_temp.act(2);
  begin perform public.transfer_owner('cccccccc-0000-0000-0000-000000000003'); ok := true;
  exception when others then ok := false; msg := sqlerrm; end;
  if ok or msg not like '%not_owner%' then raise exception 'FAIL 1a: 게스트가 넘길 수 있다 (%)', msg; end if;
  execute 'reset role';

  perform pg_temp.act(1);
  begin perform public.transfer_owner('cccccccc-0000-0000-0000-000000000001'); ok := true;
  exception when others then ok := false; msg := sqlerrm; end;
  if ok or msg not like '%member_not_found%' then raise exception 'FAIL 1b: 오너가 자기에게 넘길 수 있다 (%)', msg; end if;
  begin perform public.transfer_owner('cccccccc-0000-0000-0000-000000000004'); ok := true;
  exception when others then ok := false; msg := sqlerrm; end;
  if ok or msg not like '%member_not_found%' then raise exception 'FAIL 1c: 공유 밖의 사람에게 넘길 수 있다 (%)', msg; end if;
  execute 'reset role';

  if (select role from public.list_members where user_id = 'cccccccc-0000-0000-0000-000000000001') <> 'owner' then
    raise exception 'FAIL 1d: 거절된 뒤에도 오너가 바뀌었다';
  end if;
  if (select count(*) from public.share_requests where email = 'd@t.test') <> 1 then
    raise exception 'FAIL 1e: 거절된 뒤에도 요청이 지워졌다';
  end if;
end $$;

-- 2. 오너가 게스트에게 넘긴다 (인수 기준 3, 4, 6).
do $$
declare n int; l_before uuid; l_after uuid;
begin
  select list_id into l_before from public.list_members where user_id = 'cccccccc-0000-0000-0000-000000000001';

  perform pg_temp.act(1);
  perform public.transfer_owner('cccccccc-0000-0000-0000-000000000002');
  execute 'reset role';

  if (select role from public.list_members where user_id = 'cccccccc-0000-0000-0000-000000000002') <> 'owner' then
    raise exception 'FAIL 2a: 받은 사람이 오너가 아니다';
  end if;
  if (select role from public.list_members where user_id = 'cccccccc-0000-0000-0000-000000000001') <> 'guest' then
    raise exception 'FAIL 2b: 넘긴 사람이 게스트가 아니다';
  end if;
  if (select role from public.list_members where user_id = 'cccccccc-0000-0000-0000-000000000003') <> 'guest' then
    raise exception 'FAIL 2c: 다른 게스트의 역할이 바뀌었다';
  end if;
  select count(*) into n from public.list_members where list_id = l_before and role = 'owner';
  if n <> 1 then raise exception 'FAIL 2d: 오너 수 %', n; end if;
  select count(*) into n from public.list_members where list_id = l_before;
  if n <> 3 then raise exception 'FAIL 2e: 구성원 수 %', n; end if;
  select list_id into l_after from public.list_members where user_id = 'cccccccc-0000-0000-0000-000000000002';
  if l_after <> l_before then raise exception 'FAIL 2f: 목록이 바뀌었다'; end if;
  select count(*) into n from public.supplies where list_id = l_before; if n <> 2 then raise exception 'FAIL 2g: 소모품 수 %', n; end if;
  select count(*) into n from public.vehicles where list_id = l_before; if n <> 1 then raise exception 'FAIL 2h: 차량 수 %', n; end if;
  select count(*) into n from public.share_requests where email = 'd@t.test';
  if n <> 0 then raise exception 'FAIL 2i: 대기 중이던 요청이 남았다 (%)', n; end if;
end $$;

-- 3. 넘긴 뒤 권한이 옮겨 간다 (인수 기준 5).
do $$
declare ok boolean; msg text;
begin
  perform pg_temp.act(1);
  begin perform public.request_share('d@t.test'); ok := true;
  exception when others then ok := false; msg := sqlerrm; end;
  if ok or msg not like '%not_owner%' then raise exception 'FAIL 3a: 넘긴 사람이 요청을 보낼 수 있다 (%)', msg; end if;
  begin perform public.remove_member('cccccccc-0000-0000-0000-000000000003'); ok := true;
  exception when others then ok := false; msg := sqlerrm; end;
  if ok or msg not like '%not_owner%' then raise exception 'FAIL 3b: 넘긴 사람이 내보낼 수 있다 (%)', msg; end if;
  begin perform public.transfer_owner('cccccccc-0000-0000-0000-000000000003'); ok := true;
  exception when others then ok := false; msg := sqlerrm; end;
  if ok or msg not like '%not_owner%' then raise exception 'FAIL 3c: 넘긴 사람이 다시 넘길 수 있다 (%)', msg; end if;
  execute 'reset role';

  perform pg_temp.act(2);
  perform public.request_share('d@t.test');
  execute 'reset role';
  if (select count(*) from public.share_requests where email = 'd@t.test') <> 1 then
    raise exception 'FAIL 3d: 새 오너의 요청이 만들어지지 않았다';
  end if;
end $$;

-- 4. 받은 요청이 지워졌으므로 디가 옛 요청을 수락할 수 없다 (인수 기준 6).
--    새 오너가 다시 보낸 요청은 위 3d에서 만들었으므로 그 요청의 보낸 사람이 비인지 본다.
do $$
begin
  if (select requested_by from public.share_requests where email = 'd@t.test') <> 'cccccccc-0000-0000-0000-000000000002' then
    raise exception 'FAIL 4a: 남은 요청의 보낸 사람이 새 오너가 아니다';
  end if;
end $$;

-- 5. 새 오너에게 안내가 한 번 남고, 본인만 읽고 닫을 수 있다 (인수 기준 7).
do $$
declare n int; nm text; ok boolean;
begin
  perform pg_temp.act(2);
  select count(*), min(from_name) into n, nm from public.owner_notices;
  if n <> 1 then raise exception 'FAIL 5a: 안내 수 %', n; end if;
  if nm <> '에이' then raise exception 'FAIL 5b: 넘긴 사람 이름 %', nm; end if;
  execute 'reset role';

  perform pg_temp.act(1);
  select count(*) into n from public.owner_notices;
  if n <> 0 then raise exception 'FAIL 5c: 넘긴 사람이 남의 안내를 본다'; end if;
  perform public.dismiss_owner_notice();
  execute 'reset role';
  if (select count(*) from public.owner_notices) <> 1 then
    raise exception 'FAIL 5d: 남의 안내가 지워졌다';
  end if;

  perform pg_temp.act(3);
  select count(*) into n from public.owner_notices;
  if n <> 0 then raise exception 'FAIL 5e: 다른 게스트가 안내를 본다'; end if;
  execute 'reset role';

  perform pg_temp.act(2);
  perform public.dismiss_owner_notice();
  select count(*) into n from public.owner_notices;
  if n <> 0 then raise exception 'FAIL 5f: 확인해도 안내가 남는다'; end if;
  execute 'reset role';
end $$;

-- 6. 넘긴 사람은 게스트로서 나갈 수 있고, 되돌려 받을 수도 있다 (인수 기준 8).
do $$
declare n int;
begin
  perform pg_temp.act(2);
  perform public.transfer_owner('cccccccc-0000-0000-0000-000000000001');
  execute 'reset role';
  if (select role from public.list_members where user_id = 'cccccccc-0000-0000-0000-000000000001') <> 'owner' then
    raise exception 'FAIL 6a: 되돌려 넘기지 못했다';
  end if;

  perform pg_temp.act(2);
  perform public.leave_list();
  select count(*) into n from public.supplies;
  if n <> 2 then raise exception 'FAIL 6b: 나간 사람의 복사본 소모품 수 %', n; end if;
  execute 'reset role';
  if (select role from public.list_members where user_id = 'cccccccc-0000-0000-0000-000000000002') <> 'owner' then
    raise exception 'FAIL 6c: 나간 사람이 자기 목록의 오너가 아니다';
  end if;
end $$;

-- 7. 혼자 쓰는 오너는 넘길 사람이 없다 (인수 기준 1, 9).
do $$
declare ok boolean; msg text;
begin
  perform pg_temp.act(4);
  begin perform public.transfer_owner('cccccccc-0000-0000-0000-000000000001'); ok := true;
  exception when others then ok := false; msg := sqlerrm; end;
  if ok or msg not like '%member_not_found%' then raise exception 'FAIL 7a: 혼자 쓰는 오너가 넘길 수 있다 (%)', msg; end if;
  execute 'reset role';
end $$;

do $$ begin raise exception 'TESTS_PASSED'; end $$;
