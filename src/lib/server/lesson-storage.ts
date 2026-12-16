import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { LESSON_RESOURCE_BUCKET } from "@/lib/upload-limits";
import { listAllObjects, removeObjects } from "@/lib/server/activity-storage";

const lessonFolder = (lessonId: string) => `lessons/${lessonId}`;

/** A new name for every upload: the old file keeps working until the new one is saved. */
export function newLessonFilePath(lessonId: string, extension: string): string {
  return `${lessonFolder(lessonId)}/resource-${crypto.randomUUID().slice(0, 8)}${extension}`;
}

export function isLessonFilePath(lessonId: string, path: string): boolean {
  const prefix = `${lessonFolder(lessonId)}/`;
  return path.startsWith(prefix) && /^resource-[0-9a-f]{8}\.[a-z0-9]+$/.test(path.slice(prefix.length));
}

/** Size in bytes of a stored file, or null when it is not there. */
export async function getLessonFileSize(admin: SupabaseClient, path: string): Promise<number | null> {
  const { data, error } = await admin.storage.from(LESSON_RESOURCE_BUCKET).info(path);
  return error || !data ? null : (data.size ?? null);
}

/** Deletes every stored file of a lesson, except the one to keep. */
export async function removeLessonFiles(admin: SupabaseClient, lessonId: string, keepPath?: string): Promise<void> {
  const paths = await listAllObjects(admin, LESSON_RESOURCE_BUCKET, lessonFolder(lessonId));
  await removeObjects(admin, LESSON_RESOURCE_BUCKET, paths.filter((path) => path !== keepPath));
}
