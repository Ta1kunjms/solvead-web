import { NextRequest, NextResponse } from "next/server";
import { jsonError, requireTeacher } from "@/lib/server/auth";

type TeacherClassRow = {
  id: string;
  teacher_id: string;
  class_name: string;
  section: string | null;
  grade_level: string | null;
  archived: boolean;
  created_at: string;
  updated_at: string;
};

type ClassSummaryRow = {
  class_id: string;
  student_count: number;
  average_best_score: number;
  last_progress_at: string | null;
};

export async function GET() {
  const auth = await requireTeacher();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;

  const [
    { data: classes, error: classError },
    { data: summaries, error: summaryError },
    { data: studentDirectory, error: studentDirectoryError },
  ] = await Promise.all([
    supabase
      .from("classes")
      .select("id, teacher_id, class_name, section, grade_level, archived, created_at, updated_at")
      .eq("teacher_id", user.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("teacher_class_progress_summary")
      .select("class_id, student_count, average_best_score, last_progress_at")
      .eq("teacher_id", user.id),
    supabase.rpc("teacher_visible_students"),
  ]);

  if (classError) return jsonError(classError.message, 500);
  if (summaryError) return jsonError(summaryError.message, 500);

  const summaryMap = new Map(((summaries ?? []) as ClassSummaryRow[]).map((row) => [row.class_id, row]));
  const totalVisibleStudents = studentDirectoryError ? null : (studentDirectory ?? []).filter(Boolean).length;

  const payload = ((classes ?? []) as TeacherClassRow[]).map((row) => ({
    ...row,
    student_count: summaryMap.get(row.id)?.student_count ?? 0,
    average_best_score: summaryMap.get(row.id)?.average_best_score ?? 0,
    last_progress_at: summaryMap.get(row.id)?.last_progress_at ?? null,
  }));

  return NextResponse.json({
    classes: payload,
    total_visible_students: totalVisibleStudents,
    total_visible_students_error: studentDirectoryError?.message ?? null,
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireTeacher();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const className = typeof body.class_name === "string" ? body.class_name.trim().slice(0, 120) : "";
  const section = typeof body.section === "string" ? body.section.trim().slice(0, 120) : "";
  const gradeLevel = typeof body.grade_level === "string" ? body.grade_level.trim().slice(0, 60) : "";

  if (!className) return jsonError("Class name is required", 400);

  const { data, error } = await supabase
    .from("classes")
    .insert({
      teacher_id: user.id,
      class_name: className,
      section: section || null,
      grade_level: gradeLevel || null,
    })
    .select("id, teacher_id, class_name, section, grade_level, archived, created_at, updated_at")
    .single();

  if (error) {
    return jsonError(error.code === "23505" ? "You already have a class with that name and section" : error.message, 400);
  }

  return NextResponse.json({ class: data }, { status: 201 });
}
