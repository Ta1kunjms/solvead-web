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

  // Scoped to students enrolled in the caller's classes (see teacher_visible_students()).
  const { data, error } = await auth.supabase.rpc("teacher_visible_students");
  if (error) return jsonError(error.message, 500);

  const students = ((data ?? []) as StudentDirectoryEntry[]).filter(Boolean);
  return NextResponse.json({ students, total_visible_students: students.length });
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
