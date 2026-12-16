import { zlibSync } from "fflate";
import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  type PDFContext,
  type PDFObject,
} from "pdf-lib";
import { readJpegInfo, stripExif, undoPngPrediction, type Bytes } from "./image-bytes";
import { CompressionError, LOSSY_SWITCH_RATIO, MAX_PIXELS, type ImageEncoder, type ImageResult, type OnProgress, type Preset } from "./types";

const name = (value: string) => PDFName.of(value);

/**
 * Makes the pictures inside a PDF smaller. Text, fonts, links and drawings are not touched,
 * so text stays sharp and selectable. Pictures in unusual formats are left as they are.
 */
export async function compressPdf(input: Bytes, encode: ImageEncoder, preset: Preset, onProgress?: OnProgress): Promise<Bytes> {
  let doc: PDFDocument;
  let pages: number;
  try {
    doc = await PDFDocument.load(input, { updateMetadata: false });
    pages = doc.getPageCount();
  } catch (error) {
    // pdf-lib's own error classes lose their type when compiled, so check the message.
    throw new CompressionError(/is encrypted/i.test(String(error)) ? "protected" : "damaged");
  }
  if (pages === 0) throw new CompressionError("damaged");

  const { context } = doc;
  const streams = context
    .enumerateIndirectObjects()
    .filter((entry): entry is [PDFRef, PDFRawStream] => entry[1] instanceof PDFRawStream);

  // Transparency masks must stay one-color images of the same kind.
  const masks = new Set<string>();
  for (const [, stream] of streams) {
    for (const key of ["SMask", "Mask"]) {
      const value = stream.dict.get(name(key));
      if (value instanceof PDFRef) masks.add(value.toString());
    }
  }

  const images = streams.filter(([ref, stream]) => stream.dict.lookup(name("Subtype")) === name("Image") && !masks.has(ref.toString()));
  for (const [index, [ref, stream]] of images.entries()) {
    onProgress?.(index, images.length);
    try {
      const next = await compressImage(context, stream, encode, preset);
      if (next) context.assign(ref, next);
    } catch {
      // A picture that cannot be read stays exactly as it was.
    }
  }
  onProgress?.(images.length, images.length);

  // Some programs store page content without any compression.
  for (const [ref, stream] of streams) {
    if (stream.dict.has(name("Filter")) || stream.dict.lookup(name("Type")) === name("Metadata") || stream.contents.length < 200) continue;
    const packed = zlibSync(stream.contents, { level: 9 });
    if (packed.length >= stream.contents.length) continue;
    stream.dict.set(name("Filter"), name("FlateDecode"));
    stream.dict.delete(name("DecodeParms"));
    context.assign(ref, PDFRawStream.of(stream.dict, packed));
  }

  const output = (await doc.save({ updateFieldAppearances: false })) as Bytes;
  // Never hand back a file that lost pages.
  const check = await PDFDocument.load(output, { updateMetadata: false }).catch(() => null);
  return check?.getPageCount() === pages ? output : input;
}

async function compressImage(context: PDFContext, stream: PDFRawStream, encode: ImageEncoder, preset: Preset): Promise<PDFRawStream | null> {
  const { dict } = stream;
  const number = (key: string) => {
    const value = dict.lookup(name(key));
    return value instanceof PDFNumber ? value.asNumber() : 0;
  };
  const width = number("Width");
  const height = number("Height");
  if (!width || !height || width * height > MAX_PIXELS) return null;
  if (number("BitsPerComponent") !== 8 || dict.has(name("Decode")) || dict.has(name("ImageMask"))) return null;
  // A list here means "treat this exact color as see-through", which JPEG would blur.
  if (dict.lookup(name("Mask")) instanceof PDFArray) return null;
  const softMask = dict.lookup(name("SMask"));
  if (softMask instanceof PDFRawStream && softMask.dict.has(name("Matte"))) return null;

  const channels = colorChannels(dict.lookup(name("ColorSpace")));
  if (!channels) return null;

  const filter = dict.lookup(name("Filter"));
  const filters = filter instanceof PDFArray ? filter.asArray().map((entry) => context.lookup(entry) ?? entry) : filter ? [filter] : [];
  const isJpeg = filters.at(-1) === name("DCTDecode");
  const data = unwrap(stream, isJpeg ? filters.slice(0, -1) : filters);
  if (!data) return null;
  let result: ImageResult;
  let mustBeat: number;

  if (isJpeg) {
    if (dict.has(name("DecodeParms"))) return null;
    const info = readJpegInfo(data);
    if (!info || info.components !== channels) return null;
    // PDF viewers ignore photo rotation tags and use the PDF's own color profile.
    result = await encode({ kind: "encoded", bytes: stripExif(data), mime: "image/jpeg", keepRawColors: true }, preset);
    mustBeat = stream.contents.length * 0.95;
  } else {
    const pixels = readPixels(data, dict, width, height, channels);
    if (!pixels) return null;
    result = await encode({ kind: "pixels", rgba: toRgba(pixels, channels, width * height), width, height }, preset);
    mustBeat = stream.contents.length * LOSSY_SWITCH_RATIO;
  }

  if (!result.jpeg || result.jpeg.length >= mustBeat) return null;

  dict.set(name("Filter"), name("DCTDecode"));
  dict.delete(name("DecodeParms"));
  dict.set(name("Width"), PDFNumber.of(result.width));
  dict.set(name("Height"), PDFNumber.of(result.height));
  // Browsers always write three-channel JPEGs.
  if (channels === 1) dict.set(name("ColorSpace"), name("DeviceRGB"));
  return PDFRawStream.of(dict, result.jpeg);
}

