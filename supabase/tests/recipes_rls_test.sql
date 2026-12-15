-- Run after the recipes migration. All fixtures roll back.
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

insert into members(household_id,display_name,login_slug,role) values
 ('bbbbbbbb-0000-0000-0000-000000000002','Taylor','taylor','helper');
select set_config('test.other_member',id::text,true) from members
 where household_id = 'bbbbbbbb-0000-0000-0000-000000000002';

do $$
declare
  author uuid := current_setting('test.other_member')::uuid;
  saved_author uuid;
begin
  insert into recipes(household_id,title,created_by) values
    ('bbbbbbbb-0000-0000-0000-000000000002','Other House Soup',author)
    returning created_by into saved_author;
  if saved_author is distinct from author then raise exception 'Lost supplied author'; end if;
  begin
    insert into recipes(household_id,title,created_by) values
      ('aaaaaaaa-0000-0000-0000-000000000001','Wrong author',author);
    raise exception 'Allowed a foreign author without a session';
  exception when foreign_key_violation then null;
  end;
end $$;
select set_config('test.other_recipe',id::text,true) from recipes
 where household_id = 'bbbbbbbb-0000-0000-0000-000000000002';

insert into items(household_id,name,category_id)
 select household_id,'Apple',id from categories
 where household_id = 'bbbbbbbb-0000-0000-0000-000000000002' and name = 'Produce';
select set_config('test.other_item',id::text,true) from items
 where household_id = 'bbbbbbbb-0000-0000-0000-000000000002';

insert into recipe_ingredients(household_id,recipe_id,sort_order,raw_text)
 values ('bbbbbbbb-0000-0000-0000-000000000002', current_setting('test.other_recipe')::uuid, 0, '1 Apple');
select set_config('test.other_ingredient',id::text,true) from recipe_ingredients
 where household_id = 'bbbbbbbb-0000-0000-0000-000000000002';

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-1111-0000-0000-000000000001"}',true);

do $$
declare
  sam uuid := (select id from members where login_slug = 'sam');
  riley uuid := (select id from members where login_slug = 'riley');
  recipe uuid;
  own_rating uuid;
  direct_recipe uuid;
  saved_author uuid;
  bad_lines jsonb;
