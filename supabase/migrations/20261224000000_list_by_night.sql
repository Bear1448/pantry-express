-- List by night: the List screen now shows the week's dinners, day by day, with the
-- groceries each one needs, instead of a store/aisle list (the family shops in the Safeway
-- app, so grouping by aisle never helped). Every recipe ingredient gets its own line for the
-- night it's needed -- no merging across nights or recipes -- so the same item can show up
-- more than once in a night, or once under each of several nights, each with that night's
-- own amount.
--
-- plan_date and recipe_id say which night and recipe a line belongs to; both stay null for
-- staples, extras and low-stock lines, which have no night of their own. recipe_id hangs a
-- composite FK off recipes (household_id, id) the same way item_id and store_id already do
-- -- no "on delete set null" here: that would try to null out household_id too on a
-- composite FK, which isn't nullable, and recipes don't get hard-deleted anyway (no delete
-- grant, per AGENTS.md -- retire_recipe() only flips status).
--
-- needed_on, by_date (the previous, one-week-ahead-by-date step) and from_recipe_ids (the
-- old cross-recipe merge) are all dead now that every line is already exactly one night, one
-- recipe -- dropped rather than left unused.

alter table list_items
  add column plan_date date,
  add column recipe_id uuid,
  drop column if exists needed_on,
  drop column if exists by_date,
  drop column if exists from_recipe_ids,
  add foreign key (household_id, recipe_id) references recipes (household_id, id);

-- Recipe lines no longer merge, so the same item can need its own line on more than one
-- night (or twice in one night, if a recipe lists it twice) -- only staples and low-stock
-- lines still dedupe by item for the week.
drop index list_items_one_per_item;
create unique index list_items_one_per_item on list_items (household_id, week_start, item_id, source)
  where item_id is not null and source in ('staple', 'low');

-- Both on-conflict clauses below have to repeat the index's predicate verbatim -- Postgres
-- only infers a partial unique index as the arbiter when the two match exactly.
create or replace function ensure_staples(p_week_start date) returns setof list_items
language plpgsql security invoker set search_path = '' as $$
declare
  v_household uuid := public.my_household_id();
begin
  insert into public.list_items (household_id, week_start, item_id, text, unit, source)
    select v_household, p_week_start, i.id, i.name, i.default_unit, 'staple'
    from public.items i
    where i.household_id = v_household and i.is_staple
  on conflict (household_id, week_start, item_id, source) where item_id is not null and source in ('staple', 'low')
  do nothing;

  return query select * from public.list_items
    where household_id = v_household and week_start = p_week_start and source = 'staple';
end $$;
revoke all on function ensure_staples(date) from public, anon;
grant execute on function ensure_staples(date) to authenticated;

create or replace function add_low_to_list(p_week_start date) returns setof list_items
language plpgsql security invoker set search_path = '' as $$
declare
  v_household uuid := public.my_household_id();
begin
  insert into public.list_items (household_id, week_start, item_id, text, unit, source)
    select v_household, p_week_start, i.id, i.name, i.default_unit, 'low'
    from public.pantry p
    join public.items i on i.household_id = p.household_id and i.id = p.item_id
    where p.household_id = v_household and p.status in ('low', 'out')
  on conflict (household_id, week_start, item_id, source)
    where item_id is not null and source in ('staple', 'low')
  do nothing;

  return query select * from public.list_items
    where household_id = v_household and week_start = p_week_start and source = 'low';
end $$;
revoke all on function add_low_to_list(date) from public, anon;
grant execute on function add_low_to_list(date) to authenticated;

-- Replaces this week's recipe lines in one shot, one row per night per ingredient (no
-- merging -- src/lib/data/list.ts stopped calling mergeList for this). A rebuilt line keeps
-- whatever's already been checked off or marked have-it when it matches an old line by
-- plan_date + recipe_id + item_id (or, for an unmatched line, its text instead of an item_id)
-- -- so changing the plan and rebuilding never un-covers what's already covered.
create or replace function rebuild_recipe_list(p_week_start date, p_lines jsonb) returns setof list_items
language plpgsql security invoker set search_path = '' as $$
declare
  v_household uuid := public.my_household_id();
  v_old jsonb;
begin
  if jsonb_typeof(p_lines) is distinct from 'array' then
    raise invalid_parameter_value using message = 'List lines must be a JSON array.';
  end if;

  select coalesce(jsonb_object_agg(
    coalesce(plan_date::text, '') || '|' || coalesce(recipe_id::text, '') || '|' || coalesce(item_id::text, text),
    jsonb_build_object('checked_by', checked_by, 'checked_at', checked_at, 'have_it', have_it)
  ), '{}'::jsonb)
  into v_old
  from public.list_items
  where household_id = v_household and week_start = p_week_start and source = 'recipe';

  delete from public.list_items
    where household_id = v_household and week_start = p_week_start and source = 'recipe';

  insert into public.list_items
    (household_id, week_start, item_id, text, qty, unit, source, recipe_id, plan_date, checked_by, checked_at, have_it)
  select
    v_household,
    p_week_start,
    nullif(line ->> 'item_id', '')::uuid,
    line ->> 'text',
    nullif(line ->> 'qty', '')::numeric,
    nullif(line ->> 'unit', ''),
    'recipe',
    nullif(line ->> 'recipe_id', '')::uuid,
    nullif(line ->> 'plan_date', '')::date,
    (prior ->> 'checked_by')::uuid,
    (prior ->> 'checked_at')::timestamptz,
    coalesce((prior ->> 'have_it')::boolean, false)
  from jsonb_array_elements(p_lines) as line
  left join lateral (
    select v_old -> (
      coalesce(nullif(line ->> 'plan_date', ''), '') || '|' ||
      coalesce(nullif(line ->> 'recipe_id', ''), '') || '|' ||
      coalesce(nullif(line ->> 'item_id', ''), line ->> 'text')
    ) as prior
  ) p on true;

  return query select * from public.list_items
    where household_id = v_household and week_start = p_week_start and source = 'recipe';
end $$;
revoke all on function rebuild_recipe_list(date, jsonb) from public, anon;
grant execute on function rebuild_recipe_list(date, jsonb) to authenticated;
