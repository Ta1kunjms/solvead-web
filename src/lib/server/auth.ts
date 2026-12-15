import "server-only";
import { NextResponse } from "next/server";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export type AppRole = "student" | "teacher";

type GuardFailure = { ok: false; response: NextResponse };

export type UserContext = {
  ok: true;
  supabase: SupabaseClient;
  user: User;
  role: AppRole | null;
};

export type TeacherContext = UserContext & {
  role: "teacher";
  admin: SupabaseClient;
};

export const jsonError = (message: string, status: number) =>
  NextResponse.json({ error: message }, { status });

/**
 * Reads the caller's role. Uses the user-scoped client (RLS allows reading
 * your own role row), so it works whether or not the service key is set.
 */
async function readRole(supabase: SupabaseClient, userId: string): Promise<AppRole | null> {
  const { data } = await supabase.from("app_user_roles").select("role").eq("user_id", userId).maybeSingle();
  const role = (data as { role?: string } | null)?.role;
  return role === "teacher" || role === "student" ? role : null;
}

export async function requireUser(): Promise<UserContext | GuardFailure> {
  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return { ok: false, response: jsonError("Supabase not configured", 500) };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, response: jsonError("Unauthorized", 401) };
  }

  const role = await readRole(supabase, user.id);
  return { ok: true, supabase, user, role };
}

export async function requireTeacher(): Promise<TeacherContext | GuardFailure> {
  const ctx = await requireUser();
  if (!ctx.ok) return ctx;

  if (ctx.role !== "teacher") {
    return { ok: false, response: jsonError("Forbidden: Teachers only", 403) };
  }

  const admin = getSupabaseAdmin();
  if (!admin) {
    return { ok: false, response: jsonError("Server is missing SUPABASE_SERVICE_ROLE_KEY", 500) };
  }

  return { ...ctx, role: "teacher", admin };
}

/** Student IDs actively enrolled in any class owned by teacherId. */
export async function getTeacherStudentIds(admin: SupabaseClient, teacherId: string): Promise<string[]> {
  const { data: classes } = await admin.from("classes").select("id").eq("teacher_id", teacherId);
  const classIds = ((classes ?? []) as Array<{ id: string }>).map((row) => row.id);
  if (classIds.length === 0) return [];

  const { data: rows } = await admin
    .from("class_students")
    .select("student_id")
    .eq("is_active", true)
    .in("class_id", classIds);

  return Array.from(new Set(((rows ?? []) as Array<{ student_id: string }>).map((row) => row.student_id)));
}

/** True when studentId is actively enrolled in a class owned by teacherId. */
export async function teacherTeachesStudent(
  admin: SupabaseClient,
  teacherId: string,
  studentId: string,
): Promise<boolean> {
  if (!studentId) return false;
  const { data } = await admin
    .from("class_students")
    .select("class_id, classes!inner(teacher_id)")
    .eq("student_id", studentId)
    .eq("is_active", true)
    .eq("classes.teacher_id", teacherId)
    .limit(1);
  return Array.isArray(data) && data.length > 0;
}

/** True when classId exists and is owned by teacherId. */
export async function teacherOwnsClass(admin: SupabaseClient, teacherId: string, classId: string): Promise<boolean> {
  const { data } = await admin
    .from("classes")
    .select("id")
    .eq("id", classId)
    .eq("teacher_id", teacherId)
    .maybeSingle();
  return Boolean(data);
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: unknown): value is string => typeof value === "string" && UUID_PATTERN.test(value);
