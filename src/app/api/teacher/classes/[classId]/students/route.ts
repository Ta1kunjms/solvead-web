import { NextRequest, NextResponse } from "next/server";
import { isUuid, jsonError, requireTeacher, teacherOwnsClass } from "@/lib/server/auth";

type Params = { classId: string };

/** Enrolls a student by exact LRN into one of the caller's classes. */
export async function POST(request: NextRequest, { params }: { params: Promise<Params> }) {
  const auth = await requireTeacher();
  if (!auth.ok) return auth.response;
  const { admin, user } = auth;

  const { classId } = await params;
  if (!isUuid(classId) || !(await teacherOwnsClass(admin, user.id, classId))) {
    return jsonError("Class not found", 404);
  }

  const body = (await request.json().catch(() => ({}))) as { lrn?: unknown };
  const lrn = typeof body.lrn === "string" ? body.lrn.trim() : "";
  if (!lrn) return jsonError("LRN is required", 400);

  // Teachers cannot browse students outside their classes, so the exact-LRN
  // lookup runs with the service role and only returns minimal fields.
  const { data: studentProfile, error: profileError } = await admin
    .from("player_profiles")
    .select("user_id, first_name, last_name, lrn")
    .eq("lrn", lrn)
    .maybeSingle();

  if (profileError) return jsonError(profileError.message, 500);
  if (!studentProfile) return jsonError("No student profile found for that LRN", 404);

  const { data: roleRow } = await admin.from("app_user_roles").select("role").eq("user_id", studentProfile.user_id).maybeSingle();
  if (roleRow?.role !== "student") return jsonError("That account is not a student", 400);

  const { error: upsertError } = await admin
    .from("class_students")
    .upsert({ class_id: classId, student_id: studentProfile.user_id, is_active: true }, { onConflict: "class_id,student_id" });

  if (upsertError) return jsonError(upsertError.message, 400);

  return NextResponse.json({ message: "Student added to class", student: studentProfile }, { status: 201 });
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<Params> }) {
  const auth = await requireTeacher();
  if (!auth.ok) return auth.response;
  const { admin, user } = auth;

  const { classId } = await params;
  if (!isUuid(classId) || !(await teacherOwnsClass(admin, user.id, classId))) {
    return jsonError("Class not found", 404);
  }

  const body = (await request.json().catch(() => ({}))) as { studentId?: unknown };
  const studentId = typeof body.studentId === "string" ? body.studentId : "";
  if (!isUuid(studentId)) return jsonError("studentId is required", 400);

  const { error } = await admin
    .from("class_students")
    .update({ is_active: false })
    .eq("class_id", classId)
    .eq("student_id", studentId);

  if (error) return jsonError(error.message, 400);
  return NextResponse.json({ message: "Student removed from class" });
}