const LOSSLESS_FILTERS = new Set(["FlateDecode", "ASCII85Decode", "ASCIIHexDecode"].map(name));

/** Removes the lossless layers around a picture. Null when a layer is of another kind. */
function unwrap(stream: PDFRawStream, filters: PDFObject[]): Bytes | null {
  if (filters.length === 0) return stream.contents as Bytes;
  if (!filters.every((filter) => LOSSLESS_FILTERS.has(filter as PDFName))) return null;
  const dict = stream.dict.clone();
  dict.set(name("Filter"), dict.context.obj(filters));
  dict.delete(name("DecodeParms"));
  return new Uint8Array(decodePDFRawStream(PDFRawStream.of(dict, stream.contents)).decode());
}

/** 3 for RGB pictures, 1 for grey ones, null for anything else (print colors, palettes). */
function colorChannels(space: PDFObject | undefined): 1 | 3 | null {
  if (space === name("DeviceRGB")) return 3;
  if (space === name("DeviceGray")) return 1;
  if (!(space instanceof PDFArray)) return null;
  const kind = space.lookup(0);
  if (kind === name("CalRGB")) return 3;
  if (kind === name("CalGray")) return 1;
  if (kind === name("ICCBased")) {
    const profile = space.lookup(1);
    const n = profile instanceof PDFRawStream ? profile.dict.lookup(name("N")) : undefined;
    const count = n instanceof PDFNumber ? n.asNumber() : 0;
    return count === 3 || count === 1 ? count : null;
  }
  return null;
}

function readPixels(raw: Uint8Array, dict: PDFDict, width: number, height: number, channels: number): Uint8Array | null {
  const rowBytes = width * channels;
  const entry = dict.lookup(name("DecodeParms"));
  // One entry per filter; only the last one (the picture itself) matters here.
  const parms = entry instanceof PDFArray ? entry.lookup(entry.size() - 1) : entry;
  if (parms instanceof PDFDict) {
    const read = (key: string, fallback: number) => {
      const value = parms.lookup(name(key));
      return value instanceof PDFNumber ? value.asNumber() : fallback;
    };
    const predictor = read("Predictor", 1);
    if (predictor >= 10) {
      if (read("Colors", 1) !== channels || read("Columns", 1) !== width || read("BitsPerComponent", 8) !== 8) return null;
      return undoPngPrediction(raw, rowBytes, height, channels);
    }
    if (predictor !== 1) return null;
  }
  return raw.length >= rowBytes * height ? raw : null;
}

function toRgba(pixels: Uint8Array, channels: number, count: number): Uint8ClampedArray<ArrayBuffer> {
  const rgba = new Uint8ClampedArray(count * 4);
  for (let i = 0; i < count; i += 1) {
    const from = i * channels;
    rgba[i * 4] = pixels[from];
    rgba[i * 4 + 1] = pixels[channels === 3 ? from + 1 : from];
    rgba[i * 4 + 2] = pixels[channels === 3 ? from + 2 : from];
    rgba[i * 4 + 3] = 255;
  }
  return rgba;
}
