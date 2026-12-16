import { expect, test, type Browser, type Page } from '@playwright/test'

// The real Home page with a made-up signed-in student. Every request to Supabase and to the
// app's data routes is answered here, so nothing reaches the database and no account is needed.
// Run: npx playwright test e2e/home-map.spec.ts   (MAP_SHOTS=<folder> also saves screenshots)

const USER_ID = '00000000-0000-4000-8000-000000000001'
const PROJECT_REF = 'kgkrmqmuopfwermpgdkj'

const SCREENS = {
  'phone-667': { width: 667, height: 375, touch: true },
  'phone-844': { width: 844, height: 390, touch: true },
  'phone-932': { width: 932, height: 430, touch: true },
  'tablet-1024': { width: 1024, height: 768, touch: true },
  'desktop-1440': { width: 1440, height: 860, touch: false },
  'desktop-1920': { width: 1920, height: 945, touch: false },
  'portrait-390': { width: 390, height: 844, touch: true },
} as const
type Screen = keyof typeof SCREENS

const PROGRESS = Array.from({ length: 15 }, (_, i) => ({
  level_number: i + 1,
  unlocked: i < 9,
  completed: i < 4,
  approval_status: i < 3 ? 'approved' : i === 4 ? 'denied' : 'pending',
}))

const TABLES: Record<string, unknown> = {
  player_profiles: { first_name: 'Test', last_name: 'Student', lrn: '123456789012', profile_icon: '/assets/profiles/female-1.png', onboarding_complete: true },
  user_preferences: null,
  level_progress: PROGRESS,
  user_rewards: [{ reward_type: 'points', points: 1250, stars: 0 }, { reward_type: 'star', points: 0, stars: 12 }],
  activity_attempts: [{ submitted_at: new Date().toISOString() }],
}

async function openHome(browser: Browser, screen: Screen) {
  const { width, height, touch } = SCREENS[screen]
  const context = await browser.newContext({
    baseURL: 'http://localhost:3000',
    viewport: { width, height },
    hasTouch: touch,
    isMobile: touch,
    deviceScaleFactor: touch ? 2 : 1,
    serviceWorkers: 'block',
  })
  const user = { id: USER_ID, aud: 'authenticated', role: 'authenticated', email: 'student@example.test', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
  const expires = Math.floor(Date.now() / 1000) + 86_400
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const session = {
    access_token: `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: USER_ID, exp: expires, role: 'authenticated' })}.${part({ test: true })}`,
    refresh_token: 'test',
    token_type: 'bearer',
    expires_in: 86_400,
    expires_at: expires,
    user,
  }
  await context.addInitScript(
    ([name, value]) => { document.cookie = `${name}=${value}; path=/` },
    [`sb-${PROJECT_REF}-auth-token`, `base64-${part(session)}`],
  )
  await context.routeWebSocket(/supabase\.co/, () => {})
  await context.route(/supabase\.co/, (route) => {
    const url = new URL(route.request().url())
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    if (url.pathname.startsWith('/auth/')) return route.fulfill({ json: user, headers })
    const data = TABLES[url.pathname.split('/').pop()!]
    const single = route.request().headers()['accept']?.includes('vnd.pgrst.object')
    return route.fulfill({ json: data ?? (single ? null : []), headers })
  })
  await context.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/auth/bootstrap') return route.fulfill({ json: { role: 'student' } })
    if (path.startsWith('/api/leaderboards/')) {
      return route.fulfill({ json: { rows: Array.from({ length: 10 }, (_, i) => ({ rank: i + 1, student_id: `s${i}`, student_name: `Student Number ${i + 1}`, total_points: 900 - i * 50 })) } })
    }
    return route.fulfill({ status: 404, json: {} })
  })
  await context.route('**/student/levels/**', (route) => route.fulfill({ contentType: 'text/html', body: '<h1>level page</h1>' }))

  const page = await context.newPage()
  await page.goto('/')
  if (screen === 'portrait-390') await page.getByRole('button', { name: 'Play in portrait' }).click({ timeout: 20_000 })
  await expect(page.locator('[data-level]')).toHaveCount(15, { timeout: 20_000 })
  await page.evaluate(async () => {
    await Promise.all(Array.from(document.images).map((img) => img.decode().catch(() => undefined)))
  })
  return page
}

async function shoot(page: Page, name: string) {
  if (process.env.MAP_SHOTS) await page.screenshot({ path: `${process.env.MAP_SHOTS}/${name}.png` })
}

