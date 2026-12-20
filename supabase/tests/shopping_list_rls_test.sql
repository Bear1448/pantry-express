-- Run after the shopping list migration. All fixtures roll back.
begin;
insert into households(id,name) values
 ('aaaaaaaa-0000-0000-0000-000000000001','House A'),
 ('bbbbbbbb-0000-0000-0000-000000000002','House B');
insert into auth.users(id) values
 ('aaaaaaaa-1111-0000-0000-000000000001'),
 ('aaaaaaaa-1111-0000-0000-000000000002');
insert into members(household_id,user_id,display_name,login_slug,role) values
 ('aaaaaaaa-0000-0000-0000-000000000001','aaaaaaaa-1111-0000-0000-000000000001','Sam','sam','cook'),
 ('aaaaaaaa-0000-0000-0000-000000000001','aaaaaaaa-1111-0000-0000-000000000002','Riley','riley','helper');
insert into members(household_id,display_name,login_slug,role) values
 ('bbbbbbbb-0000-0000-0000-000000000002','Taylor','taylor','helper');

insert into items(household_id,name,category_id,is_staple)
 select household_id,'Milk',id,true from categories
 where household_id = 'aaaaaaaa-0000-0000-0000-000000000001' and name = 'Dairy and eggs';
select set_config('test.milk',id::text,true) from items
 where household_id = 'aaaaaaaa-0000-0000-0000-000000000001' and name = 'Milk';

insert into items(household_id,name,category_id)
 select household_id,'Soup bone',id from categories
 where household_id = 'bbbbbbbb-0000-0000-0000-000000000002' and name = 'Meat and seafood';
select set_config('test.other_item',id::text,true) from items
 where household_id = 'bbbbbbbb-0000-0000-0000-000000000002';

insert into recipes(household_id,title) values ('aaaaaaaa-0000-0000-0000-000000000001','Tacos');
select set_config('test.tacos',id::text,true) from recipes
 where household_id = 'aaaaaaaa-0000-0000-0000-000000000001' and title = 'Tacos';

-- a pre-existing House B row, inserted directly (bypassing RLS) so the isolation checks below
-- have something real to miss.
insert into list_items(household_id,week_start,text,source) values
 ('bbbbbbbb-0000-0000-0000-000000000002','2026-12-13','Other House Eggs','extra');
select set_config('test.other_line',id::text,true) from list_items
 where household_id = 'bbbbbbbb-0000-0000-0000-000000000002';

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-1111-0000-0000-000000000002"}',true); -- Riley, helper

do $$
declare
  line uuid;
