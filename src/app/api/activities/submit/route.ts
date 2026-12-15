import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isUuid, jsonError, requireUser } from "@/lib/server/auth";
import { applyPassedActivity, canAccessLevel, loadPublishedActivity } from "@/lib/server/progression";
import { gradeQuiz, resolvePassingScore, type GradableItem } from "@/lib/progression-rules";
import { buildScreenshotStoragePath, SCREENSHOT_BUCKET, validateScreenshotFile } from "@/lib/screenshot";

type SubmitActivityRequest = {
  activity_id?: unknown;
  responses?: unknown;
};

const parsePayload = async (request: NextRequest) => {
  const contentType = request.headers.get("content-type") ?? "";

  try {
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const payloadRaw = formData.get("payload");
      const screenshotEntry = formData.get("screenshot");
      if (typeof payloadRaw !== "string") return null;
      const parsed = JSON.parse(payloadRaw) as SubmitActivityRequest;
      return { body: parsed, screenshot: screenshotEntry instanceof File && screenshotEntry.size > 0 ? screenshotEntry : null };
    }

    const parsed = (await request.json()) as SubmitActivityRequest;
    return { body: parsed, screenshot: null };
  } catch {
    return null;
  }
};

export async function POST(request: NextRequest) {
  const ctx = await requireUser();
  if (!ctx.ok) return ctx.response;
  const { user } = ctx;

  const admin = getSupabaseAdmin();
  if (!admin) return jsonError("Server is missing SUPABASE_SERVICE_ROLE_KEY", 500);

  const parsed = await parsePayload(request);
  if (!parsed) return jsonError("Invalid request payload", 400);

  const activityId = typeof parsed.body.activity_id === "string" ? parsed.body.activity_id.trim() : "";
  const responses = Array.isArray(parsed.body.responses) ? parsed.body.responses : null;
  if (!isUuid(activityId) || !responses || responses.length === 0 || responses.length > 500) {
    return jsonError("Invalid request payload", 400);
  }

  const activity = await loadPublishedActivity(admin, activityId);
  if (!activity) return jsonError("Activity not found", 404);

  if (!(await canAccessLevel(admin, user.id, activity.level_number))) {
    return jsonError("This level is locked", 403);
  }

  // Answer keys are only readable with the service role.
  const { data: items, error: itemsError } = await admin
    .from("activity_items")
    .select("id, item_type, answer_key, max_points, is_required")
    .eq("activity_id", activity.id);

  if (itemsError || !items) return jsonError("Failed to load activity items", 500);
  if (items.length === 0) return jsonError("This activity has no questions", 400);

  const grade = gradeQuiz(items as GradableItem[], responses);
  if (grade.answers.length === 0) return jsonError("Provide at least one response before submitting.", 400);
  if (grade.missingRequired.length > 0) return jsonError("Complete all required items before submitting.", 400);

  // A screenshot is only required when the teacher set the output type to "photo".
  const requiresScreenshot = activity.output_type === "photo";
  let screenshot: Awaited<ReturnType<typeof validateScreenshotFile>> | null = null;
  if (requiresScreenshot || parsed.screenshot) {
    screenshot = await validateScreenshotFile(parsed.screenshot);
    if ("error" in screenshot) return jsonError(screenshot.error, 400);
  }

  const passed = grade.scorePercent >= resolvePassingScore(activity.passing_score);
  const attemptId = crypto.randomUUID();
  const now = new Date().toISOString();
  const feedback = `Score: ${grade.scorePercent}%. ${passed ? "Level unlock eligible!" : "Try again to improve."}`;

  let screenshotPath: string | null = null;
  if (screenshot && !("error" in screenshot)) {
    screenshotPath = buildScreenshotStoragePath(user.id, activity.id, attemptId, screenshot.extension);
    const { error: uploadError } = await admin.storage.from(SCREENSHOT_BUCKET).upload(screenshotPath, screenshot.buffer, {
      contentType: screenshot.mimeType,
      cacheControl: "60",
      upsert: false,
    });
    if (uploadError) return jsonError("Could not save the screenshot. Please try again.", 500);
  }

  const { error: attemptError } = await admin.from("activity_attempts").insert({
    id: attemptId,
    student_id: user.id,
    activity_id: activity.id,
    score: grade.totalPoints,
    max_score: grade.maxScore,
    passed,
    status: "graded",
    submitted_at: now,
    feedback_summary: feedback,
    screenshot_path: screenshotPath,
    screenshot_mime_type: screenshot && !("error" in screenshot) ? screenshot.mimeType : null,
    screenshot_size_bytes: screenshot && !("error" in screenshot) ? screenshot.sizeBytes : null,
    screenshot_uploaded_at: screenshotPath ? now : null,
  });

  if (attemptError) {
    if (screenshotPath) await admin.storage.from(SCREENSHOT_BUCKET).remove([screenshotPath]);
    return jsonError("Failed to save attempt", 500);
  }

  const { error: answersError } = await admin
    .from("activity_attempt_answers")
    .insert(grade.answers.map((answer) => ({ attempt_id: attemptId, ...answer })));
  if (answersError) console.error("Failed to save attempt answers", answersError.message);

  if (passed) {
    await applyPassedActivity(admin, { userId: user.id, activity, scorePercent: grade.scorePercent, isUngraded: false });
  }

  return NextResponse.json({
    attempt_id: attemptId,
    score: grade.scorePercent,
    passed,
    total_points: grade.totalPoints,
    max_score: grade.maxScore,
    feedback,
  });
}
