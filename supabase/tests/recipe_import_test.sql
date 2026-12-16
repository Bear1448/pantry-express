begin;
insert into households(id, name) values ('aaaaaaaa-0000-0000-0000-000000000001', 'House A');
insert into auth.users(id) values ('aaaaaaaa-1111-0000-0000-000000000001');
insert into members(household_id, user_id, display_name, login_slug, role)
values ('aaaaaaaa-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000001', 'Sam', 'sam', 'helper');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-1111-0000-0000-000000000001"}',true);

do $$
declare
  saved recipes;
begin
  saved := save_recipe_with_items(null, 'Soup', 4, 'easy', false, '{}', '["Heat"]', null,
    '[{"raw_text":"1 cup stock"}]', 'https://example.test/soup', 'https://example.test/photo', 20);
  if not exists (select from recipe_ingredients where recipe_id = saved.id and raw_text = '1 cup stock')
    then raise exception 'Missing ingredient'; end if;
  saved := save_recipe_with_items(saved.id, 'Edited soup', 2, 'easy', false, '{}', '[]', null, '[]', null, null, null);
  if saved.source <> 'url' or saved.source_url is distinct from 'https://example.test/soup'
    or saved.image_url is distinct from 'https://example.test/photo' or saved.total_minutes is distinct from 20
    then raise exception 'Lost import fields'; end if;
  begin
    perform save_recipe_with_items(null, 'Invalid', 4, 'easy', false, '{}', '[]', null,
      '[]', 'file:///invalid', null, 10);
    raise exception 'Allowed invalid source';
  exception when check_violation then null;
  end;
  if exists (select from recipes where title = 'Invalid') then raise exception 'Partial import'; end if;
end $$;
reset role;
update members set role = 'cook' where user_id = 'aaaaaaaa-1111-0000-0000-000000000001';
set local role authenticated;
do $$
declare
  category uuid := (select id from categories where name = 'Pantry');
  line jsonb := jsonb_build_object('raw_text','1 cup stock','qty',1,'unit','cup',
    'new_item',jsonb_build_object('name','Stock','category_id',category));
  saved recipes;
begin
  begin
    perform save_recipe_with_items(null, '', 4, 'easy', false, '{}', '[]', null,
      jsonb_build_array(line), null, null, null);
    raise exception 'Allowed blank title';
  exception when check_violation then null;
  end;
  if exists (select from items where name = 'Stock') then raise exception 'Partial item save'; end if;
  saved := save_recipe_with_items(null, 'Soup', 4, 'easy', false, '{}', '[]', null,
    jsonb_build_array(line,line), 'https://example.test/soup', null, 10);
  if (select count(*) from recipe_ingredients r join items i on i.id = r.item_id
      where r.recipe_id = saved.id and i.name = 'Stock' and i.category_id = category and r.qty = 1) <> 2
    then raise exception 'Missing item matches'; end if;
end $$;
rollback;
