import { PDFDocument, PDFName, PDFRawStream } from 'pdf-lib'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { readJpegInfo, stripExif, undoPngPrediction, withOrientation, type Bytes } from '../../src/lib/compression/image-bytes'
import { compressOffice } from '../../src/lib/compression/office'
import { compressPdf } from '../../src/lib/compression/pdf'
import { compressDocument } from '../../src/lib/compression/compress'
import { PRESETS, type ImageEncoder, type Preset } from '../../src/lib/compression/types'
import { lessonFileTypeError } from '../../src/lib/upload-limits'

// Runs in Node, so a fake encoder stands in for the browser canvas. Real pictures are covered by e2e/lesson-upload.spec.ts.
const bytes = (...parts: Array<number[] | Uint8Array>) => Uint8Array.from(parts.flatMap((part) => [...part])) as Bytes
const jpeg = (size: number, { components = 3 } = {}) =>
  bytes([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0x0b, 0xb8, 0x0f, 0xa0, components, 1, 0x11, 0, 2, 0x11, 0, 3, 0x11, 0, 0xff, 0xda], new Uint8Array(size))
const png = (size: number, width = 400) => bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, width >> 8, width & 255, 0, 0, 1, 0], new Uint8Array(size))
const small = jpeg(100)
const encoder = (jpegResult: Bytes | null = small) =>
  jest.fn<ReturnType<ImageEncoder>, Parameters<ImageEncoder>>(async () => ({ width: 800, height: 600, jpeg: jpegResult, png: null }))

const TYPES = '<?xml version="1.0"?><Types xmlns="x"><Default Extension="png" ContentType="image/png"/></Types>'
const pptx = (media: Record<string, Uint8Array>) =>
  zipSync({
    '[Content_Types].xml': strToU8(TYPES),
    'ppt/slides/slide1.xml': strToU8('<p:sld>Angles</p:sld>'),
    'ppt/slides/_rels/slide1.xml.rels': strToU8(Object.keys(media).map((name) => `<Relationship Target="../${name.replace('ppt/', '')}"/>`).join('')),
    ...media,
  }) as Bytes
const run = async (file: Bytes, encode = encoder()) => unzipSync((await compressOffice(file, encode, PRESETS[0])).bytes)

describe('image bytes', () => {
  it('reads size and color channels, and round-trips the photo rotation', () => {
    expect(readJpegInfo(small)).toEqual({ width: 4000, height: 3000, components: 3, orientation: 1 })
    const rotated = withOrientation(small, 6)
    expect(readJpegInfo(rotated)?.orientation).toBe(6)
    expect(stripExif(rotated)).toEqual(small)
  })

  it('undoes every PNG row filter', () => {
    // Two pixels of one byte per row: none, left, up, average, paeth.
    const data = Uint8Array.from([0, 10, 20, 1, 5, 5, 2, 1, 1, 3, 3, 0, 4, 1, 1])
    expect([...undoPngPrediction(data, 2, 5, 1)!]).toEqual([10, 20, 5, 10, 6, 11, 6, 8, 7, 9])
    expect(undoPngPrediction(data, 4, 5, 1)).toBeNull()
  })
})

describe('Office files', () => {
  it('shrinks photos and keeps slides unchanged', async () => {
    const files = await run(pptx({ 'ppt/media/a.jpg': jpeg(5000) }))
    expect(files['ppt/media/a.jpg']).toEqual(small)
    expect(strFromU8(files['ppt/slides/slide1.xml'])).toBe('<p:sld>Angles</p:sld>')
  })

  it('stores an opaque PNG as JPEG and updates the slide that uses it', async () => {
    const files = await run(pptx({ 'ppt/media/a.png': png(5000) }))
    expect(files['ppt/media/a.png']).toBeUndefined()
    expect(files['ppt/media/a-png.jpeg']).toEqual(small)
    expect(strFromU8(files['ppt/slides/_rels/slide1.xml.rels'])).toContain('Target="../media/a-png.jpeg"')
    expect(strFromU8(files['[Content_Types].xml'])).toContain('Extension="jpeg"')
  })

  it.each([
    ['see-through PNG', 'ppt/media/a.png', png(5000), null],
    ['print-color JPEG', 'ppt/media/a.jpg', jpeg(5000, { components: 4 }), small],
    ['picture that would grow', 'ppt/media/a.jpg', small, jpeg(9000)],
  ])('keeps a %s as it is', async (_label, name, original, result) => {
    expect((await run(pptx({ [name]: original }), encoder(result)))[name]).toEqual(original)
  })

  it('reports videos, passwords and damage', async () => {
    const video = await compressOffice(pptx({ 'ppt/media/clip.mp4': new Uint8Array(50) }), encoder(), PRESETS[0])
    expect(video.hasVideo).toBe(true)
    await expect(run(bytes([0xd0, 0xcf, 0x11, 0xe0]))).rejects.toMatchObject({ code: 'protected' })
    await expect(run(bytes([1, 2, 3]))).rejects.toMatchObject({ code: 'damaged' })
  })
})

