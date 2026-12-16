import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isUuid, jsonError, requireUser } from "@/lib/server/auth";
import { applyPassedActivity, canAccessLevel, loadPublishedActivity } from "@/lib/server/progression";
import { isUngradedActivityType, normalizeGameScore, resolvePassingScore } from "@/lib/progression-rules";
import { sanitizeFileName } from "@/lib/activity-files";
import { MAX_STUDENT_UPLOAD_BYTES } from "@/lib/upload-limits";
import { buildScreenshotStoragePath, SCREENSHOT_BUCKET, validateScreenshotFile } from "@/lib/screenshot";

const SUBMISSIONS_BUCKET = "activity-submissions";
const MAX_TEXT_RESPONSE_LENGTH = 5000;
const SESSION_PATTERN = /^[A-Za-z0-9._:-]{8,100}$/;

type ParsedBody = {
  activity_id: unknown;
  session_id: unknown;
  score: unknown;
  max_score: unknown;
  stars: unknown;
  text_response: unknown;
  screenshot: File | null;
  submission_file: File | null;
};

async function parseBody(request: NextRequest): Promise<ParsedBody | null> {
  const contentType = request.headers.get("content-type") ?? "";
  try {
    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = (key: string) => {
        const value = form.get(key);
        return value instanceof File && value.size > 0 ? value : null;
      };
      return {
        activity_id: form.get("activity_id"),
        session_id: form.get("session_id"),
        score: form.get("score"),
        max_score: form.get("max_score"),
        stars: form.get("stars"),
        text_response: form.get("text_response"),
        screenshot: file("screenshot"),
        submission_file: file("submission_file"),
      };
    }
    const json = (await request.json()) as Record<string, unknown>;
    return {
      activity_id: json.activity_id,
      session_id: json.session_id,
      score: json.score,
      max_score: json.max_score,
      stars: json.stars,
      text_response: json.text_response,
      screenshot: null,
      submission_file: null,
    };
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  const ctx = await requireUser();
  if (!ctx.ok) return ctx.response;
  const { user } = ctx;

  const admin = getSupabaseAdmin();
  if (!admin) return jsonError("Server is missing SUPABASE_SERVICE_ROLE_KEY", 500);

  const body = await parseBody(request);
  if (!body) return jsonError("Invalid request payload", 400);

  const activityId = typeof body.activity_id === "string" ? body.activity_id.trim() : "";
  const sessionId = typeof body.session_id === "string" ? body.session_id.trim() : "";
  if (!isUuid(activityId) || !SESSION_PATTERN.test(sessionId)) {
    return jsonError("Invalid request payload", 400);
  }

  const activity = await loadPublishedActivity(admin, activityId);
  if (!activity) return jsonError("Activity not found", 404);

  if (!(await canAccessLevel(admin, user.id, activity.level_number))) {
    return jsonError("This level is locked", 403);
  }

  // Idempotency: one attempt per (student, activity, session).
  const { data: duplicate } = await admin
    .from("activity_attempts")
    .select("id, score, max_score, passed")
    .eq("student_id", user.id)
    .eq("activity_id", activityId)
    .eq("session_id", sessionId)
    .maybeSingle();
  if (duplicate) {
    const pct = duplicate.max_score > 0 ? Math.round((duplicate.score / duplicate.max_score) * 100) : 0;
    return NextResponse.json({ attempt_id: duplicate.id, duplicate: true, score: pct, passed: duplicate.passed });
  }

  const isUngraded = isUngradedActivityType(activity.activity_type);
  let normalized = { score: 100, maxScore: 100, percent: 100 };
  if (!isUngraded) {
    const result = normalizeGameScore({ score: body.score, maxScore: body.max_score });
    if (!result) return jsonError("A valid score and a positive max_score are required", 400);
    normalized = result;
  }

  const passed = isUngraded ? true : normalized.percent >= resolvePassingScore(activity.passing_score);
  const stars = Math.max(0, Math.min(5, Math.round(Number(body.stars) || 0)));
  const attemptId = crypto.randomUUID();
  const now = new Date().toISOString();
  const outputType = activity.output_type ?? "none";

  let textResponse: string | null = null;
  let uploaded: { bucket: string; path: string; mime: string; size: number } | null = null;

  if (outputType === "text") {
    const text = typeof body.text_response === "string" ? body.text_response.trim() : "";
    if (!text) return jsonError("text_response is required", 400);
    textResponse = text.slice(0, MAX_TEXT_RESPONSE_LENGTH);
  } else if (outputType === "photo") {
    const validation = await validateScreenshotFile(body.screenshot);
    if ("error" in validation) return jsonError(validation.error === "Screenshot is required" ? "Photo upload required" : validation.error, 400);
    const path = buildScreenshotStoragePath(user.id, activity.id, attemptId, validation.extension);
    const { error } = await admin.storage.from(SCREENSHOT_BUCKET).upload(path, validation.buffer, {
      contentType: validation.mimeType,
      cacheControl: "60",
      upsert: false,
    });
    if (error) return jsonError("Could not save the photo. Please try again.", 500);
    uploaded = { bucket: SCREENSHOT_BUCKET, path, mime: validation.mimeType, size: validation.sizeBytes };
  } else if (outputType === "file") {
    const file = body.submission_file;
    if (!file) return jsonError("File upload required", 400);
    if (file.size > MAX_STUDENT_UPLOAD_BYTES) return jsonError("The file must be 4 MB or smaller", 400);
    const path = `${user.id}/${activity.id}/${attemptId}-${sanitizeFileName(file.name)}`;
    const mime = file.type || "application/octet-stream";
    const { error } = await admin.storage
      .from(SUBMISSIONS_BUCKET)
      .upload(path, Buffer.from(await file.arrayBuffer()), { contentType: mime, upsert: false });
    if (error) return jsonError("Could not save the file. Please try again.", 500);
    uploaded = { bucket: SUBMISSIONS_BUCKET, path, mime, size: file.size };
  }

  const feedback = [
    `Score: ${normalized.percent}%. ${passed ? "Level unlock eligible!" : "Try again to improve."}`,
    "Source: html-game",
    `stars:${stars}`,
  ].join(" ");

  const { error: insertError } = await admin.from("activity_attempts").insert({
    id: attemptId,
    student_id: user.id,
    activity_id: activity.id,
    session_id: sessionId,
    score: normalized.score,
    max_score: normalized.maxScore,
    passed,
    status: "graded",
    submitted_at: now,
    feedback_summary: feedback,
    text_response: textResponse,
    // Photo and file submissions share these columns; the bucket is implied by the path prefix.
    screenshot_path: uploaded ? (uploaded.bucket === SUBMISSIONS_BUCKET ? `submissions:${uploaded.path}` : uploaded.path) : null,
    screenshot_mime_type: uploaded?.mime ?? null,
    screenshot_size_bytes: uploaded?.size ?? null,
    screenshot_uploaded_at: uploaded ? now : null,
  });

  if (insertError) {
    if (uploaded) await admin.storage.from(uploaded.bucket).remove([uploaded.path]);
    if (insertError.code === "23505") {
      return NextResponse.json({ duplicate: true, passed });
    }
    return jsonError("Failed to save html result", 500);
  }

  if (passed) {
    await applyPassedActivity(admin, { userId: user.id, activity, scorePercent: normalized.percent, isUngraded });
  }

  return NextResponse.json({
    attempt_id: attemptId,
    duplicate: false,
    score: normalized.percent,
    passed,
    total_points: normalized.score,
    max_score: normalized.maxScore,
    stars,
    feedback,
  });
}
