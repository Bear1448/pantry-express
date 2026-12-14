-- Checks that RLS actually isolates households. Paste this whole file into the
-- Supabase SQL editor and run it; it rolls back at the end, so none of this
-- sticks around. Made-up people only (Riley, Sam) — see AGENTS.md.

begin;

insert into households (id, name) values
  ('a0000000-0000-0000-0000-000000000001', 'Household A'),
  ('b0000000-0000-0000-0000-000000000002', 'Household B');

insert into auth.users (id, email) values
  ('a1000000-0000-0000-0000-000000000001', 'a@example.test'),
  ('b1000000-0000-0000-0000-000000000002', 'b@example.test');

insert into members (id, household_id, user_id, display_name, login_slug, role) values
  ('a2000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000001', 'Riley', 'riley', 'cook'),
  ('b2000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', 'b1000000-0000-0000-0000-000000000002', 'Sam', 'sam', 'cook');

-- act as member A (Riley, household A)
set local role authenticated;
select set_config(
  'request.jwt.claims',
  json_build_object('sub', 'a1000000-0000-0000-0000-000000000001', 'role', 'authenticated')::text,
  true
);

do $$
begin
  if (select count(*) from members) <> 1 then
    raise exception 'FAIL: member A should see exactly one member (their own), saw %',
      (select count(*) from members);
  end if;
  if exists (select 1 from members where id = 'b2000000-0000-0000-0000-000000000002') then
    raise exception 'FAIL: member A can see household B''s member';
  end if;
end $$;

-- a write to household B's row should match zero rows under RLS, not error
update members set display_name = 'Hacked' where id = 'b2000000-0000-0000-0000-000000000002';

-- Riley (a cook) trying to make herself admin must be blocked by the column guard trigger
do $$
declare
  caught boolean := false;
begin
  begin
    update members set role = 'admin' where id = 'a2000000-0000-0000-0000-000000000001';
  exception
    when others then
      caught := true;
      if sqlerrm <> 'Only an admin can change that.' then
        raise exception 'FAIL: unexpected error blocking self role change: %', sqlerrm;
      end if;
  end;
  if not caught then
    raise exception 'FAIL: member A was able to make herself admin';
  end if;
end $$;

-- but Riley changing her own color must still work
update members set color = '#123456' where id = 'a2000000-0000-0000-0000-000000000001';

do $$
begin
  if (select color from members where id = 'a2000000-0000-0000-0000-000000000001') <> '#123456' then
    raise exception 'FAIL: member A could not change her own color';
  end if;
  if (select role from members where id = 'a2000000-0000-0000-0000-000000000001') <> 'cook' then
    raise exception 'FAIL: member A''s role changed when it shouldn''t have';
  end if;
end $$;

-- check the household B write above actually changed nothing, from an unrestricted role
reset role;
select set_config('request.jwt.claims', '', true);

do $$
begin
  if (select display_name from members where id = 'b2000000-0000-0000-0000-000000000002') <> 'Sam' then
    raise exception 'FAIL: member A was able to change household B''s member';
  end if;
end $$;

do $$
begin
  raise notice 'RLS isolation test passed.';
end $$;

rollback;
