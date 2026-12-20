// Builds the app with made-up env values (never .env.local), serves it with vite preview,
// and saves PNGs of the key screens into shots/ for design and UI review.
// Supabase is mocked at the network level with made-up members only, never real names.
import { mkdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { build, createServer, preview } from 'vite'
import seed from '../supabase/seed/items.json' with { type: 'json' }

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const shotsDir = path.join(root, 'shots')

const FAKE_SUPABASE_URL = 'https://fake.supabase.local'

// set before vite reads env so these win over anything in .env.local
process.env.VITE_SUPABASE_URL = FAKE_SUPABASE_URL
process.env.VITE_SUPABASE_ANON_KEY = 'fake-anon-key'
process.env.VITE_LOGIN_EMAIL = 'you@example.test'
process.env.VITE_PIN_SUFFIX = 'test-suffix'

const ROSTER = [
  { id: 'member-sam', display_name: 'Sam', login_slug: 'sam', color: '#1E6B47', sort_order: 0 },
  { id: 'member-riley', display_name: 'Riley', login_slug: 'riley', color: '#3A72C4', sort_order: 1 },
]

const AUTH_USER = {
  id: 'auth-sam',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'you+sam@example.test',
  email_confirmed_at: '2026-01-01T00:00:00Z',
  phone: '',
  last_sign_in_at: '2026-01-01T00:00:00Z',
  app_metadata: { provider: 'email', providers: ['email'] },
  user_metadata: {},
  identities: [],
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
}

const MEMBER_ROW = {
  id: 'member-sam',
  household_id: 'house-1',
  display_name: 'Sam',
  role: 'admin',
  color: '#1E6B47',
}

// the household roster This Week and Settings -> Members read; sign-in only ever uses ROSTER
// above (Jamie, a teen with try-it nights, never needs to appear there). Sam's an admin so the
// screenshots also cover Settings -> Members, which only admins see.
const MEMBERS = [
  { id: 'member-sam', display_name: 'Sam', color: '#1E6B47', role: 'admin', tries_cooking: false },
  { id: 'member-riley', display_name: 'Riley', color: '#3A72C4', role: 'cook', tries_cooking: false },
  { id: 'member-jamie', display_name: 'Jamie', color: '#B85C1A', role: 'helper', tries_cooking: true },
]

const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 360, height: 640 },
]

// Same date-key rules as src/lib/week.ts, kept separate since this script runs against the
// built app, not the source -- thisWeekday(2) is this week's real Tuesday, so the List
// fixtures below line up with the Taco Tuesday set meal the This Week steps already use.
function toDateKey(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}
function thisWeekday(weekday) {
  const date = new Date()
  date.setDate(date.getDate() - date.getDay() + weekday)
  return toDateKey(date)
}

const RECIPE = {
  id: 'recipe-1',
  household_id: 'house-1',
  title: 'Weeknight Tacos',
  source: 'manual',
  source_url: null,
  servings: 4,
  steps: ['Brown the beef', 'Warm the tortillas', 'Build your tacos'],
  tags: ['mexican', 'quick'],
  difficulty: 'easy',
  makes_leftovers: true,
  image_url: null,
  notes: 'Riley likes extra lime.',
  status: 'active',
  created_by: 'member-sam',
}

