-- Weekly plan: plan_entries (one dinner per date), set_meals (recurring rotations), and a
-- tries_cooking flag on members for try-it nights.
--
-- Write access: cooks and admins write the plan and set meals (can_edit_plan()). The one
-- exception is the night's own cook (a helper on a try-it night counts), who may flip
-- cooked_at on their own row and nothing else -- enforced by a trigger, the same way
-- members_guard_self_update narrows a self-update to a few columns.
--
-- Creating a week's rows is open to any household member (not just cook/admin): the app only
-- ever inserts the deterministic skeleton (empty, or the rotation's least-recently-made pick),
-- never an arbitrary choice. plan_entries_insert's check enforces that a non-cook/admin insert
-- really is blank (no cook, no try-it, not cooked) -- picking what actually happens on a night
-- is an update afterward, and that's where the real gate lives.

alter table members add column tries_cooking boolean not null default false;

-- Redefines the step 01 trigger function (applied; never edited directly) so a self-update
-- also can't flip tries_cooking -- that's admin-only, like role and sort_order already are.
create or replace function members_guard_self_update()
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
    or new.tries_cooking is distinct from old.tries_cooking
  then
    raise exception 'Only an admin can change that.';
  end if;
  return new;
end;
$$;

create function my_member_id() returns uuid
language sql security definer stable set search_path = '' as $$
  select id from public.members where user_id = auth.uid()
$$;
revoke all on function my_member_id() from public, anon;
grant execute on function my_member_id() to authenticated;

create function can_edit_plan() returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select from public.members where user_id = auth.uid() and role in ('cook', 'admin')
  )
$$;
revoke all on function can_edit_plan() from public, anon;
grant execute on function can_edit_plan() to authenticated;

create table set_meals (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  weekday int not null check (weekday between 0 and 6),
  label text not null check (btrim(label) <> ''),
  recipe_ids uuid[] not null check (array_length(recipe_ids, 1) > 0),
  active boolean not null default true,
  unique (household_id, id)
);

-- Keeps the "which rotation fills Tuesday" pick unambiguous; a household retires one set meal
-- before adding another for the same weekday.
create unique index set_meals_one_active_per_weekday on set_meals (household_id, weekday) where active;

create table plan_entries (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  week_start date not null,
  date date not null,
  slot text not null default 'dinner' check (slot = 'dinner'),
  kind text check (kind is null or kind in ('recipe', 'leftovers', 'eat_out', 'skip')),
  recipe_id uuid,
  -- a plain FK, not a (household_id, id) one: members has no unique (household_id, id) to hang
  -- a composite FK off (same reason ratings.member_id is plain). guard_plan_entry_members below
  -- checks the household itself.
  cook_id uuid references members on delete set null,
  try_it boolean not null default false,
  backup_cook_id uuid references members on delete set null,
  headcount int not null check (headcount between 1 and 20),
  cooked_at timestamptz,
  created_at timestamptz not null default now(),
  unique (household_id, date, slot),
  check (recipe_id is null or kind in ('recipe', 'leftovers')),
  check (not try_it or backup_cook_id is not null),
  check (extract(dow from week_start) = 0 and date between week_start and week_start + 6),
  foreign key (household_id, recipe_id) references recipes (household_id, id)
);

create function plan_entries_set_default_headcount() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.headcount is null then
    select default_headcount into new.headcount from public.households where id = new.household_id;
  end if;
  return new;
end $$;
revoke all on function plan_entries_set_default_headcount() from public, anon, authenticated;
create trigger plan_entries_default_headcount before insert on plan_entries
  for each row execute function plan_entries_set_default_headcount();

create function guard_plan_entry_members() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.cook_id is not null and not exists (
    select from public.members where id = new.cook_id and household_id = new.household_id
  ) then
    raise foreign_key_violation using message = 'Cook must belong to this household.';
  end if;
  if new.backup_cook_id is not null and not exists (
    select from public.members where id = new.backup_cook_id and household_id = new.household_id
  ) then
    raise foreign_key_violation using message = 'Backup cook must belong to this household.';
  end if;
  return new;
end $$;
revoke all on function guard_plan_entry_members() from public, anon, authenticated;
create trigger plan_entries_guard_members before insert or update on plan_entries
  for each row execute function guard_plan_entry_members();

-- A helper who isn't cook/admin may still own a night (their own try-it night): let them
-- through, but only if cooked_at is the one thing changing.
create function guard_plan_entry_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('postgres', 'service_role') or public.can_edit_plan() then
    return new;
  end if;
  if new.week_start is distinct from old.week_start
    or new.date is distinct from old.date
    or new.slot is distinct from old.slot
    or new.recipe_id is distinct from old.recipe_id
    or new.kind is distinct from old.kind
    or new.cook_id is distinct from old.cook_id
    or new.try_it is distinct from old.try_it
    or new.backup_cook_id is distinct from old.backup_cook_id
    or new.headcount is distinct from old.headcount
  then
    raise insufficient_privilege using message = 'Only cooks and admins can change the plan.';
  end if;
  return new;
end $$;
revoke all on function guard_plan_entry_update() from public, anon, authenticated;
create trigger plan_entries_guard_update before update on plan_entries
  for each row execute function guard_plan_entry_update();

alter table set_meals enable row level security;
revoke all on set_meals from public, anon, authenticated;
grant select, insert, update on set_meals to authenticated;
grant all on set_meals to service_role;

create policy set_meals_select on set_meals for select to authenticated
  using (household_id = my_household_id());
create policy set_meals_write on set_meals for all to authenticated
  using (household_id = my_household_id() and can_edit_plan())
  with check (household_id = my_household_id() and can_edit_plan());

alter table plan_entries enable row level security;
revoke all on plan_entries from public, anon, authenticated;
grant select, insert, update on plan_entries to authenticated;
grant all on plan_entries to service_role;

create policy plan_entries_select on plan_entries for select to authenticated
  using (household_id = my_household_id());

-- Open to any household member, but only for the deterministic blank skeleton: see the file
-- comment above. A cook/admin may insert anything; anyone else only a row with no cook, no
-- try-it, and not already cooked.
create policy plan_entries_insert on plan_entries for insert to authenticated
  with check (
    household_id = my_household_id()
    and (
      can_edit_plan()
      or (cook_id is null and backup_cook_id is null and not try_it and cooked_at is null)
    )
  );

create policy plan_entries_update on plan_entries for update to authenticated
  using (
    household_id = my_household_id()
    and (can_edit_plan() or cook_id = my_member_id())
  )
  with check (
    household_id = my_household_id()
    and (can_edit_plan() or cook_id = my_member_id())
  );
