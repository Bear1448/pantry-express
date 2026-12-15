// Builds the app with made-up env values (never .env.local), serves it with vite preview,
// and saves PNGs of the key screens into shots/ for design and UI review.
// Supabase is mocked at the network level with made-up members only, never real names.
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { build, preview } from 'vite'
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
  role: 'cook',
  color: '#1E6B47',
}

const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 360, height: 640 },
]

async function mockSupabase(page, { pinSucceeds }) {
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
    usual_store_id: null,
  }))
  await page.route(`${FAKE_SUPABASE_URL}/**`, (route) => {
    const url = route.request().url()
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
    if (url.includes('/rest/v1/members')) {
      return route.fulfill({ json: MEMBER_ROW })
    }
    const { pathname, searchParams } = new URL(url)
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
  await shoot(page, '04-week', viewport)

  await page.getByRole('link', { name: 'List' }).click()
  await page.getByRole('heading', { name: 'List' }).waitFor()
  await shoot(page, '05-list', viewport)

  await page.getByRole('link', { name: 'Recipes' }).click()
  await page.getByRole('heading', { name: 'Recipes' }).waitFor()
  await shoot(page, '06-recipes', viewport)

  await page.getByRole('link', { name: 'Pantry' }).click()
  await page.getByRole('heading', { name: 'Pantry' }).waitFor()
  await shoot(page, '07-pantry', viewport)

  await page.getByRole('link', { name: 'Ask' }).click()
  await page.getByRole('heading', { name: 'Ask' }).waitFor()
  await shoot(page, '08-ask', viewport)

  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('heading', { name: 'Settings' }).waitFor()
  await shoot(page, '09-settings', viewport)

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

  await context.close()
}

async function main() {
  await mkdir(shotsDir, { recursive: true })

  console.log('Building...')
  await build()

  const server = await preview({ preview: { port: 4321 } })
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
  }

  console.log(`Saved screenshots to ${shotsDir}`)
}

main().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
