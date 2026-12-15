create table categories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  name text not null,
  color text not null check (color ~ '^#[0-9A-Fa-f]{6}$'),
  sort_order int not null,
  unique (household_id, id),
  unique (household_id, name)
);

create table stores (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  name text not null,
  sort_order int not null,
  unique (household_id, id),
  unique (household_id, name)
);

create table store_aisles (
  household_id uuid not null references households on delete cascade,
  store_id uuid not null,
  category_id uuid not null,
  sort_order int not null,
  primary key (household_id, store_id, category_id),
  foreign key (household_id, store_id) references stores (household_id, id) on delete cascade,
  foreign key (household_id, category_id) references categories (household_id, id) on delete cascade,
  -- Check positions after both sides of a swap have moved.
  unique (store_id, sort_order) deferrable initially immediate
);

create table items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  name text not null check (btrim(name) <> ''),
  name_key text generated always as (lower(btrim(name))) stored,
  aliases text[] not null default '{}',
  default_unit text not null default 'each' check (btrim(default_unit) <> ''),
  category_id uuid not null,
  usual_store_id uuid,
  is_staple boolean not null default false,
  unique (household_id, name_key),
  foreign key (household_id, category_id) references categories (household_id, id),
  foreign key (household_id, usual_store_id) references stores (household_id, id)
);

create function can_edit_groceries() returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select from public.members where user_id = auth.uid() and role in ('cook', 'admin')
  )
$$;
revoke all on function can_edit_groceries() from public, anon;
grant execute on function can_edit_groceries() to authenticated;

do $$
declare
  t text;
begin
  foreach t in array array['categories','stores','store_aisles','items'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from public, anon, authenticated', t);
    execute format('grant select, insert, update on %I to authenticated', t);
    execute format('grant all on %I to service_role', t);
    execute format('create policy household_read on %I for select to authenticated
      using (household_id = my_household_id())', t);
    execute format('create policy household_write on %I for all to authenticated
      using (household_id = my_household_id() and can_edit_groceries())
      with check (household_id = my_household_id() and can_edit_groceries())', t);
  end loop;
end $$;

-- One statement keeps the two positions together. A stale phone must reload.
create function swap_aisles(shop uuid, first_category uuid, second_category uuid, first_position int)
returns void language plpgsql set search_path = '' as $$
declare
  changed int;
begin
  if not public.can_edit_groceries() then
    raise insufficient_privilege using message = 'Only cooks can change the aisle order';
  end if;

  update public.store_aisles
    set sort_order = case when category_id = first_category then first_position + 1 else first_position end
    where store_id = shop and (
      (category_id = first_category and sort_order = first_position) or
      (category_id = second_category and sort_order = first_position + 1)
    );
  get diagnostics changed = row_count;
  if changed <> 2 then
    raise exception 'Reload the aisle order and try again.';
  end if;
exception when unique_violation then
  -- One of the two positions may already belong to another aisle.
  raise exception 'Reload the aisle order and try again.';
end $$;
revoke all on function swap_aisles from public, anon;
grant execute on function swap_aisles to authenticated;

create function seed_stores(h uuid) returns void language plpgsql set search_path = '' as $$
begin
  insert into public.categories (household_id, name, color, sort_order) values
    (h, 'Produce', '#2E7D4A', 1),
    (h, 'Meat and seafood', '#C2412D', 2),
    (h, 'Dairy and eggs', '#3A72C4', 3),
    (h, 'Bakery', '#9A5F12', 4),
    (h, 'Deli', '#B3366F', 5),
    (h, 'Frozen', '#2C7F8F', 6),
    (h, 'Pantry', '#8A6F4E', 7),
    (h, 'Canned goods', '#B9E769', 8),
    (h, 'Spices and baking', '#F4C552', 9),
    (h, 'Snacks', '#F7A8C4', 10),
    (h, 'Drinks', '#8EC9F2', 11),
    (h, 'Household', '#7A4FB0', 12),
    (h, 'Personal care', '#C3B1FA', 13),
    (h, 'Other', '#5E6862', 14);

  insert into public.stores (household_id, name, sort_order) values
    (h, 'Safeway', 1), (h, 'Costco', 2), (h, 'Walmart Neighborhood Market', 3);

  insert into public.store_aisles (household_id, store_id, category_id, sort_order)
    select h, s.id, c.id, array_position(array[1,4,5,2,7,8,9,10,11,12,13,3,6,14], c.sort_order)
    from public.stores s cross join public.categories c
    where s.household_id = h and c.household_id = h;
end $$;
revoke all on function seed_stores from public, anon, authenticated;
grant execute on function seed_stores to service_role;

create function new_household_stores() returns trigger language plpgsql set search_path = '' as $$
begin
  perform public.seed_stores(new.id);
  return new;
end $$;
revoke all on function new_household_stores from public, anon, authenticated;
create trigger new_household_stores after insert on households
  for each row execute function new_household_stores();

select seed_stores(id) from households;
