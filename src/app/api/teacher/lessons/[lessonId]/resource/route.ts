import { NextRequest, NextResponse } from "next/server";
import { isUuid, jsonError, requireTeacher } from "@/lib/server/auth";
import { getLessonFileSize, isLessonFilePath, removeLessonFiles } from "@/lib/server/lesson-storage";
import { formatFileSize, LESSON_RESOURCE_BUCKET, lessonFileTypeError, MAX_LESSON_FILE_BYTES } from "@/lib/upload-limits";

type Params = { lessonId: string };

async function loadLesson(params: Promise<Params>) {
  const auth = await requireTeacher();
  if (!auth.ok) return { ok: false as const, response: auth.response };
  const { lessonId } = await params;
  if (!isUuid(lessonId)) return { ok: false as const, response: jsonError("Lesson not found", 404) };
  const { data: lesson } = await auth.supabase.from("lessons").select("id").eq("id", lessonId).maybeSingle();
  if (!lesson) return { ok: false as const, response: jsonError("Lesson not found", 404) };
  return { ok: true as const, supabase: auth.supabase, admin: auth.admin, lessonId };
}

/** Links an uploaded file to its lesson, then deletes the file it replaces. */
export async function POST(request: NextRequest, { params }: { params: Promise<Params> }) {
  const context = await loadLesson(params);
  if (!context.ok) return context.response;
  const { supabase, admin, lessonId } = context;

  const payload = (await request.json().catch(() => null)) as { path?: unknown } | null;
  const path = typeof payload?.path === "string" ? payload.path.trim() : "";
  if (!isLessonFilePath(lessonId, path)) return jsonError("Resource path does not match this lesson", 400);

  const typeError = lessonFileTypeError(path);
  if (typeError) return jsonError(typeError, 400);

  // The browser compresses the file; check the real stored size here as well.
  const size = await getLessonFileSize(admin, path);
  if (size === null) return jsonError("The uploaded file was not found. Please upload it again.", 400);
  if (size > MAX_LESSON_FILE_BYTES) {
    await admin.storage.from(LESSON_RESOURCE_BUCKET).remove([path]);
    return jsonError(`The file is ${formatFileSize(size)}. The limit is ${formatFileSize(MAX_LESSON_FILE_BYTES)}.`, 400);
  }

  const { data } = admin.storage.from(LESSON_RESOURCE_BUCKET).getPublicUrl(path);
  const { error } = await supabase.from("lessons").update({ ppt_url: data.publicUrl }).eq("id", lessonId);
  if (error) {
    await admin.storage.from(LESSON_RESOURCE_BUCKET).remove([path]);
    return jsonError(error.message, 500);
  }

  await removeLessonFiles(admin, lessonId, path);
  return NextResponse.json({ ppt_url: data.publicUrl, path, size });
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<Params> }) {
  const context = await loadLesson(params);
  if (!context.ok) return context.response;
  const { supabase, admin, lessonId } = context;

  const { error } = await supabase.from("lessons").update({ ppt_url: null }).eq("id", lessonId);
  if (error) return jsonError(error.message, 500);

  await removeLessonFiles(admin, lessonId);
  return NextResponse.json({ ppt_url: null });
}
