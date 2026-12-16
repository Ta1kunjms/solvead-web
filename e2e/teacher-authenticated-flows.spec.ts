import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

// Signs in as a real teacher and walks every portal page READ-ONLY (no approve/delete/save).
// Set TEACHER_E2E_EMAIL and TEACHER_E2E_PASSWORD to run; skipped otherwise.
const teacherEmail = process.env.TEACHER_E2E_EMAIL
const teacherPassword = process.env.TEACHER_E2E_PASSWORD

async function signInAsTeacher(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Teacher', exact: true }).click()
  await page.getByPlaceholder('Gmail address').fill(teacherEmail!)
  await page.getByPlaceholder('Password').fill(teacherPassword!)
  await page.getByRole('button', { name: 'Login' }).click()
  await expect(page).toHaveURL(/\/teacher$/, { timeout: 20_000 })
}

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).exclude('nextjs-portal').analyze()
  const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)).toEqual([])
}

test.describe('Teacher authenticated flows (read-only)', () => {
  test.skip(!teacherEmail || !teacherPassword, 'Set TEACHER_E2E_EMAIL and TEACHER_E2E_PASSWORD to run authenticated teacher flows.')

  test('every portal page loads in the new layout and is accessible', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))

    await signInAsTeacher(page)
    await expect(page.getByRole('complementary', { name: 'Sidebar' })).toBeVisible()

    const pages: Array<[string, RegExp]> = [
      ['/teacher', /Welcome|Overview/],
      ['/teacher/approvals', /Approvals/],
      ['/teacher/classes', /Classes/],
      ['/teacher/student-management', /Students/],
      ['/teacher/reflections', /Reflections/],
      ['/teacher/content', /Levels & activities/],
      ['/teacher/leaderboard', /Leaderboard/],
    ]
    for (const [path, heading] of pages) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
      await expectAccessible(page)
    }

    // Content: level picker + tabs.
    await page.goto('/teacher/content?level=1')
    await expect(page.getByRole('tab', { name: /Activities/ })).toBeVisible()
    await page.getByRole('tab', { name: /Lessons/ }).click()
    await expect(page.getByRole('button', { name: 'New lesson' })).toBeVisible()

    expect(errors).toEqual([])
  })

  test('signed-in teacher is redirected away from the student map', async ({ page }) => {
    await signInAsTeacher(page)
    await page.goto('/')
    await expect(page).toHaveURL(/\/teacher$/, { timeout: 20_000 })
  })
})
