-- A recipe plus its ingredient lines, written in one transaction, for scripts/seed-recipes.mjs.
-- save_recipe() can't be reused here: it derives household_id and created_by from a signed-in
-- session (my_household_id(), auth.uid()), and the seed script runs with no session at all, as
-- service_role. This one takes household_id as a bare argument instead, so only service_role may
-- call it -- never authenticated or anon, who could otherwise pass any household they liked.
--
-- guard_recipe_author (20261215020000_recipes.sql) still fires on the insert below: with
-- auth.uid() null and created_by left unset, neither of its branches applies, so it leaves
-- created_by null and raises nothing -- no change needed there.
create function seed_recipe(
  p_household_id uuid,
  p_title text,
  p_servings int,
  p_difficulty text,
  p_makes_leftovers boolean,
  p_total_minutes int,
  p_tags text[],
  p_steps jsonb,
  p_notes text,
  p_source_url text,
  p_lines jsonb
)
returns recipes
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_recipe public.recipes;
begin
  if jsonb_typeof(p_lines) is distinct from 'array' then
    raise invalid_parameter_value using message = 'Ingredient lines must be a JSON array.';
  end if;

  insert into public.recipes
    (household_id, title, servings, difficulty, makes_leftovers, total_minutes, tags, steps, notes,
     source, source_url)
    values (
      p_household_id, p_title, p_servings, p_difficulty, p_makes_leftovers, p_total_minutes, p_tags,
      p_steps, p_notes, case when p_source_url is null then 'manual' else 'url' end, p_source_url
    )
    returning * into v_recipe;

  insert into public.recipe_ingredients
    (household_id, recipe_id, sort_order, raw_text, qty, unit, item_id, note, optional)
  select
    p_household_id,
    v_recipe.id,
    (ord - 1)::int,
    line ->> 'raw_text',
    nullif(line ->> 'qty', '')::numeric,
    nullif(line ->> 'unit', ''),
    nullif(line ->> 'item_id', '')::uuid,
    nullif(line ->> 'note', ''),
    coalesce((line ->> 'optional')::boolean, false)
  from jsonb_array_elements(p_lines) with ordinality as t(line, ord);

  return v_recipe;
end $$;

revoke all on function seed_recipe(uuid, text, int, text, boolean, int, text[], jsonb, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function seed_recipe(uuid, text, int, text, boolean, int, text[], jsonb, text, text, jsonb)
  to service_role;
