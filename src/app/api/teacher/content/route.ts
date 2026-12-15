import { NextResponse } from "next/server";
import { jsonError, requireTeacher } from "@/lib/server/auth";

type LevelRow = { id: string; level_number: number; title: string; geometry_focus: string; announcement: string | null };
type LessonRow = { id: string; level_id: string; title: string; is_published: boolean; sort_order: number };
type ActivityRow = { id: string; level_id: string; title: string; activity_type: string; is_published: boolean; sort_order: number };

export async function GET() {
  const auth = await requireTeacher();
  if (!auth.ok) return auth.response;
  const { supabase } = auth;

  // Three queries total (was 1 + 2 per level).
  const [levelsRes, lessonsRes, activitiesRes] = await Promise.all([
    supabase.from("levels").select("id, level_number, title, geometry_focus, announcement").order("level_number", { ascending: true }),
    supabase.from("lessons").select("id, level_id, title, is_published, sort_order").order("sort_order", { ascending: true }),
    supabase.from("activities").select("id, level_id, title, activity_type, is_published, sort_order").order("sort_order", { ascending: true }),
  ]);

  const failure = levelsRes.error ?? lessonsRes.error ?? activitiesRes.error;
  if (failure) return jsonError(failure.message, 500);

  const lessonsByLevel = new Map<string, Array<Omit<LessonRow, "level_id" | "sort_order">>>();
  for (const lesson of (lessonsRes.data ?? []) as LessonRow[]) {
    const list = lessonsByLevel.get(lesson.level_id) ?? [];
    list.push({ id: lesson.id, title: lesson.title, is_published: lesson.is_published });
    lessonsByLevel.set(lesson.level_id, list);
  }

  const activitiesByLevel = new Map<string, Array<Omit<ActivityRow, "level_id" | "sort_order">>>();
  for (const activity of (activitiesRes.data ?? []) as ActivityRow[]) {
    const list = activitiesByLevel.get(activity.level_id) ?? [];
    list.push({ id: activity.id, title: activity.title, activity_type: activity.activity_type, is_published: activity.is_published });
    activitiesByLevel.set(activity.level_id, list);
  }

  return NextResponse.json(
    ((levelsRes.data ?? []) as LevelRow[]).map((level) => ({
      level,
      lessons: lessonsByLevel.get(level.id) ?? [],
      activities: activitiesByLevel.get(level.id) ?? [],
    })),
  );
}
