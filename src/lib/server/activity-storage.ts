import "server-only";
import AdmZip from "adm-zip";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ACTIVITY_HTML_BUCKET,
  MAX_ZIP_ENTRIES,
  MAX_ZIP_UNCOMPRESSED_BYTES,
  getContentType,
  isSafeRelativePath,
  newContentVersion,
  pickEntryHtml,
  versionedContentPath,
  versionedHtmlUrl,
} from "@/lib/activity-files";

type StorageEntry = { name: string; id: string | null };

/** Recursively lists every object path under prefix (Supabase list() is one level, paged). */
export async function listAllObjects(admin: SupabaseClient, bucket: string, prefix: string): Promise<string[]> {
  const results: string[] = [];
  const queue = [prefix.replace(/\/+$/, "")];

  while (queue.length > 0) {
    const folder = queue.shift() as string;
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await admin.storage.from(bucket).list(folder, { limit: 1000, offset });
      if (error || !data) break;
      for (const entry of data as StorageEntry[]) {
        const path = folder ? `${folder}/${entry.name}` : entry.name;
        // Folders come back without an id.
        if (entry.id === null) queue.push(path);
        else results.push(path);
      }
      if (data.length < 1000) break;
    }
  }

  return results;
}

export async function removeObjects(admin: SupabaseClient, bucket: string, paths: string[]) {
  for (let i = 0; i < paths.length; i += 500) {
    const chunk = paths.slice(i, i + 500);
    const { error } = await admin.storage.from(bucket).remove(chunk);
    if (error) console.error("Failed to remove storage objects", { bucket, count: chunk.length, error: error.message });
  }
}

/** Removes everything stored for an activity except the given version folder. */
export async function removeActivityContent(admin: SupabaseClient, activityId: string, keepVersion?: string) {
  const root = `activities/${activityId}`;
  const all = await listAllObjects(admin, ACTIVITY_HTML_BUCKET, root);
  const keepPrefix = keepVersion ? `${root}/${keepVersion}/` : null;
  const doomed = keepPrefix ? all.filter((path) => !path.startsWith(keepPrefix)) : all;
  await removeObjects(admin, ACTIVITY_HTML_BUCKET, doomed);
}

async function uploadAll(
  admin: SupabaseClient,
  files: Array<{ path: string; data: Buffer; contentType: string }>,
  concurrency = 6,
): Promise<string | null> {
  let cursor = 0;
  let failure: string | null = null;

  const worker = async () => {
    while (failure === null && cursor < files.length) {
      const file = files[cursor++];
      const { error } = await admin.storage.from(ACTIVITY_HTML_BUCKET).upload(file.path, file.data, {
        contentType: file.contentType,
        cacheControl: "31536000",
        upsert: true,
      });
      if (error) failure = `${file.path}: ${error.message}`;
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, files.length) }, worker));
  return failure;
}

export type PublishResult = { ok: true; htmlUrl: string; version: string; fileCount: number } | { ok: false; error: string };

/**
 * Validates and publishes uploaded content into a NEW version folder. The
 * previous version is untouched until the caller switches html_url and calls
 * removeActivityContent(..., newVersion), so a bad upload never breaks a
 * working activity.
 */
export async function publishActivityContent(
  admin: SupabaseClient,
  activityId: string,
  fileName: string,
  buffer: Buffer,
): Promise<PublishResult> {
  const version = newContentVersion();
  const lower = fileName.toLowerCase();
  let files: Array<{ path: string; data: Buffer; contentType: string }>;
  let entryPath: string;

  if (lower.endsWith(".zip")) {
    let zip: AdmZip;
    try {
      zip = new AdmZip(buffer);
    } catch {
      return { ok: false, error: "Invalid ZIP file" };
    }

    const entries = zip.getEntries().filter((entry) => !entry.isDirectory);
    if (entries.length === 0) return { ok: false, error: "The ZIP file is empty" };
    if (entries.length > MAX_ZIP_ENTRIES) return { ok: false, error: `ZIP has more than ${MAX_ZIP_ENTRIES} files` };

    const totalSize = entries.reduce((sum, entry) => sum + (entry.header.size || 0), 0);
    if (totalSize > MAX_ZIP_UNCOMPRESSED_BYTES) return { ok: false, error: "ZIP contents are too large when extracted" };

    const unsafe = entries.find((entry) => !isSafeRelativePath(entry.entryName));
    if (unsafe) return { ok: false, error: `Unsafe path in ZIP: ${unsafe.entryName.slice(0, 120)}` };

    const paths = entries.map((entry) => entry.entryName).filter((path) => !path.startsWith("__MACOSX/"));
    const entry = pickEntryHtml(paths);
    if (!entry) return { ok: false, error: "No HTML file found in ZIP" };
    entryPath = entry;

    try {
      files = entries
        .filter((item) => !item.entryName.startsWith("__MACOSX/"))
        .map((item) => ({
          path: versionedContentPath(activityId, version, item.entryName),
          data: item.getData(),
          contentType: getContentType(item.name),
        }));
    } catch {
      // Damaged files, or files that unpack to more than the size they declare.
      return { ok: false, error: "The ZIP file is damaged. Create it again, then upload the new one." };
    }
  } else if (lower.endsWith(".html") || lower.endsWith(".htm")) {
    entryPath = "index.html";
    files = [{ path: versionedContentPath(activityId, version, entryPath), data: buffer, contentType: getContentType(entryPath) }];
  } else {
    return { ok: false, error: "Only .html, .htm, or .zip files are supported" };
  }

  const failure = await uploadAll(admin, files);
  if (failure) {
    await removeObjects(admin, ACTIVITY_HTML_BUCKET, files.map((file) => file.path));
    return { ok: false, error: `Upload failed (${failure}). The previous version was kept.` };
  }

  return { ok: true, htmlUrl: versionedHtmlUrl(activityId, version, entryPath), version, fileCount: files.length };
}
