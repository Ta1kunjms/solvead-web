import { expect, test, type Page } from '@playwright/test'
import { PDFDocument } from 'pdf-lib'
import { randomBytes } from 'node:crypto'
import { strToU8, unzipSync, zipSync } from 'fflate'

// Real compression in the browser, through the real forms. Storage and API calls are answered
// here, so nothing is saved anywhere. Run: npx playwright test e2e/lesson-upload.spec.ts

/** A big, noisy picture made in the browser, like a phone photo. */
async function picture(page: Page, type: 'image/jpeg' | 'image/png', width = 3000, height = 2250) {
  const base64 = await page.evaluate(async ([mime, w, h]) => {
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const context = canvas.getContext('2d')!
    const data = context.createImageData(w, h)
    for (let i = 0; i < data.data.length; i += 4) {
      const noise = Math.random() * 24
      data.data[i] = 90 + noise + (i % 997) / 12
      data.data[i + 1] = 140 + noise
      data.data[i + 2] = 60 + noise
      data.data[i + 3] = 255
    }
    context.putImageData(data, 0, 0)
    return canvas.toDataURL(mime, 0.95).split(',')[1]
  }, [type, width, height] as const)
  return Buffer.from(base64, 'base64')
}

function pptx(media: Record<string, Uint8Array>) {
  const rels = Object.keys(media).map((name, i) => `<Relationship Id="r${i}" Target="../media/${name}"/>`).join('')
  return Buffer.from(zipSync({
    '[Content_Types].xml': strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="png" ContentType="image/png"/></Types>'),
    'ppt/slides/slide1.xml': strToU8('<p:sld>Angles</p:sld>'),
    'ppt/slides/_rels/slide1.xml.rels': strToU8(`<Relationships>${rels}</Relationships>`),
    ...Object.fromEntries(Object.entries(media).map(([name, data]) => [`ppt/media/${name}`, data])),
  }))
}

async function openLesson(page: Page, name: 'lesson' | 'create-lesson') {
  const uploads: Buffer[] = []
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
  await page.route('https://storage.test/**', (route) => {
    if (route.request().method() === 'PUT') uploads.push(route.request().postDataBuffer()!)
    return route.fulfill({ status: 200, headers: cors, json: {} })
  })
  const created: unknown[] = []
  await page.route('**/api/teacher/lessons', (route) => {
    created.push(route.request().postDataJSON())
    return route.fulfill({ status: 201, json: { id: 'new-lesson' } })
  })
  await page.route('**/resource/upload-url**', (route) => route.fulfill({ json: { path: 'p', token: 't', signedUrl: 'https://storage.test/upload' } }))
  await page.route('**/resource', (route) => route.fulfill({ json: { ppt_url: 'https://storage.test/file', path: 'p' } }))
  await page.goto(`/dev/teacher-pages-preview?page=${name}`)
  return { uploads, created }
}

test('edit lesson: only the compressed presentation is uploaded, and the saving is shown', async ({ page }) => {
  const { uploads } = await openLesson(page, 'lesson')
  const original = pptx({ 'photo.jpg': await picture(page, 'image/jpeg'), 'scan.png': await picture(page, 'image/png', 1200, 900) })
  await page.getByLabel('Upload lesson file').setInputFiles({ name: 'angles.pptx', mimeType: 'application/octet-stream', buffer: original })
  await page.getByRole('button', { name: 'Upload File' }).click()
  await expect(page.getByText(/Lesson file saved: .* compressed to/)).toBeVisible({ timeout: 20_000 })

  expect(uploads).toHaveLength(1)
  expect(uploads[0].length).toBeLessThan(original.length / 2)
  const files = unzipSync(uploads[0])
  expect(Buffer.from(files['ppt/slides/slide1.xml']).toString()).toBe('<p:sld>Angles</p:sld>')
  expect(files['ppt/media/scan-png.jpeg'].length).toBeGreaterThan(1000)
  expect(Buffer.from(files['ppt/slides/_rels/slide1.xml.rels']).toString()).toContain('scan-png.jpeg')
})

test('create lesson: a PDF is compressed and keeps its pages', async ({ page }) => {
  const { uploads, created } = await openLesson(page, 'create-lesson')
  const doc = await PDFDocument.create()
  const image = await doc.embedJpg(await picture(page, 'image/jpeg'))
  for (let i = 0; i < 3; i += 1) doc.addPage([600, 800]).drawText(`Page ${i + 1}`)
  doc.getPage(1).drawImage(image, { x: 50, y: 100, width: 480, height: 360 })
  const original = Buffer.from(await doc.save())
  await page.getByPlaceholder('e.g., Understanding Angles').fill('Angles')
  await page.getByLabel('Upload lesson file').setInputFiles({ name: 'angles.pdf', mimeType: 'application/pdf', buffer: original })
  await page.getByRole('button', { name: 'Create Lesson' }).click()
  await expect(page.getByText(/Lesson file saved: .* compressed to/)).toBeVisible({ timeout: 20_000 })

  expect(created).toHaveLength(1)
  expect(uploads[0].length).toBeLessThan(original.length / 2)
  expect((await PDFDocument.load(uploads[0])).getPageCount()).toBe(3)
})

test('files that cannot be used are explained and nothing is created or uploaded', async ({ page }) => {
  const { uploads, created } = await openLesson(page, 'create-lesson')
  const choose = (name: string, buffer: Buffer) => page.getByLabel('Upload lesson file').setInputFiles({ name, mimeType: 'application/octet-stream', buffer })
  await page.getByPlaceholder('e.g., Understanding Angles').fill('Angles')
  await choose('old.ppt', Buffer.from('x'))
  await expect(page.getByText(/Old PPT files cannot be compressed/)).toBeVisible()
  await choose('locked.pptx', Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1]))
  await page.getByRole('button', { name: 'Create Lesson' }).click()
  await expect(page.getByText(/has a password or is protected/)).toBeVisible()
  await choose('video.pptx', pptx({ 'clip.mp4': randomBytes(26 * 1024 * 1024) }))
  await page.getByRole('button', { name: 'Create Lesson' }).click()
  await expect(page.getByText(/Videos inside the file cannot be compressed/)).toBeVisible({ timeout: 20_000 })
  expect(created).toEqual([])
  expect(uploads).toEqual([])
})

for (const [output, label, type] of [['photo', /^Screenshot/, 'image/png'], ['file', /^Upload your file/, 'image/jpeg']] as const) {
  test(`student ${output} upload: a big photo is made small enough to send`, async ({ page }) => {
    let body: Buffer | null = null
    await page.route('**/api/activities/submit-html-result', (route) => {
      body = route.request().postDataBuffer()
      return route.fulfill({ json: { passed: false } })
    })
    await page.goto(`/dev/student-level-preview?output=${output}`)
    const photo = await picture(page, type, 4000, 3000)
    expect(photo.length).toBeGreaterThan(4 * 1024 * 1024)
    await page.getByRole('button', { name: /Open activity/ }).click()
    await page.getByRole('button', { name: 'Submit Activity' }).click()
    await page.locator('input[type="file"]').setInputFiles({ name: 'photo', mimeType: type, buffer: photo })
    await expect(page.getByText(label)).toBeVisible()
    await page.getByRole('button', { name: 'Submit', exact: true }).click()
    await expect.poll(() => body?.length ?? 0, { timeout: 15_000 }).toBeGreaterThan(1000)
    expect(body!.length).toBeLessThan(4 * 1024 * 1024)
    expect(body!.includes('filename="photo.jpg"')).toBe(true)
  })
}
