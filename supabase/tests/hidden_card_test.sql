-- Run after the hidden card migration. All fixtures roll back. Every id here is made up --
-- this is the one table in the repo where that matters, since the real spot must never show
-- up in a test, a fixture or a commit.
begin;
insert into households(id,name) values
 ('aaaaaaaa-0000-0000-0000-000000000001','House A'),
 ('bbbbbbbb-0000-0000-0000-000000000002','House B');
insert into auth.users(id) values
 ('aaaaaaaa-1111-0000-0000-000000000001'),
 ('aaaaaaaa-1111-0000-0000-000000000002'),
 ('bbbbbbbb-1111-0000-0000-000000000001');
insert into members(household_id,user_id,display_name,login_slug,role) values
 ('aaaaaaaa-0000-0000-0000-000000000001','aaaaaaaa-1111-0000-0000-000000000001','Sam','sam','cook'),
 ('aaaaaaaa-0000-0000-0000-000000000001','aaaaaaaa-1111-0000-0000-000000000002','Riley','riley','admin');
insert into members(household_id,user_id,display_name,login_slug,role) values
 ('bbbbbbbb-0000-0000-0000-000000000002','bbbbbbbb-1111-0000-0000-000000000001','Taylor','taylor','helper');

-- made-up hiding spots -- never a real item, recipe or row
insert into hidden_card(household_id,target_kind,target_id) values
 ('aaaaaaaa-0000-0000-0000-000000000001','recipe','cccccccc-0000-0000-0000-000000000001'),
 ('bbbbbbbb-0000-0000-0000-000000000002','pantry_item','dddddddd-0000-0000-0000-000000000001');

-- spend Taylor's whole budget directly, as postgres, before any authenticated call -- so the
-- rate-limit check below can tell a limited "no" from a real one.
do $$
declare
  taylor uuid := (select id from members where login_slug = 'taylor');
begin
  for i in 1..30 loop
    perform card_peek_allowed(taylor, 'bbbbbbbb-0000-0000-0000-000000000002');
  end loop;
end $$;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-1111-0000-0000-000000000001"}',true); -- Sam, cook

do $$
begin
  if peek('recipe', 'cccccccc-0000-0000-0000-000000000002') <> 'nothing' then
    raise exception 'A wrong id was not rejected';
  end if;
  if peek('pantry_item', 'cccccccc-0000-0000-0000-000000000001') <> 'nothing' then
    raise exception 'A wrong kind was not rejected';
  end if;
  if peek('recipe', 'cccccccc-0000-0000-0000-000000000001') <> 'found' then
    raise exception 'The real spot was not found';
  end if;
  if peek('recipe', 'cccccccc-0000-0000-0000-000000000001') <> 'yours' then
    raise exception 'A second peek by the finder did not say yours';
  end if;
  if (select found_at from my_card()) is null then
    raise exception 'The finder''s own card did not show up in my_card()';
  end if;

  begin
    perform household_cards();
    raise exception 'A non-admin reached household_cards';
  exception when raise_exception then
    if sqlerrm <> 'Admins only.' then raise; end if;
  end;

  begin
    perform mark_card_used();
    raise exception 'A non-admin reached mark_card_used';
  exception when raise_exception then
    if sqlerrm <> 'Admins only.' then raise; end if;
  end;
end $$;

reset role;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-1111-0000-0000-000000000002"}',true); -- Riley, admin
set local role authenticated;

do $$
begin
  if peek('recipe', 'cccccccc-0000-0000-0000-000000000001') <> 'nothing' then
    raise exception 'A spot already held by someone else did not come back nothing';
  end if;
  if (select found_at from my_card()) is not null then
    raise exception 'An admin who never found a card has one';
  end if;
  if not exists (select from household_cards() where found_by is not null and used_at is null) then
    raise exception 'An admin could not see who holds the unused card';
  end if;

  perform mark_card_used();
  if not exists (select from household_cards() where used_at is not null) then
    raise exception 'mark_card_used did not mark the card used';
  end if;
end $$;

reset role;
select set_config('request.jwt.claims','{"sub":"bbbbbbbb-1111-0000-0000-000000000001"}',true); -- Taylor, helper, budget already spent
set local role authenticated;

do $$
begin
  if peek('pantry_item', 'dddddddd-0000-0000-0000-000000000001') <> 'nothing' then
    raise exception 'A rate-limited member still got a real answer';
  end if;
  if exists (
    select from hidden_card where household_id = 'bbbbbbbb-0000-0000-0000-000000000002' and found_by is not null
  ) then
    raise exception 'A rate-limited peek should never claim the card';
  end if;
end $$;

reset role;
rollback;