async function mockSupabase(page, { pinSucceeds }) {
  let members = MEMBERS.map((m) => ({ ...m }))
  let setMeals = [{ id: 'set-meal-1', weekday: 2, label: 'Taco Tuesday', recipe_ids: ['recipe-1'], active: true }]
  let planEntries = []
  let recipes = [RECIPE]
  let recipeIngredients = [
    // "Ground beef" and "Flour tortillas" are real seed items (ids are their index in items.json as
    // a string), so these show the scaled-amount path; the cheese line shows the raw-text-only path
    // a pasted, unmatched line takes until Jake's ingredientLine parser lands.
    { id: 'ri-1', recipe_id: 'recipe-1', sort_order: 0, raw_text: '1 lb ground beef', qty: 1, unit: 'lb', item_id: '43', note: null, optional: false },
    { id: 'ri-2', recipe_id: 'recipe-1', sort_order: 1, raw_text: '8 flour tortillas', qty: 8, unit: null, item_id: '70', note: null, optional: false },
    { id: 'ri-3', recipe_id: 'recipe-1', sort_order: 2, raw_text: '1 cup shredded cheese', qty: null, unit: null, item_id: null, note: null, optional: true },
  ]
  let ratings = []
  // already looks like a built list, so 05-list has something worth reviewing: two lines
  // from Weeknight Tacos (ids 43 and 70 in items.json), needed for this week's Taco Tuesday,
  // plus Milk, a real seed staple with no night of its own.
  const tacoTuesday = thisWeekday(2)
  let listItems = [
    { id: 'li-1', item_id: '43', text: 'Ground beef', qty: 2, unit: 'lb', store_id: null, source: 'recipe', from_recipe_ids: ['recipe-1'], have_it: false, added_by: 'member-sam', checked_by: null, checked_at: null, needed_on: tacoTuesday, by_date: [{ date: tacoTuesday, qty: 2, unit: 'lb' }] },
    { id: 'li-2', item_id: '70', text: 'Flour tortillas', qty: 16, unit: null, store_id: null, source: 'recipe', from_recipe_ids: ['recipe-1'], have_it: false, added_by: 'member-sam', checked_by: null, checked_at: null, needed_on: tacoTuesday, by_date: [{ date: tacoTuesday, qty: 16, unit: null }] },
    { id: 'li-3', item_id: '52', text: 'Milk', qty: null, unit: 'gallon', store_id: null, source: 'staple', from_recipe_ids: [], have_it: false, added_by: null, checked_by: null, checked_at: null, needed_on: null, by_date: [] },
  ]
  // nothing tracked yet, so Pantry opens showing every staple as Have (no row) until a chip is tapped
  let pantryRows = []
  // step 08: nobody's rated or cooked anything in these fixtures yet, so recipe_stats starts
  // empty and Recipes' "Haven't had in a while" filter has nothing to show either way
  let preferences = []
  let aiDrafts = []
  // the hidden card (step 07b): fixture-only, fake spot (Milk, a fixture item, is never a hint
  // about where the real one lives) so the find/claim/mark-used flow can be screenshotted
  const FAKE_CARD_TARGET = { kind: 'pantry_item', id: '52' }
  let cardState = null
  const stores = ['Safeway', 'Costco', 'Walmart Neighborhood Market'].map((name) => ({ id: name, name }))
  const categories = [
    { id: 'Produce', name: 'Produce', color: '#2E7D4A' },
    { id: 'Meat and seafood', name: 'Meat and seafood', color: '#C2412D' },
    { id: 'Dairy and eggs', name: 'Dairy and eggs', color: '#3A72C4' },
    { id: 'Bakery', name: 'Bakery', color: '#9A5F12' },
    { id: 'Deli', name: 'Deli', color: '#B3366F' },
    { id: 'Frozen', name: 'Frozen', color: '#2C7F8F' },
    { id: 'Pantry', name: 'Pantry', color: '#8A6F4E' },
    { id: 'Canned goods', name: 'Canned goods', color: '#B9E769' },
    { id: 'Spices and baking', name: 'Spices and baking', color: '#F4C552' },
    { id: 'Snacks', name: 'Snacks', color: '#F7A8C4' },
    { id: 'Drinks', name: 'Drinks', color: '#8EC9F2' },
    { id: 'Household', name: 'Household', color: '#7A4FB0' },
    { id: 'Personal care', name: 'Personal care', color: '#C3B1FA' },
    { id: 'Other', name: 'Other', color: '#5E6862' },
  ]
  const aisles = [1, 4, 5, 2, 7, 8, 9, 10, 11, 12, 13, 3, 6, 14].map((n, i) => ({
    category_id: categories[n - 1].id,
    sort_order: i + 1,
  }))
  const items = seed.map((row, i) => ({
    ...row,
    id: String(i),
    category_id: row.category,
    // Safeway for the three items the list screenshots use, so they group under a real
    // store (with a Shop button) instead of Anywhere; everything else stays unset.
    usual_store_id: [43, 70, 52].includes(i) ? 'Safeway' : null,
  }))
  await page.route(`${FAKE_SUPABASE_URL}/**`, (route) => {
    const url = route.request().url()
    const { pathname, searchParams } = new URL(url)
    if (url.includes('/rest/v1/rpc/sign_in_roster')) {
      return route.fulfill({ json: ROSTER })
    }
    if (url.includes('/auth/v1/token')) {
      if (pinSucceeds) {
        return route.fulfill({
          json: {
            access_token: 'fake-access-token',
            token_type: 'bearer',
            expires_in: 3600,
            refresh_token: 'fake-refresh-token',
            user: AUTH_USER,
          },
        })
      }
      return route.fulfill({
        status: 400,
        json: { error: 'invalid_grant', error_description: 'Invalid login credentials' },
      })
    }
    if (pathname.endsWith('/members')) {
      // me.tsx looks up its own row by user_id; This Week and Settings -> Members list everyone
      if (searchParams.has('user_id')) return route.fulfill({ json: MEMBER_ROW })
      if (route.request().method() === 'PATCH') {
        const id = searchParams.get('id')?.slice(3)
        const member = members.find((m) => m.id === id)
        Object.assign(member, route.request().postDataJSON())
        return route.fulfill({ json: member })
      }
      return route.fulfill({ json: members })
    }
    if (pathname.endsWith('/stores')) return route.fulfill({ json: stores })
    if (pathname.endsWith('/categories')) return route.fulfill({ json: categories })
    if (pathname.endsWith('/store_aisles')) return route.fulfill({ json: aisles })
    if (pathname.endsWith('/swap_aisles')) {
      const { first_position: n, shop } = route.request().postDataJSON()
      if (shop !== 'Costco') throw new Error('Wrong store')
      const first = aisles[n - 1].category_id
      aisles[n - 1].category_id = aisles[n].category_id
      aisles[n].category_id = first
      return route.fulfill({ status: 204 })
    }
    if (pathname.endsWith('/households')) {
      return route.fulfill({ json: { default_headcount: 8 } })
    }
    if (pathname.endsWith('/recipes')) {
      const idParam = searchParams.get('id')
      if (idParam?.startsWith('eq.')) {
        return route.fulfill({ json: recipes.find((r) => r.id === idParam.slice(3)) })
      }
      let rows = recipes
      if (idParam?.startsWith('in.')) {
        const ids = idParam.slice(4, -1).split(',')
        rows = rows.filter((r) => ids.includes(r.id))
      }
      const statusParam = searchParams.get('status')
      if (statusParam?.startsWith('eq.')) rows = rows.filter((r) => r.status === statusParam.slice(3))
      if (statusParam?.startsWith('in.')) {
        const statuses = statusParam.slice(4, -1).split(',')
        rows = rows.filter((r) => statuses.includes(r.status))
      }
      return route.fulfill({ json: rows })
    }
    if (pathname.endsWith('/recipe_ingredients')) {
      const recipeId = searchParams.get('recipe_id')?.slice(3)
      return route.fulfill({ json: recipeId ? recipeIngredients.filter((i) => i.recipe_id === recipeId) : recipeIngredients })
    }
    // save_recipe() saves the recipe and replaces its whole ingredient list in one RPC call
    if (pathname.endsWith('/rpc/save_recipe_with_items')) {
      const body = route.request().postDataJSON()
      for (const line of body.p_lines) {
        if (!line.new_item) continue
        let item = items.find((i) => i.name === line.new_item.name)
        if (!item) {
          item = { ...line.new_item, id: String(items.length), aliases: [], default_unit: line.unit ?? 'each' }
          items.push(item)
        }
        line.item_id = item.id
      }
      let recipe = body.p_id ? recipes.find((r) => r.id === body.p_id) : null
      if (body.p_id && !recipe) return route.fulfill({ status: 404, json: { message: 'Recipe not found.' } })
      const fields = {
        title: body.p_title,
        servings: body.p_servings,
        difficulty: body.p_difficulty,
        makes_leftovers: body.p_makes_leftovers,
        tags: body.p_tags,
        steps: body.p_steps,
        notes: body.p_notes,
      }
      if (recipe) {
        Object.assign(recipe, fields)
      } else {
        recipe = {
          id: 'recipe-' + (recipes.length + 1),
          household_id: 'house-1',
          source: body.p_source_url ? 'url' : 'manual',
          source_url: body.p_source_url ?? null,
          image_url: body.p_image_url ?? null,
          total_minutes: body.p_total_minutes ?? null,
          status: 'active',
          created_by: 'member-sam',
          ...fields,
        }
        recipes.push(recipe)
      }
      recipeIngredients = recipeIngredients.filter((i) => i.recipe_id !== recipe.id)
      const lines = (body.p_lines ?? []).map((line, i) => ({
        id: 'ri-' + (recipeIngredients.length + i + 1),
        recipe_id: recipe.id,
        sort_order: i,
        ...line,
      }))
      recipeIngredients.push(...lines)
      return route.fulfill({ json: recipe })
    }
    if (pathname.endsWith('/ratings')) {
      const method = route.request().method()
      const recipeId = searchParams.get('recipe_id')?.slice(3)
      if (method === 'GET') {
        return route.fulfill({ json: recipeId ? ratings.filter((r) => r.recipe_id === recipeId) : ratings })
      }
      if (method === 'POST') {
        const fields = route.request().postDataJSON()
        ratings = ratings.filter(
          (r) => !(r.recipe_id === fields.recipe_id && r.member_id === fields.member_id && r.cooked_on === fields.cooked_on),
        )
        const rating = { id: 'rating-' + (ratings.length + 1), ...fields }
        ratings.push(rating)
        return route.fulfill({ json: rating })
      }
    }
    if (pathname.endsWith('/items')) {
      const existing = (name) => items.find((i) => i.name.toLowerCase() === name.toLowerCase())
      if (route.request().method() === 'GET') {
        const key = searchParams.get('name_key')
        return route.fulfill({ json: key ? existing(key.slice(3)) : items })
      }
      const fields = route.request().postDataJSON()
      const id = searchParams.get('id')?.slice(3)
      const conflict = existing(fields.name)
      if (conflict && conflict.id !== id) return route.fulfill({ status: 409, json: { code: '23505' } })
      const item = { ...fields, id: id ?? String(items.length) }
      items[Number(item.id)] = item
      return route.fulfill({ json: item })
    }
    if (pathname.endsWith('/set_meals')) {
      const method = route.request().method()
      if (method === 'GET') return route.fulfill({ json: setMeals })
      const id = searchParams.get('id')?.slice(3)
      if (method === 'PATCH') {
        const meal = setMeals.find((m) => m.id === id)
        Object.assign(meal, route.request().postDataJSON())
        return route.fulfill({ json: meal })
      }
      const meal = { id: 'set-meal-' + (setMeals.length + 1), ...route.request().postDataJSON() }
      setMeals.push(meal)
      return route.fulfill({ json: meal })
    }
    if (pathname.endsWith('/plan_entries')) {
      const method = route.request().method()
      if (method === 'GET') {
        let rows = planEntries
        const recipeFilter = searchParams.get('recipe_id')
        if (recipeFilter?.startsWith('in.')) {
          const ids = recipeFilter.slice(4, -1).split(',')
          rows = rows.filter((r) => ids.includes(r.recipe_id))
        }
        const kindFilter = searchParams.get('kind')
        if (kindFilter?.startsWith('eq.')) rows = rows.filter((r) => r.kind === kindFilter.slice(3))
        const dateFilter = searchParams.get('date')
        if (dateFilter?.startsWith('lt.')) rows = rows.filter((r) => r.date < dateFilter.slice(3))
        if (searchParams.get('cooked_at') === 'not.is.null') rows = rows.filter((r) => r.cooked_at != null)
        const weekFilter = searchParams.get('week_start')
        if (weekFilter?.startsWith('eq.')) rows = rows.filter((r) => r.week_start === weekFilter.slice(3))
        return route.fulfill({ json: rows })
      }
      if (method === 'PATCH') {
        const id = searchParams.get('id')?.slice(3)
        const entry = planEntries.find((e) => e.id === id)
        Object.assign(entry, route.request().postDataJSON())
        return route.fulfill({ json: entry })
      }
      // the ensureWeek() upsert: insert the rows that don't already exist (household, date, slot)
      const incoming = route.request().postDataJSON()
      for (const row of incoming) {
        if (planEntries.some((e) => e.household_id === row.household_id && e.date === row.date)) continue
        planEntries.push({
          id: 'entry-' + (planEntries.length + 1),
          slot: 'dinner',
          kind: null,
          recipe_id: null,
          cook_id: null,
          try_it: false,
          backup_cook_id: null,
          cooked_at: null,
          headcount: 8,
          ...row,
        })
      }
      return route.fulfill({ status: 201, json: [] })
    }
    if (pathname.endsWith('/rpc/ensure_staples')) {
      return route.fulfill({ json: listItems.filter((l) => l.source === 'staple') })
    }
    if (pathname.endsWith('/rpc/rebuild_recipe_list')) {
      const { p_lines: lines } = route.request().postDataJSON()
      listItems = listItems.filter((l) => l.source !== 'recipe')
      // mirrors rebuild_recipe_list() in the migration: needed_on is the earliest date in
      // by_date, not something the client sends.
      const built = lines.map((line, i) => ({
        id: 'li-built-' + (i + 1),
        store_id: null,
        have_it: false,
        added_by: null,
        checked_by: null,
        checked_at: null,
        ...line,
        needed_on: line.by_date?.length ? [...line.by_date].map((d) => d.date).sort()[0] : null,
        source: 'recipe',
      }))
      listItems.push(...built)
      return route.fulfill({ json: built })
    }
    if (pathname.endsWith('/pantry')) {
      return route.fulfill({ json: pantryRows })
    }
    if (pathname.endsWith('/rpc/set_pantry_status')) {
      const { p_item_id: itemId, p_status: status } = route.request().postDataJSON()
      let row = pantryRows.find((p) => p.item_id === itemId)
      if (row) {
        Object.assign(row, { status, updated_by: 'member-sam', updated_at: new Date().toISOString() })
      } else {
        row = { id: 'pantry-' + (pantryRows.length + 1), item_id: itemId, status, updated_by: 'member-sam', updated_at: new Date().toISOString() }
        pantryRows.push(row)
      }
      return route.fulfill({ json: row })
    }
    if (pathname.endsWith('/rpc/add_low_to_list')) {
      const lowIds = pantryRows.filter((p) => p.status === 'low' || p.status === 'out').map((p) => p.item_id)
      const built = lowIds
        .filter((id) => !listItems.some((l) => l.item_id === id && l.source === 'low'))
        .map((id, i) => {
          const item = items.find((it) => it.id === id)
          return {
            id: 'li-low-' + (i + 1),
            item_id: id,
            text: item?.name ?? 'Item',
            qty: null,
            unit: item?.default_unit ?? null,
            store_id: null,
            source: 'low',
            from_recipe_ids: [],
            have_it: false,
            added_by: null,
            checked_by: null,
            checked_at: null,
          }
        })
      listItems.push(...built)
      return route.fulfill({ json: built })
    }
    // the hidden card (step 07b): the fake target above is the only spot peek() ever says yes
    // to here, so the find/claim/mark-used flow can be screenshotted without a real spot.
    if (pathname.endsWith('/rpc/peek')) {
      const { p_kind, p_id } = route.request().postDataJSON()
      if (p_kind !== FAKE_CARD_TARGET.kind || p_id !== FAKE_CARD_TARGET.id) return route.fulfill({ json: 'nothing' })
      if (!cardState) {
        cardState = { found_by: 'member-sam', found_at: new Date().toISOString(), used_at: null, used_by: null }
        return route.fulfill({ json: 'found' })
      }
      return route.fulfill({ json: cardState.found_by === 'member-sam' ? 'yours' : 'nothing' })
    }
    if (pathname.endsWith('/rpc/my_card')) {
      return route.fulfill({ json: cardState ? [{ found_at: cardState.found_at, used_at: cardState.used_at }] : [] })
    }
    if (pathname.endsWith('/rpc/household_cards')) {
      return route.fulfill({ json: cardState ? [cardState] : [] })
    }
    if (pathname.endsWith('/rpc/mark_card_used')) {
      if (cardState && !cardState.used_at) {
        cardState = { ...cardState, used_at: new Date().toISOString(), used_by: cardState.found_by }
      }
      return route.fulfill({ json: cardState ? [cardState] : [] })
    }
    if (pathname.endsWith('/recipe_stats')) {
      return route.fulfill({ json: [] })
    }
    if (pathname.endsWith('/preferences')) {
      const method = route.request().method()
      if (method === 'GET') return route.fulfill({ json: preferences })
      const fields = route.request().postDataJSON()
      let pref = preferences.find((p) => p.member_id === fields.member_id)
      if (pref) Object.assign(pref, fields)
      else {
        pref = { id: 'pref-' + (preferences.length + 1), ...fields }
        preferences.push(pref)
      }
      return route.fulfill({ json: pref })
    }
    if (pathname.endsWith('/ai_drafts')) {
      const method = route.request().method()
      if (method === 'PATCH') {
        const id = searchParams.get('id')?.slice(3)
        const draft = aiDrafts.find((d) => d.id === id)
        Object.assign(draft, route.request().postDataJSON())
        return route.fulfill({ json: draft })
      }
      if (method === 'POST') {
        const draft = { id: 'draft-' + (aiDrafts.length + 1), status: 'new', created_by: 'member-sam', ...route.request().postDataJSON() }
        aiDrafts.push(draft)
        return route.fulfill({ json: draft })
      }
      return route.fulfill({ json: aiDrafts })
    }
    if (pathname.endsWith('/rpc/save_ai_recipe')) {
      const body = route.request().postDataJSON()
      const recipe = {
        id: 'recipe-' + (recipes.length + 1),
        household_id: 'house-1',
        source: 'ai',
        source_url: null,
        image_url: null,
        total_minutes: body.p_total_minutes ?? null,
        status: 'draft',
        created_by: 'member-sam',
        title: body.p_title,
        servings: body.p_servings,
        difficulty: body.p_difficulty,
        makes_leftovers: body.p_makes_leftovers,
        tags: body.p_tags,
        steps: body.p_steps,
        notes: body.p_notes,
      }
      recipes.push(recipe)
      const lines = (body.p_lines ?? []).map((line, i) => ({
        id: 'ri-ai-' + (recipeIngredients.length + i + 1),
        recipe_id: recipe.id,
        sort_order: i,
        ...line,
      }))
      recipeIngredients.push(...lines)
      return route.fulfill({ json: recipe })
    }
    if (pathname.endsWith('/list_items')) {
      const method = route.request().method()
      if (method === 'GET') return route.fulfill({ json: listItems })
      if (method === 'PATCH') {
        const id = searchParams.get('id')?.slice(3)
        const line = listItems.find((l) => l.id === id)
        Object.assign(line, route.request().postDataJSON())
        return route.fulfill({ json: line })
      }
      if (method === 'DELETE') {
        const id = searchParams.get('id')?.slice(3)
        listItems = listItems.filter((l) => l.id !== id)
        return route.fulfill({ status: 204 })
      }
      const line = {
        id: 'li-' + (listItems.length + 1),
        store_id: null,
        have_it: false,
        added_by: 'member-sam',
        checked_by: null,
        checked_at: null,
        ...route.request().postDataJSON(),
      }
      listItems.push(line)
      return route.fulfill({ json: line })
    }
    return route.fulfill({ json: {} })
  })
}

