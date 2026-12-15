import { NextRequest, NextResponse } from "next/server";
import { isUuid, jsonError, requireTeacher, teacherTeachesStudent } from "@/lib/server/auth";
import { approveLevel, denyLevel } from "@/lib/server/progression";
import { clampLevelNumber } from "@/lib/progression-rules";

type Params = { params: Promise<{ studentId: string }> };

type AttemptRow = {
  id: string;
  activity_id: string;
  submitted_at: string | null;
  score: number | null;
  max_score: number | null;
  passed: boolean | null;
  screenshot_path: string | null;
  screenshot_mime_type: string | null;
  screenshot_size_bytes: number | null;
  screenshot_uploaded_at: string | null;
  text_response: string | null;
  activities:
    | { id: string; title: string; activity_type: string; output_type: string; button_label: string }
    | { id: string; title: string; activity_type: string; output_type: string; button_label: string }[]
    | null;
};

export async function GET(request: NextRequest, { params }: Params) {
  const auth = await requireTeacher();
  if (!auth.ok) return auth.response;
  const { admin, user } = auth;

  const { studentId } = await params;
  if (!isUuid(studentId) || !(await teacherTeachesStudent(admin, user.id, studentId))) {
    return jsonError("Student not found in your classes", 404);
  }

  const level = clampLevelNumber(new URL(request.url).searchParams.get("level"));

  let progressQuery = admin
    .from("level_progress")
    .select("level_number, unlocked, completed, approval_status, approval_by, approval_at, approval_note, best_score, updated_at")
    .eq("user_id", studentId);
  if (level !== null) progressQuery = progressQuery.eq("level_number", level);

  const [{ data: progress, error }, { data: attempts, error: attemptsError }] = await Promise.all([
    progressQuery.order("level_number", { ascending: true }),
    admin
      .from("activity_attempts")
      .select(
        "id, activity_id, submitted_at, score, max_score, passed, screenshot_path, screenshot_mime_type, screenshot_size_bytes, screenshot_uploaded_at, text_response, activities:activities(id, title, activity_type, output_type, button_label)",
      )
      .eq("student_id", studentId)
      .not("submitted_at", "is", null)
      .order("submitted_at", { ascending: false })
      .limit(10),
  ]);

  if (error) return jsonError(error.message, 500);
  if (attemptsError) return jsonError(attemptsError.message, 500);

  const formattedAttempts = ((attempts ?? []) as AttemptRow[]).map((attempt) => {
    const activity = Array.isArray(attempt.activities) ? attempt.activities[0] ?? null : attempt.activities;
    const scorePercent =
      attempt.max_score && attempt.max_score > 0 && attempt.score !== null
        ? Math.round((attempt.score / attempt.max_score) * 100)
        : null;

    return {
      id: attempt.id,
      activity_id: attempt.activity_id,
      activity_title: activity?.title ?? "Unknown Activity",
      submitted_at: attempt.submitted_at,
      score: attempt.score,
      max_score: attempt.max_score,
      score_percent: scorePercent,
      passed: attempt.passed,
      screenshot: {
        available: Boolean(attempt.screenshot_path),
        mime_type: attempt.screenshot_mime_type,
        size_bytes: attempt.screenshot_size_bytes,
        uploaded_at: attempt.screenshot_uploaded_at,
      },
      screenshot_url: null,
      text_response: attempt.text_response,
      activities: activity,
    };
  });

  return NextResponse.json({ progress: progress ?? [], attempts: formattedAttempts });
}

export async function PATCH(request: NextRequest, { params }: Params) {
  const auth = await requireTeacher();
  if (!auth.ok) return auth.response;
  const { admin, user } = auth;

  const { studentId } = await params;
  if (!isUuid(studentId) || !(await teacherTeachesStudent(admin, user.id, studentId))) {
    return jsonError("Student not found in your classes", 404);
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const levelNumber = clampLevelNumber(body.level_number);
  const status = body.approval_status;
  const note = typeof body.approval_note === "string" ? body.approval_note.trim().slice(0, 1000) || null : null;

  if (levelNumber === null || (status !== "approved" && status !== "denied")) {
    return jsonError("level_number (1-15) and approval_status ('approved' | 'denied') are required", 400);
  }

  const result =
    status === "approved"
      ? await approveLevel(admin, { teacherId: user.id, studentId, levelNumber, note })
      : await denyLevel(admin, { teacherId: user.id, studentId, levelNumber, note });

  if (!result.ok) return jsonError(result.error, 400);
  return NextResponse.json({ success: true });
}
