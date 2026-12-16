/** Pure helpers for reading JPEG/PNG bytes (no browser APIs; unit-tested). */

export type Bytes = Uint8Array<ArrayBuffer>;

export type JpegInfo = { width: number; height: number; components: number; orientation: number };

const u16 = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1];
const u32 = (b: Uint8Array, i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;

export const isJpeg = (b: Uint8Array) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
export const isPng = (b: Uint8Array) => b.length > 24 && u32(b, 0) === 0x89504e47 && u32(b, 4) === 0x0d0a1a0a;

export const pngSize = (b: Uint8Array) => ({ width: u32(b, 16), height: u32(b, 20) });

/** JPEG header segments before the pixel data: marker, start (at 0xFF) and end offsets. */
function* jpegSegments(b: Uint8Array): Generator<{ marker: number; start: number; end: number }> {
  let i = 2;
  while (i + 4 <= b.length && b[i] === 0xff) {
    const marker = b[i + 1];
    if (marker === 0xff) {
      i += 1;
      continue;
    }
    if (marker === 0xda || marker === 0xd9) return;
    const end = i + 2 + u16(b, i + 2);
    if (end > b.length || end <= i + 2) return;
    yield { marker, start: i, end };
    i = end;
  }
}

const isExif = (b: Uint8Array, start: number) =>
  b[start + 4] === 0x45 && b[start + 5] === 0x78 && b[start + 6] === 0x69 && b[start + 7] === 0x66;

function exifOrientation(b: Uint8Array, start: number, end: number): number {
  const tiff = start + 10;
  if (tiff + 8 > end) return 1;
  const little = b[tiff] === 0x49;
  const r16 = (i: number) => (little ? b[i] | (b[i + 1] << 8) : u16(b, i));
  const r32 = (i: number) => (little ? (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0 : u32(b, i));
  const ifd = tiff + r32(tiff + 4);
  if (ifd + 2 > end) return 1;
  const count = r16(ifd);
  for (let n = 0; n < count; n += 1) {
    const entry = ifd + 2 + n * 12;
    if (entry + 12 > end) return 1;
    if (r16(entry) === 0x0112) {
      const value = r16(entry + 8);
      return value >= 1 && value <= 8 ? value : 1;
    }
  }
  return 1;
}

export function readJpegInfo(b: Uint8Array): JpegInfo | null {
  if (!isJpeg(b)) return null;
  let orientation = 1;
  for (const { marker, start, end } of jpegSegments(b)) {
    if (marker === 0xe1 && isExif(b, start)) orientation = exifOrientation(b, start, end);
    const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isFrame) {
      return { height: u16(b, start + 5), width: u16(b, start + 7), components: b[start + 9], orientation };
    }
  }
  return null;
}

/** Removes the Exif block, so decoding gives the stored pixels without automatic rotation. */
export function stripExif(b: Bytes): Bytes {
  for (const { marker, start, end } of jpegSegments(b)) {
    if (marker === 0xe1 && isExif(b, start)) {
      const out = new Uint8Array(b.length - (end - start));
      out.set(b.subarray(0, start));
      out.set(b.subarray(end), start);
      return stripExif(out);
    }
  }
  return b;
}

/** Puts back a minimal Exif block holding only the rotation, as the original photo had it. */
export function withOrientation(b: Bytes, orientation: number): Bytes {
  if (orientation <= 1) return b;
  // prettier-ignore
  const segment = [
    0xff, 0xe1, 0x00, 0x22, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, // APP1, length 34, "Exif\0\0"
    0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, // big-endian TIFF header
    0x00, 0x01, 0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, orientation, 0x00, 0x00, // one entry
    0x00, 0x00, 0x00, 0x00,
  ];
  const out = new Uint8Array(b.length + segment.length);
  out.set(b.subarray(0, 2));
  out.set(segment, 2);
  out.set(b.subarray(2), 2 + segment.length);
  return out;
}

/** Undoes PNG row prediction, which PDF files may use inside Flate images. Null if the data does not fit. */
export function undoPngPrediction(data: Uint8Array, rowBytes: number, rows: number, pixelBytes: number): Bytes | null {
  if (data.length < (rowBytes + 1) * rows) return null;
  const out = new Uint8Array(rowBytes * rows);
  for (let y = 0; y < rows; y += 1) {
    const filter = data[y * (rowBytes + 1)];
    if (filter > 4) return null;
    const from = y * (rowBytes + 1) + 1;
    const to = y * rowBytes;
    for (let x = 0; x < rowBytes; x += 1) {
      const left = x >= pixelBytes ? out[to + x - pixelBytes] : 0;
      const up = y > 0 ? out[to + x - rowBytes] : 0;
      const corner = x >= pixelBytes && y > 0 ? out[to + x - rowBytes - pixelBytes] : 0;
      let predicted = 0;
      if (filter === 1) predicted = left;
      else if (filter === 2) predicted = up;
      else if (filter === 3) predicted = (left + up) >> 1;
      else if (filter === 4) {
        const estimate = left + up - corner;
        const dLeft = Math.abs(estimate - left);
        const dUp = Math.abs(estimate - up);
        const dCorner = Math.abs(estimate - corner);
        predicted = dLeft <= dUp && dLeft <= dCorner ? left : dUp <= dCorner ? up : corner;
      }
      out[to + x] = data[from + x] + predicted;
    }
  }
  return out;
}