begin
  if exists(select from list_items) then raise exception 'Saw another household''s row'; end if;

  -- the list has no cook/admin gate: a helper can add, check off, mark have-it and remove a line
  insert into list_items(household_id,week_start,text,source)
    values (my_household_id(),'2026-12-13','Birthday candles','extra')
    returning id into line;
  if (select added_by from list_items where id = line) <> my_member_id() then
    raise exception 'added_by did not default to the signed-in member';
  end if;

  update list_items set checked_at = now() where id = line;
  if (select checked_by from list_items where id = line) <> my_member_id() then
    raise exception 'checked_by did not follow whoever actually checked the line';
  end if;

  update list_items set checked_at = null where id = line;
  if (select checked_by from list_items where id = line) is not null then
    raise exception 'Unchecking left a stale checked_by';
  end if;

  update list_items set have_it = true where id = line;
  if not found then raise exception 'Helper could not mark have-it'; end if;

  delete from list_items where id = line;
  if exists(select from list_items where id = line) then raise exception 'Helper could not remove a line'; end if;

  begin
    insert into list_items(household_id,week_start,item_id,text,source)
      values (my_household_id(),'2026-12-13',current_setting('test.other_item')::uuid,'Soup bone','extra');
    raise exception 'Foreign item allowed';
  exception when foreign_key_violation then null;
  end;

  update list_items set checked_at = now() where id = current_setting('test.other_line')::uuid;
  if found then raise exception 'Updated another household''s line'; end if;

  delete from list_items where id = current_setting('test.other_line')::uuid;
  if found then raise exception 'Deleted another household''s line'; end if;

  -- ensure_staples: one line per staple, repeat calls don't duplicate it
  perform ensure_staples('2026-12-13');
  if (select count(*) from list_items where source = 'staple' and item_id = current_setting('test.milk')::uuid) <> 1 then
    raise exception 'ensure_staples did not add the staple line';
  end if;
  perform ensure_staples('2026-12-13');
  if (select count(*) from list_items where source = 'staple' and item_id = current_setting('test.milk')::uuid) <> 1 then
    raise exception 'ensure_staples duplicated the staple line';
  end if;

  -- rebuild_recipe_list: replaces recipe lines in one shot, one row per night per
  -- ingredient, leaves the staple line alone
  perform rebuild_recipe_list('2026-12-13', jsonb_build_array(jsonb_build_object(
    'item_id', current_setting('test.milk')::uuid, 'text', 'Milk', 'qty', 2, 'unit', 'gallon',
    'recipe_id', current_setting('test.tacos'), 'plan_date', '2026-12-15')));
  if (select count(*) from list_items where source = 'recipe' and item_id = current_setting('test.milk')::uuid) <> 1 then
    raise exception 'rebuild_recipe_list did not insert the recipe line';
  end if;
  if (select count(*) from list_items where source = 'staple') <> 1 then
    raise exception 'rebuild_recipe_list touched the staple line';
  end if;

  -- checking the line off, then rebuilding again with the same plan_date/recipe_id/item_id,
  -- carries the check-off forward instead of resetting it
  update list_items set checked_at = now()
    where source = 'recipe' and item_id = current_setting('test.milk')::uuid;
  perform rebuild_recipe_list('2026-12-13', jsonb_build_array(jsonb_build_object(
    'item_id', current_setting('test.milk')::uuid, 'text', 'Milk', 'qty', 3, 'unit', 'gallon',
    'recipe_id', current_setting('test.tacos'), 'plan_date', '2026-12-15')));
  if (select checked_at from list_items where source = 'recipe' and item_id = current_setting('test.milk')::uuid) is null then
    raise exception 'rebuild_recipe_list did not carry the check-off forward';
  end if;
  if (select qty from list_items where source = 'recipe' and item_id = current_setting('test.milk')::uuid) <> 3 then
    raise exception 'rebuild_recipe_list did not update the amount';
  end if;

  -- a different night for the same item starts its own, uncovered line rather than merging
  perform rebuild_recipe_list('2026-12-13', jsonb_build_array(
    jsonb_build_object('item_id', current_setting('test.milk')::uuid, 'text', 'Milk', 'qty', 3, 'unit', 'gallon',
      'recipe_id', current_setting('test.tacos'), 'plan_date', '2026-12-15'),
    jsonb_build_object('item_id', current_setting('test.milk')::uuid, 'text', 'Milk', 'qty', 1, 'unit', 'gallon',
      'recipe_id', current_setting('test.tacos'), 'plan_date', '2026-12-17')));
  if (select count(*) from list_items where source = 'recipe' and item_id = current_setting('test.milk')::uuid) <> 2 then
    raise exception 'rebuild_recipe_list merged two nights into one line';
  end if;
  if (select checked_at from list_items
      where source = 'recipe' and item_id = current_setting('test.milk')::uuid and plan_date = '2026-12-17') is not null then
    raise exception 'a new night''s line started already checked off';
  end if;

  perform rebuild_recipe_list('2026-12-13', '[]'::jsonb);
  if exists(select from list_items where source = 'recipe') then
    raise exception 'rebuild_recipe_list with no lines left old recipe lines behind';
  end if;
end $$;

reset role;
rollback;
