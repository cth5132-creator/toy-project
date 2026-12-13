-- 오너 자리 넘기기 (docs/specs/sharing-owner-transfer, docs/decisions/list-sharing.md).
-- 오너가 같은 목록의 게스트 한 명에게 수락 없이 오너 자리를 넘기고, 넘긴 사람은 게스트가 된다.
-- 목록의 내용과 구성원은 바뀌지 않는다.

-- 새 오너에게 다음에 앱을 열 때 한 번 보여 줄 안내. 본인만 읽고 닫을 수 있다.
create table public.owner_notices (
  user_id uuid primary key references auth.users (id) on delete cascade,
  from_name text not null,
  created_at timestamptz not null default now()
);

alter table public.owner_notices enable row level security;
revoke all on public.owner_notices from anon, authenticated;
grant select on public.owner_notices to authenticated;
create policy "owner_notices_select_own" on public.owner_notices
  for select to authenticated using (user_id = (select auth.uid()));

create function public.transfer_owner(p_user_id uuid)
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

  -- 오너는 목록마다 한 명이어야 하므로 먼저 내려놓고 올린다.
  update public.list_members set role = 'guest' where user_id = v_uid;
  update public.list_members set role = 'owner' where user_id = p_user_id;

  -- 게스트가 된 사람이 보낸 요청이 남으면 오너가 아닌 사람이 초대한 셈이 되므로 지운다.
  delete from public.share_requests where list_id = v_list and requested_by = v_uid;

  insert into public.owner_notices (user_id, from_name) values (p_user_id, v_name)
  on conflict (user_id) do update set from_name = excluded.from_name, created_at = now();
end;
$$;

create function public.dismiss_owner_notice()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.owner_notices where user_id = (select auth.uid());
$$;

revoke execute on function public.transfer_owner(uuid) from public, anon;
grant execute on function public.transfer_owner(uuid) to authenticated;
revoke execute on function public.dismiss_owner_notice() from public, anon;
grant execute on function public.dismiss_owner_notice() to authenticated;
