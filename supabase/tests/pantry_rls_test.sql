-- Run after the offline-and-pantry migration. All fixtures roll back.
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

-- a pre-existing House B pantry row, inserted directly (bypassing RLS) so the isolation check
-- below has something real to miss.
insert into pantry(household_id,item_id,status) values
 ('bbbbbbbb-0000-0000-0000-000000000002',current_setting('test.other_item')::uuid,'low');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-1111-0000-0000-000000000002"}',true); -- Riley, helper

do $$
declare
  milk uuid := current_setting('test.milk')::uuid;
  riley uuid := my_member_id();
  line uuid;
begin
  if exists(select from pantry) then raise exception 'Saw another household''s pantry row'; end if;

  -- pantry has no cook/admin gate: a helper can set and change a status, and it's whoever
  -- actually tapped the chip that gets credited, not something the client can fake
  perform set_pantry_status(milk, 'low');
  if (select status from pantry where item_id = milk) <> 'low'
    or (select updated_by from pantry where item_id = milk) <> riley
  then raise exception 'set_pantry_status did not record the helper''s change'; end if;

  perform set_pantry_status(milk, 'out');
  if (select count(*) from pantry where item_id = milk) <> 1
    or (select status from pantry where item_id = milk) <> 'out'
  then raise exception 'set_pantry_status should update the one row, not add another'; end if;

  begin
    perform set_pantry_status(milk, 'sideways');
    raise exception 'A bogus status was accepted';
  exception when invalid_parameter_value then null;
  end;

  begin
    perform set_pantry_status(current_setting('test.other_item')::uuid, 'low');
    raise exception 'Foreign item allowed';
  exception when foreign_key_violation then null;
  end;

  -- checking off a list line with this item flips its pantry row to Have, even though the
  -- item was just marked Out above -- this is what keeps a replayed offline check-off correct
  insert into list_items(household_id,week_start,item_id,text,source)
    values (my_household_id(),'2026-12-13',milk,'Milk','extra')
    returning id into line;
  update list_items set checked_at = now() where id = line;
  if (select status from pantry where item_id = milk) <> 'have' then
    raise exception 'Checking off a line did not flip the pantry row to Have';
  end if;
  if (select updated_by from pantry where item_id = milk) <> riley then
    raise exception 'The pantry flip did not credit whoever checked the line off';
  end if;

  -- add_low_to_list: one line per item currently Low or Out, no duplicates on a repeat call
  perform set_pantry_status(milk, 'low');
  perform add_low_to_list('2026-12-13');
  if (select count(*) from list_items where source = 'low' and item_id = milk) <> 1 then
    raise exception 'add_low_to_list did not add the low line';
  end if;
  perform add_low_to_list('2026-12-13');
  if (select count(*) from list_items where source = 'low' and item_id = milk) <> 1 then
    raise exception 'add_low_to_list duplicated the low line';
  end if;

  update pantry set status = 'have' where household_id = 'bbbbbbbb-0000-0000-0000-000000000002';
  if found then raise exception 'Updated another household''s pantry row'; end if;
end $$;

reset role;
rollback;
