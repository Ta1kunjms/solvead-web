import { test, expect } from '@playwright/test'

test.describe('Teacher content route smoke', () => {
  test('anonymous user cannot open teacher content page', async ({ page }) => {
    await page.goto('/teacher/content')
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByRole('button', { name: /Register/ }).first()).toBeVisible()
  })

  test('register form offers Student and Teacher tabs; teacher sign-up asks for a code', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: /Need an account\? Register/ }).click()
    await expect(page.getByRole('button', { name: 'Student', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Teacher', exact: true }).click()
    await expect(page.getByPlaceholder('Teacher sign-up code')).toBeVisible()
  })
})
