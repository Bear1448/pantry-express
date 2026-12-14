# Step 05: Weekly plan

Read `AGENTS.md`, `docs/PLAN.md` and `docs/STATUS.md`. Branch: `step-05-plan`.

Goal: plan seven dinners, each with a cook and a headcount, with set meals filling in by themselves.

## Database

New migration with RLS.

- `plan_entries`: week_start (a Sunday), date, slot (`dinner` for now), recipe_id (nullable), kind
  (`recipe` / `leftovers` / `eat_out` / `skip`), cook_id (member), try_it boolean, backup_cook_id (try-it nights), headcount (defaults to the
  household's `default_headcount`), cooked_at. One dinner per date per household.
- `set_meals`: weekday (0 = Sunday), label ("Taco Tuesday"), recipe_ids `uuid[]` (the rotation), active.
- `members.tries_cooking` boolean (new column, default false): members who get try-it nights. Admins set it
  in Settings → Members.

## Behavior

- Opening a week that has no rows creates them: set-meal days get the recipe from their rotation that was
  made least recently; other days start empty.
- A recipe marked `makes_leftovers` offers to make the next night a leftovers night.
- Try-it nights: the cook is a member with `tries_cooking`, a main cook is listed as backup, and the recipe
  picker shows easy recipes first.
- Mark cooked: sets `cooked_at`, then asks the cook for a quick thumbs up or down (saves a `ratings` row).

## Screens

- **This Week (home):** Tonight card on top (recipe, cook, headcount, Mark cooked). Below, seven rows:
  day, recipe or kind, cook avatar, headcount, a try-it badge. Tap a row for a sheet: pick recipe, leftovers,
  eat out or skip; cook; headcount stepper; try-it switch. Arrows to move between weeks.
- **My nights:** a filter on This Week showing only the signed-in member's nights.
- **Settings → Set meals:** add a set meal, pick its weekday and rotation.

## Code

- `src/lib/week.ts`: week start, the seven dates, "least recently made" pick. Tests, including a week
  that crosses a month and a year.
- `src/lib/data/plan.ts`: typed helpers.

## Done when

Build and tests pass; at 390 px a full week can be planned in under a few minutes; set meals fill themselves;
STATUS and CHANGELOG updated; commits suggested.
