-- Run after the seed-recipe migration. All fixtures roll back.
begin;
insert into households(id,name) values ('aaaaaaaa-0000-0000-0000-000000000001','House A');

set local role authenticated;
do $$
begin
  perform seed_recipe(
    'aaaaaaaa-0000-0000-0000-000000000001','Nope',4,'easy',false,null,'{}','[]'::jsonb,null,null,'[]'::jsonb
  );
  raise exception 'authenticated could call seed_recipe';
exception when insufficient_privilege then null;
end $$;
reset role;

set local role service_role;

do $$
declare
  recipe recipes;
begin
  recipe := seed_recipe(
    p_household_id => 'aaaaaaaa-0000-0000-0000-000000000001',
    p_title => 'Weeknight Tacos',
    p_servings => 6,
    p_difficulty => 'easy',
    p_makes_leftovers => false,
    p_total_minutes => 30,
    p_tags => array['mexican', 'quick'],
    p_steps => '["Brown the beef", "Serve"]'::jsonb,
    p_notes => null,
    p_source_url => null,
    p_lines => '[{"raw_text":"1 lb ground beef","qty":1,"unit":"lb","item_id":null,"note":null,"optional":false}]'::jsonb
  );
  if recipe.created_by is not null then
    raise exception 'created_by was not left null for a service-role seed';
  end if;
  if recipe.source is distinct from 'manual' then
    raise exception 'Expected source manual with no source_url';
  end if;
  if (select count(*) from recipe_ingredients where recipe_id = recipe.id) <> 1 then
    raise exception 'seed_recipe did not create the ingredient line';
  end if;

  begin
    perform seed_recipe(
      'aaaaaaaa-0000-0000-0000-000000000001','Bad',4,'easy',false,null,'{}',null,null,null,'null'::jsonb
    );
    raise exception 'Accepted non-array lines';
  exception when invalid_parameter_value then null;
  end;

  -- a recipe with a source_url is an imported one, not a manual entry
  recipe := seed_recipe(
    'aaaaaaaa-0000-0000-0000-000000000001','Imported Soup',4,'easy',false,null,'{}','[]'::jsonb,null,
    'https://example.test/soup','[]'::jsonb
  );
  if recipe.source is distinct from 'url' then raise exception 'Expected source url with a source_url'; end if;
end $$;

reset role;
rollback;