describe('PDF files', () => {
  async function pdfWith(dict: Record<string, unknown>, data: Uint8Array) {
    const doc = await PDFDocument.create()
    doc.addPage().drawText('Selectable text')
    doc.context.register(doc.context.stream(data, { Type: 'XObject', Subtype: 'Image', Width: 4000, Height: 3000, BitsPerComponent: 8, ...dict } as never))
    return (await doc.save()) as Bytes
  }
  const image = async (file: Bytes) => {
    const doc = await PDFDocument.load(file)
    return doc.context.enumerateIndirectObjects().map(([, object]) => object).find((object): object is PDFRawStream => object instanceof PDFRawStream && object.dict.get(PDFName.of('Subtype')) === PDFName.of('Image'))!
  }

  it('shrinks photos, including grey ones', async () => {
    const color = await image(await compressPdf(await pdfWith({ ColorSpace: 'DeviceRGB', Filter: 'DCTDecode' }, jpeg(5000)), encoder(), PRESETS[0]))
    expect(color.contents).toEqual(small)
    expect(String(color.dict.get(PDFName.of('Width')))).toBe('800')
    const grey = await image(await compressPdf(await pdfWith({ ColorSpace: 'DeviceGray', Filter: 'DCTDecode' }, jpeg(5000, { components: 1 })), encoder(), PRESETS[0]))
    expect(String(grey.dict.get(PDFName.of('ColorSpace')))).toBe('/DeviceRGB')
  })

  it('keeps print-color pictures as they are', async () => {
    const original = jpeg(5000, { components: 4 })
    const encode = encoder()
    expect((await image(await compressPdf(await pdfWith({ ColorSpace: 'DeviceCMYK', Filter: 'DCTDecode' }, original), encode, PRESETS[0]))).contents).toEqual(original)
    expect(encode).not.toHaveBeenCalled()
  })

  it('refuses a damaged file', async () => {
    await expect(compressPdf(strToU8('%PDF-1.7 broken') as Bytes, encoder(), PRESETS[0])).rejects.toMatchObject({ code: 'damaged' })
  })
})

describe('compressDocument', () => {
  it('tries harder only when the file is still above the limit', async () => {
    const presets: Preset[] = []
    const encode: ImageEncoder = async (_source, preset) => {
      presets.push(preset)
      return { width: 1, height: 1, jpeg: jpeg(preset === PRESETS[0] ? 3000 : 100), png: null }
    }
    // Noise does not shrink by zipping alone, like a real photo.
    let seed = 1
    const noise = Uint8Array.from({ length: 9000 }, () => (seed = (seed * 48271) % 2147483647) & 255)
    const random = bytes(jpeg(0), noise)
    const file = pptx({ 'ppt/media/a.jpg': random })
    await compressDocument(file, 'office', 1_000_000, encode)
    expect(presets).toEqual([PRESETS[0]])
    presets.length = 0
    const result = await compressDocument(file, 'office', 2500, encode)
    expect(presets).toEqual(PRESETS)
    expect(result.bytes.length).toBeLessThan(2500)
  })
})

describe('lesson file types', () => {
  it('accepts new formats and explains old ones', () => {
    expect(lessonFileTypeError('Angles.PPTX')).toBeNull()
    expect(lessonFileTypeError('notes.pdf')).toBeNull()
    expect(lessonFileTypeError('old.ppt')).toContain('PPTX or PDF')
    expect(lessonFileTypeError('virus.exe')).toContain('not supported')
  })
})
