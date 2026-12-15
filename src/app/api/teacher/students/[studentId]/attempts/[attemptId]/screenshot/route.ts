import { NextRequest, NextResponse } from "next/server";
import { isUuid, jsonError, requireTeacher, teacherTeachesStudent } from "@/lib/server/auth";
import { SCREENSHOT_BUCKET } from "@/lib/screenshot";

type Params = { studentId: string; attemptId: string };

const SUBMISSION_PREFIX = "submissions:";

/** Returns a short-lived signed URL for an attempt's photo or file submission. */
export async function GET(_request: NextRequest, { params }: { params: Promise<Params> }) {
  const auth = await requireTeacher();
  if (!auth.ok) return auth.response;
  const { admin, user } = auth;

  const { studentId, attemptId } = await params;
  if (!isUuid(studentId) || !isUuid(attemptId) || !(await teacherTeachesStudent(admin, user.id, studentId))) {
    return jsonError("Attempt not found", 404);
  }

  const { data: attempt, error: attemptError } = await admin
    .from("activity_attempts")
    .select("id, student_id, screenshot_path, screenshot_mime_type, screenshot_size_bytes, screenshot_uploaded_at")
    .eq("id", attemptId)
    .eq("student_id", studentId)
    .maybeSingle();

  if (attemptError) return jsonError(attemptError.message, 500);
  if (!attempt) return jsonError("Attempt not found", 404);
  if (!attempt.screenshot_path) return jsonError("Screenshot not available for this attempt", 404);

  const isFileSubmission = attempt.screenshot_path.startsWith(SUBMISSION_PREFIX);
  const bucket = isFileSubmission ? "activity-submissions" : SCREENSHOT_BUCKET;
  const path = isFileSubmission ? attempt.screenshot_path.slice(SUBMISSION_PREFIX.length) : attempt.screenshot_path;

  const { data: signed, error: signedError } = await admin.storage.from(bucket).createSignedUrl(path, 60);
  if (signedError || !signed) return jsonError(signedError?.message ?? "Could not create preview link", 500);

  return NextResponse.json({
    attempt_id: attempt.id,
    student_id: attempt.student_id,
    screenshot_available: true,
    screenshot_mime_type: attempt.screenshot_mime_type,
    screenshot_size_bytes: attempt.screenshot_size_bytes,
    screenshot_uploaded_at: attempt.screenshot_uploaded_at,
    preview_url: signed.signedUrl,
    expires_in_seconds: 60,
  });
}
