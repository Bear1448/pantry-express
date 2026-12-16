alter table recipes add column total_minutes int check (total_minutes > 0);

-- A failed recipe save should roll back any new grocery items too.
create function save_recipe_with_items(
  p_id uuid, p_title text, p_servings int, p_difficulty text, p_makes_leftovers boolean,
  p_tags text[], p_steps jsonb, p_notes text, p_lines jsonb,
  p_source_url text, p_image_url text, p_total_minutes int
) returns recipes
language plpgsql security invoker set search_path = '' as $$
declare
  saved public.recipes;
  household uuid := public.my_household_id();
  entry record;
  item_name text;
  matched uuid;
begin
  for entry in
    select line, ord from jsonb_array_elements(p_lines) with ordinality as t(line, ord)
    where line ->> 'new_item' is not null and line ->> 'item_id' is null
  loop
    item_name := btrim(entry.line #>> '{new_item,name}');
    select id into matched from public.items
      where household_id = household and name_key = lower(item_name);
    if matched is null then
      insert into public.items (household_id, name, category_id, default_unit)
        values (household, item_name, (entry.line #>> '{new_item,category_id}')::uuid,
          coalesce(nullif(entry.line ->> 'unit', ''), 'each'))
        on conflict (household_id, name_key) do nothing returning id into matched;
      if matched is null then
        select id into strict matched from public.items
          where household_id = household and name_key = lower(item_name);
      end if;
    end if;
    p_lines := jsonb_set(p_lines, array[(entry.ord - 1)::text, 'item_id'], to_jsonb(matched));
  end loop;

  saved := public.save_recipe(p_id, p_title, p_servings, p_difficulty, p_makes_leftovers,
    p_tags, p_steps, p_notes, p_lines);
  if p_id is null and p_source_url is not null then
    update public.recipes set source = 'url', source_url = p_source_url,
      image_url = p_image_url, total_minutes = p_total_minutes
      where id = saved.id and household_id = household
      returning * into strict saved;
  end if;
  return saved;
end $$;

revoke all on function save_recipe_with_items(uuid,text,int,text,boolean,text[],jsonb,text,jsonb,text,text,int)
  from public, anon;
grant execute on function save_recipe_with_items(uuid,text,int,text,boolean,text[],jsonb,text,jsonb,text,text,int)
  to authenticated;
