-- The hidden card: one spot per household, worth a night off dishes. The spot itself lives
-- only in this table -- no grants to authenticated or anon at all, so the only way near it is
-- through the security definer functions below, every one of which only ever says yes or no.
-- hide-card (scripts/members.mjs) is the only thing that ever writes the spot, and it's run by
-- hand with the secret key, never from the app.

create table hidden_card (
  household_id uuid primary key references households on delete cascade,
  target_kind text not null check (target_kind in ('pantry_item', 'recipe', 'plan_entry')),
  target_id uuid not null,
  found_by uuid references members on delete set null,
  found_at timestamptz,
  used_at timestamptz,
  used_by uuid references members on delete set null
);

alter table hidden_card enable row level security;
revoke all on hidden_card from public, anon, authenticated;
grant all on hidden_card to service_role;
-- defense in depth, matching every other table's household scoping -- moot today since nothing
-- but service_role and the functions below (which bypass RLS as the table owner) ever touch it.
create policy hidden_card_household on hidden_card for all to authenticated
  using (household_id = my_household_id())
  with check (household_id = my_household_id());

-- Rate limiter for peek(): 30 calls a minute per member, in a rolling one-minute window. Same
-- no-grants treatment as hidden_card, for the same reason -- a member's own peek count is still
-- nobody else's business.
create table card_peek_counts (
  member_id uuid primary key references members on delete cascade,
  household_id uuid not null references households on delete cascade,
  window_start timestamptz not null,
  count int not null
);

alter table card_peek_counts enable row level security;
revoke all on card_peek_counts from public, anon, authenticated;
grant all on card_peek_counts to service_role;
create policy card_peek_counts_household on card_peek_counts for all to authenticated
  using (household_id = my_household_id())
  with check (household_id = my_household_id());

-- True if this call is still inside the member's 30-a-minute budget. Always counts the call,
-- even once the budget is spent, so repeatedly calling while blocked can't reset the window early.
create function card_peek_allowed(p_member_id uuid, p_household_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_window_start timestamptz;
  v_count int;
begin
  select window_start, count into v_window_start, v_count
    from public.card_peek_counts where member_id = p_member_id;

  if v_window_start is null or now() - v_window_start > interval '1 minute' then
    insert into public.card_peek_counts (member_id, household_id, window_start, count)
      values (p_member_id, p_household_id, now(), 1)
    on conflict (member_id) do update
      set window_start = excluded.window_start, count = 1;
    return true;
  end if;

  update public.card_peek_counts set count = count + 1 where member_id = p_member_id;
  return v_count < 30;
end $$;
revoke all on function card_peek_allowed(uuid, uuid) from public, anon, authenticated;

-- The one thing the app ever asks about the card: "anything here?" A wrong guess, someone
-- else's spot and someone else's held card all come back identical ('nothing'), so a long
-- press can never narrow down where it is.
create function peek(p_kind text, p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_household uuid := public.my_household_id();
  v_member uuid := public.my_member_id();
  v_card public.hidden_card;
begin
  if v_household is null or v_member is null then
    return 'nothing';
  end if;
  if not public.card_peek_allowed(v_member, v_household) then
    return 'nothing';
  end if;

  select * into v_card from public.hidden_card where household_id = v_household for update;
  if not found or v_card.target_kind is distinct from p_kind or v_card.target_id is distinct from p_id then
    return 'nothing';
  end if;

  if v_card.found_by is null then
    update public.hidden_card set found_by = v_member, found_at = now()
      where household_id = v_household;
    return 'found';
  elsif v_card.found_by = v_member then
    return 'yours';
  else
    return 'nothing';
  end if;
end $$;
revoke all on function peek(text, uuid) from public, anon;
grant execute on function peek(text, uuid) to authenticated;

-- The caller's own card, if they hold one. Never the spot, just when they found it and whether
-- it's been used.
create function my_card() returns table (found_at timestamptz, used_at timestamptz)
language sql security definer stable set search_path = '' as $$
  select found_at, used_at from public.hidden_card
  where household_id = public.my_household_id() and found_by = public.my_member_id()
$$;
revoke all on function my_card() from public, anon;
grant execute on function my_card() to authenticated;

-- Admins only: who holds the household's card and whether it's used. Never the spot.
create function household_cards() returns table (found_by uuid, found_at timestamptz, used_at timestamptz, used_by uuid)
language plpgsql security definer stable set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only.';
  end if;
  return query select h.found_by, h.found_at, h.used_at, h.used_by
    from public.hidden_card h
    where h.household_id = public.my_household_id() and h.found_by is not null;
end $$;
revoke all on function household_cards() from public, anon;
grant execute on function household_cards() to authenticated;

-- Admins only: marks the held card used. Returns the same shape as household_cards(), never
-- the spot, so a parent's "Mark used" tap can update its own list straight from the response.
create function mark_card_used() returns table (found_by uuid, found_at timestamptz, used_at timestamptz, used_by uuid)
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only.';
  end if;
  update public.hidden_card set used_at = now(), used_by = found_by
    where household_id = public.my_household_id() and found_by is not null and used_at is null;
  return query select h.found_by, h.found_at, h.used_at, h.used_by
    from public.hidden_card h where h.household_id = public.my_household_id();
end $$;
revoke all on function mark_card_used() from public, anon;
grant execute on function mark_card_used() to authenticated;
