import type { Bytes } from "./image-bytes";

export type CompressionErrorCode = "protected" | "damaged";

export class CompressionError extends Error {
  constructor(public code: CompressionErrorCode) {
    super(code);
    this.name = "CompressionError";
  }
}

export type Preset = {
  /** Longest side of a picture, in pixels. */
  maxEdge: number;
  jpegQuality: number;
};

/** Pictures stay sharp on a full screen; the second preset is only tried if the file is still too big. */
export const PRESETS: Preset[] = [
  { maxEdge: 1920, jpegQuality: 0.8 },
  { maxEdge: 1280, jpegQuality: 0.65 },
];

export type ImageSource =
  | { kind: "encoded"; bytes: Bytes; mime: string; keepRawColors?: boolean }
  | { kind: "pixels"; rgba: Uint8ClampedArray<ArrayBuffer>; width: number; height: number };

export type ImageResult = {
  width: number;
  height: number;
  /** Null when the picture has see-through parts, which JPEG cannot store. */
  jpeg: Bytes | null;
  /** Only made on request. */
  png: Bytes | null;
};

/** Resizes and re-encodes one picture. Passed in so the file formats can be tested without a browser. */
export type ImageEncoder = (source: ImageSource, preset: Preset, options?: { png?: boolean }) => Promise<ImageResult>;

export type OnProgress = (done: number, total: number) => void;

/** Re-encoding a drawing or screenshot as JPEG softens it, so only do it for a clear saving. */
export const LOSSY_SWITCH_RATIO = 0.6;

/** Bigger pictures than this could crash the browser tab, so they are left alone. */
export const MAX_PIXELS = 120_000_000;
