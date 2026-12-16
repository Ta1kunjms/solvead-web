import { test, expect } from '@playwright/test'

test.describe('Home auth shell smoke', () => {
  test('loads login shell and supports register toggle', async ({ page }) => {
    await page.goto('/')

    await expect(page.getByRole('heading', { name: 'Login' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Login' })).toBeVisible()

    await expect(page.getByRole('link', { name: 'Taikun' })).toHaveAttribute('href', 'https://tycoonjamesflores.vercel.app')

    await page.getByRole('button', { name: /Need an account\? Register/ }).click()

    await expect(page.getByRole('heading', { name: 'Create Account' })).toBeVisible()
    await expect(page.getByPlaceholder('First name')).toBeVisible()
    await expect(page.getByPlaceholder('Last name')).toBeVisible()
    await expect(page.getByPlaceholder('LRN or Gmail')).toBeVisible()
    await expect(page.getByPlaceholder('Password')).toBeVisible()
  })
})
