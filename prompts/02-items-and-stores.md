# Step 02: Items and stores

Read `AGENTS.md`, `docs/PLAN.md` (Data model) and `docs/STATUS.md`. Branch: `step-02-items`.

Goal: the app knows what we buy and where it lives in each store, so later steps can sort a list by aisle.

## Database

New migration. Every table gets `household_id` and RLS like step 01 (members read; cooks and admins write).

- `categories`: name, sort_order. Seed per household: Produce, Meat and seafood, Dairy and eggs, Bakery,
  Deli, Frozen, Pantry, Canned goods, Spices and baking, Snacks, Drinks, Household, Personal care, Other.
- `stores`: name, sort_order. Seed: Safeway, Costco, Walmart Neighborhood Market.
- `store_aisles`: store_id, category_id, sort_order. The walking order of categories in that store.
  Seed a sensible default (produce first, frozen and dairy near the end); we fix it in the app.
- `items`: name (unique per household, case-insensitive), aliases `text[]`, default_unit, category_id,
  usual_store_id (nullable: "anywhere"), is_staple boolean.

## Seed data

`supabase/seed/items.json`: about 150 common grocery items with category, default unit, a few aliases
("scallion" / "green onion"), and staples flagged (milk, eggs, bread, butter, and so on). Generic data only.
`scripts/seed-items.mjs` loads it into the household, skipping items that already exist.

## Screens (in Settings)

- **Stores:** list of stores; tap one to reorder its aisles with up and down buttons (no drag and drop yet).
- **Items:** search, add, edit name, aliases, category, usual store and staple flag. Duplicate names get a
  friendly error that links to the existing item.

## Code

- `src/lib/data/items.ts` and `src/lib/data/stores.ts`: typed helpers for everything above.
- `src/lib/findItem.ts`: match a typed name to an item by name or alias, case- and plural-insensitive
  ("onions" finds "onion"). Tests for it.

## Done when

Build and tests pass; at 390 px you can reorder Costco's aisles and add an item with a category and store;
the seed script is idempotent; STATUS and CHANGELOG updated; commits suggested.
