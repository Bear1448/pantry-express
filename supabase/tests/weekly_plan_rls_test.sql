-- Run after the weekly plan migration. All fixtures roll back.
begin;
insert into households(id,name,default_headcount) values
 ('aaaaaaaa-0000-0000-0000-000000000001','House A',6),
 ('bbbbbbbb-0000-0000-0000-000000000002','House B',8);
insert into auth.users(id) values
 ('aaaaaaaa-1111-0000-0000-000000000001'),
 ('aaaaaaaa-1111-0000-0000-000000000002'),
 ('aaaaaaaa-1111-0000-0000-000000000003'),
 ('aaaaaaaa-1111-0000-0000-000000000004');
insert into members(household_id,user_id,display_name,login_slug,role,tries_cooking) values
 ('aaaaaaaa-0000-0000-0000-000000000001','aaaaaaaa-1111-0000-0000-000000000001','Sam','sam','cook',false),
 ('aaaaaaaa-0000-0000-0000-000000000001','aaaaaaaa-1111-0000-0000-000000000002','Riley','riley','helper',false),
 ('aaaaaaaa-0000-0000-0000-000000000001','aaaaaaaa-1111-0000-0000-000000000003','Jamie','jamie','helper',true),
 ('aaaaaaaa-0000-0000-0000-000000000001','aaaaaaaa-1111-0000-0000-000000000004','Morgan','morgan','admin',false);
insert into members(household_id,display_name,login_slug,role) values
 ('bbbbbbbb-0000-0000-0000-000000000002','Taylor','taylor','helper');
select set_config('test.other_member',id::text,true) from members
 where household_id = 'bbbbbbbb-0000-0000-0000-000000000002';

insert into recipes(household_id,title) values ('aaaaaaaa-0000-0000-0000-000000000001','Weeknight Tacos');
select set_config('test.recipe', id::text, true) from recipes where household_id = 'aaaaaaaa-0000-0000-0000-000000000001';

insert into recipes(household_id,title) values ('bbbbbbbb-0000-0000-0000-000000000002','Other House Soup');
select set_config('test.other_recipe', id::text, true) from recipes where household_id = 'bbbbbbbb-0000-0000-0000-000000000002';

-- a pre-existing House B row, inserted directly (bypassing RLS) so the isolation checks below
-- have something real to miss.
insert into plan_entries(household_id,week_start,date,recipe_id,kind,headcount) values
 ('bbbbbbbb-0000-0000-0000-000000000002','2026-12-13','2026-12-15',
  current_setting('test.other_recipe')::uuid,'recipe',4);
select set_config('test.other_entry',id::text,true) from plan_entries
 where household_id = 'bbbbbbbb-0000-0000-0000-000000000002';
insert into set_meals(household_id,weekday,label,recipe_ids) values
 ('bbbbbbbb-0000-0000-0000-000000000002',2,'Other Taco Tuesday',array[current_setting('test.other_recipe')::uuid]);

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-1111-0000-0000-000000000002"}',true); -- Riley, helper

do $$
declare
  entry uuid;
begin
  if exists(select from plan_entries) or exists(select from set_meals) then
    raise exception 'Saw another household''s row';
  end if;

  -- creating the week's skeleton is open to every role: it's always either blank or the
  -- deterministic rotation pick, never a free choice.
  insert into plan_entries(household_id,week_start,date,kind,headcount)
    values (my_household_id(),'2026-12-13','2026-12-16',null,null)
    returning id into entry;
  if (select headcount from plan_entries where id = entry) <> 6 then
    raise exception 'Default headcount did not come from the household';
  end if;

  begin
    insert into plan_entries(household_id,week_start,date,headcount) values (my_household_id(),'2026-12-13','2026-12-16',4);
    raise exception 'Duplicate (household, date, slot) allowed';
  exception when unique_violation then null;
  end;

  -- a helper can insert the blank skeleton, but not a day that already has a cook on it --
  -- that's a real choice, not the deterministic blank/rotation insert the open policy allows.
  begin
    insert into plan_entries(household_id,week_start,date,headcount,cook_id)
      values (my_household_id(),'2026-12-13','2026-12-19',4,(select id from members where login_slug = 'riley'));
    raise exception 'Helper inserted a plan entry with a cook already set';
  exception when insufficient_privilege then null;
  end;

  -- Riley isn't cook/admin and isn't this row's cook yet, so no write at all.
  update plan_entries set kind = 'recipe', recipe_id = current_setting('test.recipe')::uuid where id = entry;
  if found then raise exception 'Helper edited a plan entry that is not their own'; end if;

  begin
    insert into set_meals(household_id,weekday,label,recipe_ids)
      values (my_household_id(),2,'Taco Tuesday',array[current_setting('test.recipe')::uuid]);
    raise exception 'Helper wrote a set meal';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-1111-0000-0000-000000000001"}',true); -- Sam, cook
