-- Recipe box: recipes, their ingredient lines, and ratings. RLS like the other tables, but
-- recipes have no can_edit_groceries() gate: anyone in the household can add and edit a
-- recipe. Ratings are narrower: a member can only write their own.

-- items (step 02) only has unique (household_id, name_key); recipe_ingredients needs a
-- (household_id, id) target to hang its composite FK off.
alter table items add unique (household_id, id);

-- A check constraint can't hold a subquery itself, so the "every element is a string" scan
-- (over jsonb_array_elements) lives in its own immutable function instead.
create function steps_are_strings(steps jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(steps) = 'array'
    and coalesce((select bool_and(jsonb_typeof(s) = 'string') from jsonb_array_elements(steps) s), true)
$$;
revoke all on function steps_are_strings(jsonb) from public, anon;
grant execute on function steps_are_strings(jsonb) to authenticated, service_role;

create table recipes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  title text not null check (btrim(title) <> ''),
  source text not null default 'manual' check (source in ('url', 'manual', 'ai')),
  source_url text check (source_url is null or source_url ~ '^https?://'),
  servings int not null default 4 check (servings between 1 and 50),
  steps jsonb not null default '[]'::jsonb check (steps_are_strings(steps)),
  tags text[] not null default '{}',
  difficulty text not null default 'easy' check (difficulty in ('easy', 'medium', 'hard')),
  makes_leftovers boolean not null default false,
  image_url text check (image_url is null or image_url ~ '^https?://'),
  notes text,
  status text not null default 'active' check (status in ('draft', 'active', 'retired')),
  created_by uuid references members,
  created_at timestamptz not null default now(),
  unique (household_id, id)
);

-- Direct table writes and the recipe form must agree on who wrote the recipe.
create function guard_recipe_author() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    new.created_by := old.created_by;
  elsif auth.uid() is not null then
    select id into new.created_by from public.members
      where user_id = auth.uid() and household_id = new.household_id;
    if not found then
      raise insufficient_privilege using message = 'Recipe must belong to your household.';
    end if;
  elsif new.created_by is not null and not exists (
    select from public.members where id = new.created_by and household_id = new.household_id
  ) then
    raise foreign_key_violation using message = 'Recipe author must belong to this household.';
  end if;
  return new;
end $$;
revoke all on function guard_recipe_author() from public, anon, authenticated;
create trigger recipes_guard_author before insert or update on recipes
  for each row execute function guard_recipe_author();

create table recipe_ingredients (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  recipe_id uuid not null,
  sort_order int not null,
  raw_text text not null check (btrim(raw_text) <> ''),
  qty numeric check (qty is null or qty > 0),
  unit text,
  item_id uuid,
  note text,
  optional boolean not null default false,
  foreign key (household_id, recipe_id) references recipes (household_id, id) on delete cascade,
  foreign key (household_id, item_id) references items (household_id, id)
);

-- member_id is a plain FK, not a (household_id, id) one, because members has no
-- unique (household_id, id) to hang a composite FK off (and it's an applied migration,
-- never edited). The write policy below checks the member belongs to this household instead.
create table ratings (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  recipe_id uuid not null,
  member_id uuid not null references members on delete cascade,
  score smallint not null check (score in (-1, 1)),
  note text,
  cooked_on date not null default current_date,
  created_at timestamptz not null default now(),
  unique (recipe_id, member_id, cooked_on),
  foreign key (household_id, recipe_id) references recipes (household_id, id) on delete cascade
);

do $$
declare
  t text;
begin
  foreach t in array array['recipes', 'recipe_ingredients'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from public, anon, authenticated', t);
    execute format('grant all on %I to service_role', t);
    execute format('create policy household_read on %I for select to authenticated
      using (household_id = my_household_id())', t);
    execute format('create policy household_write on %I for all to authenticated
      using (household_id = my_household_id())
      with check (household_id = my_household_id())', t);
  end loop;
end $$;

-- no delete grant on recipes: retire one by setting status instead
grant select, insert, update on recipes to authenticated;
-- save_recipe() below replaces a recipe's ingredient lines wholesale, so it needs delete too
grant select, insert, update, delete on recipe_ingredients to authenticated;

alter table ratings enable row level security;
revoke all on ratings from public, anon, authenticated;
grant select, insert, update on ratings to authenticated;
grant all on ratings to service_role;

create policy ratings_select on ratings for select to authenticated
  using (household_id = my_household_id());

create policy ratings_write on ratings for all to authenticated
  using (
    household_id = my_household_id()
    and exists (select 1 from members m where m.id = member_id and m.user_id = auth.uid())
  )
  with check (
    household_id = my_household_id()
    and exists (select 1 from members m where m.id = member_id and m.user_id = auth.uid())
  );

-- Saves a recipe and replaces its ingredient lines in one transaction, so a save can't leave
-- half its ingredients behind. security invoker (the default, stated for clarity): it runs as
-- the calling user, so the RLS policies above still decide what it's allowed to touch.
-- household and created_by come from the session, never from the caller's arguments.
create function save_recipe(
  p_id uuid,
  p_title text,
  p_servings int,
  p_difficulty text,
  p_makes_leftovers boolean,
  p_tags text[],
  p_steps jsonb,
  p_notes text,
  p_lines jsonb
)
returns recipes
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_household uuid := public.my_household_id();
  v_recipe public.recipes;
begin
  if jsonb_typeof(p_lines) is distinct from 'array' then
    raise invalid_parameter_value using message = 'Ingredient lines must be a JSON array.';
  end if;

  if p_id is null then
    insert into public.recipes
      (household_id, title, servings, difficulty, makes_leftovers, tags, steps, notes)
      values (v_household, p_title, p_servings, p_difficulty, p_makes_leftovers, p_tags, p_steps, p_notes)
      returning * into v_recipe;
  else
    update public.recipes set
      title = p_title,
      servings = p_servings,
      difficulty = p_difficulty,
      makes_leftovers = p_makes_leftovers,
      tags = p_tags,
      steps = p_steps,
      notes = p_notes
    where id = p_id and household_id = v_household
    returning * into v_recipe;
    if not found then
      raise exception 'Recipe not found.';
    end if;
  end if;

  delete from public.recipe_ingredients where recipe_id = v_recipe.id;

  insert into public.recipe_ingredients
    (household_id, recipe_id, sort_order, raw_text, qty, unit, item_id, note, optional)
  select
    v_household,
    v_recipe.id,
    (ord - 1)::int,
    line ->> 'raw_text',
    nullif(line ->> 'qty', '')::numeric,
    nullif(line ->> 'unit', ''),
    nullif(line ->> 'item_id', '')::uuid,
    nullif(line ->> 'note', ''),
    coalesce((line ->> 'optional')::boolean, false)
  from jsonb_array_elements(p_lines) with ordinality as t(line, ord);

  return v_recipe;
end $$;

revoke all on function save_recipe(uuid, text, int, text, boolean, text[], jsonb, text, jsonb) from public, anon;
grant execute on function save_recipe(uuid, text, int, text, boolean, text[], jsonb, text, jsonb) to authenticated;
