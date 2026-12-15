// Builds the app with made-up env values (never .env.local), serves it with vite preview,
// and saves PNGs of the key screens into shots/ for design and UI review.
// Supabase is mocked at the network level with made-up members only, never real names.
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { build, preview } from 'vite'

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
    return route.fulfill({ json: {} })
  })
}

async function typePin(page, digits) {
  for (const digit of digits) {
    await page.getByRole('button', { name: digit, exact: true }).click()
  }
}

async function shoot(page, name, viewport) {
  await page.screenshot({ path: path.join(shotsDir, `${name}-${viewport.width}x${viewport.height}.png`) })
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
