import { NextRequest, NextResponse } from "next/server";
import { isUuid, jsonError, requireTeacher, teacherTeachesStudent } from "@/lib/server/auth";

type StudentDirectoryEntry = {
  student_id: string;
  first_name: string;
  last_name: string;
  lrn: string | null;
  profile_icon: string | null;
  onboarding_complete: boolean;
  created_at: string;
};

export async function GET() {
  const auth = await requireTeacher();
  if (!auth.ok) return auth.response;
  const { admin, user } = auth;

  // Scoped to students enrolled in the caller's classes (see teacher_visible_students()).
  const { data, error } = await auth.supabase.rpc("teacher_visible_students");
  if (error) return jsonError(error.message, 500);

  const students = ((data ?? []) as StudentDirectoryEntry[]).filter(Boolean);
  const ids = students.map((student) => student.student_id);

  // Class membership and a progress summary per student, for the directory table and filters.
  const { data: classRows } = await admin.from("classes").select("id, class_name").eq("teacher_id", user.id);
  const classes = (classRows ?? []) as Array<{ id: string; class_name: string }>;
  const classIds = classes.map((row) => row.id);
  const classNames = new Map(classes.map((row) => [row.id, row.class_name]));

  const [{ data: memberships }, { data: progressRows }] = await Promise.all([
    classIds.length > 0 && ids.length > 0
      ? admin.from("class_students").select("class_id, student_id").eq("is_active", true).in("class_id", classIds).in("student_id", ids)
      : Promise.resolve({ data: [] as Array<{ class_id: string; student_id: string }> }),
    ids.length > 0
      ? admin
          .from("level_progress")
          .select("user_id, completed, approval_status, updated_at")
          .in("user_id", ids)
          .range(0, ids.length * 15)
      : Promise.resolve({ data: [] as Array<{ user_id: string; completed: boolean; approval_status: string | null; updated_at: string }> }),
  ]);

  const classesByStudent = new Map<string, Array<{ id: string; name: string }>>();
  for (const row of (memberships ?? []) as Array<{ class_id: string; student_id: string }>) {
    const list = classesByStudent.get(row.student_id) ?? [];
    list.push({ id: row.class_id, name: classNames.get(row.class_id) ?? "Class" });
    classesByStudent.set(row.student_id, list);
  }

  const summary = new Map<string, { completed: number; pending: number; redo: number; lastActivity: string | null }>();
  for (const row of (progressRows ?? []) as Array<{ user_id: string; completed: boolean; approval_status: string | null; updated_at: string }>) {
    const entry = summary.get(row.user_id) ?? { completed: 0, pending: 0, redo: 0, lastActivity: null };
    if (row.completed) entry.completed += 1;
    if (row.completed && row.approval_status === "pending") entry.pending += 1;
    if (row.approval_status === "denied") entry.redo += 1;
    if (!entry.lastActivity || row.updated_at > entry.lastActivity) entry.lastActivity = row.updated_at;
    summary.set(row.user_id, entry);
  }

  return NextResponse.json({
    students: students.map((student) => ({
      ...student,
      classes: classesByStudent.get(student.student_id) ?? [],
      completed_levels: summary.get(student.student_id)?.completed ?? 0,
      pending_levels: summary.get(student.student_id)?.pending ?? 0,
      redo_levels: summary.get(student.student_id)?.redo ?? 0,
      last_activity: summary.get(student.student_id)?.lastActivity ?? null,
    })),
    classes: classes.map((row) => ({ id: row.id, name: row.class_name })),
    total_visible_students: students.length,
  });
}

/**
 * Permanently deletes a student account. Only allowed for accounts whose role
 * is 'student' AND who are actively enrolled in one of the caller's classes.
 */
export async function DELETE(request: NextRequest) {
  const auth = await requireTeacher();
  if (!auth.ok) return auth.response;
  const { admin, user } = auth;

  const body = (await request.json().catch(() => ({}))) as { studentId?: unknown };
  const studentId = typeof body.studentId === "string" ? body.studentId : "";
  if (!isUuid(studentId)) return jsonError("studentId is required", 400);
  if (studentId === user.id) return jsonError("You cannot delete your own account here", 400);

  const { data: roleRow } = await admin.from("app_user_roles").select("role").eq("user_id", studentId).maybeSingle();
  if (roleRow?.role !== "student") return jsonError("Only student accounts can be deleted", 403);

  if (!(await teacherTeachesStudent(admin, user.id, studentId))) {
    return jsonError("Student not found in your classes", 404);
  }

  const { error } = await admin.auth.admin.deleteUser(studentId);
  if (error) return jsonError(error.message, 400);

  return NextResponse.json({ message: "Student and all related data deleted successfully" });
}
