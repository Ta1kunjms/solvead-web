import { NextRequest, NextResponse } from "next/server";
import { isUuid, jsonError, requireTeacher } from "@/lib/server/auth";
import { newLessonFilePath } from "@/lib/server/lesson-storage";
import { getFileExtension, LESSON_RESOURCE_BUCKET, lessonFileTypeError } from "@/lib/upload-limits";

type Params = { lessonId: string };

/** Gives the browser a one-time link to upload a compressed lesson file straight to storage. */
export async function GET(request: NextRequest, { params }: { params: Promise<Params> }) {
  const auth = await requireTeacher();
  if (!auth.ok) return auth.response;
  const { supabase, admin } = auth;
  const { lessonId } = await params;
  if (!isUuid(lessonId)) return jsonError("Lesson not found", 404);

  const fileName = request.nextUrl.searchParams.get("name")?.trim() ?? "";
  if (!fileName) return jsonError("Missing 'name' query parameter", 400);
  const typeError = lessonFileTypeError(fileName);
  if (typeError) return jsonError(typeError, 400);

  const { data: lesson } = await supabase.from("lessons").select("id").eq("id", lessonId).maybeSingle();
  if (!lesson) return jsonError("Lesson not found", 404);

  const { data, error } = await admin.storage
    .from(LESSON_RESOURCE_BUCKET)
    .createSignedUploadUrl(newLessonFilePath(lessonId, getFileExtension(fileName)));
  if (error || !data) return jsonError(error?.message ?? "Failed to create signed upload URL", 500);

  return NextResponse.json({ path: data.path, token: data.token, signedUrl: data.signedUrl });
}
