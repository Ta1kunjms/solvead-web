import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

// Signs in as a real student and checks the map and level screens READ-ONLY (nothing is submitted).
// Set STUDENT_E2E_LOGIN (LRN or email) and STUDENT_E2E_PASSWORD to run; skipped otherwise.
// The account must have finished onboarding (picked a profile icon).
const studentLogin = process.env.STUDENT_E2E_LOGIN
const studentPassword = process.env.STUDENT_E2E_PASSWORD

async function signInAsStudent(page: Page) {
  await page.goto('/')
  await page.getByPlaceholder('LRN or Gmail').fill(studentLogin!)
  await page.getByPlaceholder('Password').fill(studentPassword!)
  await page.getByRole('button', { name: 'Login' }).click()
  await expect(page.getByRole('region', { name: /stars, points and day streak/ })).toBeVisible({ timeout: 20_000 })
}

test.describe('Student authenticated flows (read-only)', () => {
  test.skip(!studentLogin || !studentPassword, 'Set STUDENT_E2E_LOGIN and STUDENT_E2E_PASSWORD to run authenticated student flows.')

  test('map shows progress, labelled controls and level markers; level 1 opens', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.setViewportSize({ width: 1440, height: 860 })
    await signInAsStudent(page)

    await expect(page.getByRole('button', { name: 'Menu' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Rankings' })).toBeVisible()
    await expect(page.locator('[data-level]')).toHaveCount(15)

    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).exclude('nextjs-portal').analyze()
    const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
    expect(serious.map((v) => v.id)).toEqual([])

    // Keyboard: arrow keys move between levels.
    await page.locator('[data-level="1"]').focus()
    await page.keyboard.press('ArrowRight')
    await expect(page.locator('[data-level="2"]')).toBeFocused()

    await page.locator('[data-level="1"]').click()
    await expect(page).toHaveURL(/\/student\/levels\/1$/, { timeout: 20_000 })
    expect(errors).toEqual([])
  })

  test('a locked level cannot be opened by URL', async ({ page }) => {
    await signInAsStudent(page)
    await page.goto('/student/levels/15/activity')
    await expect(page).toHaveURL(/\/$/)
  })

  test('portrait phone: rotate prompt with "Play in portrait", then a sideways-scrolling map', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
    const page = await context.newPage()
    await signInAsStudent(page).catch(() => undefined)
    await page.getByRole('button', { name: 'Play in portrait' }).click()
    const scroller = page.locator('[data-portrait="true"]')
    await expect(scroller).toBeVisible()
    const scrollable = await scroller.evaluate((el) => el.scrollWidth > el.clientWidth)
    expect(scrollable).toBe(true)
    await context.close()
  })
})