async function typePin(page, digits) {
  for (const digit of digits) {
    await page.getByRole('button', { name: digit, exact: true }).click()
  }
}

async function shoot(page, name, viewport) {
  if (Number(name.slice(0, 2)) >= 10) {
    const fits = await page.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth &&
        document.elementFromPoint(innerWidth / 2, innerHeight - 38)?.closest('nav') !== null &&
        [
          ...document.querySelectorAll(
            'main button, main a, main input:not([type=checkbox]), main select, main label:has(input[type=checkbox])',
          ),
        ].every((el) => el.offsetWidth >= 44 && el.offsetHeight >= 44),
    )
    if (!fits) throw new Error('Check layout and tap targets on ' + name)
  }
  await page.screenshot({
    path: path.join(shotsDir, `${name}-${viewport.width}x${viewport.height}.png`),
  })
}

async function shootSignInFlow(browser, base, viewport) {
  const context = await browser.newContext({ viewport })
  const page = await context.newPage()
  await mockSupabase(page, { pinSucceeds: false })

  await page.goto(`${base}signin`)
  await page.getByRole('heading', { name: "Who's here?" }).waitFor()
  await shoot(page, '01-signin', viewport)

  await page.getByRole('button', { name: 'Sam' }).click()
  await page.getByRole('heading', { name: 'Hi, Sam' }).waitFor()
  await shoot(page, '02-signin-pin', viewport)

  await typePin(page, ['1', '2', '3', '4'])
  await page.getByRole('button', { name: "Let's eat" }).click()
  await page.getByText("didn't work").waitFor()
  await shoot(page, '03-signin-wrong-pin', viewport)

  await context.close()
}

