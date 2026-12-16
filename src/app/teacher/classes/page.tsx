import { redirect } from "next/navigation";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { ClassesView, type ClassCard } from "./ClassesView";

export const metadata = { title: "Classes · SolveAd Teacher" };

export default async function TeacherClassesPage() {
  const supabase = await getSupabaseServerClient();
  if (!supabase) redirect("/");
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const [{ data: classes }, { data: summaries }] = await Promise.all([
    supabase
      .from("classes")
      .select("id, class_name, section, grade_level, archived, created_at")
      .eq("teacher_id", user.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("teacher_class_progress_summary")
      .select("class_id, student_count, average_best_score, last_progress_at")
      .eq("teacher_id", user.id),
  ]);

  const byId = new Map(
    ((summaries ?? []) as Array<{ class_id: string; student_count: number; average_best_score: number; last_progress_at: string | null }>).map(
      (row) => [row.class_id, row],
    ),
  );

  const cards: ClassCard[] = ((classes ?? []) as Array<Omit<ClassCard, "student_count" | "average_best_score" | "last_progress_at">>).map(
    (row) => ({
      ...row,
      student_count: byId.get(row.id)?.student_count ?? 0,
      average_best_score: byId.get(row.id)?.average_best_score ?? 0,
      last_progress_at: byId.get(row.id)?.last_progress_at ?? null,
    }),
  );

  return <ClassesView classes={cards} />;
}