set local role authenticated;

do $$
declare
  entry uuid := (select id from plan_entries where household_id = my_household_id());
  jamie uuid := (select id from members where login_slug = 'jamie');
  morgan uuid := (select id from members where login_slug = 'morgan');
  sam uuid := (select id from members where login_slug = 'sam');
  tryit uuid;
  taco uuid;
begin
  if (select count(*) from plan_entries where household_id = my_household_id()) <> 1 then
    raise exception 'Cook could not see the helper-created row';
  end if;

  update plan_entries set kind = 'recipe', recipe_id = current_setting('test.recipe')::uuid,
      cook_id = sam, headcount = 7
    where id = entry;
  if (select headcount from plan_entries where id = entry) <> 7 then
    raise exception 'Cook could not edit the plan';
  end if;

  begin
    update plan_entries set recipe_id = current_setting('test.other_recipe')::uuid where id = entry;
    raise exception 'Cross-household recipe allowed';
  exception when foreign_key_violation then null;
  end;

  begin
    update plan_entries set cook_id = current_setting('test.other_member')::uuid where id = entry;
    raise exception 'Cross-household cook allowed';
  exception when foreign_key_violation then null;
  end;

  begin
    insert into plan_entries(household_id,week_start,date,headcount,try_it)
      values (my_household_id(),'2026-12-13','2026-12-17',6,true);
    raise exception 'Try-it night without a backup cook allowed';
  exception when check_violation then null;
  end;

  insert into plan_entries(household_id,week_start,date,kind,recipe_id,cook_id,try_it,backup_cook_id,headcount)
    values (my_household_id(),'2026-12-13','2026-12-17','recipe',current_setting('test.recipe')::uuid,jamie,true,sam,6)
    returning id into tryit;

  update plan_entries set household_id = current_setting('test.other_member')::uuid
    where id = current_setting('test.other_entry')::uuid;
  if found then raise exception 'Updated another household''s plan entry'; end if;

  insert into set_meals(household_id,weekday,label,recipe_ids) values
    (my_household_id(),2,'Taco Tuesday',array[current_setting('test.recipe')::uuid])
    returning id into taco;
  begin
    insert into set_meals(household_id,weekday,label,recipe_ids) values
      (my_household_id(),2,'Also Tuesday',array[current_setting('test.recipe')::uuid]);
    raise exception 'A second active set meal on the same weekday was allowed';
  exception when unique_violation then null;
  end;
  begin
    insert into set_meals(household_id,weekday,label,recipe_ids) values (my_household_id(),3,'Empty',array[]::uuid[]);
    raise exception 'An empty rotation was allowed';
  exception when check_violation then null;
  end;

  perform set_config('test.tryit_entry', tryit::text, true);
end $$;

reset role;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-1111-0000-0000-000000000003"}',true); -- Jamie, helper, cooking a try-it night
set local role authenticated;

do $$
declare
  tryit uuid := current_setting('test.tryit_entry')::uuid;
  own_night_cooked_at timestamptz;
begin
  update plan_entries set cooked_at = now() where id = tryit;
  own_night_cooked_at := (select cooked_at from plan_entries where id = tryit);
  if own_night_cooked_at is null then raise exception 'Try-it cook could not mark their own night cooked'; end if;

  begin
    update plan_entries set cooked_at = now(), headcount = 2 where id = tryit;
    raise exception 'Try-it cook changed more than cooked_at in one statement';
  exception when insufficient_privilege then null;
  end;
  if (select headcount from plan_entries where id = tryit) <> 6 or
     (select cooked_at from plan_entries where id = tryit) is distinct from own_night_cooked_at
  then raise exception 'A rejected update partly applied'; end if;

  update plan_entries set cooked_at = now() where household_id = my_household_id() and id <> tryit;
  if found then raise exception 'Helper marked a night that is not their own cooked'; end if;

  begin
    update members set tries_cooking = false where id = (select id from members where login_slug = 'jamie');
    raise exception 'Self-update of tries_cooking allowed';
  exception when raise_exception then
    if sqlerrm <> 'Only an admin can change that.' then raise; end if;
  end;
end $$;

reset role;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-1111-0000-0000-000000000004"}',true); -- Morgan, admin
set local role authenticated;

do $$
declare
  jamie uuid := (select id from members where login_slug = 'jamie');
begin
  update members set tries_cooking = false where id = jamie;
  if (select tries_cooking from members where id = jamie) <> false then
    raise exception 'Admin could not set tries_cooking';
  end if;

  update plan_entries set headcount = 8 where household_id = my_household_id() and recipe_id = current_setting('test.recipe')::uuid and try_it = false;
  if not found then raise exception 'Admin could not edit the plan'; end if;
end $$;

reset role;
rollback;
