-- List by date: the List screen can show what's needed through a given day instead of the
-- whole week, so the family can shop for "the next few dinners" without buying for nights
-- that are still days away.
--
-- needed_on is the earliest night a recipe line is needed for -- null for staples, extras
-- and low-stock lines, which aren't tied to any one night. by_date is one entry per night
-- that contributed to the line (src/lib/mergeList.ts's by_date), each with that night's own
-- amount; the List screen sums the entries through whichever day is picked.

alter table list_items
  add column needed_on date,
  add column by_date jsonb not null default '[]';

-- Same as the step 06 migration, except p_lines now also carries by_date (mergeList.ts's
-- own output); needed_on is worked out here as the earliest date in it, rather than asking
-- the client to say it twice.
create or replace function rebuild_recipe_list(p_week_start date, p_lines jsonb) returns setof list_items
language plpgsql security invoker set search_path = '' as $$
declare
  v_household uuid := public.my_household_id();
begin
  if jsonb_typeof(p_lines) is distinct from 'array' then
    raise invalid_parameter_value using message = 'List lines must be a JSON array.';
  end if;

  delete from public.list_items
    where household_id = v_household and week_start = p_week_start and source = 'recipe';

  insert into public.list_items
    (household_id, week_start, item_id, text, qty, unit, source, from_recipe_ids, needed_on, by_date)
  select
    v_household,
    p_week_start,
    nullif(line ->> 'item_id', '')::uuid,
    line ->> 'text',
    nullif(line ->> 'qty', '')::numeric,
    nullif(line ->> 'unit', ''),
    'recipe',
    coalesce((select array_agg(x)::uuid[] from jsonb_array_elements_text(line -> 'from_recipe_ids') x), '{}'),
    (select min((x ->> 'date')::date) from jsonb_array_elements(coalesce(line -> 'by_date', '[]'::jsonb)) x),
    coalesce(line -> 'by_date', '[]'::jsonb)
  from jsonb_array_elements(p_lines) as line;

  return query select * from public.list_items
    where household_id = v_household and week_start = p_week_start and source = 'recipe';
end $$;
revoke all on function rebuild_recipe_list(date, jsonb) from public, anon;
grant execute on function rebuild_recipe_list(date, jsonb) to authenticated;
