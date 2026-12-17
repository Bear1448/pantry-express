-- Run after the free-helpers migration. All fixtures roll back.
begin;
insert into households(id,name) values
 ('aaaaaaaa-0000-0000-0000-000000000001','House A'),
 ('bbbbbbbb-0000-0000-0000-000000000002','House B');
insert into auth.users(id) values
 ('aaaaaaaa-1111-0000-0000-000000000001'),
 ('aaaaaaaa-1111-0000-0000-000000000002');
insert into members(household_id,user_id,display_name,login_slug,role) values
 ('aaaaaaaa-0000-0000-0000-000000000001','aaaaaaaa-1111-0000-0000-000000000001','Sam','sam','helper'),
 ('aaaaaaaa-0000-0000-0000-000000000001','aaaaaaaa-1111-0000-0000-000000000002','Riley','riley','cook');
insert into members(household_id,display_name,login_slug,role) values
 ('bbbbbbbb-0000-0000-0000-000000000002','Taylor','taylor','helper');
select set_config('test.other_member',id::text,true) from members
 where household_id = 'bbbbbbbb-0000-0000-0000-000000000002';

insert into recipes(household_id,title) values
 ('aaaaaaaa-0000-0000-0000-000000000001','Chili');
select set_config('test.chili',id::text,true) from recipes
 where household_id = 'aaaaaaaa-0000-0000-0000-000000000001' and title = 'Chili';
insert into recipes(household_id,title) values
 ('bbbbbbbb-0000-0000-0000-000000000002','Other House Soup');
select set_config('test.other_recipe',id::text,true) from recipes
 where household_id = 'bbbbbbbb-0000-0000-0000-000000000002';

-- two cooked nights for Chili, three weeks apart, plus one still-planned (not cooked) night
insert into plan_entries(household_id,week_start,date,kind,recipe_id,headcount,cooked_at) values
 ('aaaaaaaa-0000-0000-0000-000000000001','2026-11-22','2026-11-24','recipe',
   current_setting('test.chili')::uuid,8,'2026-11-24T18:00:00Z'),
 ('aaaaaaaa-0000-0000-0000-000000000001','2026-12-13','2026-12-15','recipe',
   current_setting('test.chili')::uuid,8,'2026-12-15T18:00:00Z'),
 ('aaaaaaaa-0000-0000-0000-000000000001','2026-12-20','2026-12-22','recipe',
   current_setting('test.chili')::uuid,8,null);
insert into ratings(household_id,recipe_id,member_id,score,cooked_on)
 select household_id,id,(select id from members where login_slug = 'sam'),1,'2026-11-24'
 from recipes where id = current_setting('test.chili')::uuid;
insert into ratings(household_id,recipe_id,member_id,score,cooked_on)
 select household_id,id,(select id from members where login_slug = 'riley'),1,'2026-12-15'
 from recipes where id = current_setting('test.chili')::uuid;

-- a pre-existing House B preferences row, inserted directly so the isolation check has
-- something real to miss.
insert into preferences(household_id,member_id,likes) values
 ('bbbbbbbb-0000-0000-0000-000000000002',current_setting('test.other_member')::uuid,'noodles');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-1111-0000-0000-000000000001"}',true); -- Sam, helper

do $$
declare
  sam uuid := my_member_id();
  riley uuid := (select id from members where login_slug = 'riley');
  chili uuid := current_setting('test.chili')::uuid;
  stats record;
  pref_id uuid;
  draft_id uuid;
  draft_author uuid;
  recipe record;
begin
  -- recipe_stats: two cooked nights (times_made), the later date (last_made), and both
  -- ratings summed (score) -- the still-planned, not-yet-cooked night doesn't count.
  select * into stats from recipe_stats where recipe_id = chili;
  if stats.times_made <> 2 then raise exception 'times_made was %, expected 2', stats.times_made; end if;
  if stats.last_made <> '2026-12-15' then raise exception 'last_made was %, expected 2026-12-15', stats.last_made; end if;
  if stats.score <> 2 then raise exception 'score was %, expected 2', stats.score; end if;
  if exists (select from recipe_stats where recipe_id = current_setting('test.other_recipe')::uuid) then
    raise exception 'Saw another household''s recipe_stats row';
  end if;

  -- preferences: a helper has no cook/admin gate here either, same reasoning as ratings --
  -- it's whoever it belongs to, not whoever has the most permissions.
  if exists(select from preferences) then raise exception 'Saw another household''s preferences row'; end if;
  insert into preferences(household_id,member_id,likes,dislikes) values (my_household_id(),sam,'tacos','mushrooms')
    returning id into pref_id;
  update preferences set likes = 'tacos, chili' where id = pref_id;
  if (select likes from preferences where id = pref_id) <> 'tacos, chili' then
    raise exception 'Could not update own preferences';
  end if;
  begin
    insert into preferences(household_id,member_id,likes) values (my_household_id(),riley,'pizza');
    raise exception 'Wrote another member''s preferences';
  exception when insufficient_privilege then null;
  end;

  -- ai_drafts: created_by follows the session (never the client), and any household member
  -- can move a draft to accepted or dismissed -- it's a shared review, not personal like
  -- preferences or ratings.
  insert into ai_drafts(household_id,kind,pasted_answer,parsed,created_by) values
    (my_household_id(),'recipe','{"title":"Soup"}','{"title":"Soup"}'::jsonb,riley)
    returning id, created_by into draft_id, draft_author;
  if draft_author is distinct from sam then raise exception 'Spoofed ai_drafts author on insert'; end if;
  update ai_drafts set status = 'accepted' where id = draft_id returning created_by into draft_author;
  if draft_author is distinct from sam then raise exception 'Changed ai_drafts author on update'; end if;
  if (select status from ai_drafts where id = draft_id) <> 'accepted' then
    raise exception 'Could not accept a draft';
  end if;

  -- save_ai_recipe: a helper can use it (recipes have no cook/admin gate), and it always
  -- lands as an ai draft, never active/manual.
  recipe := save_ai_recipe(
    p_title => 'Sheet-pan Fajitas',
    p_servings => 8,
    p_difficulty => 'easy',
    p_makes_leftovers => false,
    p_tags => array['mexican'],
    p_steps => '["Roast everything"]'::jsonb,
    p_notes => null,
    p_lines => '[{"raw_text":"3 bell peppers","qty":3,"unit":null,"item_id":null,"note":null,"optional":false}]'::jsonb,
    p_total_minutes => 40
  );
  if recipe.source <> 'ai' or recipe.status <> 'draft' then
    raise exception 'save_ai_recipe did not mark the recipe ai/draft';
  end if;
  if recipe.total_minutes <> 40 then raise exception 'save_ai_recipe did not set total_minutes'; end if;
  if (select count(*) from recipe_ingredients where recipe_id = recipe.id) <> 1 then
    raise exception 'save_ai_recipe did not save the ingredient line';
  end if;
end $$;

reset role;
rollback;
