import { NextRequest, NextResponse } from "next/server";
import { isUuid, jsonError, requireTeacher, teacherTeachesStudent } from "@/lib/server/auth";

type Params = { studentId: string };

type AttemptRecord = {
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
  activities: { title: string | null } | { title: string | null }[] | null;
};

export async function GET(_request: NextRequest, { params }: { params: Promise<Params> }) {
  const auth = await requireTeacher();
  if (!auth.ok) return auth.response;
  const { admin, user } = auth;

  const { studentId } = await params;
  if (!isUuid(studentId) || !(await teacherTeachesStudent(admin, user.id, studentId))) {
    return jsonError("Student not found in your classes", 404);
  }

  const { data: progress, error: progressError } = await admin
    .from("level_progress")
    .select("level_number, completed, unlocked, approval_status, best_score")
    .eq("user_id", studentId)
    .order("level_number", { ascending: true });
  if (progressError) return jsonError(progressError.message, 500);

  const { data: attemptRows, error: attemptError } = await admin
    .from("activity_attempts")
    .select(
      "id, activity_id, submitted_at, score, max_score, passed, screenshot_path, screenshot_mime_type, screenshot_size_bytes, screenshot_uploaded_at, activities(title)",
    )
    .eq("student_id", studentId)
    .not("submitted_at", "is", null)
    .order("submitted_at", { ascending: false, nullsFirst: false });
  if (attemptError) return jsonError(attemptError.message, 500);

  const seen = new Set<string>();
  const attempts = ((attemptRows ?? []) as AttemptRecord[])
    .filter((row) => {
      if (seen.has(row.activity_id)) return false;
      seen.add(row.activity_id);
      return true;
    })
    .map((row) => {
      const relatedActivity = Array.isArray(row.activities) ? row.activities[0] : row.activities;
      return {
        id: row.id,
        activity_id: row.activity_id,
        activity_title: relatedActivity?.title ?? "Untitled Activity",
        submitted_at: row.submitted_at,
        score: row.score,
        max_score: row.max_score,
        passed: row.passed,
        score_percent:
          typeof row.score === "number" && typeof row.max_score === "number" && row.max_score > 0
            ? Math.round((row.score / row.max_score) * 100)
            : null,
        screenshot: {
          available: Boolean(row.screenshot_path),
          mime_type: row.screenshot_mime_type,
          size_bytes: row.screenshot_size_bytes,
          uploaded_at: row.screenshot_uploaded_at,
        },
      };
    });

  return NextResponse.json({ progress: progress ?? [], attempts });
}
