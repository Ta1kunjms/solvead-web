import { expect, test } from '@playwright/test'

// "Review & Learn" opens the level's lesson list, where every lesson has its own file and there is a way back.
// Uses the development-only preview pages (sample data, no login).

const VIEWPORTS = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 844 } }

for (const [name, viewport] of Object.entries(VIEWPORTS)) {
  test.describe(name, () => {
    test.use({ viewport })

    test('the Review & Learn card opens the lesson list, not a file', async ({ page }) => {
      await page.goto('/dev/student-level-preview')
      const card = page.getByRole('link', { name: 'Open lesson' })
      await expect(card).toContainText('2 lessons')
      await expect(card).toHaveAttribute('href', '/student/levels/4/lesson')
      await expect(card).not.toHaveAttribute('target', '_blank')
    })

    test('the lesson list shows every file and the way back', async ({ page }) => {
      await page.goto('/dev/student-lesson-preview')
      const files = page.getByRole('link', { name: 'Open PPT Resource' })
      await expect(files).toHaveCount(2)
      await expect(files.nth(0)).toHaveAttribute('href', 'https://example.com/angles.pptx')
      await expect(files.nth(1)).toHaveAttribute('href', 'https://example.com/exterior-angles.pptx')

      const back = page.getByRole('link', { name: 'Back to Level' })
      await back.scrollIntoViewIfNeeded()
      await expect(back).toBeInViewport({ ratio: 1 })
      await expect(back).toHaveAttribute('href', '/student/levels/4')
      await expect(page.getByRole('link', { name: 'Return to Map' })).toHaveAttribute('href', '/')
    })
  })
}
