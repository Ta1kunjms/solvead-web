"use client";

import { formatFileSize, getFileExtension, MAX_STUDENT_UPLOAD_BYTES } from "@/lib/upload-limits";
import type { DocumentKind } from "./compress";
import type { WorkerRequest, WorkerResponse } from "./compress.worker";
import type { Bytes } from "./image-bytes";

/** Files are compressed here, in the browser, so the original never leaves the person's device. */

const KINDS: Record<string, DocumentKind> = { ".pptx": "office", ".docx": "office", ".xlsx": "office", ".pdf": "pdf" };
const MAX_SOURCE_BYTES = 300 * 1024 * 1024;

const MESSAGES = {
  protected: "This file has a password or is protected. Save a copy without protection, then upload that copy.",
  damaged: "This file could not be read. It may be damaged. Open it on your computer, save it again, then upload the new copy.",
  failed: "This file could not be compressed in this browser. Update your browser, or try Chrome or Edge on a computer.",
};

export type CompressedFile = { file: File; originalSize: number };

export async function compressFile(
  file: File,
  { maxBytes, onProgress }: { maxBytes: number; onProgress?: (percent: number) => void },
): Promise<CompressedFile> {
  const kind = KINDS[getFileExtension(file.name)];
  let output = file;
  let hasVideo = false;

  if (kind) {
    if (file.size > MAX_SOURCE_BYTES) {
      throw new Error(`This file is ${formatFileSize(file.size)}. Files above ${formatFileSize(MAX_SOURCE_BYTES)} are too big to compress here.`);
    }
    const result = await runWorker({ bytes: new Uint8Array(await file.arrayBuffer()), kind, maxBytes }, onProgress);
    hasVideo = result.hasVideo;
    if (result.bytes.length < file.size) output = new File([result.bytes], file.name, { type: file.type });
  }

  if (output.size > maxBytes) {
    const after = output.size < file.size ? " after compressing" : "";
    const advice = hasVideo
      ? "Videos inside the file cannot be compressed. Remove them and share a YouTube or Google Drive link instead."
      : "Split it into smaller files, or share a Google Drive link instead.";
    throw new Error(`The file is ${formatFileSize(output.size)}${after}, and the limit is ${formatFileSize(maxBytes)}. ${advice}`);
  }
  return { file: output, originalSize: file.size };
}

function runWorker(request: WorkerRequest, onProgress?: (percent: number) => void) {
  return new Promise<{ bytes: Bytes; hasVideo: boolean }>((resolve, reject) => {
    const worker = new Worker(new URL("./compress.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<WorkerResponse>) => {
      if (data.type === "progress") {
        onProgress?.(data.percent);
        return;
      }
      worker.terminate();
      if (data.type === "done") resolve(data);
      else reject(new Error(MESSAGES[data.code]));
    };
    worker.onerror = () => {
      worker.terminate();
      reject(new Error(MESSAGES.failed));
    };
    worker.postMessage(request, [request.bytes.buffer]);
  });
}

/** Photos and screenshots: at most 1920px on the longest side, saved as JPEG when that is smaller. */
export async function compressPhoto(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file);
    const ratio = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], `${file.name.replace(/\.[^.]+$/, "")}.jpg`, { type: "image/jpeg" });
  } catch {
    // Not a readable picture: the normal checks explain what is wrong.
    return file;
  }
}

/** Student files may be of any type: what cannot be compressed is sent as it is, if it is small enough. */
export async function compressStudentFile(file: File): Promise<{ file: File } | { error: string }> {
  if (/^image\/(jpeg|png|webp)$/.test(file.type)) file = await compressPhoto(file);
  try {
    return await compressFile(file, { maxBytes: MAX_STUDENT_UPLOAD_BYTES });
  } catch (error) {
    if (file.size <= MAX_STUDENT_UPLOAD_BYTES) return { file };
    return { error: error instanceof Error ? error.message : "The file could not be prepared. Please try another file." };
  }
}
