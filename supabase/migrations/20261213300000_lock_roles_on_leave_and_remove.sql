-- 오너 넘기기와 나가기·내보내기가 동시에 일어나도 역할이 어긋나지 않게 한다.
-- 역할을 읽을 때 행을 잠그면, 나중에 온 호출은 먼저 온 호출이 끝난 뒤의 역할을 보고 거절된다.
-- (docs/specs/sharing-owner-transfer 남은 위험: 동시에 하면 어느 한쪽이 거절된다)

create or replace function public.leave_list()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_role text;
begin
  select m.role into v_role from public.list_members m where m.user_id = v_uid for update;
  if v_role is distinct from 'guest' then
    raise exception 'not_guest';
  end if;
  perform public.copy_list_for(v_uid);
end;
$$;

create or replace function public.remove_member(p_user_id uuid)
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
  select m.list_id, m.role into v_list, v_role from public.list_members m where m.user_id = v_uid for update;
  if v_role is distinct from 'owner' then
    raise exception 'not_owner';
  end if;
  perform 1 from public.list_members m
  where m.user_id = p_user_id and m.list_id = v_list and m.role = 'guest'
  for update;
  if not found then
    raise exception 'member_not_found';
  end if;

  select coalesce(nullif(p.display_name, ''), '이름 없음') into v_name
  from public.profiles p where p.id = v_uid;

  perform public.copy_list_for(p_user_id);

  insert into public.share_notices (user_id, removed_by_name) values (p_user_id, v_name)
  on conflict (user_id) do update set removed_by_name = excluded.removed_by_name, created_at = now();
end;
$$;
