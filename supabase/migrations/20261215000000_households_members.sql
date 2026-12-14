-- Households and members, with row-level security scoping every row to one household.
-- Run in the Supabase SQL editor. See docs/RUNBOOK.md.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table households (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  default_headcount int not null default 8 check (default_headcount between 1 and 20),
  created_at timestamptz default now()
);

create table members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households (id) on delete cascade,
  user_id uuid unique references auth.users (id) on delete set null,
  display_name text not null,
  login_slug text not null check (login_slug ~ '^[a-z0-9]+$'),
  color text not null default '#2F7D4F',
  role text not null check (role in ('admin', 'cook', 'helper')),
  sort_order int not null default 0,
  created_at timestamptz default now(),
  unique (household_id, login_slug)
);

-- ---------------------------------------------------------------------------
-- Helper functions
--
-- Both are security definer so they can read `members` without recursing through
-- its own RLS policies (which call these functions).
-- ---------------------------------------------------------------------------

create function my_household_id()
returns uuid
language sql
security definer
stable
set search_path = ''
as $$
  select household_id from public.members where user_id = auth.uid()
$$;

create function is_admin()
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.members where user_id = auth.uid() and role = 'admin'
  )
$$;

-- RLS lets a member update their own row, but only an admin may change anything
-- beyond `color` on it (or touch anyone else's row). RLS alone only filters rows,
-- not columns, so a trigger guards the columns for a self-update.
-- postgres/service_role also pass: the SQL editor and scripts/members.mjs use them
-- and aren't signed in as any member, so is_admin() alone would block both.
create function members_guard_self_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('postgres', 'service_role') or public.is_admin() then
    return new;
  end if;
  if new.household_id is distinct from old.household_id
    or new.user_id is distinct from old.user_id
    or new.display_name is distinct from old.display_name
    or new.login_slug is distinct from old.login_slug
    or new.role is distinct from old.role
    or new.sort_order is distinct from old.sort_order
  then
    raise exception 'Only an admin can change that.';
  end if;
  return new;
end;
$$;

create trigger members_guard_self_update_trigger
  before update on members
  for each row
  execute function members_guard_self_update();

-- Sign-in screen roster, read before anyone is signed in. Only the columns the
-- name tiles need: never an email or a user id.
create function sign_in_roster()
returns table (
  id uuid,
  display_name text,
  login_slug text,
  color text,
  sort_order int
)
language sql
security definer
stable
set search_path = ''
as $$
  select id, display_name, login_slug, color, sort_order
  from public.members
  order by sort_order
$$;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

alter table households enable row level security;
alter table members enable row level security;

create policy households_select on households
  for select
  using (id = my_household_id());

create policy households_update_admin_only on households
  for update
  using (id = my_household_id() and is_admin())
  with check (id = my_household_id() and is_admin());

create policy members_select on members
  for select
  using (household_id = my_household_id());

create policy members_update_self_or_admin on members
  for update
  using (household_id = my_household_id() and (is_admin() or user_id = auth.uid()))
  with check (household_id = my_household_id() and (is_admin() or user_id = auth.uid()));

-- ---------------------------------------------------------------------------
-- Grants
--
-- The project doesn't grant API access to new tables automatically, so this is
-- the only place these roles get access. No insert or delete grants at all:
-- scripts/members.mjs does those with the service role key.
-- ---------------------------------------------------------------------------

grant select, update on households, members to authenticated;
grant all on households, members to service_role;

revoke all on function my_household_id() from public;
revoke all on function is_admin() from public;
revoke execute on function my_household_id() from anon;
revoke execute on function is_admin() from anon;
grant execute on function my_household_id() to authenticated;
grant execute on function is_admin() to authenticated;

revoke all on function sign_in_roster() from public;
grant execute on function sign_in_roster() to anon, authenticated;
