-- Shopping list: one list per week, built from the plan (src/lib/mergeList.ts does the
-- merging) plus staples and extras. Everyone in the household reads, adds, checks off,
-- marks "have it" and removes a line -- the list is for whoever's in the store, not just
-- cooks and admins -- so there's no can_edit_*() gate here, unlike items and the plan.
--
-- item_id and store_id hang composite FKs off items/stores the same way store_aisles does
-- (both already have unique (household_id, id)), so a line can't point at another
-- household's item or store.

create table list_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  week_start date not null check (extract(dow from week_start) = 0),
  item_id uuid,
  text text not null check (btrim(text) <> ''),
  qty numeric check (qty is null or qty > 0),
  unit text,
  store_id uuid,
  source text not null check (source in ('recipe', 'staple', 'extra', 'low')),
  from_recipe_ids uuid[] not null default '{}',
  have_it boolean not null default false,
  added_by uuid references members on delete set null,
  checked_by uuid references members on delete set null,
  checked_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (household_id, item_id) references items (household_id, id),
  foreign key (household_id, store_id) references stores (household_id, id)
);

-- Rebuilding the recipe lines and ensuring the staples both rely on this to avoid
-- duplicates. Extras aren't deduped this way -- two people can each add "eggs".
create unique index list_items_one_per_item on list_items (household_id, week_start, item_id, source)
  where item_id is not null and source in ('recipe', 'staple');

alter table list_items enable row level security;
revoke all on list_items from public, anon, authenticated;
grant select, insert, update, delete on list_items to authenticated;
grant all on list_items to service_role;

create policy list_items_select on list_items for select to authenticated
  using (household_id = my_household_id());
create policy list_items_write on list_items for all to authenticated
  using (household_id = my_household_id())
  with check (household_id = my_household_id());

-- Realtime needs the full old row, not just the primary key, to re-check a DELETE (or an
-- UPDATE that moves a row out of what this policy allows) against the select policy above.
alter table list_items replica identity full;
alter publication supabase_realtime add table list_items;

create function list_items_set_added_by() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.added_by is null then
    new.added_by := public.my_member_id();
  end if;
  return new;
end $$;
revoke all on function list_items_set_added_by from public, anon, authenticated;
create trigger list_items_added_by before insert on list_items
  for each row execute function list_items_set_added_by();

-- Whoever's check or uncheck actually lands owns it, never who the client claims checked
-- it -- so two phones tapping the same line at once can't credit the wrong person.
create function list_items_set_checked_by() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.checked_by := case when new.checked_at is null then null else public.my_member_id() end;
  return new;
end $$;
revoke all on function list_items_set_checked_by from public, anon, authenticated;
create trigger list_items_checked_by before update on list_items
  for each row execute function list_items_set_checked_by();

-- Fills in any staple that doesn't already have a line this week. Safe to call every time
-- the List screen opens: the partial unique index above turns a repeat into a no-op.
create function ensure_staples(p_week_start date) returns setof list_items
language plpgsql security invoker set search_path = '' as $$
declare
  v_household uuid := public.my_household_id();
begin
  insert into public.list_items (household_id, week_start, item_id, text, unit, source)
    select v_household, p_week_start, i.id, i.name, i.default_unit, 'staple'
    from public.items i
    where i.household_id = v_household and i.is_staple
  on conflict (household_id, week_start, item_id, source) where item_id is not null and source in ('recipe', 'staple')
  do nothing;

  return query select * from public.list_items
    where household_id = v_household and week_start = p_week_start and source = 'staple';
end $$;
revoke all on function ensure_staples(date) from public, anon;
grant execute on function ensure_staples(date) to authenticated;

-- Replaces this week's recipe lines in one transaction, so nobody sees a half-built list.
-- p_lines is the output of mergeList(), already scaled and merged -- this just writes it.
-- Extras, staples and anything already checked are untouched.
create function rebuild_recipe_list(p_week_start date, p_lines jsonb) returns setof list_items
language plpgsql security invoker set search_path = '' as $$
declare
  v_household uuid := public.my_household_id();
begin
  if jsonb_typeof(p_lines) is distinct from 'array' then
    raise invalid_parameter_value using message = 'List lines must be a JSON array.';
  end if;

  delete from public.list_items
    where household_id = v_household and week_start = p_week_start and source = 'recipe';

  insert into public.list_items (household_id, week_start, item_id, text, qty, unit, source, from_recipe_ids)
  select
    v_household,
    p_week_start,
    nullif(line ->> 'item_id', '')::uuid,
    line ->> 'text',
    nullif(line ->> 'qty', '')::numeric,
    nullif(line ->> 'unit', ''),
    'recipe',
    coalesce((select array_agg(x)::uuid[] from jsonb_array_elements_text(line -> 'from_recipe_ids') x), '{}')
  from jsonb_array_elements(p_lines) as line;

  return query select * from public.list_items
    where household_id = v_household and week_start = p_week_start and source = 'recipe';
end $$;
revoke all on function rebuild_recipe_list(date, jsonb) from public, anon;
grant execute on function rebuild_recipe_list(date, jsonb) to authenticated;
