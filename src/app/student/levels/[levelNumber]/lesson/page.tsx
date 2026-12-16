import { notFound, redirect } from "next/navigation";
import { getCopy } from "@/lib/i18n";
import { isLevelAccessible } from "@/lib/progression-rules";
import { sanitizeResourceUrl } from "@/lib/activity-config";
import { getBaseFontSizeClass, getBrightnessMultiplier } from "@/lib/preferences";
import { getUserPreferencesForServer } from "@/lib/preferences-server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { LessonList, type LessonRecord } from "../../../components/LessonList";
import { StudentPageFrame } from "../../../components/StudentPageFrame";

type Params = {
  levelNumber: string;
};

export default async function StudentLessonPage({ params }: { params: Promise<Params> }) {
  const resolved = await params;
  const levelNumber = Number(resolved.levelNumber);

  if (!Number.isInteger(levelNumber) || levelNumber < 1 || levelNumber > 15) {
    notFound();
  }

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

  // Enforce the level lock on every level sub-page, not only the level hub.
  const { data: progressRow } = await supabase
    .from("level_progress")
    .select("unlocked")
    .eq("user_id", user.id)
    .eq("level_number", levelNumber)
    .maybeSingle();

  if (!isLevelAccessible(levelNumber, progressRow)) {
    redirect("/");
  }

  const preferences = await getUserPreferencesForServer(supabase, user.id);
  const copy = getCopy(preferences.language);
  const baseFontSizeClass = getBaseFontSizeClass(preferences.font_size);
  const brightnessMultiplier = getBrightnessMultiplier(preferences.brightness_level);

  const { data: lessons } = await supabase
    .from("lessons")
    .select("id, title, summary, content_markdown, ppt_url, levels!inner(level_number)")
    .eq("levels.level_number", levelNumber)
    .eq("is_published", true)
    .order("sort_order", { ascending: true });

  // Only http(s) links are rendered (older rows may hold arbitrary strings).
  const lessonList = ((lessons ?? []) as LessonRecord[]).map((lesson) => ({
    ...lesson,
    ppt_url: sanitizeResourceUrl(lesson.ppt_url),
  }));

  return (
    <StudentPageFrame
      baseFontSizeClass={baseFontSizeClass}
      brightnessMultiplier={brightnessMultiplier}
      darkMode={preferences.dark_mode}
    >
      <LessonList levelNumber={levelNumber} lessons={lessonList} copy={copy} />
    </StudentPageFrame>
  );
}
