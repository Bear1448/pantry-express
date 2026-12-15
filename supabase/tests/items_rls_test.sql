-- Run after the items migration. All fixtures roll back.
begin;
insert into households(id,name) values
 ('aaaaaaaa-0000-0000-0000-000000000001','House A'),
 ('bbbbbbbb-0000-0000-0000-000000000002','House B');
insert into auth.users(id) values ('aaaaaaaa-1111-0000-0000-000000000001');
insert into members(household_id,user_id,display_name,login_slug,role)
 values ('aaaaaaaa-0000-0000-0000-000000000001','aaaaaaaa-1111-0000-0000-000000000001','Sam','sam','cook');

insert into items(household_id,name,category_id)
 select household_id,'Apple',id from categories
 where household_id = 'bbbbbbbb-0000-0000-0000-000000000002' and name = 'Produce';
select set_config('test.other_category',category_id::text,true) from items
 where household_id = 'bbbbbbbb-0000-0000-0000-000000000002';

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-1111-0000-0000-000000000001"}',true);

do $$
declare
  shop uuid := (select id from stores where name = 'Costco');
  ids uuid[] := array(select category_id from store_aisles where store_id = shop order by sort_order);
begin
  if (select count(*) from stores) <> 3 or (select count(*) from categories) <> 14
     or (select count(*) from store_aisles) <> 42 or exists(select from items)
  then raise exception 'Wrong household or seed counts'; end if;

  update items set name = 'Pear';
  if found then raise exception 'Updated another household'; end if;
  perform swap_aisles(shop, ids[1], ids[2], 1);
  begin
    perform swap_aisles(shop, ids[1], ids[2], 1);
    raise exception 'Stale swap allowed';
  exception when raise_exception then
    if sqlerrm <> 'Reload the aisle order and try again.' then raise; end if;
  end;
  begin
    perform swap_aisles(shop, ids[2], ids[3], 1);
    raise exception 'Partially stale swap allowed';
  exception when raise_exception then
    if sqlerrm <> 'Reload the aisle order and try again.' then raise; end if;
  end;
  if (select category_id from store_aisles where store_id = shop and sort_order = 1)
    is distinct from ids[2] then raise exception 'Swap failed'; end if;
  insert into items(household_id,name,category_id) values (my_household_id(),'Apple',ids[1]);
  begin
    insert into items(household_id,name,category_id) values (my_household_id(),'APPLE',ids[1]);
    raise exception 'Duplicate allowed';
  exception when unique_violation then null;
  end;
  begin
    update items set category_id = current_setting('test.other_category')::uuid;
    raise exception 'Foreign category allowed';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into items(household_id,name,category_id)
      values ('bbbbbbbb-0000-0000-0000-000000000002','Pear',current_setting('test.other_category')::uuid);
    raise exception 'Foreign insert allowed';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
update members set role = 'helper' where user_id = 'aaaaaaaa-1111-0000-0000-000000000001';
set local role authenticated;
do $$
declare
  t text;
  changed int;
begin
  if (select count(*) from items) <> 1 then raise exception 'Helper read failed'; end if;
  begin
    perform swap_aisles(null, null, null, 1);
    raise exception 'Helper swap allowed';
  exception when insufficient_privilege then
    if sqlerrm <> 'Only cooks can change the aisle order' then raise; end if;
  end;
  foreach t in array array['items','categories','stores','store_aisles'] loop
    execute format('update %I set household_id = household_id',t);
    get diagnostics changed = row_count;
    if changed <> 0 then raise exception 'Helper write allowed on %',t; end if;
  end loop;
end $$;

reset role;
update members set role = 'admin' where user_id = 'aaaaaaaa-1111-0000-0000-000000000001';
set local role authenticated;
do $$
begin
  update items set is_staple = true;
  if not found then raise exception 'Admin write failed'; end if;
end $$;
rollback;
