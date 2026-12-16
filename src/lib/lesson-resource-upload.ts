import { compressFile, type CompressedFile } from "@/lib/compression/client";
import { formatFileSize, lessonFileTypeError, MAX_LESSON_FILE_BYTES } from "@/lib/upload-limits";

export type ResourceUploadProgress = (percent: number) => void;

export type SignedUrlResponse = {
  path?: string;
  token?: string;
  signedUrl?: string;
};

export type FinalizeResponse = {
  ppt_url?: string;
  html_url?: string;
  path?: string;
};

export class ResourceUploadError extends Error {
  status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "ResourceUploadError";
    this.status = status;
  }
}

type UploadToSignedUrlParams = {
  signUrl: string;
  finalizeUrl: string;
  file: File;
  onProgress?: ResourceUploadProgress;
};

export async function uploadToSignedUrl({
  signUrl,
  finalizeUrl,
  file,
  onProgress,
}: UploadToSignedUrlParams): Promise<{ path: string; url: string }> {
  const signResponse = await fetch(signUrl);
  const signBody = (await signResponse.json().catch(() => ({}))) as SignedUrlResponse & {
    error?: string;
  };
  if (!signResponse.ok) {
    throw new ResourceUploadError(
      signBody.error || `Could not start upload (HTTP ${signResponse.status})`,
      signResponse.status,
    );
  }

  const { path, token, signedUrl } = signBody;
  if (!path || !token || !signedUrl) {
    throw new ResourceUploadError("Upload service did not return a valid signed URL");
  }

  const contentType = file.type || "application/octet-stream";

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", signedUrl);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0 && onProgress) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        if (onProgress) onProgress(100);
        resolve();
      } else {
        let message = `Upload failed (HTTP ${xhr.status})`;
        try {
          const body = JSON.parse(xhr.responseText);
          if (body?.message) message = body.message;
        } catch {
          if (xhr.responseText) message = xhr.responseText;
        }
        reject(new ResourceUploadError(message, xhr.status));
      }
    };
    xhr.onerror = () => reject(new ResourceUploadError("Network error during upload"));
    xhr.onabort = () => reject(new ResourceUploadError("Upload aborted"));
    xhr.send(file);
  });

  const finalizeResponse = await fetch(finalizeUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path }),
  });

  const finalizeBody = (await finalizeResponse.json().catch(() => ({}))) as FinalizeResponse;
  if (!finalizeResponse.ok) {
    throw new ResourceUploadError(
      (finalizeBody as { error?: string })?.error ||
        `Upload finished but the link could not be saved (HTTP ${finalizeResponse.status})`,
      finalizeResponse.status,
    );
  }

  const publicUrl = finalizeBody.ppt_url || finalizeBody.html_url;
  if (!publicUrl) {
    throw new ResourceUploadError("Upload service did not return a file URL");
  }

  return { path, url: publicUrl };
}

export type ResourceUploadResult = {
  path: string;
  ppt_url: string;
};

/**
 * Checks the file type and compresses the file on the teacher's computer. Only the result
 * is ever uploaded; the original is never sent.
 */
export async function prepareLessonFile(file: File, onProgress?: ResourceUploadProgress): Promise<CompressedFile> {
  const typeError = lessonFileTypeError(file.name);
  if (typeError) throw new ResourceUploadError(typeError);
  return compressFile(file, { maxBytes: MAX_LESSON_FILE_BYTES, onProgress });
}

/** "Lesson file saved: 48.0 MB compressed to 9.1 MB." */
export function describeSavedFile({ file, originalSize }: CompressedFile): string {
  return file.size < originalSize
    ? `Lesson file saved: ${formatFileSize(originalSize)} compressed to ${formatFileSize(file.size)}.`
    : `Lesson file saved (${formatFileSize(file.size)}).`;
}

export async function uploadLessonResource(params: {
  lessonId: string;
  prepared: CompressedFile;
  onProgress?: ResourceUploadProgress;
}): Promise<ResourceUploadResult> {
  const { lessonId, prepared, onProgress } = params;
  const { path, url } = await uploadToSignedUrl({
    signUrl: `/api/teacher/lessons/${lessonId}/resource/upload-url?name=${encodeURIComponent(prepared.file.name)}`,
    finalizeUrl: `/api/teacher/lessons/${lessonId}/resource`,
    file: prepared.file,
    onProgress,
  });
  return { path, ppt_url: url };
}
