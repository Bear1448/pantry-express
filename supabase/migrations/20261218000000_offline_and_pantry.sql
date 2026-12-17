-- Pantry: a rough Have/Low/Out status per item. Open to the whole household, same reasoning
-- as list_items -- anyone who notices we're out of something should be able to say so.
--
-- A trigger keeps it in sync with checking things off: whenever a list line with an item gets
-- checked, that item's pantry row flips to 'have'. Queued offline check-offs replay as the same
-- update, so they land on the right pantry status too without any extra code.

create table pantry (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  item_id uuid not null,
  status text not null check (status in ('have', 'low', 'out')),
  updated_by uuid references members on delete set null,
  updated_at timestamptz not null default now(),
  unique (household_id, item_id),
  foreign key (household_id, item_id) references items (household_id, id)
);

alter table pantry enable row level security;
revoke all on pantry from public, anon, authenticated;
grant select, insert, update on pantry to authenticated;
grant all on pantry to service_role;

create policy pantry_select on pantry for select to authenticated
  using (household_id = my_household_id());
create policy pantry_write on pantry for all to authenticated
  using (household_id = my_household_id())
  with check (household_id = my_household_id());

-- The one write path for a person tapping a chip: derives the household and who's updating
-- from the session, so the client only ever says which item and which status.
create function set_pantry_status(p_item_id uuid, p_status text) returns setof pantry
language plpgsql security invoker set search_path = '' as $$
declare
  v_household uuid := public.my_household_id();
begin
  if p_status not in ('have', 'low', 'out') then
    raise invalid_parameter_value using message = 'Status must be have, low or out.';
  end if;

  insert into public.pantry (household_id, item_id, status, updated_by, updated_at)
    values (v_household, p_item_id, p_status, public.my_member_id(), now())
  on conflict (household_id, item_id) do update
    set status = excluded.status, updated_by = excluded.updated_by, updated_at = excluded.updated_at;

  return query select * from public.pantry where household_id = v_household and item_id = p_item_id;
end $$;
revoke all on function set_pantry_status(uuid, text) from public, anon;
grant execute on function set_pantry_status(uuid, text) to authenticated;

create function list_items_mark_pantry_have() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.item_id is not null and new.checked_at is not null then
    insert into public.pantry (household_id, item_id, status, updated_by, updated_at)
      values (new.household_id, new.item_id, 'have', new.checked_by, new.checked_at)
    on conflict (household_id, item_id) do update
      set status = 'have', updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  end if;
  return new;
end $$;
revoke all on function list_items_mark_pantry_have from public, anon, authenticated;
create trigger list_items_pantry_have after insert or update on list_items
  for each row execute function list_items_mark_pantry_have();

-- Extends the step 06 unique index (applied; never edited directly) so a "low" line dedupes
-- the same way a staple line does: at most one low-stock line per item per week, so tapping
-- "Add Low and Out to the list" twice, or on two phones, never doubles up.
drop index list_items_one_per_item;
create unique index list_items_one_per_item on list_items (household_id, week_start, item_id, source)
  where item_id is not null and source in ('recipe', 'staple', 'low');

-- Writes a 'low' list line for every item currently Low or Out. Safe to call repeatedly: the
-- index above turns a repeat into a no-op, the same way ensure_staples() does for staples.
create function add_low_to_list(p_week_start date) returns setof list_items
language plpgsql security invoker set search_path = '' as $$
declare
  v_household uuid := public.my_household_id();
begin
  insert into public.list_items (household_id, week_start, item_id, text, unit, source)
    select v_household, p_week_start, i.id, i.name, i.default_unit, 'low'
    from public.pantry p
    join public.items i on i.household_id = p.household_id and i.id = p.item_id
    where p.household_id = v_household and p.status in ('low', 'out')
  on conflict (household_id, week_start, item_id, source)
    where item_id is not null and source in ('recipe', 'staple', 'low')
  do nothing;

  return query select * from public.list_items
    where household_id = v_household and week_start = p_week_start and source = 'low';
end $$;
revoke all on function add_low_to_list(date) from public, anon;
grant execute on function add_low_to_list(date) to authenticated;