async function shootSignedInScreens(browser, base, viewport) {
  const context = await browser.newContext({ viewport })
  const page = await context.newPage()
  await mockSupabase(page, { pinSucceeds: true })

  await page.goto(`${base}signin`)
  await page.getByRole('button', { name: 'Sam' }).click()
  await typePin(page, ['1', '2', '3', '4'])
  await page.getByRole('button', { name: "Let's eat" }).click()
  await page.waitForURL('**/week')
  // the how-it-works sheet shows once per person per device, before anything else
  await page.getByRole('heading', { name: 'Welcome, Sam' }).waitFor()
  await shoot(page, '03a-how-it-works', viewport)
  await page.getByRole('button', { name: 'Got it' }).click()
  await page.getByText('Week of').waitFor()
  await shoot(page, '04-week', viewport)

  // Sunday starts blank; plan it by hand: pick a recipe, a cook, and bump the headcount
  const sunday = page.locator('li').filter({ hasText: 'Sun' })
  await sunday.getByText('Sun', { exact: true }).click()
  await page.getByRole('button', { name: 'Recipe', exact: true }).click()
  // the day sheet's own selects, in the order they render: Recipe, then Cook (then Backup
  // cook once try-it is on) -- getByLabel can't tell "Cook" from "Backup cook" apart here
  await page.locator('select').nth(0).selectOption({ label: 'Weeknight Tacos' })
  await page.locator('select').nth(1).selectOption({ label: 'Sam' })
  await page.getByRole('button', { name: 'More people' }).click()
  await shoot(page, '04a-week-day-sheet', viewport)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByText('Sam is cooking').first().waitFor()
  await shoot(page, '04b-week-day-saved', viewport)

  // marking it cooked, as the night's own cook, offers to turn tomorrow into leftovers
  // (Weeknight Tacos makes_leftovers) since Monday is still unplanned
  await sunday.getByText('Sun', { exact: true }).click()
  await sunday.getByRole('button', { name: 'Mark cooked' }).click()
  const offer = page.getByText('Turn tonight into a leftovers night?')
  await offer.waitFor()
  await offer.scrollIntoViewIfNeeded()
  await shoot(page, '04c-week-leftover-offer', viewport)
  await sunday.getByRole('button', { name: 'Cancel' }).click()
  await page.getByRole('button', { name: 'Yes', exact: true }).click()
  await page.getByText('Leftovers').first().waitFor()
  await shoot(page, '04d-week-leftover-accepted', viewport)

  // Tuesday already has Weeknight Tacos from the Taco Tuesday set meal; turn it into Jamie's
  // try-it night with Sam backing her up
  await page.getByText('Tue', { exact: true }).click()
  await page.getByText('Try-it night').click()
  await page.locator('select').nth(1).selectOption({ label: 'Jamie' })
  await page.locator('select').nth(2).selectOption({ label: 'Sam' })
  await shoot(page, '04e-week-tryit-sheet', viewport)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByText("Jamie's try-it night · Sam helps").waitFor()
  await shoot(page, '04f-week-tryit-saved', viewport)

  // My nights: Sam cooks Sunday and backs Jamie up Tuesday, so both still show
  await page.getByRole('button', { name: 'My nights', exact: true }).click()
  await page.getByText("Jamie's try-it night · Sam helps").waitFor()
  await shoot(page, '04g-week-my-nights', viewport)
  await page.getByRole('button', { name: 'My nights', exact: true }).click()

  // Suggest a week only fills nights still blank (Wed-Sat here); Weeknight Tacos is already
  // used this week, so with just the one fixture recipe there's nothing left to offer -- this
  // still proves the button and its errors render right at 390px.
  await page.getByRole('button', { name: 'Suggest a week', exact: true }).click()
  await page.waitForTimeout(300)
  await shoot(page, '04h-week-suggested', viewport)

  await page.getByRole('link', { name: 'List' }).click()
  await page.getByRole('heading', { name: 'List' }).waitFor()
  await page.getByText('Ground beef').waitFor()
  await shoot(page, '05-list', viewport)

  await page.getByRole('button', { name: 'Check Ground beef' }).click()
  await page.getByText('1 of 3 in the cart').waitFor()
  await shoot(page, '05a-list-checked', viewport)

  await page.getByRole('button', { name: 'Shop' }).click()
  await page.getByText('Flour tortillas').waitFor()
  await shoot(page, '05b-list-shopmode', viewport)
  await page.getByRole('button', { name: 'Done shopping' }).click()
  await page.getByRole('button', { name: 'Build list' }).waitFor()

  // Milk is a staple with no pantry row yet, so it reads as Have -- Build list asks about it
  // before actually rebuilding the recipe lines.
  await page.getByRole('button', { name: 'Build list' }).click()
  await page.getByText('Still have these?').waitFor()
  await shoot(page, '05c-list-weekly-check', viewport)
  await page.getByRole('button', { name: 'Looks good, build it' }).click()
  await page.getByText('Still have these?').waitFor({ state: 'hidden' })

  // list-by-date: Taco Tuesday is this week's only still-to-cook recipe night (Sunday's
  // already cooked, and Suggest a week left Wed-Sat blank), so there's one day chip besides
  // Whole week -- picking it narrows the rebuilt recipe lines down to just that night.
  const tuesday = new Date()
  tuesday.setDate(tuesday.getDate() - tuesday.getDay() + 2)
  await page.getByRole('button', { name: `Tue ${tuesday.getDate()}` }).click()
  await page.getByText(/for Tue/).first().waitFor()
  await shoot(page, '05d-list-byday', viewport)
  await page.getByRole('button', { name: 'Whole week' }).click()

  await page.getByRole('link', { name: 'Recipes' }).click()
  await page.getByRole('heading', { name: 'Recipes' }).waitFor()
  await shoot(page, '06-recipes', viewport)

  await page.getByRole('link', { name: 'Pantry' }).click()
  await page.getByRole('heading', { name: 'Pantry' }).waitFor()
  await page.getByText('Milk').waitFor()
  await shoot(page, '07-pantry', viewport)

  await page.getByRole('button', { name: 'Milk: Have. Tap to change.' }).click()
  await page.getByRole('button', { name: 'Milk: Low. Tap to change.' }).waitFor()
  await shoot(page, '07a-pantry-low', viewport)

  await page.getByRole('button', { name: 'Add Low and Out to the list' }).click()
  await page.getByText(/Added to this week/).waitFor()
  await shoot(page, '07b-pantry-added', viewport)

  // the hidden card (step 07b): a 2-second press on a tile is how it's found anywhere in the
  // app -- Milk here is the fixture's fake spot, never a hint about the real one
  const milkTile = page.getByRole('button', { name: 'Milk: Low. Tap to change.' })
  const milkBox = await milkTile.boundingBox()
  await page.mouse.move(milkBox.x + milkBox.width / 2, milkBox.y + milkBox.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(2100)
  await page.mouse.up()
  await page.getByText('Get out of dishes free').waitFor()
  await shoot(page, '07c-pantry-card-found', viewport)
  await page.getByRole('button', { name: 'Claim it' }).click()
  await page.getByText(/It's yours, Sam/).waitFor()
  await shoot(page, '07d-pantry-card-claimed', viewport)
  await page.getByRole('button', { name: 'Got it' }).click()

  await page.getByRole('link', { name: 'Ask' }).click()
  await page.getByRole('heading', { name: 'Ask' }).waitFor()
  await shoot(page, '08-ask', viewport)

  await page.getByRole('button', { name: 'New recipe idea' }).click()
  await page.getByLabel('What kind of dinner?').fill('Something with shrimp')
  await page.getByRole('textbox', { name: "Prompt to paste into Claude" }).waitFor()
  await shoot(page, '08a-ask-job', viewport)

  const shrimpAnswer = JSON.stringify({
    title: 'Shrimp Tacos',
    servings: 8,
    difficulty: 'easy',
    makes_leftovers: false,
    total_minutes: 30,
    tags: ['seafood'],
    ingredients: ['1 lb shrimp', '8 flour tortillas'],
    steps: ['Cook the shrimp.', 'Build the tacos.'],
    notes: null,
  })
  await page.getByLabel("Paste Claude's answer here").fill(shrimpAnswer)
  await page.getByRole('button', { name: 'Check answer' }).click()
  await page.getByRole('heading', { name: 'Check this over' }).waitFor()
  await shoot(page, '08b-ask-draft', viewport)

  await page.getByRole('button', { name: 'Accept' }).click()
  await page.getByText('Added to Recipes as a draft.').waitFor()
  await shoot(page, '08c-ask-accepted', viewport)

  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('heading', { name: 'Settings' }).waitFor()
  await shoot(page, '09-settings', viewport)

  // Change my PIN: current PIN re-checked against sign-in before the new one is saved
  await page.getByLabel('Current PIN').fill('123456')
  await page.getByLabel('New PIN', { exact: true }).fill('482913')
  await page.getByLabel('New PIN again').fill('482913')
  await shoot(page, '09-settings-change-pin', viewport)
  await page.getByRole('button', { name: 'Change PIN' }).click()
  await page.getByRole('button', { name: 'Changed' }).waitFor()
  await shoot(page, '09-settings-change-pin-saved', viewport)

  // the page title is an h1; the row we clicked also has an h2 with the same words, and a
  // client-side transition into a lazy-loaded route keeps showing the old page until its chunk
  // commits, so waiting on anything less specific than the h1 can resolve against the stale page
  await page.getByRole('link', { name: 'Set meals' }).click()
  await page.getByRole('heading', { level: 1, name: 'Set meals' }).waitFor()
  await page.getByText('Taco Tuesday').waitFor()
  await shoot(page, '09a-set-meals', viewport)
  await page.getByRole('link', { name: 'Settings' }).click()
  await page.getByRole('heading', { level: 1, name: 'Settings' }).waitFor()

  await page.getByRole('link', { name: 'Members' }).click()
  await page.getByRole('heading', { level: 1, name: 'Members' }).waitFor()
  await page.getByText('Jamie').waitFor()
  await shoot(page, '09b-members', viewport)
  await page.getByRole('link', { name: 'Settings' }).click()
  await page.getByRole('heading', { name: 'Settings' }).waitFor()

  // Sam already claimed the hidden card above (07c/07d) and is the household's admin, so
  // Settings shows both their own card and the admin's "Mark used"
  await page.getByRole('heading', { name: 'Cards', exact: true }).waitFor()
  await shoot(page, '09c-settings-card', viewport)
  await page.getByRole('button', { name: 'Mark used' }).click()
  await page.getByText(/USED/).first().waitFor()
  await shoot(page, '09d-settings-card-used', viewport)

  await page.getByRole('link', { name: /^Stores/ }).click()
  await page.getByText('Costco').waitFor()
  await shoot(page, '10-stores', viewport)
  await page.getByText('Costco').click()
  await page.getByRole('button', { name: 'Move Bakery up' }).click()
  await page.locator('ol li').first().getByText('Bakery').waitFor()
  await shoot(page, '11-costco', viewport)
  await page
    .getByRole('button', { name: 'Move Snacks up' })
    .evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await shoot(page, '11-costco-colors', viewport)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.getByRole('link', { name: 'Stores' }).click()
  await page.getByRole('link', { name: 'Settings' }).click()
  await page.getByRole('link', { name: /^Items/ }).click()
  await page.getByText('Apple', { exact: true }).waitFor()
  await shoot(page, '12-items', viewport)
  await page.getByRole('button', { name: 'Add item' }).click()
  await page.getByLabel('Name', { exact: true }).fill('Kiwi')
  await page.getByLabel('Category').selectOption('Produce')
  await page.getByLabel('Usual store').selectOption('Costco')
  await page.evaluate(() => window.scrollTo(0, 0))
  await shoot(page, '13-add-item', viewport)
  const save = page.getByRole('button', { name: 'Save item' })
  await save.click()
  await page.getByRole('button', { name: /Kiwi.*Costco/ }).click()
  await page.getByLabel('Name', { exact: true }).fill('APPLE')
  await save.click()
  await page.getByRole('button', { name: 'Open Apple' }).scrollIntoViewIfNeeded()
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await shoot(page, '14-duplicate', viewport)
  await page.getByRole('button', { name: 'Open Apple' }).click()
  await page.getByLabel(/Aliases/).fill('Fresh apple')
  await save.click()
  await page.getByLabel('Search items').fill('fresh apple')
  await page.getByText('Apple', { exact: true }).waitFor()

  await page.locator('nav').getByRole('link', { name: 'Recipes' }).click()
  await page.getByRole('heading', { name: 'Recipes' }).waitFor()
  await page.getByRole('link', { name: /Weeknight Tacos/ }).click()
  await page.getByRole('heading', { name: 'Weeknight Tacos' }).waitFor()
  // the heading renders before the ingredients list does (it's a separate loaded field), so
  // wait for an actual ingredient — a resolved item name — before trusting the page is ready
  await page.getByText('Ground beef').waitFor()
  await shoot(page, '15-recipe', viewport)

  await page.getByRole('button', { name: 'More servings' }).click()
  await page.getByRole('button', { name: 'More servings' }).click()
  await shoot(page, '16-recipe-scaled', viewport)

  await page.getByPlaceholder('Add a note (optional)').fill('Great with extra lime')
  await page.getByRole('button', { name: /Loved it/ }).click()
  await page.getByText(/Thanks, we saved your rating for today/).waitFor()
  await shoot(page, '17-recipe-rated', viewport)

  await page.getByRole('link', { name: 'Edit recipe' }).click()
  await page.getByRole('heading', { name: 'Edit recipe' }).waitFor()
  // the full ingredient picker: existing lines with their matched (or unmatched) items shown
  await page.getByText('1 lb ground beef', { exact: true }).waitFor()
  await shoot(page, '18-edit-recipe', viewport)
  await page.getByRole('link', { name: 'Recipe', exact: true }).click()
  await page.getByRole('heading', { name: 'Weeknight Tacos' }).waitFor()

  await page.locator('nav').getByRole('link', { name: 'Recipes' }).click()
  await page.getByRole('link', { name: 'Add' }).click()
  await page.getByRole('heading', { name: 'Add recipe' }).waitFor()
  await page.getByLabel('Title', { exact: true }).fill('Sunday Pancakes')
  await page.getByLabel(/Tags/).fill('breakfast')
  await page.getByPlaceholder('2 cups chopped onion\n1 lb ground beef').fill('2 cups flour\n2 eggs')
  await page.getByRole('button', { name: 'Add lines' }).click()
  await page.getByRole('button', { name: 'Add step' }).click()
  await page.getByLabel('Step 1', { exact: true }).fill('Mix batter')
  await page.getByRole('button', { name: 'Add step' }).click()
  await page.getByLabel('Step 2', { exact: true }).fill('Cook on a griddle')
  await page.evaluate(() => window.scrollTo(0, 0))
  await shoot(page, '19-add-recipe', viewport)
  await page.getByRole('button', { name: 'Save recipe' }).click()
  await page.getByRole('heading', { name: 'Sunday Pancakes' }).waitFor()
  await shoot(page, '20-recipe-saved', viewport)

  await page.locator('nav').getByRole('link', { name: 'Recipes' }).click()
  await page.getByRole('link', { name: 'Import link' }).click()
  const photo = 'https://example.test/soup.jpg'
  await page.route(photo, (route) => route.fulfill({
    contentType: 'image/svg+xml',
    body: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 52 52">
      <rect width="52" height="52" fill="#F4C552"/>
      <circle cx="26" cy="26" r="22" fill="white"/>
      <circle cx="26" cy="26" r="18" fill="#D84929"/>
      <path d="M14 26a12 10 0 1 1 12 10q-10-1-5-9t11 0" fill="none" stroke="#FFF6DC" stroke-width="2"/>
      <path d="M26 23Q15 23 16 14Q26 14 26 23Q27 13 36 16Q35 24 26 23" fill="#1E6B47"/>
    </svg>`,
  }))
  const thumbnail = page.locator(`img[src="${photo}"]`)
  await page.getByLabel('Recipe link').fill('https://example.test/soup')
  await shoot(page, '21-import', viewport)
  const importButton = page.getByRole('button', { name: 'Import', exact: true })
  let release
  const hold = new Promise((resolve) => { release = resolve })
  await page.route('**/api/import-recipe', async (route) => {
    await hold
    await route.abort()
  }, { times: 1 })
  await Promise.all([page.waitForRequest('**/api/import-recipe'), importButton.click()])
  await shoot(page, '21-import-loading', viewport)
  await page.getByRole('button', { name: 'Cancel' }).click()
  release()
  await importButton.waitFor()
  await importButton.click()
  await page.getByText('Check this over, then save').waitFor()
  await page.getByText('Imported from example.test', { exact: true }).waitFor()
  await thumbnail.evaluate((img) => img.decode())
  await shoot(page, '22-review', viewport)
  const category = page.getByLabel(/Category for stock/)
  await category.selectOption('Pantry')
  await category.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await shoot(page, '22-items', viewport)
  await page.getByRole('button', { name: 'Save recipe' }).click()
  await page.getByRole('link', { name: 'Original recipe' }).waitFor()
  await page.getByText('80 min').waitFor()
  await thumbnail.evaluate((img) => img.decode())
  await shoot(page, '24-import-saved', viewport)
  await page.getByText('2 cups', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'More servings' }).click()
  await page.getByText('2 1/4 cups', { exact: true }).waitFor()

  // A failed automatic import never dead-ends: the error card offers "Ask Claude to read it"
  // and "Paste recipe text", and the pasted-answer flow goes through the same Review screen.
  await page.locator('nav').getByRole('link', { name: 'Recipes' }).click()
  await page.getByRole('link', { name: 'Import link' }).click()
  await page.route('**/api/import-recipe', (route) => route.fulfill({
    status: 422, json: { error: 'That site blocked us. Try pasting the recipe text.' },
  }), { times: 1 })
  await page.getByLabel('Recipe link').fill('https://example.test/blocked')
  await page.getByRole('button', { name: 'Import', exact: true }).click()
  await page.getByText('That site blocked us. Try pasting the recipe text.').waitFor()
  await shoot(page, '21a-import-error', viewport)

  await page.getByRole('button', { name: 'Ask Claude to read it' }).click()
  await page.getByRole('heading', { name: 'Ask Claude to read it' }).waitFor()
  await shoot(page, '21b-import-ask-claude', viewport)

  const askAnswer = JSON.stringify({
    title: 'Blocked Site Soup', servings: 4, ingredients: ['4 tomatoes', '1 cup stock'],
    steps: ['Simmer', 'Blend'], totalMinutes: 20, imageUrl: null,
  })
  await page.getByLabel("Paste Claude's answer here").fill(askAnswer)
  await page.getByRole('button', { name: 'Check answer' }).click()
  await page.getByRole('heading', { name: 'Review recipe' }).waitFor()
  await page.getByText('4 tomatoes', { exact: true }).waitFor()
  await shoot(page, '21c-import-ask-claude-reviewed', viewport)

  await page.locator('nav').getByRole('link', { name: 'Recipes' }).click()
  await page.getByRole('link', { name: 'Import link' }).click()
  await page.getByRole('button', { name: 'Paste text instead' }).click()
  await page.getByLabel('Recipe text').fill('Lemon rice\n\nIngredients\n1 lemon\n2 cups cooked rice\n\nDirections\nJuice the lemon.\nStir into warm rice.')
  await shoot(page, '23-paste', viewport)
  await page.getByRole('button', { name: 'Review recipe' }).click()
  await page.getByText('Check this over, then save').waitFor()
  if (await page.getByLabel('Title', { exact: true }).inputValue() !== 'Lemon rice') throw new Error('Missing paste title')

  await context.close()
}

async function main() {
  await mkdir(shotsDir, { recursive: true })

  console.log('Building...')
  await build()

  // Run the real dev route behind preview. Only the member and remote page are fixtures.
  const html = await readFile(path.join(root, 'src/lib/__fixtures__/soup.html'), 'utf8')
  const api = await createServer({
    server: { host: '127.0.0.1', port: 0, watch: null, hmr: false },
    envDir: false,
    plugins: [{
      name: 'shots-fixtures',
      enforce: 'pre',
      load(id) {
        if (id.endsWith('/src/lib/data/importMember.ts'))
          return "export const isMember = async token => token === 'fake-access-token'"
        if (id.endsWith('/server/recipePage.ts'))
          return `export class PageError extends Error {}
            export async function recipePage(url) {
              if (url !== 'https://example.test/soup') throw new PageError('Unknown fixture')
              return ${JSON.stringify(html)}
            }`
      },
    }],
  })
  await api.listen()
  const server = await preview({ preview: { port: 4321, proxy: { '/api': api.resolvedUrls.local[0] } } })
  const base = server.resolvedUrls.local[0]

  const browser = await chromium.launch()
  try {
    for (const viewport of VIEWPORTS) {
      await shootSignInFlow(browser, base, viewport)
      await shootSignedInScreens(browser, base, viewport)
    }
  } finally {
    await browser.close()
    await server.close()
    await api.close()
  }

  console.log(`Saved screenshots to ${shotsDir}`)
}

main().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