begin
  if exists(select from recipes) then raise exception 'Saw another household''s recipe'; end if;

  insert into recipes(household_id,title,created_by) values (my_household_id(),'Soup',riley)
    returning id, created_by into direct_recipe, saved_author;
  if saved_author is distinct from sam then raise exception 'Spoofed author on insert'; end if;

  update recipes set created_by = current_setting('test.other_member')::uuid
    where id = direct_recipe returning created_by into saved_author;
  if saved_author is distinct from sam then raise exception 'Changed author on update'; end if;

  -- save_recipe() is the app's write path: a helper (not a cook or admin) can use it,
  -- since recipes have no can_edit_groceries() gate like groceries do.
  recipe := (save_recipe(
    p_id => null,
    p_title => 'Weeknight Tacos',
    p_servings => 4,
    p_difficulty => 'easy',
    p_makes_leftovers => false,
    p_tags => array['mexican'],
    p_steps => '["Brown the beef","Warm the tortillas"]'::jsonb,
    p_notes => null,
    p_lines => '[{"raw_text":"1 lb ground beef","qty":1,"unit":"lb","item_id":null,"note":null,"optional":false}]'::jsonb
  )).id;

  if (select count(*) from recipe_ingredients where recipe_id = recipe) <> 1 then
    raise exception 'save_recipe did not create the ingredient line';
  end if;
  if (select created_by from recipes where id = recipe) is distinct from sam then
    raise exception 'created_by was not set from the signed-in member';
  end if;

  -- editing replaces the ingredient list wholesale, in the same call, and never touches created_by
  perform save_recipe(
    p_id => recipe,
    p_title => 'Weeknight Tacos',
    p_servings => 4,
    p_difficulty => 'medium',
    p_makes_leftovers => true,
    p_tags => array['mexican', 'quick'],
    p_steps => '["Brown the beef","Warm the tortillas","Serve"]'::jsonb,
    p_notes => 'Riley likes extra lime.',
    p_lines => '[{"raw_text":"2 cups shredded cheese","qty":2,"unit":"cup","item_id":null,"note":null,"optional":true}]'::jsonb
  );
  if (select count(*) from recipe_ingredients where recipe_id = recipe) <> 1
    or not exists(select from recipe_ingredients where recipe_id = recipe and raw_text = '2 cups shredded cheese')
  then
    raise exception 'save_recipe did not replace the ingredient list';
  end if;
  if (select created_by from recipes where id = recipe) is distinct from sam then
    raise exception 'created_by changed on edit';
  end if;

  begin
    perform save_recipe(
      p_id => current_setting('test.other_recipe')::uuid,
      p_title => 'Hijacked',
      p_servings => 4,
      p_difficulty => 'easy',
      p_makes_leftovers => false,
      p_tags => '{}',
      p_steps => '[]'::jsonb,
      p_notes => null,
      p_lines => '[]'::jsonb
    );
    raise exception 'save_recipe edited another household''s recipe';
  exception when raise_exception then
    if sqlerrm <> 'Recipe not found.' then raise; end if;
  end;

  begin
    insert into recipes(household_id, title, steps) values (my_household_id(), 'Bad Steps', '[1, 2]'::jsonb);
    raise exception 'Non-string step allowed';
  exception when check_violation then null;
  end;

  insert into ratings(household_id, recipe_id, member_id, score, cooked_on)
    values (my_household_id(), recipe, sam, 1, current_date)
    returning id into own_rating;

  begin
    insert into ratings(household_id, recipe_id, member_id, score, cooked_on)
      values (my_household_id(), recipe, riley, 1, current_date);
    raise exception 'Rated as another member';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into ratings(household_id, recipe_id, member_id, score, cooked_on)
      values (my_household_id(), recipe, sam, 1, current_date);
    raise exception 'Duplicate rating allowed';
  exception when unique_violation then null;
  end;

  update ratings set score = -1, note = 'changed my mind' where id = own_rating;
  if (select score from ratings where id = own_rating) <> -1 then
    raise exception 'Could not update own rating';
  end if;

  begin
    update ratings set member_id = riley where id = own_rating;
    raise exception 'Rating ownership transfer allowed';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into recipe_ingredients(household_id, recipe_id, sort_order, raw_text, item_id)
      values (my_household_id(), recipe, 1, '1 Apple', current_setting('test.other_item')::uuid);
    raise exception 'Cross-household item allowed';
  exception when foreign_key_violation then null;
  end;

  update recipes set title = 'Renamed' where id = current_setting('test.other_recipe')::uuid;
  if found then raise exception 'Updated another household''s recipe'; end if;

  update recipe_ingredients set raw_text = 'Hacked' where id = current_setting('test.other_ingredient')::uuid;
  if found then raise exception 'Updated another household''s ingredient'; end if;

  delete from recipe_ingredients where id = current_setting('test.other_ingredient')::uuid;
  if found then raise exception 'Deleted another household''s ingredient'; end if;

  foreach bad_lines in array array[null::jsonb, 'null', '{}', '42'] loop
    begin
      perform save_recipe(recipe,'Changed',4,'easy',false,'{}','[]',null,bad_lines);
      raise exception 'Accepted invalid lines: %', bad_lines;
    exception when invalid_parameter_value then null;
    end;
  end loop;
  if not exists (select from recipes where id = recipe and title = 'Weeknight Tacos')
    or not exists (select from recipe_ingredients where recipe_id = recipe and raw_text = '2 cups shredded cheese')
  then raise exception 'Invalid lines changed the recipe'; end if;

  perform save_recipe(recipe,'Soup',4,'easy',false,'{}','[]',null,'[]');
  if exists (select from recipe_ingredients where recipe_id = recipe) then
    raise exception 'Empty array did not clear ingredients';
  end if;

  begin
    delete from recipes where id = recipe;
    raise exception 'Deleted a recipe (no delete grant expected)';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
rollback;
