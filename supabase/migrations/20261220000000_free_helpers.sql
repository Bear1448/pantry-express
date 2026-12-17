-- Step 08: free helpers. Three independent pieces:
--
-- 1. recipe_stats: a security_invoker view, so it only ever shows what the caller's own RLS
--    policies on recipes/plan_entries/ratings would already let them see -- no new grant logic
--    to get wrong. times_made and last_made come from plan_entries rows with cooked_at set for
--    that recipe (a leftovers night pointing back at the original counts too); score is the
--    plain sum of ratings, worked out in its own subquery so it can't fan out against the
--    plan_entries join.
-- 2. ai_drafts: the pasted-back answer and what zod made of it, waiting on Accept or Dismiss.
-- 3. preferences: each member's own likes and dislikes, open to the household to read and
--    feed the copy-paste prompts. save_ai_recipe() is the one write path that turns an accepted
--    recipe draft into a real recipe.ai/draft row.

create view recipe_stats with (security_invoker = true) as
select
  r.id as recipe_id,
  r.household_id,
  count(pe.id) as times_made,
  max(pe.date) as last_made,
  coalesce((select sum(rt.score) from ratings rt where rt.recipe_id = r.id), 0)::int as score
from recipes r
left join plan_entries pe on pe.recipe_id = r.id and pe.cooked_at is not null
group by r.id, r.household_id;

grant select on recipe_stats to authenticated, service_role;

-- Each member's own likes and dislikes (self-only write, same shape as ratings_write), read by
-- the whole household so the copy-paste prompts can use everyone's.
create table preferences (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  member_id uuid not null references members on delete cascade,
  likes text not null default '',
  dislikes text not null default '',
  notes text,
  unique (member_id)
);

alter table preferences enable row level security;
revoke all on preferences from public, anon, authenticated;
grant select, insert, update on preferences to authenticated;
grant all on preferences to service_role;

create policy preferences_select on preferences for select to authenticated
  using (household_id = my_household_id());
create policy preferences_write on preferences for all to authenticated
  using (
    household_id = my_household_id()
    and exists (select 1 from members m where m.id = member_id and m.user_id = auth.uid())
  )
  with check (
    household_id = my_household_id()
    and exists (select 1 from members m where m.id = member_id and m.user_id = auth.uid())
  );

-- Answers pasted back from the Claude app, waiting on a person to Accept or Dismiss them.
-- Nothing here ever lands in the plan or recipe box by itself (see AGENTS.md's AI rules);
-- accepting is a separate write (save_ai_recipe below, or a plain plan_entries update).
create table ai_drafts (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  kind text not null check (kind in ('plan', 'recipe')),
  pasted_answer text not null check (btrim(pasted_answer) <> ''),
  parsed jsonb not null,
  status text not null default 'new' check (status in ('new', 'accepted', 'dismissed')),
  created_by uuid references members on delete set null,
  created_at timestamptz not null default now()
);

-- Same pattern as guard_recipe_author: the client says who pasted it, the trigger decides.
create function guard_ai_draft_author() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    new.created_by := old.created_by;
  elsif auth.uid() is not null then
    select id into new.created_by from public.members
      where user_id = auth.uid() and household_id = new.household_id;
  end if;
  return new;
end $$;
revoke all on function guard_ai_draft_author() from public, anon, authenticated;
create trigger ai_drafts_guard_author before insert or update on ai_drafts
  for each row execute function guard_ai_draft_author();

alter table ai_drafts enable row level security;
revoke all on ai_drafts from public, anon, authenticated;
grant select, insert, update on ai_drafts to authenticated;
grant all on ai_drafts to service_role;

create policy ai_drafts_select on ai_drafts for select to authenticated
  using (household_id = my_household_id());
create policy ai_drafts_write on ai_drafts for all to authenticated
  using (household_id = my_household_id())
  with check (household_id = my_household_id());

-- Turns an accepted recipe draft into a real recipe: calls save_recipe() (applied; never edited
-- directly) for a brand new recipe, then flags it source 'ai', status 'draft' and sets
-- total_minutes, which save_recipe has no parameter for. security invoker, like save_recipe
-- itself, so it still needs the caller's household_write grant on recipes -- recipes have no
-- cook/admin gate, so any household member can accept a draft.
create function save_ai_recipe(
  p_title text, p_servings int, p_difficulty text, p_makes_leftovers boolean,
  p_tags text[], p_steps jsonb, p_notes text, p_lines jsonb, p_total_minutes int
) returns recipes
language plpgsql security invoker set search_path = '' as $$
declare
  saved public.recipes;
begin
  saved := public.save_recipe(null, p_title, p_servings, p_difficulty, p_makes_leftovers,
    p_tags, p_steps, p_notes, p_lines);
  update public.recipes set source = 'ai', status = 'draft', total_minutes = p_total_minutes
    where id = saved.id
    returning * into strict saved;
  return saved;
end $$;
revoke all on function save_ai_recipe(text,int,text,boolean,text[],jsonb,text,jsonb,int) from public, anon;
grant execute on function save_ai_recipe(text,int,text,boolean,text[],jsonb,text,jsonb,int) to authenticated;
