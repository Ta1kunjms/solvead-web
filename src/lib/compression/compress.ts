import type { Bytes } from "./image-bytes";
import { compressOffice } from "./office";
import { compressPdf } from "./pdf";
import { PRESETS, type ImageEncoder, type OnProgress } from "./types";

export type DocumentKind = "office" | "pdf";
export type CompressedDocument = { bytes: Bytes; hasVideo: boolean };

/**
 * Compresses a document, trying the stronger preset only when the first result is above
 * maxBytes. Returns the original bytes when compression does not make the file smaller.
 */
export async function compressDocument(
  input: Bytes,
  kind: DocumentKind,
  maxBytes: number,
  encode: ImageEncoder,
  onProgress?: OnProgress,
): Promise<CompressedDocument> {
  let best = input;
  // A tiny saving is not worth rewriting the file.
  const worthIt = (bytes: Bytes) => bytes.length < input.length * 0.98 && bytes.length < best.length;
  let hasVideo = false;
  for (const preset of PRESETS) {
    if (kind === "pdf") {
      const bytes = await compressPdf(input, encode, preset, onProgress);
      if (worthIt(bytes)) best = bytes;
    } else {
      const result = await compressOffice(input, encode, preset, onProgress);
      hasVideo = result.hasVideo;
      if (worthIt(result.bytes)) best = result.bytes;
    }
    if (best.length <= maxBytes) break;
  }
  return { bytes: best, hasVideo };
}
