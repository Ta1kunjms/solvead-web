import type { Bytes } from "./image-bytes";
import type { ImageEncoder } from "./types";

/** Resizes and re-encodes pictures with the browser's own canvas (works inside a web worker). */
export const canvasEncoder: ImageEncoder = async (source, preset, options) => {
  const bitmap =
    source.kind === "encoded"
      ? await createImageBitmap(
          new Blob([source.bytes], { type: source.mime }),
          source.keepRawColors ? { colorSpaceConversion: "none" } : undefined,
        )
      : await createImageBitmap(new ImageData(source.rgba, source.width, source.height));

  try {
    const ratio = Math.min(1, preset.maxEdge / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * ratio));
    const height = Math.max(1, Math.round(bitmap.height * ratio));
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Canvas is not available");
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, width, height);

    const mayBeTransparent = source.kind === "encoded" && source.mime !== "image/jpeg";
    const transparent = mayBeTransparent && hasTransparency(context.getImageData(0, 0, width, height).data);
    const toBytes = async (type: string, quality?: number): Promise<Bytes> =>
      new Uint8Array(await (await canvas.convertToBlob({ type, quality })).arrayBuffer());

    return {
      width,
      height,
      jpeg: transparent ? null : await toBytes("image/jpeg", preset.jpegQuality),
      png: options?.png ? await toBytes("image/png") : null,
    };
  } finally {
    bitmap.close();
  }
};

function hasTransparency(data: Uint8ClampedArray): boolean {
  for (let i = 3; i < data.length; i += 4) if (data[i] < 255) return true;
  return false;
}
