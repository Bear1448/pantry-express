# Pantry Express: plan

What we're building, how it fits together, and the order we build it in. Decided December 14, 2026.
(The family's working copy of this plan, with names, lives outside the repo.)

## What it is

A phone-first family app that turns "what's for dinner this week" into a meal plan, one shared
shopping list, and a loose picture of what's already in the house. It stays open all week.

**Who uses it**

- Everyone in the house adds things: extras for the list, Low or Out on the pantry, dinner ideas and recipe links.
- Four main cooks. Every dinner in the plan has a cook, so everyone can see whose night it is.
- Two teens get try-it nights: they cook an easier recipe with a main cook as backup, and it gets rated
  like any other recipe.
- One admin sets up stores, staples and set meals.

**The rhythm**

- Weekly (about 10 minutes): pick the week's dinners for 6 to 8 people (8 by default, changeable per night).
  The list builds itself, gets merged with staples and extras, and someone goes shopping.
- During the week: check tonight's dinner, mark it cooked, tap "we're low on milk", ask "what can I make?"
- Monthly: what got cooked most, which recipes to retire, what to restock in bulk.

**Out of scope for v1:** exact inventory counts or expiry dates, nutrition tracking, ordering inside store sites,
and paid AI.

**Done looks like:** a week planned in under 10 minutes, nobody buying the same thing twice, and the list
working in a store with bad signal.

## How a week works

```mermaid
flowchart LR
  plan["Plan the week<br/>set meals fill in first"] --> list["List builds itself<br/>plan + staples + extras"]
  list --> shop["Shop<br/>one live list, works offline"]
  shop --> cook["Cook<br/>the night's cook makes it"]
  cook --> pantry["Pantry and ratings<br/>bought items flip to Have"]
  pantry --> ideas["Ideas collect all week<br/>extras, links, Low and Out"]
  ideas --> plan
```

## Features by phase

| Area | Feature | What it does | Phase |
| --- | --- | --- | --- |
| Recipes | Recipe box | Ingredients, steps, servings, tags, difficulty, a photo, and where it came from | v1 |
| Recipes | Import from a link | Paste a recipe URL; it fills in the recipe, you check it and save | v1 |
| Recipes | Add by hand or paste text | For family recipes and anything without a link | v1 |
| Recipes | Ratings and memory | Thumbs up or down, notes, times made and last made; feeds "make again" | v1 |
| Recipes | Scale servings | Most recipes serve 4 and we feed 6 to 8, so recipe and list amounts scale up | v1 |
| Plan | Weekly dinner plan | Seven dinner slots; each gets a recipe, leftovers, or eat out | v1 |
| Plan | Set meals | Recurring slots like Taco Tuesday that fill themselves from a small rotation | v1 |
| Plan | Cook per night | Each dinner has a cook; a "my nights" view shows yours | v1 |
| Plan | Try-it nights | A teen cooks a beginner-friendly recipe with a main cook as backup | v1 |
| Plan | Suggest a week (free) | Fills a week by plain rules: set meals, favorites we haven't had lately, what's on hand | v1 |
| List | Auto-built list | Plan ingredients merged and deduped (2 onions + 1 onion = 3 onions) | v1 |
| List | Staples and extras | Staples come back weekly unless unchecked; extras are one-offs anyone can add | v1 |
| List | Store and aisle groups | Split by store (Safeway, Costco, Walmart Neighborhood Market) and sorted by aisle | v1 |
| List | Live shared check-off | Every phone shows the same list in real time; still works with no signal | v1 |
| Pantry | Have / Low / Out | Rough status per item; checking something off at the store flips it to Have | v1 |
| AI | Copy-paste AI helper | Builds a prompt to paste into Claude; the pasted-back answer becomes an AI draft | v1 |
| Plan | Reuse a week | Copy last week or any saved week as a starting point | v2 |
| Plan | Lunches and breakfasts | More slots per day, off by default | v2 |
| Pantry | Cooked means used | Marking a meal cooked moves its main ingredients toward Low | v2 |
| Pantry | What can we make? | Ranks saved recipes by how much of each is already in the house | v2 |
| AI | Swaps and use-it-up | "No sour cream, what instead?" and "use up the spinach", as copy-paste prompts | v2 |
| Recipes | Free recipe ideas | Browse TheMealDB's free recipe database; save picks like any recipe | v2 |
| Monthly | Monthly look-back | Most cooked, never cooked, and bulk items due for a restock | v2 |
| Monthly | Grocery spend | Receipt totals against a monthly target | Later |
| Pantry | Receipt and barcode scan | A receipt photo or a barcode restocks the pantry | Later |
| List | Store hookups | Check Safeway, Costco and Walmart for APIs that could take our list | Later |
| Family | Dinner votes | Everyone votes on next week's dinner options | Later |

## Screens

Five tabs along the bottom, "This Week" as home, Settings behind a gear icon.

| Screen | What's on it | Main actions |
| --- | --- | --- |
| This Week | Tonight's dinner and who's cooking, the 7-day plan | Swap a meal, mark cooked, suggest a week, set headcount |
| List | This week's list by store, then aisle; staples and extras; who added what | Check off, add an extra, "have it already", shop mode |
| Recipes | Recipe box with search and tags; "make again" and "new" filters; AI drafts marked | Import a link, add by hand, rate, add to the plan |
| Pantry | Staples and common items as Have / Low / Out | Tap to cycle; Low or Out goes onto the list |
| Ask | Copy-paste helper: plan my week, new recipe, use up X, easy try-it recipe | Copy the prompt, paste the answer back |
| Settings | Members, stores and aisle order, staples, set meals, likes and dislikes | Edit |

## Architecture

```mermaid
flowchart LR
  phones["Family phones<br/>PWA, cached for bad signal"]
  subgraph vercel["Vercel"]
    app["React app"]
    api["API functions<br/>import-recipe, keep-alive"]
  end
  supa[("Supabase<br/>Postgres + RLS, Auth, Realtime")]
  sites["Recipe sites<br/>JSON-LD"]
  gh["GitHub<br/>main deploys"]
  phones --> app
  phones --> api
  phones --> supa
  api --> sites
  api --> supa
  gh --> vercel
```

Phones read and write straight to Supabase, with row-level security deciding what each person sees.
Vercel only steps in for jobs that need a server: fetching recipe pages, and a daily keep-alive ping
(Supabase pauses free projects after a week of low activity).

Why this setup: the same stack already runs a family app, it's free, a PWA works on every phone with no
app store and can cache itself for stores with no signal, and the list has to work when nobody's home PC is on.

## Data model

The `items` table is the core. Every recipe ingredient, list line and pantry row points at one shared item,
so "onion" from three recipes merges into one list line and flips one pantry chip.

| Table | What it holds | Key columns |
| --- | --- | --- |
| `households` | The family and its default headcount | name, default_headcount |
| `members` | Who can sign in and what they can do | user_id, display_name, login_slug, color, role (admin / cook / helper), tries_cooking |
| `items` | Every grocery thing we buy, named once | name, aliases, default_unit, category_id, usual_store_id, is_staple |
| `recipes` | The recipe box | title, source (url / manual / ai), source_url, servings, steps (json), tags, difficulty, image_url, status (draft / active / retired) |
| `recipe_ingredients` | One line per ingredient | recipe_id, item_id, qty, unit, raw_text, optional |
| `ratings` | Who thought what, and when we made it | recipe_id, member_id, score, note, cooked_on |
| `set_meals` | Recurring slots like Taco Tuesday | weekday, label, recipe pool |
| `plan_entries` | The weekly plan, one row per meal | week_start, date, slot, recipe_id or kind (leftovers / eat out), cook_id, try_it, backup_cook_id, headcount, cooked_at |
| `list_items` | The live shopping list | week_start, item_id, qty, unit, store_id, source (recipe / staple / extra / low), added_by, checked_by, checked_at |
| `stores`, `categories`, `store_aisles` | Where we shop, grocery categories, and each store's walking order | name, sort_order |
| `pantry` | Rough stock per item | item_id, status (have / low / out), updated_by, updated_at |
| `preferences` | Likes and dislikes the planner reads | member_id, likes, dislikes, notes |
| `ai_drafts` | Answers pasted back from Claude, waiting for someone to accept them | kind (plan / recipe), pasted_answer, status |

Every table also has `household_id`, and RLS checks it on every row.

## Recipe import

Most recipe sites embed the recipe as schema.org `Recipe` JSON-LD, so import means reading that block.

1. Paste a link (later: share it from the phone's share sheet).
2. `/api/import-recipe` fetches the page on the server; browsers can't fetch other sites directly.
3. Read the JSON-LD: name, ingredients, steps, yield, times, image. Handle `@graph`, step sections, `PT20M` times.
4. No structured data: try microdata, then offer paste-the-text or a copy-paste prompt that turns the page into our recipe shape.
5. Split each ingredient line into quantity, unit and item, and match the item by name or alias. A new item asks once which store section it belongs in.
6. A review screen, then save. The source link and each line's raw text stay with the recipe.

## The free AI helper

v1 spends $0 on AI.

1. **Recipe memory:** times made, last made and the family's score give "make again" and "haven't had in a while" lists.
2. **Suggest a week by rules:** set meals first, then favorites not made in 3+ weeks, skip the last 2 weeks,
   favor recipes that are mostly on hand, share nights across the cooks, add a try-it night. Any night re-rolls.
3. **Copy-paste helper:** the app fills a template from `prompts/ai/` with likes, dislikes, pantry, recent dinners,
   headcount and the JSON shape it expects. Copy to Claude, paste the answer back, the app checks it (zod) and
   saves it as an AI draft.
4. **Leftover nights:** recipes marked "makes leftovers" put a leftovers night after them.

If we ever pay for AI, a Claude API or local Ollama engine plugs into the same `aiProvider` interface.

## Hard problems

| Problem | Plan |
| --- | --- |
| Merging ingredients ("2 cups chopped onion" vs "1 onion, diced") | Match on `items` plus aliases. Same unit: add. Units that don't convert: one line showing both. No conversion tables in v1 |
| Feeding 6 to 8 from recipes written for 4 | Scale each night to its headcount before building the list; round up to whole packages |
| Pantry going stale | Only Have / Low / Out; check-offs update it; weekly planning starts with a 30-second staples check |
| No signal in the store | PWA caches the app and this week's list; check-offs queue and sync later |
| Two people shopping at once | Supabase realtime; each item shows who checked it; last tap wins |
| Free database pauses | Weekly use keeps it awake; a daily keep-alive ping covers gaps |
| Copy-paste friction | One-tap copy, a big paste box, clear errors when an answer doesn't fit |
| Recipe sites change or block | JSON-LD first, then paste-the-text or a copy-paste prompt |

## Core logic pieces

Small pure functions with their own tests. The agents build them and I check them.

- `src/lib/ingredientLine.ts`: the ingredient line parser ("1 1/2 cups", "1 (14 oz) can")
- `src/lib/jsonld.ts`: the JSON-LD recipe reader
- `src/lib/mergeList.ts`: list merging
- `src/lib/canMake.ts`: "what can we make" scoring (v2)

## Build plan

Each step is one prompt file in `prompts/`, sized for an evening or two.

1. **Setup:** app shell, PWA, Supabase project, PIN sign-in, households and members with RLS, deploy.
2. **Items and stores:** seed common items, three stores and their aisle order, settings screens.
3. **Recipe box:** add, edit, tags, difficulty, ratings, scaling; the ingredient line parser.
4. **Import from a link:** the import function, the JSON-LD reader, review screen, paste fallback.
5. **Weekly plan:** slots with headcount and cook, set meals, leftovers and eat out, try-it nights.
6. **Shopping list:** built from the scaled plan plus staples and extras, merged, grouped, live.
7. **Offline and pantry:** cached list, queued check-offs, Have / Low / Out.
8. **Free helpers:** recipe memory, rule-based suggestions, copy-paste prompts and drafts.
9. **Launch:** everyone's phone, two real weeks, a fix list. No v2 work before that.

## Decisions

| Decision | Choice |
| --- | --- |
| Name | Pantry Express |
| Database | New free Supabase project |
| AI | No paid AI for now: rule-based suggestions plus a copy-paste helper |
| Recipe import | Paste a link (free JSON-LD import) or paste the text |
| Repo | Public |
| Sign-in | Pick your name, type a PIN |
| Stores | Safeway, Costco, Walmart Neighborhood Market |
| Dinner headcount | 6 to 8; 8 by default, set per night |

Still open: check whether Safeway, Costco or Walmart have developer APIs that could take our list.
