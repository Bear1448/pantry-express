-- Deleting a recipe: there's no delete grant on recipes (step 03 migration), so "delete" sets
-- status = 'retired' instead -- ratings, recipe_stats and past plan_entries never filter by
-- status, so a retired recipe's history stays exactly as readable as it was. Gated to cooks and
-- admins (can_edit_plan(), same gate as the rest of the plan), since recipes themselves have no
-- cook/admin gate otherwise.

-- Blocks a change into or out of 'retired' by anyone who isn't a cook/admin, through any path --
-- not just retire_recipe() below, since recipes' own RLS otherwise lets any household member
-- update a recipe they can see. Narrowed to the 'retired' transition specifically: save_ai_recipe()
-- (applied; never edited) already flips a brand new recipe from 'active' to 'draft' for whoever
-- accepts the draft, helpers included, and that's not this trigger's business.
create function guard_recipe_status() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status
    and (new.status = 'retired' or old.status = 'retired')
    and current_user not in ('postgres', 'service_role')
    and not public.can_edit_plan()
  then
    raise insufficient_privilege using message = 'Only cooks and admins can retire a recipe.';
  end if;
  return new;
end $$;
revoke all on function guard_recipe_status() from public, anon, authenticated;
create trigger recipes_guard_status before update on recipes
  for each row execute function guard_recipe_status();

-- Retires a recipe and clears it from any dinner night that hasn't been cooked yet, so the plan
-- never keeps pointing at a recipe nobody can pick again -- ThisWeek and SetMeals already only
-- ever offer an active recipe, so a leftover reference here would just sit there looking broken.
-- Scoped to kind = 'recipe': a 'leftovers' night pointing at this recipe is about food that's
-- already in the fridge, not the recipe's catalog status, so it's left alone. An already-cooked
-- night keeps its recipe_id too -- that's history, same as ratings and recipe_stats.
create function retire_recipe(p_id uuid) returns recipes
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_household uuid := public.my_household_id();
  v_recipe public.recipes;
begin
  update public.recipes set status = 'retired'
    where id = p_id and household_id = v_household
    returning * into v_recipe;
  if not found then
    raise exception 'Recipe not found.';
  end if;

  update public.plan_entries set kind = null, recipe_id = null, cook_id = null,
      try_it = false, backup_cook_id = null
    where household_id = v_household and recipe_id = p_id and kind = 'recipe' and cooked_at is null;

  return v_recipe;
end $$;

revoke all on function retire_recipe(uuid) from public, anon;
grant execute on function retire_recipe(uuid) to authenticated;
