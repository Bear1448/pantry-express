-- Run after the recipe delete migration. All fixtures roll back.
begin;
insert into households(id,name) values
 ('aaaaaaaa-0000-0000-0000-000000000001','House A'),
 ('bbbbbbbb-0000-0000-0000-000000000002','House B');
insert into auth.users(id) values
 ('aaaaaaaa-1111-0000-0000-000000000001'),
 ('aaaaaaaa-1111-0000-0000-000000000002');
insert into members(household_id,user_id,display_name,login_slug,role) values
 ('aaaaaaaa-0000-0000-0000-000000000001','aaaaaaaa-1111-0000-0000-000000000001','Sam','sam','helper'),
 ('aaaaaaaa-0000-0000-0000-000000000001','aaaaaaaa-1111-0000-0000-000000000002','Riley','riley','cook');

insert into recipes(household_id,title) values ('aaaaaaaa-0000-0000-0000-000000000001','Weeknight Tacos');
select set_config('test.recipe',id::text,true) from recipes
 where household_id = 'aaaaaaaa-0000-0000-0000-000000000001';

insert into recipes(household_id,title) values ('bbbbbbbb-0000-0000-0000-000000000002','Other House Soup');
select set_config('test.other_recipe',id::text,true) from recipes
 where household_id = 'bbbbbbbb-0000-0000-0000-000000000002';

-- future, uncooked, a cook already assigned -- retiring should blank this back to unplanned
insert into plan_entries(household_id,week_start,date,kind,recipe_id,cook_id,headcount) values
 ('aaaaaaaa-0000-0000-0000-000000000001','2026-12-13','2026-12-15','recipe',
  current_setting('test.recipe')::uuid,(select id from members where login_slug = 'riley'),4);
select set_config('test.future_entry',id::text,true) from plan_entries
 where household_id = 'aaaaaaaa-0000-0000-0000-000000000001' and date = '2026-12-15';

-- uncooked, but leftovers of this recipe already made -- retiring the recipe shouldn't erase food
-- that's sitting in the fridge
insert into plan_entries(household_id,week_start,date,kind,recipe_id,headcount) values
 ('aaaaaaaa-0000-0000-0000-000000000001','2026-12-13','2026-12-16','leftovers',
  current_setting('test.recipe')::uuid,4);
select set_config('test.leftovers_entry',id::text,true) from plan_entries
 where household_id = 'aaaaaaaa-0000-0000-0000-000000000001' and date = '2026-12-16';

-- already cooked -- history, never touched
insert into plan_entries(household_id,week_start,date,kind,recipe_id,headcount,cooked_at) values
 ('aaaaaaaa-0000-0000-0000-000000000001','2026-12-13','2026-12-17','recipe',
  current_setting('test.recipe')::uuid,4,now());
select set_config('test.cooked_entry',id::text,true) from plan_entries
 where household_id = 'aaaaaaaa-0000-0000-0000-000000000001' and date = '2026-12-17';

insert into ratings(household_id,recipe_id,member_id,score,cooked_on) values
 ('aaaaaaaa-0000-0000-0000-000000000001',current_setting('test.recipe')::uuid,
  (select id from members where login_slug = 'sam'),1,'2026-12-10');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-1111-0000-0000-000000000001"}',true); -- Sam, helper

do $$
begin
  -- the household_write policy on recipes has no cook/admin gate at all, so without the new
  -- trigger a helper could retire a recipe through a plain update
  begin
    update recipes set status = 'retired' where id = current_setting('test.recipe')::uuid;
    raise exception 'Helper retired a recipe by a direct update';
  exception when insufficient_privilege then null;
  end;

  begin
    perform retire_recipe(current_setting('test.recipe')::uuid);
    raise exception 'Helper retired a recipe through retire_recipe()';
  exception when insufficient_privilege then null;
  end;

  if (select status from recipes where id = current_setting('test.recipe')::uuid) <> 'active' then
    raise exception 'Recipe status changed despite the rejected attempts';
  end if;
end $$;

reset role;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-1111-0000-0000-000000000002"}',true); -- Riley, cook
set local role authenticated;

do $$
declare
  recipe uuid := current_setting('test.recipe')::uuid;
  future record;
  leftovers record;
  cooked record;
begin
  begin
    perform retire_recipe(current_setting('test.other_recipe')::uuid);
    raise exception 'Retired another household''s recipe';
  exception when raise_exception then
    if sqlerrm <> 'Recipe not found.' then raise; end if;
  end;

  perform retire_recipe(recipe);
  if (select status from recipes where id = recipe) <> 'retired' then
    raise exception 'retire_recipe did not set status';
  end if;

  select * into future from plan_entries where id = current_setting('test.future_entry')::uuid;
  if future.kind is not null or future.recipe_id is not null or future.cook_id is not null then
    raise exception 'Future uncooked night was not cleared';
  end if;

  select * into leftovers from plan_entries where id = current_setting('test.leftovers_entry')::uuid;
  if leftovers.kind is distinct from 'leftovers' or leftovers.recipe_id is distinct from recipe then
    raise exception 'A leftovers night was cleared';
  end if;

  select * into cooked from plan_entries where id = current_setting('test.cooked_entry')::uuid;
  if cooked.kind is distinct from 'recipe' or cooked.recipe_id is distinct from recipe or cooked.cooked_at is null then
    raise exception 'An already-cooked night was changed';
  end if;

  if not exists (select from ratings where recipe_id = recipe) then
    raise exception 'A retired recipe''s ratings disappeared';
  end if;
  if not exists (select from recipe_stats where recipe_id = recipe) then
    raise exception 'A retired recipe dropped out of recipe_stats';
  end if;

  -- un-retiring is just as sensitive as retiring: same gate, both directions
  update recipes set status = 'active' where id = recipe;
  if (select status from recipes where id = recipe) <> 'active' then
    raise exception 'A cook could not restore a retired recipe';
  end if;
end $$;

reset role;
rollback;
