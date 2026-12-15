# Step 07b: The hidden card

Read `AGENTS.md` and `docs/STATUS.md` first. Branch: `step-07b-card`. Needs steps 03, 05 and 07.

There's one surprise hidden somewhere in the app: a card good for one night off dishes. Somebody finds it, it's
theirs, a parent marks it used, and later a parent hides it again. No hints anywhere in the app.

## Rules that keep it secret

- The hiding spot lives only in the database. Never put which item, recipe or row it is in code, tests, seeds,
  comments, docs or commit messages. Tests use made-up ids.
- The app never learns the spot. It only asks the server "anything here?" and gets a yes or a no.
- Nothing in the UI changes because a spot is or isn't special: same tile, same timing, same feel everywhere.

## Database

New migration, RLS on, no select grants on the secret table at all.

- `hidden_card`: household_id (primary key), target_kind (`pantry_item` / `recipe` / `plan_entry`), target_id,
  found_by (member), found_at, used_at, used_by. Only `security definer` functions touch it.
- `peek(p_kind text, p_id uuid) returns text`: for the caller's household. If the card is hidden at exactly
  that spot and nobody holds it, give it to the caller (found_by, found_at) and return `'found'`. If the caller
  already holds it, return `'yours'`. Anything else returns `'nothing'`, including when it's held by someone
  else. Limit each member to 30 peeks a minute (a small counter table is fine) so nobody can sweep every tile.
- `my_card()`: the caller's card (found_at, used_at), or nothing.
- `household_cards()`: admins only: who holds a card and whether it's used. Never the spot.
- `mark_card_used()`: admins only: sets used_at and used_by on the held card.
- Hiding it again: `scripts/members.mjs hide-card <kind> "<name or title>"` (secret key, run by a parent). It
  looks up the id, clears found/used, and prints only "Hidden." The name you type is never stored in the repo.

## App

- Long-press (2 seconds, no visible progress) on any pantry tile, recipe card or This Week meal row calls
  `peek(kind, id)`. A short tap still does what it always did; a long press that answers `'nothing'` does
  nothing at all.
- `'found'`: a dimmed overlay with the golden card (see the "Found it" screen on the design canvas): saffron
  ticket with side notches, a dashed inner border, a crossed-out dish illustration, "ONE OF A KIND", "Get out
  of dishes free", "Good for one night off dishes duty. There's only one in the whole house." Then "Claim it",
  then "It's yours, <name>. It's saved in Settings. Show it to a parent on your dishes night. And don't tell
  anyone where you found it."
- Settings → Cards: the holder sees their card full size with "Found by <name> · <date>" and, once used, a
  red "USED · <date>" stamp. Admins see "Cards in the house" with Mark used.
- Respect reduced motion: the card can tilt and fade in, never bounce or spin.

## Done when

Build and tests pass (peek tested with made-up ids for found, yours, nothing, held-by-someone-else and the rate
limit); `git grep` finds no real item names near the card code; STATUS and CHANGELOG updated with nothing that
names the spot; commits suggested with bland, honest messages ("add hidden card").
