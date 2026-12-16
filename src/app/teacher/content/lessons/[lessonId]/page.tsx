import { notFound, redirect } from "next/navigation";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import Link from "next/link";
import { LessonEditorPanel } from "../../../components/LessonEditorPanel";
import { PageHeader } from "@/components/teacher/ui";

type Params = {
  lessonId: string;
};

export default async function EditLessonPage({ params }: { params: Promise<Params> }) {
  const resolved = await params;
  const { lessonId } = resolved;

  const supabase = await getSupabaseServerClient();

  if (!supabase) {
    redirect("/");
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/");
  }

  const { data: roleRecord } = await supabase
    .from("app_user_roles")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle();

  if (roleRecord?.role !== "teacher") {
    redirect("/teacher");
  }

  const { data: lesson } = await supabase
    .from("lessons")
    .select("id, title, summary, content_markdown, ppt_url, is_published, sort_order, level_id, levels!inner(level_number, title)")
    .eq("id", lessonId)
    .maybeSingle();

  if (!lesson) {
    notFound();
  }

  const levelRelation = Array.isArray(lesson.levels) ? lesson.levels[0] : lesson.levels;
  const levelNumber = levelRelation?.level_number || 0;
  const levelTitle = levelRelation?.title || "";

  return (
    <section className="space-y-6">
      <PageHeader
        title={lesson.title}
        description={`Level ${levelNumber}: ${levelTitle}`}
        actions={
          <Link href={`/teacher/content?level=${levelNumber}&tab=lessons`} className="teacher-button-ghost">
            Back to levels & activities
          </Link>
        }
      />

      <LessonEditorPanel
        lesson={lesson as never}
        levelNumber={levelNumber}
        levelTitle={levelTitle}
      />
    </section>
  );
}
