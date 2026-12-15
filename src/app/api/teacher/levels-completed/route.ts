import { NextRequest, NextResponse } from "next/server";
import { getTeacherStudentIds, isUuid, jsonError, requireTeacher, teacherOwnsClass } from "@/lib/server/auth";
import { MAX_LEVEL } from "@/lib/progression-rules";

/**
 * Per-level completion counts for the caller's students, optionally for one
 * class. Counts are computed over students the teacher actually teaches.
 */
export async function GET(request: NextRequest) {
  const auth = await requireTeacher();
  if (!auth.ok) return auth.response;
  const { admin, user } = auth;

  const classId = new URL(request.url).searchParams.get("classId");
  let studentIds: string[];

  if (classId) {
    if (!isUuid(classId) || !(await teacherOwnsClass(admin, user.id, classId))) {
      return jsonError("Class not found", 404);
    }
    const { data, error } = await admin
      .from("class_students")
      .select("student_id")
      .eq("class_id", classId)
      .eq("is_active", true);
    if (error) return jsonError(error.message, 500);
    studentIds = Array.from(new Set(((data ?? []) as Array<{ student_id: string }>).map((row) => row.student_id)));
  } else {
    studentIds = await getTeacherStudentIds(admin, user.id);
  }

  const completedByLevel = new Map<number, number>();

  // Chunk the id list to keep URLs short; each chunk returns at most chunk*15 rows.
  for (let i = 0; i < studentIds.length; i += 50) {
    const chunk = studentIds.slice(i, i + 50);
    const { data, error } = await admin
      .from("level_progress")
      .select("level_number")
      .eq("completed", true)
      .in("user_id", chunk)
      .range(0, chunk.length * MAX_LEVEL);
    if (error) return jsonError(error.message, 500);
    for (const row of (data ?? []) as Array<{ level_number: number }>) {
      completedByLevel.set(row.level_number, (completedByLevel.get(row.level_number) ?? 0) + 1);
    }
  }

  const result = Array.from({ length: MAX_LEVEL }, (_, index) => {
    const level = index + 1;
    const completed = completedByLevel.get(level) ?? 0;
    return {
      level_number: level,
      students_completed: completed,
      students_not_completed: Math.max(0, studentIds.length - completed),
    };
  });

  return NextResponse.json({ data: result });
}