for (const screen of Object.keys(SCREENS) as Screen[]) {
  const { width, height, touch } = SCREENS[screen]
  const phone = width < 640 || height <= 500

  test(`${screen}: each level picture opens its own level; controls fit the screen`, async ({ browser }) => {
    const page = await openHome(browser, screen)
    await shoot(page, screen)

    // Touch the middle of every picture, and points around it.
    const wrong = await page.evaluate(() => {
      const misses: string[] = []
      for (const button of document.querySelectorAll<HTMLElement>('[data-level]')) {
        button.scrollIntoView({ inline: 'center', block: 'nearest' })
        const box = button.getBoundingClientRect()
        for (const [dx, dy] of [[0.5, 0.5], [0.3, 0.5], [0.7, 0.5], [0.5, 0.3], [0.5, 0.7]]) {
          const hit = document.elementFromPoint(box.left + box.width * dx, box.top + box.height * dy)
          const got = hit?.closest<HTMLElement>('[data-level]')?.dataset.level ?? hit?.outerHTML.slice(0, 80)
          if (got !== button.dataset.level) misses.push(`level ${button.dataset.level} at ${dx},${dy} -> ${got}`)
        }
      }
      return misses
    })
    expect(wrong).toEqual([])

    const picture = (await page.locator('[data-level="8"]').boundingBox())!
    expect(picture.width).toBeGreaterThanOrEqual(38)

    // Corner controls: fully on screen, big enough to tap, and not on top of each other.
    const controls = {
      profile: page.getByRole('button', { name: 'Open profile' }),
      rankings: page.getByRole('button', { name: 'Rankings' }),
      music: page.getByRole('button', { name: /^Volume/ }),
      sounds: page.getByRole('button', { name: /^Sound Effects/i }),
      menu: page.getByRole('button', { name: 'Menu' }),
      stats: page.getByRole('region', { name: 'Your stars, points and day streak' }),
    }
    const boxes = []
    for (const [name, locator] of Object.entries(controls)) {
      const box = (await locator.boundingBox())!
      expect(box.x, name).toBeGreaterThanOrEqual(0)
      expect(box.y, name).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width, name).toBeLessThanOrEqual(width)
      expect(box.y + box.height, name).toBeLessThanOrEqual(height)
      if (name !== 'stats') expect(Math.min(box.width, box.height), name).toBeGreaterThanOrEqual(44)
      for (const other of boxes) {
        const overlap = box.x < other.x + other.width && other.x < box.x + box.width && box.y < other.y + other.height && other.y < box.y + box.height
        expect(overlap, `${name} covers ${other.name}`).toBe(false)
      }
      boxes.push({ name, ...box })
    }
    const stats = boxes.at(-1)!
    expect(stats.x + stats.width).toBeGreaterThan(width - 20)
    expect(stats.y + stats.height).toBeGreaterThan(height - 20)
    if (phone) expect(stats.height).toBeLessThanOrEqual(36)

    // Open panels stay on screen and scroll inside.
    await controls.menu.click()
    const settings = page.locator('.panel-card').filter({ has: page.getByRole('heading', { name: 'Settings' }) })
    await expect(settings).toBeVisible()
    await shoot(page, `${screen}-menu`)
    const panel = (await settings.boundingBox())!
    expect(panel.x).toBeGreaterThanOrEqual(0)
    expect(panel.y + panel.height).toBeLessThanOrEqual(height)
    for (const [item, title, close] of [
      ["Researchers' Profile", 'Researchers profile', 'Close profile modal'],
      ['About the Game', 'About the Game', 'Close about modal'],
    ]) {
      if (!(await settings.isVisible())) await controls.menu.click()
      await settings.getByText(item, { exact: true }).click()
      const dialog = page.getByRole('dialog', { name: title })
      await expect(dialog).toBeVisible()
      await shoot(page, `${screen}-${close.split(' ')[1]}`)
      const popup = (await dialog.boundingBox())!
      expect(popup.y, title).toBeGreaterThanOrEqual(0)
      expect(popup.y + popup.height, title).toBeLessThanOrEqual(height)
      // Full size, not shrunk: the close button is easy to tap.
      const closeButton = page.getByRole('button', { name: close })
      expect((await closeButton.boundingBox())!.width).toBeGreaterThanOrEqual(40)
      await closeButton.click()
    }
    if (await settings.isVisible()) await controls.menu.click()
    await controls.rankings.click()
    const board = page.locator('.panel-card').filter({ hasText: 'Student Number 1' })
    await expect(board).toBeVisible()
    await shoot(page, `${screen}-rankings`)
    const boardBox = (await board.boundingBox())!
    expect(boardBox.y + boardBox.height).toBeLessThanOrEqual(height)
    await page.context().close()
  })

  test(`${screen}: tapping level 8 opens it; a locked level only explains`, async ({ browser }) => {
    const page = await openHome(browser, screen)
    const press = async (level: number) => {
      const target = page.locator(`[data-level="${level}"]`)
      // Locked levels are aria-disabled but still explain themselves, so skip Playwright's "enabled" wait.
      await target.scrollIntoViewIfNeeded()
      if (touch) await target.tap({ force: true })
      else await target.click({ force: true })
    }
    await press(12)
    const message = page.getByText(/^Level 12 is locked/)
    await expect(message).toBeVisible()
    const text = (await message.boundingBox())!
    const stats = (await page.getByRole('region', { name: 'Your stars, points and day streak' }).boundingBox())!
    expect(text.x + text.width <= stats.x || text.y + text.height <= stats.y, 'message and stats box overlap').toBe(true)
    await shoot(page, `${screen}-locked`)
    await expect(page).toHaveURL(/\/$/)
    await press(8)
    await expect(page).toHaveURL(/\/student\/levels\/8$/)
    await page.context().close()
  })
}
