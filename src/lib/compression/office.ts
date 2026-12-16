import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from "fflate";
import { isJpeg, isPng, pngSize, readJpegInfo, stripExif, withOrientation, type Bytes } from "./image-bytes";
import { CompressionError, LOSSY_SWITCH_RATIO, MAX_PIXELS, type ImageEncoder, type OnProgress, type Preset } from "./types";

const CONTENT_TYPES = "[Content_Types].xml";
const ALREADY_COMPRESSED = /\.(jpe?g|png|gif|mp4|m4v|mov|wmv|avi|mp3|m4a|wma)$/i;
const VIDEO = /\.(mp4|m4v|mov|wmv|avi|mpe?g)$/i;

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * PPTX, DOCX and XLSX files are ZIP archives. Only the pictures in their media folder are
 * made smaller; slides, text, animations and charts keep their exact content.
 */
export async function compressOffice(
  input: Bytes,
  encode: ImageEncoder,
  preset: Preset,
  onProgress?: OnProgress,
): Promise<{ bytes: Bytes; hasVideo: boolean }> {
  // Password-protected Office files are stored in the old container format instead of ZIP.
  if (input[0] === 0xd0 && input[1] === 0xcf && input[2] === 0x11 && input[3] === 0xe0) throw new CompressionError("protected");

  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(input);
  } catch {
    throw new CompressionError("damaged");
  }
  if (!files[CONTENT_TYPES]) throw new CompressionError("damaged");

  const names = Object.keys(files).filter((name) => !name.endsWith("/"));
  const output = new Map<string, Uint8Array>(names.map((name) => [name, files[name]]));
  const media = names.filter((name) => /(^|\/)media\/[^/]+$/i.test(name));
  const contentTypes = strFromU8(files[CONTENT_TYPES]);
  let usesJpeg = false;

  for (const [index, name] of media.entries()) {
    onProgress?.(index, media.length);
    const original = files[name] as Bytes;
    try {
      if (isJpeg(original)) {
        const info = readJpegInfo(original);
        // Four-color (print) JPEGs do not survive a browser canvas.
        if (!info || info.components === 4 || info.width * info.height > MAX_PIXELS) continue;
        const { jpeg } = await encode({ kind: "encoded", bytes: stripExif(original), mime: "image/jpeg" }, preset);
        if (!jpeg) continue;
        const next = withOrientation(jpeg, info.orientation);
        if (next.length < original.length * 0.95) output.set(name, next);
      } else if (isPng(original) && /\.png$/i.test(name)) {
        const size = pngSize(original);
        if (size.width * size.height > MAX_PIXELS) continue;
        const shrinks = Math.max(size.width, size.height) > preset.maxEdge;
        const result = await encode({ kind: "encoded", bytes: original, mime: "image/png" }, preset, { png: shrinks });
        const best = result.png && result.png.length < original.length * 0.95 ? result.png : original;
        output.set(name, best);

        const canRename = !contentTypes.includes(`"/${name}"`) && /<Types[^>]*>/.test(contentTypes);
        if (result.jpeg && canRename && result.jpeg.length < best.length * LOSSY_SWITCH_RATIO) {
          const target = `${name.replace(/\.png$/i, "")}-png.jpeg`;
          if (!output.has(target) && renameInRels(output, name, target)) {
            output.delete(name);
            output.set(target, result.jpeg);
            usesJpeg = true;
          }
        }
      }
    } catch {
      // A picture the browser cannot read stays exactly as it was.
    }
  }
  onProgress?.(media.length, media.length);

  if (usesJpeg && !/<Default[^>]*Extension="jpeg"/i.test(contentTypes)) {
    const withJpeg = contentTypes.replace(/<Types[^>]*>/, (tag) => `${tag}<Default Extension="jpeg" ContentType="image/jpeg"/>`);
    output.set(CONTENT_TYPES, strToU8(withJpeg));
  }

  const archive: Zippable = {};
  // Office expects the content list first.
  for (const name of [CONTENT_TYPES, ...[...output.keys()].filter((key) => key !== CONTENT_TYPES)]) {
    archive[name] = [output.get(name)!, { level: ALREADY_COMPRESSED.test(name) ? 0 : 9 }];
  }
  return { bytes: zipSync(archive) as Bytes, hasVideo: media.some((name) => VIDEO.test(name)) };
}

/** Points every slide that used the old picture at the new one. False if nothing referred to it. */
function renameInRels(files: Map<string, Uint8Array>, from: string, to: string): boolean {
  const root = from.slice(0, from.search(/media\/[^/]+$/i));
  const oldName = from.split("/").pop()!;
  const newName = to.split("/").pop()!;
  const pattern = new RegExp(`(Target=["'](?:[^"']*/)?media/)${escapeRegExp(oldName)}(?=["'])`, "g");
  let found = false;
  for (const [name, data] of files) {
    if (!name.startsWith(root) || !name.endsWith(".rels")) continue;
    const xml = strFromU8(data);
    const next = xml.replace(pattern, (_match, prefix: string) => `${prefix}${newName}`);
    if (next !== xml) {
      files.set(name, strToU8(next));
      found = true;
    }
  }
  return found;
}
