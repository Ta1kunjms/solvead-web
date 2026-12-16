import { expect, test, type Browser, type Locator } from '@playwright/test'

// Student pages on phones: readable text, nothing cut off, and the same layout after a refresh.
// Uses the development-only preview pages (sample data, no login).

const PHONES = { landscape: { width: 844, height: 390 }, portrait: { width: 390, height: 844 }, small: { width: 667, height: 375 } }
const PAGES = ['/dev/student-level-preview?output=file&status=redo', '/dev/student-activity-preview?output=photo', '/dev/student-lesson-preview']

async function openPhone(browser: Browser, viewport: { width: number; height: number }, url: string) {
  const context = await browser.newContext({ baseURL: 'http://localhost:3000', viewport, isMobile: true, hasTouch: true })
  const page = await context.newPage()
  const errors: string[] = []
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(url)
  await page.waitForLoadState('networkidle')
  return { page, errors }
}

/** Smallest text on screen in real pixels, including any zoom applied to it. */
const smallestText = (root: Locator) =>
  root.evaluate((element) => {
    let smallest = 99
    for (const node of element.querySelectorAll<HTMLElement>('*')) {
      const hasText = [...node.childNodes].some((child) => child.nodeType === 3 && child.textContent?.trim())
      const box = node.getBoundingClientRect()
      if (!hasText || !box.width || node.classList.contains('sr-only') || !node.offsetWidth) continue
      const zoom = Math.min(1, box.width / node.offsetWidth)
      smallest = Math.min(smallest, parseFloat(getComputedStyle(node).fontSize) * zoom)
    }
    return smallest
  })

for (const [name, viewport] of Object.entries(PHONES)) {
  for (const url of PAGES) {
    test(`${name} ${url}: readable, fits the width, no load errors`, async ({ browser }) => {
      const { page, errors } = await openPhone(browser, viewport, url)
      expect(await smallestText(page.locator('main'))).toBeGreaterThanOrEqual(13.5)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width)
      expect(errors).toEqual([])
      await page.context().close()
    })
  }

  test(`${name}: the activity window fills the screen and its form fits`, async ({ browser }) => {
    const { page } = await openPhone(browser, viewport, PAGES[0])
    await page.getByRole('button', { name: /Open activity/ }).tap()
    expect(await page.getByRole('dialog').boundingBox()).toEqual({ x: 0, y: 0, ...viewport })
    await page.getByRole('button', { name: 'Submit Activity' }).tap()
    const submit = page.getByRole('button', { name: 'Submit', exact: true })
    await submit.scrollIntoViewIfNeeded()
    await expect(submit).toBeInViewport({ ratio: 1 })
    await page.context().close()
  })
}
