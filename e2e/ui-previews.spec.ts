import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

// UI checks against the development-only preview pages (sample data, no login needed).
// They catch render errors, layout regressions (sidebar visibility) and WCAG A/AA problems.
// Run: npx playwright test e2e/ui-previews.spec.ts

async function expectNoSeriousA11yViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa'])
    // Decorative map art and the dev-only overlay are not part of the product UI.
    .exclude('nextjs-portal')
    .analyze()
  const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  expect(
    serious.map((v) => `${v.id}: ${v.help} (${v.nodes.length} nodes) ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`),
  ).toEqual([])
}

function collectErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error' && !/favicon|Download the React DevTools/i.test(message.text())) errors.push(message.text())
  })
  return errors
}

test.describe('teacher portal preview', () => {
  test('desktop: full sidebar, header, cards; no errors; accessible', async ({ page }) => {
    const errors = collectErrors(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/dev/teacher-preview')
    await expect(page.getByRole('complementary', { name: 'Sidebar' })).toBeVisible()
    await expect(page.getByRole('link', { name: /Approvals/ }).first()).toBeVisible()
    await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Notifications, 5 new' })).toBeVisible()
    await expectNoSeriousA11yViolations(page)
    expect(errors).toEqual([])
  })

  test('tablet: sidebar stays visible as an icon rail', async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 700 })
    await page.goto('/dev/teacher-preview')
    await expect(page.getByRole('complementary', { name: 'Sidebar' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Menu', exact: true })).toBeHidden()
  })

  test('phone: sidebar becomes a drawer opened from the menu button', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await page.goto('/dev/teacher-preview')
    await expect(page.getByRole('complementary', { name: 'Sidebar' })).toBeHidden()
    await page.getByRole('button', { name: 'Menu', exact: true }).click()
    await expect(page.getByRole('dialog', { name: 'Menu' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog', { name: 'Menu' })).toBeHidden()
  })

  test('approval "Redo" opens the in-app confirmation dialog (no browser confirm)', async ({ page }) => {
    let nativeDialog = false
    page.on('dialog', async (dialog) => {
      nativeDialog = true
      await dialog.dismiss()
    })
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/dev/teacher-preview')
    await page.getByRole('button', { name: 'Redo' }).first().click()
    const dialog = page.getByRole('dialog', { name: /redo Level/ })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toBeHidden()
    expect(nativeDialog).toBe(false)
  })
})

test.describe('student previews', () => {
  test('home map: icons only, stats box in the lower right', async ({ page }) => {
    const errors = collectErrors(page)
    await page.setViewportSize({ width: 1440, height: 860 })
    await page.goto('/dev/student-preview')
    const stats = page.getByRole('region', { name: 'Your stars, points and day streak' })
    await expect(stats).toBeVisible()
    const box = (await stats.boundingBox())!
    expect(1440 - (box.x + box.width)).toBeLessThanOrEqual(16)
    expect(860 - (box.y + box.height)).toBeLessThanOrEqual(16)
    await expect(page.getByRole('button', { name: /Level 15 is locked/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /redo Level 4/ })).toBeVisible()
    // Nothing is drawn on top of the level pictures: no numbers, tags or flags.
    for (const marker of await page.locator('[data-level]').all()) await expect(marker).toBeEmpty()
    await expectNoSeriousA11yViolations(page)
    expect(errors).toEqual([])
  })

  test('home map in Filipino', async ({ page }) => {
    await page.goto('/dev/student-preview?lang=fil')
    await expect(page.getByRole('button', { name: /Pinapaulit ng iyong guro ang Antas 4/ })).toBeVisible()
  })

  test('level page: approval and redo notes at the top, English and Filipino', async ({ page }) => {
    await page.goto('/dev/student-level-preview?status=redo')
    await expect(page.getByRole('note')).toHaveText('Your teacher asked you to redo Level 4.')
    await expectNoSeriousA11yViolations(page)
    await page.goto('/dev/student-level-preview?status=awaiting&lang=fil')
    await expect(page.getByRole('note')).toContainText('naghihintay ng pag-apruba')
    await page.goto('/dev/student-level-preview')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByRole('note')).toHaveCount(0)
  })

  test('activity screen: parchment quiz, primary submit, accessible', async ({ page }) => {
    const errors = collectErrors(page)
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/dev/student-activity-preview')
    await expect(page.getByRole('heading', { name: 'Required Missions' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Submit Activity' })).toBeVisible()
    await expectNoSeriousA11yViolations(page)
    expect(errors).toEqual([])
  })
})

test.describe('teacher pages with sample data', () => {
  const pages: Array<[string, RegExp]> = [
    ['students', /Students/],
    ['classes', /Classes/],
    ['class', /Grade 9/],
    ['content', /Levels & activities/],
    ['reflections', /Reflections/],
  ]
  for (const [name, heading] of pages) {
    test(`${name}: renders and is accessible`, async ({ page }) => {
      const errors = collectErrors(page)
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto(`/dev/teacher-pages-preview?page=${name}`)
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
      await expectNoSeriousA11yViolations(page)
      expect(errors).toEqual([])
    })
  }

  test('students: selecting a student opens the side panel with levels', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/dev/teacher-pages-preview?page=students')
    await page.getByRole('button', { name: 'Juan Dela Cruz', exact: true }).click()
    const sheet = page.getByRole('dialog', { name: 'Juan Dela Cruz' })
    await expect(sheet).toBeVisible()
    await expect(sheet.getByLabel(/Level 4: completed, awaiting approval/)).toBeVisible()
    await expectNoSeriousA11yViolations(page)
    await page.keyboard.press('Escape')
    await expect(sheet).toBeHidden()
  })

  test('content: tabs switch with the keyboard', async ({ page }) => {
    await page.goto('/dev/teacher-pages-preview?page=content')
    const activities = page.getByRole('tab', { name: /Activities/ })
    await activities.focus()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByRole('tab', { name: /Lessons/ })).toHaveAttribute('aria-selected', 'true')
  })
})
